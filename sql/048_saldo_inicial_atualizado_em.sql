-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 98: "Valor em caixa" — desempate por HORÁRIO
-- pra lançamentos no mesmo dia do ponto de partida.
-- -----------------------------------------------------------------------------
-- Pedido da Mayara, com print do card "Valor em caixa" ("ponto de partida em
-- 01/11/2026"): "dei uma saida e nao atualizou o caixa". Confirmado com ela:
-- tanto o ponto de partida quanto a saída foram cadastrados NO MESMO DIA.
--
-- Isso é o comportamento por design da entrega #96 (lançamentos no mesmo dia
-- do ponto de partida ficam de fora, de propósito, pra não reintroduzir a
-- duplicidade da entrega #92) — mas na prática é um caso MUITO comum (ela
-- cadastra o valor hoje e já começa a lançar normalmente, no mesmo dia) e,
-- do jeito que estava, qualquer lançamento feito depois de salvar o valor
-- ficava invisível no Dashboard até o dia seguinte.
--
-- Esta coluna guarda o HORÁRIO exato (não só a data) em que o valor foi
-- salvo. `Calc.valorEmCaixaAtual` passa a usar esse horário só pra
-- desempatar lançamentos do MESMO DIA: um lançamento criado DEPOIS desse
-- horário entra na conta (é novo, ainda não estava refletido no valor
-- digitado); um lançamento que já existia ANTES continua de fora (é o caso
-- clássico já contado na cabeça). Lançamentos de dias diferentes continuam
-- com a mesma regra simples de sempre (data), sem nenhuma mudança.
-- =============================================================================

alter table public.companies
  add column if not exists saldo_inicial_atualizado_em timestamptz;

comment on column public.companies.saldo_inicial_atualizado_em is
  'Fase 4, parte 98 — horário exato (não só a data) em que "Valor em caixa" foi salvo em Configurações. Usado só para desempatar lançamentos do MESMO DIA do ponto de partida (saldo_inicial_data): um lançamento criado depois deste horário entra na conta do Dashboard; um que já existia antes continua de fora. Ver Calc.valorEmCaixaAtual.';
