-- =====================================================================
-- FLYNOW GESTÃO — Etapa 5: Contratos (com parcelas e vínculo automático
-- com Entradas, no mesmo padrão de Vendas → Entradas)
-- =====================================================================
-- Continuação das Etapas 1 a 4 (sql/001 a 004). Não altera nada do que já
-- existe — só adiciona tabelas novas e 1 coluna nova (opcional) em
-- "entradas". Seguro rodar mais de uma vez (usa "if not exists").
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo onde já rodou o 001, 002, 003 e 004) → New query → Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CONTRATOS
--    "valor" é sempre a SOMA das parcelas — nunca digitado independente
--    (mesmo princípio de vendas.valor_total), gravado pela aplicação toda
--    vez que uma parcela é criada, editada ou removida.
-- ---------------------------------------------------------------------
create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  data date not null,
  cliente_id uuid references public.clientes(id) on delete set null,
  status text not null default 'ativo' check (status in ('ativo','encerrado','cancelado','inadimplente')),
  data_inicio date,
  data_fim date,
  observacoes text,
  valor numeric not null default 0 check (valor >= 0),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. PARCELAS DO CONTRATO
--    Uma parcela "pendente" marcada como "pago" gera automaticamente uma
--    Entrada financeira (feito pela aplicação) — mesmo padrão do "marcar
--    recebido" de uma venda fiado.
-- ---------------------------------------------------------------------
create table if not exists public.contratos_parcelas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  numero int not null,
  valor numeric not null default 0 check (valor >= 0),
  data_prevista date,
  status text not null default 'pendente' check (status in ('pendente','pago')),
  data_recebimento date,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. ENTRADAS — vínculo com o contrato (mesmo padrão de venda_id).
--    Excluir um contrato NUNCA apaga as entradas já geradas por ele —
--    elas só perdem a referência ("on delete set null").
-- ---------------------------------------------------------------------
alter table public.entradas add column if not exists contrato_id uuid references public.contratos(id) on delete set null;

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY — mesmo padrão das etapas anteriores
-- ---------------------------------------------------------------------
alter table public.contratos enable row level security;
alter table public.contratos_parcelas enable row level security;

drop policy if exists contratos_all on public.contratos;
create policy contratos_all on public.contratos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists contratos_parcelas_all on public.contratos_parcelas;
create policy contratos_parcelas_all on public.contratos_parcelas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM DA ETAPA 5 (banco de dados).
-- =====================================================================
