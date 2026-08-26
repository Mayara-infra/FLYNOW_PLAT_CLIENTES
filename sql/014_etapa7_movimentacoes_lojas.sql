-- =====================================================================
-- FLYNOW GESTÃO — Etapa 7 Ajustes, parte 3: Estoque separado da
-- Precificação (Cadastro + Movimentações + Controle + Lista de Compras)
-- =====================================================================
-- A usuária mandou o print da própria planilha de controle de estoque
-- (4 abas: Cadastro, Movimentações do Estoque, Controle de Estoque,
-- Lista de Compras) e pediu para o app seguir essa mesma lógica,
-- separada de vez da tela de Precificação.
--
-- A tabela public.movimentos_estoque já existia desde a Etapa 7.1
-- (sql/010) — foi criada como preparação, mas nunca foi usada pelo
-- front-end. Esta migration só ADAPTA o que já existe (sem apagar
-- nada) para dois pontos que a planilha da usuária tem e a tabela
-- original não previa:
--   1. Um 4º tipo de movimento: "transferência de loja".
--   2. A pergunta de arquitetura ("separar o saldo de estoque por
--      loja, ou só rastrear a transferência?") foi respondida pela
--      usuária: "um número só, mas rastreio a transferência" — ou
--      seja, o saldo de estoque CONTINUA sendo um número só por
--      empresa (como já é hoje); "loja" vira só um rótulo de rastreio
--      nas Movimentações (de onde saiu, para onde foi), sem duplicar
--      o estoque por local. Se um dia ela precisar do saldo separado
--      de verdade por loja, isso é um bloco de arquitetura à parte
--      (maior), a ser desenhado quando for necessário.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. LOJAS — só um cadastro simples de nomes (rótulo de rastreio,
--    não separa saldo de estoque).
-- ---------------------------------------------------------------------
create table if not exists public.lojas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);

comment on table public.lojas is 'Cadastro simples de lojas/unidades da empresa — usado só como rótulo de rastreio em movimentos_estoque (de onde saiu/para onde foi uma transferência). NÃO separa o saldo de estoque por loja — o saldo (fichas_tecnicas.estoque_qtd / insumos.estoque_qtd) continua sendo um número só por empresa.';

alter table public.lojas enable row level security;

drop policy if exists lojas_all on public.lojas;
create policy lojas_all on public.lojas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- ---------------------------------------------------------------------
-- 2. MOVIMENTOS_ESTOQUE — permitir "transferência de loja" + colunas
--    de rastreio de loja de origem/destino.
-- ---------------------------------------------------------------------
alter table public.movimentos_estoque drop constraint if exists movimentos_estoque_tipo_movimento_check;
alter table public.movimentos_estoque add constraint movimentos_estoque_tipo_movimento_check
  check (tipo_movimento in ('entrada','saida','ajuste','transferencia'));

alter table public.movimentos_estoque drop constraint if exists movimentos_estoque_origem_check;
alter table public.movimentos_estoque add constraint movimentos_estoque_origem_check
  check (origem in ('compra','venda','consumo_ficha','ajuste','perda','avaria','uso_interno','transferencia','outros'));

alter table public.movimentos_estoque add column if not exists loja_id uuid references public.lojas(id) on delete set null;
alter table public.movimentos_estoque add column if not exists loja_destino_id uuid references public.lojas(id) on delete set null;

comment on column public.movimentos_estoque.loja_id is 'Loja onde o movimento aconteceu (entrada/saída) ou loja de ORIGEM (transferência). Opcional — só rótulo de rastreio, não separa saldo.';
comment on column public.movimentos_estoque.loja_destino_id is 'Preenchido só quando tipo_movimento=transferencia — loja de DESTINO. Uma transferência não muda o saldo total da empresa (saiu de um lugar, entrou em outro do mesmo caixa geral de estoque).';

-- A tabela original (Etapa 7.1) só tinha "criado_em" (timestamp automático
-- de quando o registro foi salvo). A planilha da usuária tem uma coluna
-- "Data" editável (ela pode lançar um movimento de um dia anterior) — por
-- isso adicionamos "data" (mesma ideia já usada em entradas/saídas).
alter table public.movimentos_estoque add column if not exists data date;
update public.movimentos_estoque set data = criado_em::date where data is null;
alter table public.movimentos_estoque alter column data set default current_date;
comment on column public.movimentos_estoque.data is 'Data do movimento (editável pelo usuário — pode registrar um movimento de um dia anterior). Separado de criado_em, que é sempre o instante real do lançamento no sistema.';

-- ---------------------------------------------------------------------
-- 3. RLS já cobre tudo — movimentos_estoque já tinha select/insert
--    desde a Etapa 7.1 (sql/010), nada novo precisa aqui.
-- =====================================================================
-- FIM.
-- =====================================================================
