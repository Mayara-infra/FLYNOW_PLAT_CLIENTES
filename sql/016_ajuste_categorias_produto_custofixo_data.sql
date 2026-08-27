-- =====================================================================
-- FLYNOW GESTÃO — Ajuste pós-7.3, parte 2 (lista de 6 ajustes)
-- =====================================================================
-- 1. CATEGORIAS DE PRODUTO — cadastro próprio, separado das categorias
--    financeiras (entrada/saída). Pedido: "a categoria do produto na
--    hora do cadastro seja uma lista suspensa de acordo com os
--    cadastros (que precisa adicionar também)". Mesma lógica de
--    isolamento por empresa (company_id + RLS) já usada em "categorias".
--
-- 2. CUSTOS FIXOS — campo de data de vencimento (lembrete de pagamento).
--    Pedido: "adicione um campo de data ao cadastrar um custo fixo para
--    ter um lembrete quando estiver perto do pagamento".
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

create table if not exists public.categorias_produto (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
comment on table public.categorias_produto is 'Categorias de produto cadastradas pela própria empresa (ex: "Espetinhos", "Bebidas") — usadas como lista suspensa ao cadastrar uma ficha técnica. Separado das categorias financeiras (entrada/saída) da tabela "categorias".';

alter table public.categorias_produto enable row level security;

drop policy if exists categorias_produto_all on public.categorias_produto;
create policy categorias_produto_all on public.categorias_produto for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

alter table public.custos_fixos add column if not exists data_vencimento date;
comment on column public.custos_fixos.data_vencimento is 'Ajuste pós-7.3 — dia do mês (ou próxima data) em que este custo fixo normalmente vence, usado para gerar um lembrete quando o pagamento estiver perto.';
