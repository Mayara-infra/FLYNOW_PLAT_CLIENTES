-- =====================================================================
-- FLYNOW GESTÃO — Etapa 5 (ajuste): segmento do negócio
-- ---------------------------------------------------------------------
-- Adiciona a coluna "segmento_negocio" na tabela companies, usada em
-- Configurações para a empresa indicar seu segmento (lista fixa de
-- opções). Usado pela "Análise FLYNOW" do Dashboard para acrescentar
-- dicas gerais do segmento — nunca para alterar os cálculos financeiros,
-- que continuam vindo só de Entradas/Saídas/Vendas/Contratos reais.
-- =====================================================================

alter table public.companies
  add column if not exists segmento_negocio text;
