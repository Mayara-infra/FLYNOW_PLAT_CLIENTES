-- =====================================================================
-- FLYNOW GESTÃO — Etapa 2: Entradas + Saídas + Categorias + Planejado x Realizado
-- =====================================================================
-- Continuação da Etapa 1 (sql/001_...). Não altera nada do que já existe
-- — só adiciona tabelas novas, com o mesmo padrão de isolamento por
-- empresa (company_id + Row Level Security) usado na Etapa 1.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo projeto onde já rodou o 001) → New query → Run.
-- É seguro rodar mais de uma vez (usa "if not exists" onde possível).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CATEGORIAS (de entrada ou de saída — cada empresa cadastra as suas)
-- ---------------------------------------------------------------------
create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('entrada','saida')),
  criado_em timestamptz not null default now()
);

comment on table public.categorias is 'Categorias de entrada/saída definidas por cada empresa (ex: "Vendas balcão", "Aluguel"). A FLYNOW não impõe uma lista fixa — varia por negócio.';

-- ---------------------------------------------------------------------
-- 2. ENTRADAS (dinheiro que entrou na empresa)
-- ---------------------------------------------------------------------
create table if not exists public.entradas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  data date not null,
  valor numeric not null check (valor >= 0),
  categoria_id uuid references public.categorias(id) on delete set null,
  descricao text,
  forma_pagamento text,
  cliente_nome text,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. SAÍDAS (dinheiro que saiu da empresa)
-- ---------------------------------------------------------------------
create table if not exists public.saidas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  data date not null,
  valor numeric not null check (valor >= 0),
  categoria_id uuid references public.categorias(id) on delete set null,
  descricao text,
  forma_pagamento text,
  fornecedor text,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. PLANEJADO (valor estimado por categoria + mês/ano, para comparar
--    com o realizado somado de entradas/saídas daquele mês)
-- ---------------------------------------------------------------------
create table if not exists public.planejado (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  categoria_id uuid not null references public.categorias(id) on delete cascade,
  mes smallint not null check (mes between 1 and 12),
  ano smallint not null check (ano between 2000 and 2100),
  valor_estimado numeric not null default 0 check (valor_estimado >= 0),
  criado_em timestamptz not null default now(),
  unique (company_id, categoria_id, mes, ano)
);

comment on table public.planejado is 'Um valor estimado por categoria/mês. Comparado com a soma real de entradas/saídas daquela categoria no mesmo mês (Planejado x Realizado).';

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY — mesmo padrão da Etapa 1
-- ---------------------------------------------------------------------
alter table public.categorias enable row level security;
alter table public.entradas enable row level security;
alter table public.saidas enable row level security;
alter table public.planejado enable row level security;

drop policy if exists categorias_all on public.categorias;
create policy categorias_all on public.categorias for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists entradas_all on public.entradas;
create policy entradas_all on public.entradas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists saidas_all on public.saidas;
create policy saidas_all on public.saidas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists planejado_all on public.planejado;
create policy planejado_all on public.planejado for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM DA ETAPA 2.
-- Próximas etapas (3, 4, ...) vão adicionar: clientes, produtos, vendas,
-- metas, planejamento financeiro amplo, reservas, agenda — cada uma em
-- seu próprio arquivo de migration, sem alterar o que já foi criado aqui.
-- =====================================================================
