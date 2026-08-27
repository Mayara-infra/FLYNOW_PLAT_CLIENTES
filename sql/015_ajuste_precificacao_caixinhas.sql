/* =====================================================================
   FLYNOW GESTÃO — Migração 015
   Ajuste pós-Etapa 7.3 (lista de 6 ajustes pedidos pela usuária):
   ponto 6 — "Quando eu registrar qualquer saída nas minhas caixinhas eu
   quero que automaticamente registre uma saída".

   Até aqui (sql/007_etapa5_caixinhas.sql), os lançamentos de caixinha
   eram, por design explícito, um controle interno de ALOCAÇÃO que NUNCA
   criava nem duplicava registros nas tabelas reais de entradas/saídas —
   ver o comentário original naquele arquivo. A usuária agora pediu o
   oposto especificamente para SAÍDAS (retiradas): toda retirada de
   caixinha deve também virar uma Saída real, para aparecer no fluxo de
   caixa de verdade. As "entradas" de caixinha (divisão da semana) NÃO
   mudam — continuam sendo só alocação interna, sem duplicar a Entrada
   que já existe (senão o dinheiro contaria duas vezes).

   Para isso, a Saída gerada automaticamente precisa saber de qual
   lançamento de caixinha ela veio (mesmo padrão já usado em
   entradas.venda_id / entradas.contrato_id) — assim dá pra mostrar uma
   tag "🧰 caixinha" na tela de Saídas, do jeito que "📄 contrato" já
   aparece em Entradas.

   Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
   Supabase (o mesmo onde já rodou os anteriores) → New query → Run.
   ===================================================================== */

alter table public.saidas
  add column if not exists caixinha_lancamento_id uuid references public.caixinhas_lancamentos(id) on delete set null;

comment on column public.saidas.caixinha_lancamento_id is 'Preenchido quando esta saída foi gerada automaticamente por uma retirada de caixinha (Etapa 7 Ajustes, ponto 6). Se o lançamento de caixinha for excluído, o vínculo é removido (on delete set null) — a Saída real NUNCA é apagada sozinha, mesmo princípio já usado em vendas/contratos: dinheiro que já saiu da empresa não desaparece do controle de caixa sem o usuário decidir isso explicitamente.';

-- RLS de public.saidas já cobre esta nova coluna (é a mesma tabela, sem
-- policy nova necessária) — nada mais a fazer aqui.
-- =====================================================================
-- FIM.
-- =====================================================================
