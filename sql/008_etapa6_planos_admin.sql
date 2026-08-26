-- =====================================================================
-- FLYNOW GESTÃO — Etapa 6.1: Admin Flynow + Empresas + Planos
-- =====================================================================
-- Primeira sub-etapa da transformação em SaaS (Etapa 6 do briefing do
-- cliente). Escopo desta migration, e só este:
--   1. Catálogo de planos comerciais (plans) configurável em banco.
--   2. Features liberadas por plano (plan_features) — feature flags.
--   3. companies.plan_id — vínculo (opcional) de cada empresa a um plano.
--   4. is_flynow_admin() — função para as novas políticas de RLS.
--   5. admin_audit_logs — trilha de auditoria específica das ações do
--      painel administrativo da FLYNOW (separada da tabela `auditoria`
--      já existente, que registra ações operacionais de cada empresa).
--
-- NÃO faz parte desta migration (ficam para as próximas sub-etapas,
-- conforme o plano de execução aprovado): assinaturas, pagamento,
-- trial, inadimplência, suspensão, onboarding, índice de saúde,
-- modo consultoria, notificações. Nada disso é criado aqui.
--
-- Esta migration NÃO apaga nem altera dado nenhum das tabelas das
-- Etapas 1-5. `companies.plan_id` é adicionada como coluna NULLABLE
-- justamente para não quebrar nenhuma empresa já cadastrada.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez (usa
-- "if not exists" / "drop policy if exists" onde possível).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PLANOS (catálogo comercial, editável pela FLYNOW via Admin)
-- ---------------------------------------------------------------------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  nome text not null,
  valor_mensal numeric not null,
  descricao text,
  limite_usuarios integer,
  ordem integer not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.plans is 'Catálogo de planos comerciais do FLYNOW GESTÃO (Etapa 6.1). Preço e nome ficam em banco, não hardcoded no front.';
comment on column public.plans.limite_usuarios is 'Informativo nesta etapa. A aplicação ainda NÃO impõe esse limite em nenhuma tela — a fiscalização de limite de usuários fica prevista para uma etapa futura, para não inventar uma regra de bloqueio que ainda não foi implementada de verdade.';

-- ---------------------------------------------------------------------
-- 2. FEATURES POR PLANO (feature flags)
-- ---------------------------------------------------------------------
create table if not exists public.plan_features (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  feature_key text not null,
  enabled boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (plan_id, feature_key)
);

comment on table public.plan_features is 'Liga cada plano às funcionalidades liberadas. IMPORTANTE: nesta Etapa 6.1 esta tabela é só o catálogo/estrutura de dados. A validação de acesso por feature nas rotas do sistema (bloquear tela quando o plano da empresa não inclui a feature) é escopo da Etapa 6.4 — ainda não implementada.';

-- ---------------------------------------------------------------------
-- 3. VÍNCULO EMPRESA → PLANO
-- ---------------------------------------------------------------------
alter table public.companies add column if not exists plan_id uuid references public.plans(id) on delete set null;

comment on column public.companies.plan_id is 'Plano comercial atualmente atribuído à empresa (Etapa 6). Nullable de propósito: empresas em consultoria/implantação, ou cadastradas antes desta etapa, continuam funcionando sem plano definido.';

-- ---------------------------------------------------------------------
-- 4. FUNÇÃO AUXILIAR: usuário autenticado é da equipe FLYNOW?
-- ---------------------------------------------------------------------
create or replace function public.is_flynow_admin()
returns boolean
language sql
security definer
stable
as $$
  select coalesce((select papel from public.users where id = auth.uid()) = 'flynow_admin', false)
$$;

comment on function public.is_flynow_admin() is 'true somente se o usuário autenticado tiver papel=flynow_admin em public.users. Usada nas policies da área administrativa exclusiva da FLYNOW. A checagem client-side em app.js é só reforço visual — quem garante o isolamento de verdade é esta função usada nas policies abaixo.';

-- ---------------------------------------------------------------------
-- 5. AUDITORIA ADMINISTRATIVA (ações do painel Admin Flynow)
-- ---------------------------------------------------------------------
-- Tabela separada da `auditoria` já existente (Etapa 1), que é por
-- empresa (company_id obrigatório, RLS por tenant). Aqui é o inverso:
-- registra ações da EQUIPE FLYNOW, que por natureza cruzam empresas —
-- por isso não tem RLS por company_id, e sim RLS restrita a admins.
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references public.users(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  acao text not null,
  detalhes jsonb,
  criado_em timestamptz not null default now()
);

comment on table public.admin_audit_logs is 'Trilha de auditoria das ações realizadas no painel Admin Flynow (ex.: criar/editar plano, alterar plano de uma empresa). company_id fica nulo quando a ação não é ligada a uma empresa específica (ex.: criar um plano novo).';

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.plans enable row level security;
alter table public.plan_features enable row level security;
alter table public.admin_audit_logs enable row level security;

-- plans: qualquer usuário autenticado pode LER (precisa saber o que o
-- próprio plano da empresa dele inclui); só flynow_admin pode escrever.
drop policy if exists plans_select on public.plans;
create policy plans_select on public.plans for select
  using (auth.uid() is not null);

drop policy if exists plans_admin_write on public.plans;
create policy plans_admin_write on public.plans for all
  using (public.is_flynow_admin())
  with check (public.is_flynow_admin());

-- plan_features: mesmo padrão de plans.
drop policy if exists plan_features_select on public.plan_features;
create policy plan_features_select on public.plan_features for select
  using (auth.uid() is not null);

drop policy if exists plan_features_admin_write on public.plan_features;
create policy plan_features_admin_write on public.plan_features for all
  using (public.is_flynow_admin())
  with check (public.is_flynow_admin());

