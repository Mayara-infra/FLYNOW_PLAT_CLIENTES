-- =====================================================================
-- FLYNOW GESTÃO — Etapa 1: Login + Empresa + Usuário + Banco + Segurança
-- =====================================================================
-- Este script cria a base do banco no Supabase (PostgreSQL) para a
-- primeira etapa: multiempresa (multi-tenant), autenticação e isolamento
-- de dados via Row Level Security (RLS) — aplicado às tabelas que já
-- existem hoje na ferramenta de precificação (insumos, fichas técnicas,
-- custos fixos, taxas, notificações), mais companies/users/auditoria.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (supabase.com → seu projeto → SQL Editor → New query → Run).
-- É seguro rodar mais de uma vez (usa "if not exists" onde possível).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. EMPRESAS (tenants)
-- ---------------------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  status text not null default 'ativa' check (status in ('ativa','inativa','teste')),
  plano text not null default 'padrao',
  faturamento_medio_mensal numeric,
  criado_em timestamptz not null default now()
);

comment on table public.companies is 'Cada linha é uma empresa cliente da FLYNOW (tenant). Todo dado das demais tabelas pertence a uma empresa.';

-- ---------------------------------------------------------------------
-- 2. USUÁRIOS (perfil vinculado ao auth.users do Supabase)
-- ---------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  nome text not null,
  email text not null,
  papel text not null default 'company_user' check (papel in ('flynow_admin','company_admin','company_user')),
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);

comment on table public.users is 'Perfil de cada usuário autenticado. papel=company_admin ou company_user na v1; flynow_admin reservado para a futura área administrativa da FLYNOW.';

-- Função auxiliar: empresa do usuário autenticado (evita repetir subquery em cada policy)
create or replace function public.current_company_id()
returns uuid
language sql
security definer
stable
as $$
  select company_id from public.users where id = auth.uid()
$$;

create or replace function public.current_papel()
returns text
language sql
security definer
stable
as $$
  select papel from public.users where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 3. TABELAS DE DADOS (já existentes na ferramenta, agora com company_id)
-- ---------------------------------------------------------------------

create table if not exists public.insumos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  categoria text,
  fornecedor text,
  unidade_compra text not null,
  quantidade_compra numeric not null,
  valor_compra numeric not null,
  data_compra date,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.insumos_historico_precos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  insumo_id uuid not null references public.insumos(id) on delete cascade,
  custo_por_unidade_compra numeric not null,
  variacao_pct numeric,
  quantidade_compra numeric,
  valor_compra numeric,
  unidade_compra text,
  fornecedor text,
  motivo text,
  data timestamptz not null default now()
);

create table if not exists public.fichas_tecnicas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  categoria text default 'Outros',
  unidade_venda text default '1 unidade',
  embalagem numeric default 0,
  frete numeric default 0,
  taxas_extra numeric default 0,
  outros_custos numeric default 0,
  preco_atual numeric,
  margem_desejada_pct numeric default 30,
  volume_vendido_mensal numeric,
  aviso_custo_alterado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.fichas_tecnicas_itens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete cascade,
  insumo_id uuid not null references public.insumos(id) on delete restrict,
  quantidade numeric not null,
  unidade_uso text not null
);

create table if not exists public.custos_fixos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  categoria text not null,
  descricao text,
  valor_mensal numeric not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.taxas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  tipo text,
  percentual numeric not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null,
  mensagem text not null,
  relacionado_insumo_id uuid references public.insumos(id) on delete set null,
  relacionado_ficha_ids uuid[],
  lida boolean not null default false,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. AUDITORIA (quem criou / editou / excluiu o quê)
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  tabela text not null,
  registro_id uuid,
  acao text not null check (acao in ('criar','editar','excluir')),
  dados_antes jsonb,
  dados_depois jsonb,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY — isolamento por empresa (item 43 da especificação)
-- ---------------------------------------------------------------------
-- Regra geral: uma linha só é visível/editável se company_id = a empresa
-- do usuário autenticado. Isso é verificado pelo banco, não pela tela.

alter table public.companies enable row level security;
alter table public.users enable row level security;
alter table public.insumos enable row level security;
alter table public.insumos_historico_precos enable row level security;
alter table public.fichas_tecnicas enable row level security;
alter table public.fichas_tecnicas_itens enable row level security;
alter table public.custos_fixos enable row level security;
alter table public.taxas enable row level security;
alter table public.notificacoes enable row level security;
alter table public.auditoria enable row level security;

-- companies: só enxerga a própria empresa; só company_admin pode editar
drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select
  using (id = public.current_company_id());

drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update
  using (id = public.current_company_id() and public.current_papel() = 'company_admin');

-- users: enxerga colegas da mesma empresa; só edita o próprio registro
drop policy if exists users_select on public.users;
create policy users_select on public.users for select
  using (company_id = public.current_company_id());

drop policy if exists users_update_self on public.users;
create policy users_update_self on public.users for update
  using (id = auth.uid());

-- Política genérica reaplicada tabela a tabela (Postgres não tem "policy para todas as tabelas" em um comando só)
drop policy if exists insumos_all on public.insumos;
create policy insumos_all on public.insumos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists insumos_hist_all on public.insumos_historico_precos;
create policy insumos_hist_all on public.insumos_historico_precos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists fichas_all on public.fichas_tecnicas;
create policy fichas_all on public.fichas_tecnicas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists fichas_itens_all on public.fichas_tecnicas_itens;
create policy fichas_itens_all on public.fichas_tecnicas_itens for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists custos_fixos_all on public.custos_fixos;
create policy custos_fixos_all on public.custos_fixos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists taxas_all on public.taxas;
create policy taxas_all on public.taxas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists notificacoes_all on public.notificacoes;
create policy notificacoes_all on public.notificacoes for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- auditoria: qualquer usuário da empresa pode inserir e ler; ninguém edita/exclui (imutável)
drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria for select
  using (company_id = public.current_company_id());

drop policy if exists auditoria_insert on public.auditoria;
create policy auditoria_insert on public.auditoria for insert
  with check (company_id = public.current_company_id());

-- ---------------------------------------------------------------------
-- 6. GATILHO: manter atualizado_em em dia
-- ---------------------------------------------------------------------
create or replace function public.tg_set_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

drop trigger if exists trg_insumos_atualizado on public.insumos;
create trigger trg_insumos_atualizado before update on public.insumos
  for each row execute function public.tg_set_atualizado_em();

drop trigger if exists trg_fichas_atualizado on public.fichas_tecnicas;
create trigger trg_fichas_atualizado before update on public.fichas_tecnicas
  for each row execute function public.tg_set_atualizado_em();

-- =====================================================================
-- FIM DA ETAPA 1.
-- Próximas etapas (2, 3, ...) vão adicionar: categorias, clientes,
-- produtos, vendas, entradas, saídas, metas, planejamento, reservas —
-- cada uma em seu próprio arquivo de migration, sem alterar o que já
-- foi criado aqui.
-- =====================================================================
