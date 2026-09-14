-- =====================================================================
-- FLYNOW GESTÃO — Ajuste "Cliente na Entrada"
-- =====================================================================
-- Contexto (pedido direto da usuária): a tela de Clientes mostra "Valor
-- faturado" por cliente, mas esse número só somava Vendas e Contratos —
-- uma entrada avulsa lançada em "Nova entrada" (sem produto/serviço
-- vinculado, ex: um aporte, um recebimento sem item específico) nunca
-- contava para nenhum cliente, mesmo digitando o nome dele no campo
-- "Cliente" (que era só texto livre, sem vínculo real).
--
-- Este ajuste acrescenta uma lista suspensa de clientes já cadastrados no
-- formulário de "Nova entrada" (opcional — pode deixar em branco), e essa
-- coluna guarda o vínculo de verdade. Com o vínculo, essas entradas avulsas
-- passam a entrar em Calc.faturamentoPorCliente (aba Clientes) e em
-- Calc.topClientesPeriodo (Dashboard) — sempre tomando cuidado de nunca
-- somar de novo uma entrada que já foi gerada por uma Venda (essa já é
-- contada através da própria venda, ver venda_id).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.entradas add column if not exists cliente_id uuid references public.clientes(id) on delete set null;
comment on column public.entradas.cliente_id is 'Ajuste "Cliente na Entrada" — cliente selecionado no dropdown de "Nova entrada" (opcional). Usado para contabilizar o "Valor faturado" desse cliente na aba Clientes e o Top Clientes do Dashboard. Quando a entrada foi gerada automaticamente por uma Venda (venda_id preenchido), o vínculo com o cliente já vem da própria venda — cliente_id aqui não deve ser somado de novo (ver Calc.faturamentoPorCliente/topClientesPeriodo, que já ignoram entradas com venda_id).';
