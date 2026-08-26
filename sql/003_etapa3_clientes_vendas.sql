-- =====================================================================
-- FLYNOW GESTÃO — Etapa 3: Clientes + Vendas
-- =====================================================================
-- Continuação das Etapas 1 e 2 (sql/001_..., sql/002_...). Não altera
-- nada do que já existe — só adiciona tabelas novas e uma coluna nova
-- em "entradas" (para ligar uma entrada gerada automaticamente à venda
-- que a originou).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo onde já rodou o 001 e o 002) → New query → Run.
-- É seguro rodar mais de uma vez (usa "if not exists" onde possível).
--
-- Decisão de arquitetura: não existe uma tabela "produtos" separada —
-- o catálogo de produtos vendáveis é a própria tabela "fichas_tecnicas"
-- que já existe desde a Etapa 1 (ela já tem nome e preço). Uma venda
-- referencia diretamente uma ficha técnica.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CLIENTES
-- ---------------------------------------------------------------------
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  telefone text,
  observacoes text,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. VENDAS
-- ---------------------------------------------------------------------
create table if not exists public.vendas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  data date not null,
  cliente_id uuid references public.clientes(id) on delete set null,
  forma_pagamento text,
  status text not null default 'pago' check (status in ('pago','fiado')),
  valor_total numeric not null default 0 check (valor_total >= 0),
  criado_em timestamptz not null default now()
);

comment on table public.vendas is 'status=fiado significa "a receber" (Documento 03: vendas no fiado / valores a receber). Quando o pagamento é confirmado, o app move para pago e gera a entrada financeira correspondente.';

-- ---------------------------------------------------------------------
-- 3. ITENS DA VENDA (produtos vendidos — referencia fichas_tecnicas)
-- ---------------------------------------------------------------------
create table if not exists public.vendas_itens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  venda_id uuid not null references public.vendas(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete restrict,
  quantidade numeric not null check (quantidade > 0),
  preco_unitario numeric not null check (preco_unitario >= 0)
);

comment on table public.vendas_itens is 'preco_unitario é o preço praticado NA VENDA, guardado separado do preço atual da ficha técnica — se o preço mudar depois, o histórico da venda não muda.';

-- ---------------------------------------------------------------------
-- 4. LIGAÇÃO ENTRE VENDA E ENTRADA GERADA AUTOMATICAMENTE
-- ---------------------------------------------------------------------
alter table public.entradas add column if not exists venda_id uuid references public.vendas(id) on delete set null;

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY — mesmo padrão das etapas anteriores
-- ---------------------------------------------------------------------
alter table public.clientes enable row level security;
alter table public.vendas enable row level security;
alter table public.vendas_itens enable row level security;

drop policy if exists clientes_all on public.clientes;
create policy clientes_all on public.clientes for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists vendas_all on public.vendas;
create policy vendas_all on public.vendas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists vendas_itens_all on public.vendas_itens;
create policy vendas_itens_all on public.vendas_itens for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM DA ETAPA 3.
-- Próximas etapas vão adicionar: metas, planejamento amplo, reservas,
-- agenda financeira — cada uma em seu próprio arquivo de migration.
-- =====================================================================
