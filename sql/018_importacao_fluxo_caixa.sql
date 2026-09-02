-- =====================================================================
-- FLYNOW GESTÃO — Importação de relatório de entradas/saídas (Fluxo de Caixa)
-- =====================================================================
-- Pedido da usuária: "quero um botão no fluxo de caixa onde eu posso
-- colocar o relatório de entradas e saídas (que pode ser de outro
-- sistema) e cadastrar automaticamente no nosso sistema, com todos os
-- dados". Ela mandou como exemplo um relatório real em PDF (vendas da
-- Donana em outro sistema/POS) e confirmou que quer aceitar PDF, Excel
-- e CSV, com o sistema detectando pelo ID se uma linha já foi importada
-- antes, para nunca duplicar lançamento ao reimportar o mesmo arquivo
-- (ou um arquivo com datas que se sobrepõem a uma importação anterior).
--
-- Para isso, tanto "entradas" quanto "saídas" ganham uma coluna nova:
--   referencia_externa — guarda o ID/código da linha no sistema de
--   origem (ex: o "ID" da coluna do relatório de vendas). Fica NULL
--   para lançamentos digitados manualmente (como sempre foi).
--
-- A trava contra duplicidade fica em DOIS lugares (mesmo padrão já
-- usado em outras partes do sistema, ex: insumos_itens_preparo): a
-- tela confere pelo referencia_externa antes de importar (e já vem
-- desmarcada no passo de conferência), e o banco tem um índice único
-- parcial que impede duas linhas com a MESMA referência dentro da
-- MESMA empresa — mesmo que algum dia a tela deixe passar, o banco não
-- aceita a duplicata.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.entradas add column if not exists referencia_externa text;
comment on column public.entradas.referencia_externa is 'ID/código da linha no relatório de origem, quando este lançamento veio de uma importação automática (ver js/import-fluxocaixa.js). NULL para lançamentos digitados manualmente.';

alter table public.saidas add column if not exists referencia_externa text;
comment on column public.saidas.referencia_externa is 'ID/código da linha no relatório de origem, quando este lançamento veio de uma importação automática (ver js/import-fluxocaixa.js). NULL para lançamentos digitados manualmente.';

drop index if exists public.uq_entradas_referencia_externa;
create unique index uq_entradas_referencia_externa on public.entradas (company_id, referencia_externa) where referencia_externa is not null;

drop index if exists public.uq_saidas_referencia_externa;
create unique index uq_saidas_referencia_externa on public.saidas (company_id, referencia_externa) where referencia_externa is not null;
