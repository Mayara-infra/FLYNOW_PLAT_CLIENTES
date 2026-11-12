-- =====================================================================
-- FLYNOW GESTÃO — Pagamento dividido em mais de uma forma
-- =====================================================================
-- Pedido da Mayara, com print da tela "Nova entrada" (abrirFormLancamento,
-- em render-vendas.js): "Nas entradas, as vezes o cliente paga em duas ou
-- mais formas de pagamento, adiciona um campos para caso isso ocorra."
--
-- Confirmado com ela (duas perguntas):
--  1) O VALOR é dividido entre as formas (ex: R$50 em Dinheiro + R$30 no
--     Cartão de crédito) — não é só marcar várias formas sem valor.
--  2) Vale nas três telas que criam uma venda/entrada: "Nova entrada",
--     "Nova venda" e "Aprovar orçamento".
--
-- Cada forma + valor digitado vai numa coluna nova, jsonb, nullable e
-- aditiva: [{"forma":"Dinheiro","valor":50}, {"forma":"Cartão de
-- crédito","valor":30}] — formato igual nas duas tabelas (entradas e
-- vendas), já que uma Venda PAGA gera automaticamente a Entrada
-- correspondente com a mesma divisão (ver Store.addVenda/addEntrada).
--
-- A coluna de sempre (forma_pagamento, texto único) CONTINUA existindo e
-- sendo preenchida também — quando a pessoa divide o pagamento, ela passa
-- a guardar um resumo (ex: "Dinheiro + Cartão de crédito") em vez de uma
-- única forma. Assim nenhuma tela que já lê forma_pagamento (lista de
-- Entradas, PDF da venda, relatórios) precisa saber que o pagamento foi
-- dividido — continuam funcionando exatamente como já funcionavam, sem
-- nenhuma alteração.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

alter table public.entradas add column if not exists formas_pagamento jsonb;
alter table public.vendas add column if not exists formas_pagamento jsonb;

comment on column public.entradas.formas_pagamento is 'Divisão do pagamento em mais de uma forma, quando usada: array [{"forma":"Dinheiro","valor":50}, ...]. NULL quando a entrada usa uma única forma de pagamento (forma_pagamento). Pedido da Mayara: "as vezes o cliente paga em duas ou mais formas de pagamento".';
comment on column public.vendas.formas_pagamento is 'Mesma divisão de pagamento de entradas.formas_pagamento, só que na venda que originou a entrada (ex: ao aprovar um orçamento, ou em "Nova venda"). NULL quando a venda usa uma única forma de pagamento (forma_pagamento).';
