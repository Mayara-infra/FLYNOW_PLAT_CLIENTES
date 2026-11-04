-- =====================================================================
-- FLYNOW GESTÃO — Venda: status de entrega
-- =====================================================================
-- Pedido da Mayara: "quero que os status adicione: venda concluída,
-- orçamento enviado, venda entregue, venda programada."
--
-- "Orçamento enviado" já existe (status 'enviado' do Orçamento, ver
-- migration 003/sql de orcamentos) — não precisa de nada novo.
--
-- As outras três (Venda programada / Venda entregue / Venda concluída) são
-- um status NOVO e SEPARADO do status de pagamento (pago/fiado) que a
-- tabela vendas já tem — confirmado com a Mayara que são coisas diferentes
-- ("status de entrega, separado do Pago/Fiado") pra não arriscar quebrar a
-- lógica financeira que já usa status='pago'/'fiado' pra decidir se gera
-- Entrada na hora (ver Store.addVenda, js/store.js).
--
-- Escolhido uma única vez, no momento em que a venda é criada — a Mayara
-- confirmou explicitamente que não precisa de tela/fluxo pra mudar depois
-- ("só ao criar a venda, escolhe de cara, não muda depois").
--
-- Coluna nullable-com-default e aditiva — vendas já existentes (sem essa
-- coluna) recebem 'programada' automaticamente e continuam funcionando
-- normalmente. Nenhuma mudança de RLS: "vendas_all" (migration 003) já é
-- company_id-only, sem restrição por papel — esta coluna entra no mesmo
-- guarda-chuva.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

alter table public.vendas add column if not exists status_entrega text default 'programada';

alter table public.vendas drop constraint if exists vendas_status_entrega_check;
alter table public.vendas add constraint vendas_status_entrega_check
  check (status_entrega in ('programada','entregue','concluida'));

update public.vendas set status_entrega = 'programada' where status_entrega is null;

comment on column public.vendas.status_entrega is 'Status de ENTREGA da venda (programada/entregue/concluida) — separado do status de PAGAMENTO (pago/fiado, coluna "status"). Escolhido uma única vez na criação da venda; sem fluxo de edição posterior (decisão explícita da Mayara).';

-- =====================================================================
-- FIM.
-- =====================================================================
