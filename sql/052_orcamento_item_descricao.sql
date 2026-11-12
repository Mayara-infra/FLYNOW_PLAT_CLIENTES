-- =====================================================================
-- FLYNOW GESTÃO — Descrição por item do Orçamento
-- =====================================================================
-- Pedido da Mayara, com print da tela de um orçamento (produtos "ARISCO
-- - MT" e "TRILHO - MT"): "eu quero adicionar um campus para uma
-- descrição do produto quando adicionar eu for fazer uma venda. pois as
-- vezes precisa especifiicar melhor o produto para o cliente enteder".
--
-- Campo opcional de texto livre por ITEM do orçamento (não do produto em
-- si, que já tem seus próprios campos de catálogo) — serve pra anotar um
-- detalhe específico DAQUELE orçamento (cor combinada, medida, modelo,
-- observação qualquer) que o cliente precisa ver no documento. Aparece
-- na tela do orçamento (editável enquanto não aprovado, mesmo princípio
-- de quantidade/preço unitário) e no PDF gerado, logo abaixo do nome do
-- produto.
--
-- Coluna nullable e aditiva — itens já existentes continuam funcionando
-- normalmente, sem descrição nenhuma.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

alter table public.orcamentos_itens add column if not exists descricao text;

comment on column public.orcamentos_itens.descricao is 'Observação/detalhe de texto livre deste item específico do orçamento (ex: cor combinada, medida, modelo) — opcional, mostrado na tela do orçamento e no PDF gerado, logo abaixo do nome do produto. Pedido da Mayara: "as vezes precisa especifiicar melhor o produto para o cliente enteder".';