-- companies: ponto crítico de revisão de segurança desta rodada.
-- A policy `companies_select` da Etapa 1 (só vê a própria empresa)
-- continua intacta e sem alteração. As policies abaixo são NOVAS e
-- ADICIONAM (nunca substituem) uma permissão extra, restrita
-- exclusivamente a quem is_flynow_admin() = true: enxergar e atualizar
-- (só para atribuir plano) QUALQUER empresa. Postgres combina policies
-- permissivas com OR — ou seja, um usuário comum continua só vendo a
-- própria empresa (a nova policy nunca amplia acesso pra quem não é
-- flynow_admin).
drop policy if exists companies_admin_select on public.companies;
create policy companies_admin_select on public.companies for select
  using (public.is_flynow_admin());

drop policy if exists companies_admin_update on public.companies;
create policy companies_admin_update on public.companies for update
  using (public.is_flynow_admin())
  with check (public.is_flynow_admin());

-- users: mesmo raciocínio de companies_admin_select acima. Sem isso, a
-- tela "Admin Flynow → Empresas → detalhe" não conseguiria listar os
-- usuários de uma empresa que não é a do admin (a policy `users_select`
-- da Etapa 1 só libera colegas da MESMA empresa). Só leitura — o Admin
-- Flynow nesta etapa não edita usuário de empresa cliente.
drop policy if exists users_admin_select on public.users;
create policy users_admin_select on public.users for select
  using (public.is_flynow_admin());

-- admin_audit_logs: só a equipe FLYNOW lê e insere. Sem update/delete —
-- log administrativo também é imutável, mesmo princípio da `auditoria`.
drop policy if exists admin_audit_logs_select on public.admin_audit_logs;
create policy admin_audit_logs_select on public.admin_audit_logs for select
  using (public.is_flynow_admin());

drop policy if exists admin_audit_logs_insert on public.admin_audit_logs;
create policy admin_audit_logs_insert on public.admin_audit_logs for insert
  with check (public.is_flynow_admin());

-- ---------------------------------------------------------------------
-- 7. GATILHO: manter atualizado_em em dia (mesmo padrão da Etapa 1)
-- ---------------------------------------------------------------------
drop trigger if exists trg_plans_atualizado on public.plans;
create trigger trg_plans_atualizado before update on public.plans
  for each row execute function public.tg_set_atualizado_em();

-- ---------------------------------------------------------------------
-- 8. SEED — os 3 planos iniciais do briefing (idempotente via chave)
-- ---------------------------------------------------------------------
insert into public.plans (chave, nome, valor_mensal, descricao, limite_usuarios, ordem, ativo)
values
  ('start',  'FLYNOW START',  59.00,  'Plano de entrada: fluxo de caixa, clientes e metas.', null, 1, true),
  ('gestao', 'FLYNOW GESTÃO', 99.00,  'Tudo do START + precificação, fichas técnicas, estoque, contratos e análises.', null, 2, true),
  ('pro',    'FLYNOW PRO',    149.00, 'Tudo do GESTÃO + indicadores avançados, relatórios avançados e suporte prioritário.', null, 3, true)
on conflict (chave) do nothing;

-- Features por plano. Lista de feature_key baseada nos itens descritos
-- no briefing da Etapa 6 (seção 6) para cada plano. Nenhuma tela do
-- sistema valida essas flags ainda (isso é a Etapa 6.4) — aqui é só o
-- cadastro do que cada plano DEVE incluir, pra já existir a fonte da
-- verdade em banco antes de implementar a fiscalização.
insert into public.plan_features (plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.plans p
join (
  values
    ('start',  'dashboard'),
    ('start',  'entradas'),
    ('start',  'saidas'),
    ('start',  'categorias'),
    ('start',  'clientes'),
    ('start',  'vendas'),
    ('start',  'metas'),
    ('start',  'caixinhas'),

    ('gestao', 'dashboard'),
    ('gestao', 'entradas'),
    ('gestao', 'saidas'),
    ('gestao', 'categorias'),
    ('gestao', 'clientes'),
    ('gestao', 'vendas'),
    ('gestao', 'metas'),
    ('gestao', 'caixinhas'),
    ('gestao', 'precificacao'),
    ('gestao', 'fichas_tecnicas'),
    ('gestao', 'insumos'),
    ('gestao', 'estoque'),
    ('gestao', 'servicos'),
    ('gestao', 'contratos'),
    ('gestao', 'analise_gerencial'),
    ('gestao', 'relatorios'),
    ('gestao', 'analise_flynow'),

    ('pro',    'dashboard'),
    ('pro',    'entradas'),
    ('pro',    'saidas'),
    ('pro',    'categorias'),
    ('pro',    'clientes'),
    ('pro',    'vendas'),
    ('pro',    'metas'),
    ('pro',    'caixinhas'),
    ('pro',    'precificacao'),
    ('pro',    'fichas_tecnicas'),
    ('pro',    'insumos'),
    ('pro',    'estoque'),
    ('pro',    'servicos'),
    ('pro',    'contratos'),
    ('pro',    'analise_gerencial'),
    ('pro',    'relatorios'),
    ('pro',    'analise_flynow'),
    ('pro',    'indicadores_avancados'),
    ('pro',    'relatorios_avancados'),
    ('pro',    'suporte_prioritario'),
    ('pro',    'recursos_exclusivos')
) as f(chave_plano, feature_key) on f.chave_plano = p.chave
on conflict (plan_id, feature_key) do nothing;

-- =====================================================================
-- FIM DA ETAPA 6.1 (banco).
-- Próxima sub-etapa (6.2) adiciona: subscriptions, subscription_events,
-- trial e status de assinatura — em novo arquivo de migration, sem
-- alterar o que foi criado aqui.
-- =====================================================================
