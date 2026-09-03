-- =====================================================================
-- FLYNOW GESTÃO — Ajuste 19 (pontos 2, 3 e 5 da lista de melhorias
-- trazida pela usuária depois de usar o sistema com uma cliente real)
-- =====================================================================
-- 1. CATEGORIA "TRANSFERÊNCIA ENTRE CONTAS" — pedido: "adicionar uma
--    categoria na entrada e saida 'Transferencia entre contas' e o
--    sistema entender que essa categoria é só registro e não der baixa
--    no faturamento (nem entrada e saida)." Confirmado com a usuária:
--    a categoria existe nos dois tipos (entrada e saída) e fica fora de
--    TODOS os cálculos de totais do sistema (Dashboard, Análise FLYNOW,
--    Planejado x Realizado, relatório em PDF, telas de Entradas/Saídas).
--    A marca "transferencia" identifica a categoria especial — só as
--    duas categorias que o próprio sistema cria automaticamente (ver
--    js/store.js, Store._garantirCategoriasEspeciais) usam esse sinal;
--    não vira uma opção de marcar categorias comuns.
--
-- 2. VENCIMENTO DE PRODUTOS E INSUMOS — pedido: "Adicionar um campo de
--    vencimento dos produtos e insumos, e alerta quando tiver com 15
--    dias próximo do vencimento." Confirmado com a usuária: versão
--    simples, sem controle de lote — um campo de vencimento por
--    produto/insumo (mesmo padrão já usado em Custos Fixos,
--    sql/016, coluna "data_vencimento"), atualizável tanto na edição
--    do cadastro quanto ao registrar uma entrada de estoque
--    (Movimentações).
--
-- 3. RATEIO DE CUSTOS FIXOS NAS FICHAS TÉCNICAS — pedido: "quero que os
--    custos fixos cadastrados seja usado automaticamente dentro das
--    fichas técnicas, que o valor já venha como indicação pra ser usado
--    por produto." Metodologia confirmada com a usuária: rateio
--    proporcional ao volume vendido mensal de cada produto (campo já
--    existente "volume_vendido_mensal"). Não precisa de coluna nova —
--    é um cálculo (ver js/calculos.js, Calc.custoFixoSugeridoPorUnidade),
--    exibido como indicação provisória na tela de Precificação.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.categorias add column if not exists transferencia boolean not null default false;
comment on column public.categorias.transferencia is 'Ajuste 19, ponto 2 — true só nas duas categorias de sistema "Transferência entre contas" (uma de entrada, uma de saída), criadas automaticamente pelo próprio app. Lançamentos com uma categoria marcada assim não entram em nenhum total financeiro (é só registro).';

alter table public.fichas_tecnicas add column if not exists data_vencimento date;
comment on column public.fichas_tecnicas.data_vencimento is 'Ajuste 19, ponto 3 — data de validade do produto em estoque (versão simples, sem controle de lote/remessa: reflete a validade informada mais recentemente). Gera alerta quando faltar 15 dias ou menos.';

alter table public.insumos add column if not exists data_vencimento date;
comment on column public.insumos.data_vencimento is 'Ajuste 19, ponto 3 — mesmo campo de vencimento de fichas_tecnicas.data_vencimento, para insumos.';
