-- =====================================================================
-- FLYNOW GESTÃO — Fase 4, parte 42
-- Custos Fixos ganha um vínculo de verdade com Categorias (categoria_id),
-- pra somar automaticamente no "Planejado" de Planejado x Realizado sem
-- a usuária ter que digitar o mesmo valor duas vezes.
-- =====================================================================
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase → Run.
-- Só adiciona uma coluna nova (nullable) — não muda nenhum dado existente
-- nem quebra custo fixo antigo, que continua funcionando sem o vínculo
-- até ser editado e salvo de novo pela tela (que então liga/cria a
-- categoria automaticamente). Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.custos_fixos
  add column if not exists categoria_id uuid references public.categorias(id) on delete set null;

comment on column public.custos_fixos.categoria_id is 'Fase 4/parte 42 — liga este custo fixo a uma categoria de SAÍDA de verdade (public.categorias), pra somar automaticamente no valor planejado dela em Planejado x Realizado. Null = custo fixo antigo, ainda não editado desde esta entrega (a coluna "categoria", texto livre, continua existindo só para exibição/compatibilidade).';

-- =====================================================================
-- FIM.
-- =====================================================================
