-- =====================================================================
-- FLYNOW GESTÃO — Cartões de crédito + Compras no cartão (parceladas)
-- =====================================================================
-- Pedido da usuária: registrar uma compra feita num cartão de crédito
-- (item, fornecedor, valor total, quantas parcelas e o dia de pagamento)
-- e já ver esse valor dividido mês a mês dentro de "Planejado x
-- Realizado" — sem que isso vire uma Saída de verdade sozinho (a
-- usuária escolheu que as parcelas do cartão são só PREVISÃO; a Saída
-- de verdade continua sendo lançada manualmente por ela quando a fatura
-- é paga, evitando duplicar valor ou ficar errado se a fatura real vier
-- diferente do previsto).
--
-- Por isso NÃO existe uma tabela de "parcelas" separada aqui (diferente
-- de contratos/contratos_parcelas): como as parcelas nunca mudam de
-- status (nunca são "marcadas como pagas" por aqui), o calendário de
-- parcelas inteiro é recalculado sempre a partir de valor_total +
-- parcelas + dia_pagamento + data_compra (ver Calc.parcelasCompraCartao
-- em js/calculos.js) — editar qualquer um desses 4 campos já
-- reorganiza o calendário inteiro sozinho, sem precisar sincronizar
-- linha por linha.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CARTÕES (cadastro simples — cada empresa cadastra os cartões que usa)
-- ---------------------------------------------------------------------
create table if not exists public.cartoes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);

comment on table public.cartoes is 'Cadastro simples de cartões de crédito da empresa (ex: "Nubank PJ", "Inter"), usado só para identificar em qual cartão uma compra parcelada foi feita.';

-- ---------------------------------------------------------------------
-- 2. COMPRAS NO CARTÃO (uma compra parcelada feita num cartão cadastrado acima)
-- ---------------------------------------------------------------------
create table if not exists public.compras_cartao (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  cartao_id uuid references public.cartoes(id) on delete set null,
  categoria_id uuid references public.categorias(id) on delete set null,
  item text not null,
  fornecedor text,
  valor_total numeric not null check (valor_total >= 0),
  parcelas smallint not null default 1 check (parcelas >= 1),
  dia_pagamento smallint not null check (dia_pagamento between 1 and 31),
  data_compra date not null,
  criado_em timestamptz not null default now()
);

comment on table public.compras_cartao is 'Uma compra parcelada num cartão de crédito. O valor de cada parcela e em qual mês ela cai são sempre CALCULADOS a partir de valor_total/parcelas/dia_pagamento/data_compra (nunca gravados linha a linha) — ver Calc.parcelasCompraCartao em js/calculos.js. Entram como previsão em Planejado x Realizado (Calc.planejadoXRealizado); nunca geram uma Saída sozinhas.';

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY — mesmo padrão de sempre
-- ---------------------------------------------------------------------
alter table public.cartoes enable row level security;
alter table public.compras_cartao enable row level security;

drop policy if exists cartoes_all on public.cartoes;
create policy cartoes_all on public.cartoes for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists compras_cartao_all on public.compras_cartao;
create policy compras_cartao_all on public.compras_cartao for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM.
-- =====================================================================
