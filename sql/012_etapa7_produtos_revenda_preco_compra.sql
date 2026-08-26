-- =====================================================================
-- FLYNOW GESTÃO — Etapa 7.3 (parte 1): Preço de compra em produtos de
-- revenda + reorganização do menu (Estoque exclusivo)
-- =====================================================================
-- Única mudança de BANCO desta rodada: uma coluna nova em
-- "fichas_tecnicas" para guardar o preço de compra de um produto do
-- tipo "revenda" (comprado pronto, sem receita) — usada para calcular
-- o lucro automático (preço de venda − preço de compra) pedido pela
-- usuária. O "preço de venda" continua sendo o campo que já existia
-- ("preco_atual"), sem duplicar dado nenhum.
--
-- Para produtos do tipo "fabricado", este campo fica sempre nulo — o
-- custo desses produtos já vem da ficha técnica (insumos + custos
-- adicionais), então não existe um "preço de compra" para eles.
--
-- Esta migration NÃO apaga nem altera nenhuma linha existente (coluna
-- nova, sempre opcional/nula por padrão). É seguro rodar mais de uma
-- vez.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute.
-- =====================================================================

alter table public.fichas_tecnicas
  add column if not exists preco_compra numeric;

comment on column public.fichas_tecnicas.preco_compra is
  'Preço de compra do produto (só faz sentido para tipo_produto=revenda). Usado para calcular o lucro automático junto com preco_atual (preço de venda). Sempre nulo para produtos fabricado.';
