-- =====================================================================
-- FLYNOW GESTÃO — Ajuste de UX/Metodologia 2: custo fixo oficial +
-- posicionamento + análise de mercado (Produtos) e Precificação de
-- Serviços (novo módulo, antes inexistente)
-- =====================================================================
-- Contexto: depois do ajuste de UX em Produtos/Insumos/Precificação, a
-- usuária trouxe a metodologia oficial de precificação da FLYNOW (lâminas
-- "O que forma um preço?" / "Precificação de Serviços/Produtos") e pediu
-- para incluir no sistema:
--   1. Custo fixo rateado entrando automaticamente no cálculo do preço
--      sugerido de cada produto (mas editável) — antes era só uma
--      indicação separada, provisória (ver sql/019, ponto 5).
--   2. Um campo de "Posicionamento" (%), opcional, livre (positivo para
--      premium, negativo para econômico), que ajusta o preço já calculado
--      com a margem.
--   3. Uma seção de "Análise de mercado" (preço mínimo e máximo
--      encontrado da concorrência) — só para referência/comparação
--      visual, nunca entra na fórmula.
--   4. Precificação de Serviços — módulo novo. Hoje `servicos` só tem
--      nome e valor, sem custo nem insumo. Passa a ter: insumos usados
--      (mesma estrutura de fichas_tecnicas_itens), tempo estimado de
--      execução + valor da hora (por serviço, não um valor único da
--      empresa), custo de deslocamento (R$ fixo por execução), volume
--      vendido por mês (para ratear custo fixo — pool PRÓPRIO de
--      serviços, separado do pool de produtos, por decisão explícita da
--      usuária), margem desejada e posicionamento (mesmos conceitos de
--      Produtos).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PRODUTOS (fichas_tecnicas) — custo fixo oficial, posicionamento,
--    análise de mercado
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas add column if not exists custo_fixo_rateado numeric;
comment on column public.fichas_tecnicas.custo_fixo_rateado is 'Ajuste de metodologia — custo fixo (R$) rateado por unidade, somado ao custo variável ANTES da margem no preço sugerido. Null = usa o rateio automático (proporcional ao volume vendido mensal, mesma conta de Calc.custoFixoSugeridoPorUnidade); um valor aqui SOBRESCREVE o automático (edição manual da usuária).';

alter table public.fichas_tecnicas add column if not exists posicionamento_pct numeric not null default 0;
comment on column public.fichas_tecnicas.posicionamento_pct is 'Ajuste de metodologia — percentual livre (pode ser negativo) aplicado por cima do preço já calculado com a margem, para refletir posicionamento de mercado (premium = positivo, econômico = negativo). Sem limite mínimo/máximo, por decisão da usuária.';

alter table public.fichas_tecnicas add column if not exists preco_mercado_min numeric;
alter table public.fichas_tecnicas add column if not exists preco_mercado_max numeric;
comment on column public.fichas_tecnicas.preco_mercado_min is 'Ajuste de metodologia — menor preço encontrado na análise de concorrência. Só para referência/comparação visual com o preço sugerido; nunca entra na fórmula de cálculo.';
comment on column public.fichas_tecnicas.preco_mercado_max is 'Ajuste de metodologia — maior preço encontrado na análise de concorrência. Mesmo uso de preco_mercado_min.';

-- ---------------------------------------------------------------------
-- 2. SERVIÇOS — precificação completa (módulo novo)
-- ---------------------------------------------------------------------
alter table public.servicos add column if not exists tempo_estimado_horas numeric;
alter table public.servicos add column if not exists valor_hora numeric;
comment on column public.servicos.tempo_estimado_horas is 'Precificação de Serviços — horas estimadas de execução deste serviço. Junto com valor_hora, forma o custo de mão de obra (tempo × valor da hora). Opcional.';
comment on column public.servicos.valor_hora is 'Precificação de Serviços — valor da hora de trabalho DESTE serviço (por decisão da usuária, não é um valor único da empresa — serviços diferentes podem ter profissionais/complexidades com custos de hora diferentes). Opcional.';

alter table public.servicos add column if not exists custo_deslocamento numeric not null default 0;
comment on column public.servicos.custo_deslocamento is 'Precificação de Serviços — valor fixo em R$ de deslocamento por execução (por decisão da usuária, não por km rodado). Opcional, default 0.';

alter table public.servicos add column if not exists volume_vendido_mensal numeric;
comment on column public.servicos.volume_vendido_mensal is 'Precificação de Serviços — mesmo conceito de fichas_tecnicas.volume_vendido_mensal, usado para ratear custo fixo entre serviços. Pool PRÓPRIO de serviços, nunca somado ao pool de produtos (decisão explícita da usuária).';

alter table public.servicos add column if not exists custo_fixo_rateado numeric;
alter table public.servicos add column if not exists margem_desejada_pct numeric not null default 30;
alter table public.servicos add column if not exists posicionamento_pct numeric not null default 0;
alter table public.servicos add column if not exists preco_mercado_min numeric;
alter table public.servicos add column if not exists preco_mercado_max numeric;
comment on column public.servicos.custo_fixo_rateado is 'Mesmo conceito de fichas_tecnicas.custo_fixo_rateado (null = rateio automático, calculado só entre serviços; valor aqui sobrescreve).';
comment on column public.servicos.margem_desejada_pct is 'Mesmo conceito de fichas_tecnicas.margem_desejada_pct — percentual de margem sobre o custo total do serviço.';
comment on column public.servicos.posicionamento_pct is 'Mesmo conceito de fichas_tecnicas.posicionamento_pct.';

-- servicos.valor já existia (Etapa 4) e continua sendo o preço de venda
-- usado nas Vendas — passa também a funcionar como "preço de venda atual"
-- para a comparação com o preço sugerido, mesmo papel de
-- fichas_tecnicas.preco_atual. Nenhuma coluna nova necessária para isso.

create table if not exists public.servicos_itens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  servico_id uuid not null references public.servicos(id) on delete cascade,
  insumo_id uuid not null references public.insumos(id) on delete restrict,
  quantidade numeric not null,
  unidade_uso text not null
);
comment on table public.servicos_itens is 'Insumos usados num serviço — mesma estrutura de fichas_tecnicas_itens. Ex: produtos/material de consumo usados na execução de um serviço.';

alter table public.servicos_itens enable row level security;
drop policy if exists servicos_itens_all on public.servicos_itens;
create policy servicos_itens_all on public.servicos_itens for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());
