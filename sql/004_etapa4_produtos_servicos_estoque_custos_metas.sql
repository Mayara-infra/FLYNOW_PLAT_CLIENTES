-- =====================================================================
-- FLYNOW GESTÃO — Etapa 4 (parte 1): Produtos ampliados (código, fornecedor,
-- estoque), Serviços, Custos Fixos x Variáveis (grupo em Categorias),
-- Metas de faturamento e Reservas mensais.
-- =====================================================================
-- Continuação das Etapas 1, 2 e 3 (sql/001, 002, 003). Não altera nada do
-- que já existe — só adiciona colunas novas (sempre opcionais/nullable) e
-- tabelas novas. Seguro rodar mais de uma vez (usa "if not exists").
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo onde já rodou o 001, 002 e 003) → New query → Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. FICHAS TÉCNICAS — campos novos de produto/estoque
--    Todos opcionais: uma ficha sem esses dados continua funcionando
--    exatamente como antes (controle de estoque só entra em ação quando
--    o usuário preenche "Estoque atual").
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas add column if not exists codigo text;
alter table public.fichas_tecnicas add column if not exists fornecedor text;
alter table public.fichas_tecnicas add column if not exists estoque_qtd numeric;
alter table public.fichas_tecnicas add column if not exists estoque_repor_em numeric;

-- ---------------------------------------------------------------------
-- 2. SERVIÇOS — cadastro separado dos produtos (sem insumo, sem estoque)
-- ---------------------------------------------------------------------
create table if not exists public.servicos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  valor numeric not null default 0 check (valor >= 0),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. CATEGORIAS — grupo "fixo" / "variável" (só faz sentido p/ tipo=saida;
--    fica nulo até o usuário classificar, nunca é adivinhado pelo sistema)
-- ---------------------------------------------------------------------
alter table public.categorias add column if not exists grupo text check (grupo in ('fixo','variavel'));

-- ---------------------------------------------------------------------
-- 4. VENDAS_ITENS — passa a aceitar produto (ficha) OU serviço no mesmo
--    lançamento de venda.
-- ---------------------------------------------------------------------
alter table public.vendas_itens alter column ficha_id drop not null;
alter table public.vendas_itens add column if not exists servico_id uuid references public.servicos(id) on delete restrict;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'vendas_itens_produto_xor_servico'
  ) then
    alter table public.vendas_itens
      add constraint vendas_itens_produto_xor_servico check (
        (ficha_id is not null and servico_id is null) or (ficha_id is null and servico_id is not null)
      );
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. METAS DE FATURAMENTO (por mês/ano — definida manualmente pelo usuário)
-- ---------------------------------------------------------------------
create table if not exists public.metas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  mes int not null check (mes between 1 and 12),
  ano int not null,
  valor numeric not null default 0 check (valor >= 0),
  criado_em timestamptz not null default now(),
  unique (company_id, mes, ano)
);

-- ---------------------------------------------------------------------
-- 6. RESERVAS (por mês/ano — valor que o usuário decide separar do saldo;
--    nunca calculado ou sugerido automaticamente pelo sistema)
-- ---------------------------------------------------------------------
create table if not exists public.reservas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  mes int not null check (mes between 1 and 12),
  ano int not null,
  valor numeric not null default 0 check (valor >= 0),
  criado_em timestamptz not null default now(),
  unique (company_id, mes, ano)
);

-- ---------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY — mesmo padrão das etapas anteriores
-- ---------------------------------------------------------------------
alter table public.servicos enable row level security;
alter table public.metas enable row level security;
alter table public.reservas enable row level security;

drop policy if exists servicos_all on public.servicos;
create policy servicos_all on public.servicos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists metas_all on public.metas;
create policy metas_all on public.metas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists reservas_all on public.reservas;
create policy reservas_all on public.reservas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM DA ETAPA 4 (parte 1 — banco de dados).
-- A parte 2 (Dashboard com gráficos e filtro mensal) não precisa de
-- nenhuma tabela nova — usa os dados que já existem.
-- =====================================================================
