-- =====================================================================
-- FLYNOW GESTÃO — Ajuste "Editar parcela já recebida"
-- =====================================================================
-- Contexto (pedido direto da usuária): antes, uma parcela de contrato já
-- marcada como recebida não podia ser editada — regra criada pra nunca
-- alterar o histórico da Entrada financeira que já tinha sido gerada por
-- ela. A usuária pediu para poder corrigir mesmo uma parcela já recebida
-- (ex: valor ou data digitados errados na hora de marcar como recebida).
--
-- Pra isso funcionar sem desalinhar o contrato da Entrada financeira,
-- esta coluna guarda QUAL parcela gerou aquela entrada — até agora, uma
-- entrada só sabia de qual CONTRATO ela veio (contrato_id), não de qual
-- parcela especificamente. Com esse vínculo, editar uma parcela já
-- recebida (Store.updateParcelaContrato) também corrige o valor/data da
-- entrada gerada por ela.
--
-- IMPORTANTE: esse vínculo só existe para parcelas marcadas como
-- recebidas A PARTIR desta atualização — entradas geradas antes disso
-- não têm como ser vinculadas retroativamente (o vínculo não existia na
-- hora em que foram criadas). Editar uma parcela recebida antigamente
-- continua corrigindo a parcela, mas não vai achar uma entrada pra
-- corrigir junto — nesse caso a tela avisa para corrigir a entrada à
-- mão em Entradas, se for o caso.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.entradas add column if not exists parcela_contrato_id uuid references public.contratos_parcelas(id) on delete set null;
comment on column public.entradas.parcela_contrato_id is 'Ajuste "Editar parcela já recebida" — parcela específica (contratos_parcelas) que gerou esta entrada, preenchido só por Store.marcarParcelaRecebida. Usado por Store.updateParcelaContrato para corrigir esta entrada quando a parcela (já recebida) é editada depois.';
