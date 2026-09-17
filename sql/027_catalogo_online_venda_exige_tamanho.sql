-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes) — Etapa B: Vendas
-- passa a exigir o tamanho vendido, para produtos com variação
-- =====================================================================
-- Continuação do sql/025 (Etapa A — cadastro de tamanhos/fotos). Agora
-- que um produto pode ter estoque por tamanho (33 a 44), registrar uma
-- venda desse produto precisa dizer qual tamanho foi vendido — senão não
-- dá pra saber de qual tamanho descontar o estoque.
--
-- Este arquivo só adiciona uma coluna opcional "tamanho" em duas tabelas
-- já existentes, pra guardar essa informação:
--   - vendas_itens: qual tamanho foi vendido em cada item de uma venda
--     (fica nulo pra produtos sem variação de tamanho, e sempre nulo
--     pra serviços).
--   - movimentos_estoque: qual tamanho foi afetado por uma baixa/entrada
--     de estoque (fica nulo pra produtos sem variação de tamanho).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.vendas_itens add column if not exists tamanho smallint check (tamanho is null or tamanho between 33 and 44);
comment on column public.vendas_itens.tamanho is 'Tamanho vendido (33 a 44), só para produtos com fichas_tecnicas.tem_variacao=true — ver sql/025. Nulo para produtos sem variação e para serviços.';

alter table public.movimentos_estoque add column if not exists tamanho smallint check (tamanho is null or tamanho between 33 and 44);
comment on column public.movimentos_estoque.tamanho is 'Tamanho (33 a 44) afetado por esta movimentação, só para produtos com fichas_tecnicas.tem_variacao=true — ver sql/025. Nulo para produtos sem variação de tamanho e para insumos.';

-- =====================================================================
-- FIM.
-- =====================================================================
