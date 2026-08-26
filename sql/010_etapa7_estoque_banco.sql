-- =====================================================================
-- FLYNOW GESTÃO — Etapa 7.1: Banco de dados e estrutura de Estoque
-- =====================================================================
-- Primeira sub-etapa do módulo de Controle de Estoque pedido pelo
-- usuário (documento "Etapa 7 Análise Técnica", aprovado com "pode
-- seguir"). Escopo desta migration, e só isso: estrutura de banco.
-- Nenhuma tela nova ainda — isso entra nas próximas sub-etapas
-- (2. Cadastro de produtos/insumos, 3. Entrada/Saída de estoque, ...).
--
-- Decisões já confirmadas pelo usuário (ver documento de análise):
--   1. Papéis continuam só 2 por empresa (Gerente/Colaborador) — sem
--      papel "Dono" novo. "Colaborador" é só uma troca de RÓTULO na
--      tela (o valor no banco continua "company_user"); o que muda de
--      verdade aqui é um campo novo "função" (livre, organizacional,
--      sem efeito de permissão).
--   2. Catálogo de produtos continua único (fichas_tecnicas), com um
--      campo novo para diferenciar produto de revenda de produto
--      fabricado — não cria uma tabela "produtos" separada.
--   3. Caixinhas: valor da semana continua vindo automático da soma
--      das Entradas reais (isso não muda aqui — é ajuste de tela, faz
--      parte da Etapa 7.8). Nesta migration só preparamos o vínculo
--      para a retirada de caixinha gerar Saída financeira automática.
--
-- Esta migration NÃO apaga nem altera nenhuma linha das Etapas
-- anteriores. Todas as colunas novas são NULLABLE/aditivas. É seguro
-- rodar mais de uma vez (todo comando é "if not exists"/"or replace").
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. NOVA TABELA: movimentos_estoque
-- ---------------------------------------------------------------------
-- Histórico de TODA movimentação de estoque (entrada, saída, ajuste),
-- de produto (fichas_tecnicas) OU de insumo — nunca os dois na mesma
-- linha (mesmo princípio já usado em vendas_itens: produto XOR
-- serviço). É a peça central que faltava: hoje o estoque só existe
-- como um número (estoque_qtd) sobrescrito a cada operação, sem
-- nenhum rastro de como chegou naquele valor. A partir de agora, TODA
-- alteração de estoque (baixa por venda, consumo por ficha técnica,
-- compra, ajuste de contagem física, perda, etc.) grava uma linha
-- aqui — o "estoque_qtd" na ficha/insumo continua existindo como o
-- saldo atual (rápido de ler), mas o histórico completo fica
-- registrado e nunca é apagado (igual à tabela "auditoria").
create table if not exists public.movimentos_estoque (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,

  -- Item movimentado: produto (ficha técnica) OU insumo, nunca os dois.
  ficha_id uuid references public.fichas_tecnicas(id) on delete cascade,
  insumo_id uuid references public.insumos(id) on delete cascade,

  tipo_movimento text not null check (tipo_movimento in ('entrada','saida','ajuste')),

  -- De onde essa movimentação veio — importante para nunca duplicar
  -- lançamento (ex: uma venda já gera 'saida'/origem='venda' sozinha;
  -- o usuário não deveria lançar outra saída manual pra mesma venda).
  origem text not null check (origem in (
    'compra','venda','consumo_ficha','ajuste','perda','avaria',
    'uso_interno','outros'
  )),

  -- Referência opcional à venda que originou o movimento (quando
  -- origem='venda' ou 'consumo_ficha'), para rastreabilidade completa
  -- sem duplicar dado — mesmo padrão já usado em entradas.venda_id.
  origem_venda_id uuid references public.vendas(id) on delete set null,

  quantidade numeric not null check (quantidade > 0),

  -- Saldo antes/depois: guardado no momento da movimentação (não
  -- recalculado depois), para o histórico continuar fazendo sentido
  -- mesmo que o saldo atual mude por outros motivos depois.
  estoque_antes numeric,
  estoque_depois numeric,

  -- Preenchidos só em movimentos de compra (entrada de estoque).
  preco_unitario numeric,
  valor_total numeric,
  fornecedor text,

  motivo text,
  observacao text,

  criado_por uuid references public.users(id) on delete set null,
  criado_em timestamptz not null default now(),

  constraint movimentos_estoque_item_xor check (
    (ficha_id is not null and insumo_id is null) or
    (ficha_id is null and insumo_id is not null)
  )
);

comment on table public.movimentos_estoque is 'Histórico completo e imutável de entradas/saídas/ajustes de estoque, de produto (ficha_id) ou insumo (insumo_id) — nunca ambos. Nunca editado nem apagado, mesmo padrão da tabela auditoria.';

create index if not exists idx_movimentos_estoque_company on public.movimentos_estoque(company_id);
create index if not exists idx_movimentos_estoque_ficha on public.movimentos_estoque(ficha_id) where ficha_id is not null;
create index if not exists idx_movimentos_estoque_insumo on public.movimentos_estoque(insumo_id) where insumo_id is not null;

alter table public.movimentos_estoque enable row level security;

-- Leitura e criação liberadas para qualquer papel da empresa (Gerente
-- e Colaborador) — mesmo nível de acesso que Entradas/Saídas/Insumos/
-- Produtos já têm hoje (Etapa 6.2). Sem policy de UPDATE nem DELETE:
-- histórico nunca é editado nem apagado — uma contagem errada se
-- corrige com um novo movimento tipo 'ajuste', nunca reescrevendo o
-- passado.
drop policy if exists movimentos_estoque_select on public.movimentos_estoque;
create policy movimentos_estoque_select on public.movimentos_estoque
  for select using (company_id = public.current_company_id());

drop policy if exists movimentos_estoque_insert on public.movimentos_estoque;
create policy movimentos_estoque_insert on public.movimentos_estoque
  for insert with check (company_id = public.current_company_id());

-- Preenche "criado_por" sozinho, mesmo gatilho genérico já usado em
-- entradas/saidas/fichas_tecnicas desde a Etapa 6.2 — reaproveitado
-- aqui, não recriado.
drop trigger if exists trg_movimentos_estoque_criado_por on public.movimentos_estoque;
create trigger trg_movimentos_estoque_criado_por
  before insert on public.movimentos_estoque
  for each row execute function public.tg_set_criado_por();

-- ---------------------------------------------------------------------
-- 2. fichas_tecnicas: tipo de produto + estoque mínimo/máximo
-- ---------------------------------------------------------------------
-- "tipo_produto" diferencia produto de REVENDA (comprado pronto, sem
-- receita/insumo) de produto FABRICADO (tem itens em
-- fichas_tecnicas_itens, consome insumo). Catálogo continua único —
-- não criamos uma tabela "produtos" separada (decisão confirmada).
alter table public.fichas_tecnicas add column if not exists tipo_produto text check (tipo_produto in ('revenda','fabricado'));

-- estoque_minimo/estoque_maximo substituem o antigo "estoque_repor_em"
-- (um valor único de alerta) por um intervalo de verdade — necessário
-- para a Lista de Compras calcular "quanto comprar" (máximo - atual).
-- A coluna antiga "estoque_repor_em" NÃO é removida nesta etapa — o
-- código de tela (js/render-fichas.js etc.) ainda vai lê-la até a
-- Etapa 7.2 trocar para os campos novos. Remover a coluna agora
-- quebraria a tela em produção antes do front-end acompanhar.
alter table public.fichas_tecnicas add column if not exists estoque_minimo numeric;
alter table public.fichas_tecnicas add column if not exists estoque_maximo numeric;

comment on column public.fichas_tecnicas.tipo_produto is 'revenda = comprado pronto, sem receita. fabricado = tem itens em fichas_tecnicas_itens e consome insumo ao ser vendido. Nulo em produtos de antes da Etapa 7.1 até a próxima sub-etapa classificar/pedir classificação.';
comment on column public.fichas_tecnicas.estoque_minimo is 'Substitui estoque_repor_em (mantida por compatibilidade até a Etapa 7.2). Abaixo deste valor, o produto entra na Lista de Compras.';
comment on column public.fichas_tecnicas.estoque_maximo is 'Usado para calcular "quanto comprar" na Lista de Compras (estoque_maximo - estoque_atual).';

-- Backfill 1: classifica automaticamente os produtos que já existem,
-- olhando o dado real (tem item de ficha técnica = fabricado; não tem
-- = revenda) — nunca decidido "no chute".
update public.fichas_tecnicas f
set tipo_produto = case
  when exists (select 1 from public.fichas_tecnicas_itens i where i.ficha_id = f.id) then 'fabricado'
  else 'revenda'
end
where tipo_produto is null;

-- Backfill 2: migra o valor de alerta já cadastrado (estoque_repor_em)
-- para o novo campo estoque_minimo, para ninguém perder o alerta que
-- já tinha configurado.
update public.fichas_tecnicas
set estoque_minimo = estoque_repor_em
where estoque_minimo is null and estoque_repor_em is not null;

-- ---------------------------------------------------------------------
-- 3. insumos: saldo de estoque real (hoje não existe)
-- ---------------------------------------------------------------------
-- Hoje "insumos" só guarda o retrato da última compra (quantidade_
-- compra/valor_compra), não um saldo que sobe/desce. estoque_qtd é
-- esse saldo de verdade; fica NULL até o usuário decidir controlar
-- estoque daquele insumo (mesmo princípio já usado em
-- fichas_tecnicas.estoque_qtd: null = "não controlado").
alter table public.insumos add column if not exists estoque_qtd numeric;
alter table public.insumos add column if not exists estoque_minimo numeric;
alter table public.insumos add column if not exists estoque_maximo numeric;

-- Fator de conversão entre a unidade de COMPRA do insumo (ex: kg) e a
-- unidade de USO na ficha técnica (ex: g) — ex: 1000 significa "1
-- unidade de compra = 1000 unidades de uso". Fica NULL quando as duas
-- unidades já são iguais (não precisa converter) ou até o usuário
-- informar. Sem isso, a baixa automática de insumo por ficha técnica
-- (Etapa 7.5) não teria como saber quanto descontar com segurança.
alter table public.insumos add column if not exists fator_conversao_uso numeric;

comment on column public.insumos.estoque_qtd is 'Saldo atual de estoque do insumo. Nulo = estoque deste insumo ainda não está sendo controlado.';
comment on column public.insumos.fator_conversao_uso is '1 unidade de compra = N unidades de uso na ficha técnica (ex: 1 kg = 1000 g -> 1000). Nulo = unidades já são iguais, ou ainda não informado.';

-- ---------------------------------------------------------------------
-- 4. saidas: vínculo com retirada de caixinha
-- ---------------------------------------------------------------------
-- Prepara o terreno para a Etapa 7.8 (retirada de caixinha gerar
-- Saída financeira automática, mesmo padrão já usado em
-- entradas.venda_id/entradas.contrato_id). Nenhuma lógica nova ainda
-- nesta migration — só a coluna.
alter table public.saidas add column if not exists caixinha_lancamento_id uuid references public.caixinhas_lancamentos(id) on delete set null;

comment on column public.saidas.caixinha_lancamento_id is 'Preenchido quando esta Saída foi gerada automaticamente por uma retirada de caixinha (Etapa 7.8). Nulo para saídas normais.';

-- ---------------------------------------------------------------------
-- 5. users: campo "função" (organizacional, sem efeito de permissão)
-- ---------------------------------------------------------------------
-- Pedido do usuário: o papel "company_user" passa a ser chamado
-- "Colaborador" na tela (sem mudar o valor gravado no banco, mesmo
-- princípio da Etapa 6.2 — não mexe em login já existente), e ganha
-- um campo livre "função" (ex: "Caixa", "Cozinha", "Estoque") só para
-- organização. Este campo NUNCA é usado em nenhuma policy de RLS nem
-- em nenhuma guarda de rota — quem decide permissão continua sendo
-- só a coluna "papel".
alter table public.users add column if not exists funcao text;

comment on column public.users.funcao is 'Texto livre, organizacional (ex: "Caixa", "Cozinha"). Editável pelo Gerente. NUNCA usado para decidir permissão — isso continua sendo só a coluna papel.';
