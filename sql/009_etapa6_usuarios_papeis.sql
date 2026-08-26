-- =====================================================================
-- FLYNOW GESTÃO — Etapa 6.2: Usuários por empresa (Gerente + Atendente
-- de caixa) + criação de empresa/usuário direto da plataforma
-- =====================================================================
-- Pedido do usuário: (1) a FLYNOW poder criar uma empresa nova + o
-- primeiro login dela direto do Admin Flynow; (2) dentro de cada
-- empresa, o Gerente poder criar logins de Atendente de caixa, com
-- permissão restrita (só Entradas, Saídas e cadastro de Produtos);
-- (3) rastrear quem lançou cada Entrada/Saída/Produto.
--
-- NÃO renomeia os valores já existentes na coluna users.papel
-- ('company_admin'/'company_user') — trocar esses valores mexeria em
-- login que já existe em produção (ex: a própria Mayara/Donana), sem
-- necessidade real. 'company_admin' passa a ser chamado de "Gerente"
-- e 'company_user' de "Atendente de caixa" só na INTERFACE (js/auth.js,
-- js/app.js) — o valor gravado no banco continua o mesmo de sempre.
--
-- Esta migration NÃO apaga nem altera nenhuma linha das Etapas 1-6.1.
-- Todas as colunas novas são NULLABLE/aditivas.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RASTREIO "QUEM LANÇOU O QUÊ"
-- ---------------------------------------------------------------------
-- Coluna nullable (lançamentos antigos, de antes desta etapa, ficam
-- sem essa informação — nunca inventamos um autor que não existe).
-- Preenchida automaticamente pelo gatilho abaixo, nunca precisa ser
-- enviada pela tela — evita esquecer de mandar o campo em algum ponto
-- do código e o dado ficar inconsistente.
alter table public.entradas add column if not exists criado_por uuid references public.users(id) on delete set null;
alter table public.saidas add column if not exists criado_por uuid references public.users(id) on delete set null;
alter table public.fichas_tecnicas add column if not exists criado_por uuid references public.users(id) on delete set null;

comment on column public.entradas.criado_por is 'Usuário que registrou este lançamento (preenchido automaticamente pelo gatilho tg_set_criado_por). Nulo em lançamentos anteriores à Etapa 6.2.';
comment on column public.saidas.criado_por is 'Usuário que registrou este lançamento (preenchido automaticamente pelo gatilho tg_set_criado_por). Nulo em lançamentos anteriores à Etapa 6.2.';
comment on column public.fichas_tecnicas.criado_por is 'Usuário que cadastrou este produto (preenchido automaticamente pelo gatilho tg_set_criado_por). Nulo em produtos cadastrados antes da Etapa 6.2.';

create or replace function public.tg_set_criado_por()
returns trigger language plpgsql as $$
begin
  if new.criado_por is null then
    new.criado_por = auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_entradas_criado_por on public.entradas;
create trigger trg_entradas_criado_por before insert on public.entradas
  for each row execute function public.tg_set_criado_por();

drop trigger if exists trg_saidas_criado_por on public.saidas;
create trigger trg_saidas_criado_por before insert on public.saidas
  for each row execute function public.tg_set_criado_por();

drop trigger if exists trg_fichas_criado_por on public.fichas_tecnicas;
create trigger trg_fichas_criado_por before insert on public.fichas_tecnicas
  for each row execute function public.tg_set_criado_por();

-- ---------------------------------------------------------------------
-- 2. RESTRIÇÃO DE ACESSO DO ATENDENTE DE CAIXA (company_user)
-- ---------------------------------------------------------------------
-- Até aqui, company_admin e company_user tinham exatamente o mesmo
-- acesso dentro da empresa (só o rótulo na tela mudava). A partir de
-- agora, telas ligadas a Financeiro/Precificação/Configurações ficam
-- bloqueadas para company_user (Atendente de caixa) — bloqueadas de
-- verdade, no banco, não só escondidas na tela.
--
-- Escopo liberado para o Atendente de caixa (igual ao Gerente):
-- Entradas, Saídas, Categorias, Clientes, Produtos (fichas_tecnicas +
-- itens) e a Base de Insumos (necessária para montar um produto novo
-- — sem isso, "cadastro de produtos" ficaria incompleto). Serviços
-- fica como LEITURA apenas (o Atendente pode vender um serviço já
-- cadastrado, mas só o Gerente cria/edita o catálogo de serviços).
--
-- Bloqueado para o Atendente: Custos Fixos, Taxas, Planejado x
-- Realizado, Metas, Reservas, Contratos (+ parcelas), 4 Caixinhas —
-- tudo que alimenta Dashboard/Financeiro/Precificação, que a Donana
-- pediu para ficar restrito ao Gerente.

-- 2.1 Tabelas que passam a exigir papel <> 'company_user' (bloqueadas
-- por completo para o Atendente — leitura e escrita).
drop policy if exists custos_fixos_all on public.custos_fixos;
create policy custos_fixos_all on public.custos_fixos for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

