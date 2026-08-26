-- =====================================================================
-- FLYNOW GESTÃO — Etapa 7 Ajustes, parte 2: "Nova entrada" única
-- =====================================================================
-- A usuária pediu (Ajustes pós-7.2, ponto 10) uma ÚNICA forma de
-- lançar uma entrada — com data, semana, categoria, item (produto
-- cadastrado, opcional), quantidade, cliente, descrição, valor
-- (sugerido a partir do preço de venda x quantidade, mas editável),
-- forma de pagamento, taxas (opcional) e desconto (opcional).
--
-- Decisão de arquitetura (documentada na Proposta de Arquitetura,
-- Fase 4): quando um item é escolhido, o lançamento continua sendo
-- registrado como uma VENDA (public.vendas / vendas_itens) — é assim
-- que o estoque é baixado automaticamente e os indicadores de nº de
-- vendas/ticket médio/produtos mais vendidos continuam corretos. Só
-- precisamos guardar em "vendas" os campos que só existiam em
-- "entradas" até agora: categoria, um nome de cliente digitado (sem
-- exigir cadastro prévio em Clientes), uma descrição livre, e os
-- valores informativos de taxas/desconto. Quando NENHUM item é
-- escolhido, o lançamento continua sendo uma Entrada simples — que
-- por isso também ganha "taxas" e "desconto".
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (o mesmo onde já rodaram os anteriores) → New query → Run.
-- É seguro rodar mais de uma vez (usa "if not exists").
-- =====================================================================

alter table public.vendas add column if not exists categoria_id uuid references public.categorias(id) on delete set null;
alter table public.vendas add column if not exists cliente_nome text;
alter table public.vendas add column if not exists descricao text;
alter table public.vendas add column if not exists taxas numeric;
alter table public.vendas add column if not exists desconto numeric;

comment on column public.vendas.cliente_nome is 'Nome do cliente digitado livremente na "Nova entrada" única — não exige um cadastro em Clientes (cliente_id continua existindo para quem prefere vincular a um cliente já cadastrado).';
comment on column public.vendas.taxas is 'Valor informativo de taxas (ex: da maquininha) referente a esta venda — não é descontado do valor_total, só fica registrado para consulta futura.';
comment on column public.vendas.desconto is 'Valor de desconto já considerado no valor_total informado — guardado separado só para o usuário lembrar depois que houve desconto nesta venda.';

alter table public.entradas add column if not exists taxas numeric;
alter table public.entradas add column if not exists desconto numeric;

comment on column public.entradas.taxas is 'Mesmo campo informativo de taxas usado em vendas, disponível também para uma entrada simples (sem item vinculado).';
comment on column public.entradas.desconto is 'Mesmo campo informativo de desconto usado em vendas, disponível também para uma entrada simples (sem item vinculado).';

-- =====================================================================
-- FIM. Nenhuma tabela nova, nenhuma política de RLS nova — as tabelas
-- "vendas" e "entradas" já têm suas policies desde as Etapas 2 e 3.
-- =====================================================================
