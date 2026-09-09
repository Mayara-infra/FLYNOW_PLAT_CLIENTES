-- =====================================================================
-- FLYNOW GESTÃO — Ajuste 3: "Valor em caixa" (antigo "Saldo inicial") +
-- "Montar combos" (Produtos)
-- =====================================================================
-- Contexto (pedido direto da usuária):
--   1. O "Saldo inicial" do Dashboard, na prática, é o valor que a empresa
--      já tinha em caixa na data em que começou a usar o sistema — precisa
--      ser informado manualmente uma vez (na tela de Configurações), com a
--      data de referência, e a partir dali o sistema contabiliza em cima
--      desse valor (some às entradas/saídas anteriores ao período filtrado,
--      só quando a data do valor em caixa for igual ou anterior ao início
--      do período).
--   2. "Montar combos" (Produtos) — pedido pontual da cliente Surreal
--      Doces, que monta pacotes de coffee break: selecionar produtos já
--      cadastrados, quantidade de cada um, um campo "para quantas
--      pessoas", ver o custo/lucro do combo (calculado ao vivo a partir do
--      preço/custo ATUAL de cada produto — nunca congelado) e emitir um
--      PDF de proposta comercial (sem custo/lucro, só dados de venda) para
--      enviar ao cliente. Combos ficam salvos como cadastro (reutilizáveis),
--      não são um cálculo avulso.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. VALOR EM CAIXA — valor manual informado uma única vez, na data em
--    que a empresa começou a usar o sistema
-- ---------------------------------------------------------------------
alter table public.companies add column if not exists saldo_inicial_caixa numeric;
alter table public.companies add column if not exists saldo_inicial_data date;
comment on column public.companies.saldo_inicial_caixa is 'Ajuste "Valor em caixa" — valor em dinheiro que a empresa já tinha em caixa na data saldo_inicial_data (quando começou a usar o sistema). Informado manualmente pela usuária em Configurações; entra na conta do "Valor em caixa" do Dashboard somado a entradas/saídas anteriores ao período filtrado.';
comment on column public.companies.saldo_inicial_data is 'Ajuste "Valor em caixa" — data de referência do valor em saldo_inicial_caixa.';

-- ---------------------------------------------------------------------
-- 2. MONTAR COMBOS (Produtos) — módulo novo
-- ---------------------------------------------------------------------
create table if not exists public.combos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  pessoas numeric,
  preco_venda numeric,
  observacoes text,
  criado_por uuid references public.users(id) on delete set null,
  criado_em timestamptz not null default now()
);
comment on table public.combos is 'Ajuste "Montar combos" — pacotes de produtos já cadastrados (ex: coffee break), vendidos por um preço próprio. Custo e lucro são sempre recalculados AO VIVO a partir do preço/custo atual de cada produto do combo (nunca congelado) — nenhuma dessas colunas fica salva aqui.';
comment on column public.combos.pessoas is 'Para quantas pessoas o combo foi pensado — informativo, usado para mostrar custo/preço por pessoa. NÃO multiplica automaticamente a quantidade de cada item (a quantidade de cada produto no combo é digitada item a item).';
comment on column public.combos.preco_venda is 'Preço de venda do combo inteiro (não por pessoa) — informado manualmente pela usuária, com o custo total calculado ao vivo como referência.';

alter table public.combos enable row level security;
drop policy if exists combos_all on public.combos;
create policy combos_all on public.combos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

create table if not exists public.combos_itens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  combo_id uuid not null references public.combos(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete restrict,
  quantidade numeric not null
);
comment on table public.combos_itens is 'Produtos (fichas_tecnicas) incluídos em um combo, com a quantidade de cada um — quantidade digitada item a item, não calculada a partir de "pessoas".';

alter table public.combos_itens enable row level security;
drop policy if exists combos_itens_all on public.combos_itens;
create policy combos_itens_all on public.combos_itens for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());