drop policy if exists taxas_all on public.taxas;
create policy taxas_all on public.taxas for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

drop policy if exists planejado_all on public.planejado;
create policy planejado_all on public.planejado for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.metas enable row level security;
drop policy if exists metas_all on public.metas;
create policy metas_all on public.metas for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.reservas enable row level security;
drop policy if exists reservas_all on public.reservas;
create policy reservas_all on public.reservas for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.contratos enable row level security;
drop policy if exists contratos_all on public.contratos;
create policy contratos_all on public.contratos for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.contratos_parcelas enable row level security;
drop policy if exists contratos_parcelas_all on public.contratos_parcelas;
create policy contratos_parcelas_all on public.contratos_parcelas for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.caixinhas enable row level security;
drop policy if exists caixinhas_all on public.caixinhas;
create policy caixinhas_all on public.caixinhas for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

alter table public.caixinhas_lancamentos enable row level security;
drop policy if exists caixinhas_lancamentos_all on public.caixinhas_lancamentos;
create policy caixinhas_lancamentos_all on public.caixinhas_lancamentos for all
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

-- 2.2 Serviços: leitura liberada para todos os papéis da empresa
-- (precisa aparecer no formulário de venda dentro de Entradas);
-- escrita (criar/editar/excluir serviço do catálogo) só para
-- company_admin (Gerente).
alter table public.servicos enable row level security;
-- IMPORTANTE: precisa derrubar a policy antiga "servicos_all" (Etapa 4),
-- senão o Postgres combina as policies com OR e o Atendente continuaria
-- com escrita liberada por causa dela, mesmo com as 4 novas abaixo.
drop policy if exists servicos_all on public.servicos;
drop policy if exists servicos_select on public.servicos;
create policy servicos_select on public.servicos for select
  using (company_id = public.current_company_id());

drop policy if exists servicos_insert on public.servicos;
create policy servicos_insert on public.servicos for insert
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

drop policy if exists servicos_update on public.servicos;
create policy servicos_update on public.servicos for update
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user')
  with check (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

drop policy if exists servicos_delete on public.servicos;
create policy servicos_delete on public.servicos for delete
  using (company_id = public.current_company_id() and public.current_papel() <> 'company_user');

-- Observação: entradas, saidas, categorias, clientes, fichas_tecnicas,
-- fichas_tecnicas_itens, insumos e insumos_historico_precos NÃO mudam
-- de política nesta migration — continuam com o acesso amplo de sempre
-- (company_id = current_company_id(), qualquer papel da empresa), pois
-- é exatamente o escopo que o Atendente de caixa deve conseguir usar.

-- ---------------------------------------------------------------------
-- 3. CRIAÇÃO DE EMPRESA PELO ADMIN FLYNOW
-- ---------------------------------------------------------------------
-- Até aqui não existia NENHUMA policy de INSERT em companies — mesmo
-- o Admin Flynow não conseguia cadastrar uma empresa nova pelo app.
-- Esta policy libera o insert só para quem é flynow_admin.
drop policy if exists companies_admin_insert on public.companies;
create policy companies_admin_insert on public.companies for insert
  with check (public.is_flynow_admin());

-- ---------------------------------------------------------------------
-- 4. CRIAÇÃO DE USUÁRIO (defesa em profundidade)
-- ---------------------------------------------------------------------
-- A criação de login de verdade (auth.users) só acontece pela função seg-
-- ura de servidor (api/criar-usuario.js), que usa a service role e por
-- isso já ignora RLS — quem garante a permissão nesse caminho é a checa-
-- gem feita dentro da própria função, antes de criar o login.
--
-- Mesmo assim, adicionamos aqui uma policy de INSERT em public.users
-- como camada extra de proteção (mesmo princípio já usado em todo o
-- projeto: nunca confiar só na tela) — caso algum código futuro tente
-- inserir direto pelo cliente, o banco também barra fora dessas regras:
--   - flynow_admin pode inserir usuário em qualquer empresa, com
--     qualquer papel.
--   - company_admin (Gerente) só pode inserir usuário na PRÓPRIA
--     empresa, e só com papel 'company_user' (Atendente de caixa) —
--     nunca cria outro Gerente nem se autopromove a flynow_admin.
drop policy if exists users_insert on public.users;
create policy users_insert on public.users for insert
  with check (
    public.is_flynow_admin()
    or (
      public.current_papel() = 'company_admin'
      and company_id = public.current_company_id()
      and papel = 'company_user'
    )
  );

-- =====================================================================
-- FIM DA ETAPA 6.2 (banco).
-- Próxima sub-etapa do roadmap SaaS (6.3+) segue conforme o plano já
-- combinado com o usuário (Assinaturas, gateway de pagamento etc.) —
-- nada disso é criado aqui.
-- =====================================================================
