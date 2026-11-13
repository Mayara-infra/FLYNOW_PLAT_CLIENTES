-- =====================================================================
-- FLYNOW GESTÃO — Descrição por item da VENDA (generaliza o que o
-- Orçamento já tinha — ver sql/052)
-- =====================================================================
-- Pedido da Mayara: "quero que todas essas mudanças que eu fiz, apareça
-- no perfil do colaborador e não só do gerente" — investigando o caso
-- concreto que ela deu ("não aparece a caixa de descrição do
-- produto"), o problema real não era permissão nenhuma (RLS e front-end
-- já liberam Entradas/Vendas/Orçamentos pra qualquer papel da empresa):
-- era que o campo de Descrição por item (README 106) só existia na tela
-- de ORÇAMENTOS ("Adicionar produto") — nunca em "Nova entrada" nem em
-- "Nova venda" (as telas que o Colaborador usa no dia a dia) — e, pior,
-- ao APROVAR um orçamento a descrição digitada nem era levada pra venda
-- gerada (bug real, achado nesta investigação).
--
-- Esta migration generaliza a Descrição pra qualquer item de QUALQUER
-- venda, não só de orçamento: coluna nova, opcional e aditiva, em
-- vendas_itens (equivalente à orcamentos_itens.descricao).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

alter table public.vendas_itens add column if not exists descricao text;

comment on column public.vendas_itens.descricao is 'Observação/detalhe de texto livre deste item específico da venda (ex: cor combinada, medida, modelo) — opcional. Preenchível em "Nova entrada", "Nova venda", ao adicionar item numa venda já registrada, ou herdado do item do orçamento quando aprovado. Mostrado no modal "Ver venda" e no PDF da venda, logo abaixo do nome do produto. Equivalente a orcamentos_itens.descricao (sql/052).';
