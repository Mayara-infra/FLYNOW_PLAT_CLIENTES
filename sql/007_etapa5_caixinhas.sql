-- =====================================================================
-- FLYNOW GESTÃO — Etapa 5 (Ajuste 6): 4 Caixinhas
-- ---------------------------------------------------------------------
-- Continuação das Etapas 1 a 5 (sql/001 a 006). Não altera nada do que já
-- existe — só adiciona 2 tabelas novas. Seguro rodar mais de uma vez
-- (usa "if not exists").
--
-- IMPORTANTE (metodologia FLYNOW): a estrutura oficial das 4 caixinhas
-- (nomes, percentuais, regras de uso) ainda não foi formalmente definida
-- pela FLYNOW (ver Documento 03 e Metodologia de Crescimento). Por isso:
--   - O percentual de cada caixinha começa NULO (sem valor padrão) e só é
--     preenchido quando o próprio usuário digita e salva.
--   - A aplicação bloqueia salvar os percentuais se os 4 não somarem
--     exatamente 100%.
--   - O "valor da semana" a dividir nunca é digitado — é sempre calculado
--     pela aplicação como a soma real das Entradas da semana selecionada.
--   - Os lançamentos de caixinha (esta tabela "caixinhas_lancamentos") são
--     um controle interno de ALOCAÇÃO do dinheiro que já entrou — eles
--     NUNCA criam nem duplicam registros nas tabelas reais de
--     entradas/saídas.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo onde já rodou os anteriores) → New query → Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CAIXINHAS (percentual configurado por empresa, para cada uma das 4
--    caixinhas fixas). "percentual" pode ficar nulo — nunca tem valor
--    padrão inventado pelo sistema.
-- ---------------------------------------------------------------------
create table if not exists public.caixinhas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null check (tipo in ('operacional','investimento','reserva_emergencia','pro_labore')),
  percentual numeric check (percentual is null or (percentual >= 0 and percentual <= 100)),
  atualizado_em timestamptz not null default now(),
  unique (company_id, tipo)
);

-- ---------------------------------------------------------------------
-- 2. LANÇAMENTOS DE CAIXINHA (entradas e saídas acumuladas de cada uma).
--    "semana_origem" (ex: "2026-W34") identifica lançamentos criados por
--    uma divisão automática de semana — usado só para avisar o usuário
--    caso ele tente dividir a mesma semana duas vezes.
-- ---------------------------------------------------------------------
create table if not exists public.caixinhas_lancamentos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  caixinha_tipo text not null check (caixinha_tipo in ('operacional','investimento','reserva_emergencia','pro_labore')),
  tipo text not null check (tipo in ('entrada','saida')),
  valor numeric not null check (valor > 0),
  data date not null,
  descricao text,
  semana_origem text,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY — mesmo padrão das etapas anteriores
-- ---------------------------------------------------------------------
alter table public.caixinhas enable row level security;
alter table public.caixinhas_lancamentos enable row level security;

drop policy if exists caixinhas_all on public.caixinhas;
create policy caixinhas_all on public.caixinhas for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists caixinhas_lancamentos_all on public.caixinhas_lancamentos;
create policy caixinhas_lancamentos_all on public.caixinhas_lancamentos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM DO AJUSTE 6 (banco de dados).
-- =====================================================================
