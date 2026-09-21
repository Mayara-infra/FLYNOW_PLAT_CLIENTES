-- =====================================================================
-- FLYNOW GESTÃO — Precificação: "Taxas específicas deste produto" passa
-- a aceitar R$ (como sempre foi) OU % (novo)
-- (Fase 4, parte 40)
-- =====================================================================
-- Até aqui, o campo "Taxas específicas deste produto" (Cadastros →
-- Produtos → ficha do produto → "Custos adicionais do produto") só
-- aceitava um valor fixo em R$. A usuária pediu um jeito de informar
-- essa taxa em % — o exemplo real é uma comissão de marketplace (ex:
-- 12% sobre cada venda), que hoje ela precisa converter pra R$ na mão
-- toda vez que o preço do produto muda.
--
-- O QUE MUDA: coluna nova "taxa_extra_tipo" em fichas_tecnicas, dizendo
-- se o valor guardado em "taxas_extra" (coluna que já existia) deve ser
-- lido como R$ (comportamento de sempre) ou como % (novo). Nenhum dado
-- existente muda de valor — toda ficha já cadastrada recebe 'rs' por
-- padrão, preservando exatamente o comportamento de hoje.
--
-- Quando o tipo é '%', esse percentual passa a ser somado aos
-- percentuais gerais (Configurações → Taxas e Despesas) na hora de
-- calcular o preço sugerido — ou seja, embutido no preço por divisão,
-- igual toda taxa em % já funciona no sistema, só que válido apenas
-- para este produto. Deixa de contar como um CUSTO (não soma mais em
-- "Custos adicionais" em R$) — ver js/calculos.js.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.fichas_tecnicas add column if not exists taxa_extra_tipo text not null default 'rs';

alter table public.fichas_tecnicas drop constraint if exists fichas_tecnicas_taxa_extra_tipo_check;
alter table public.fichas_tecnicas add constraint fichas_tecnicas_taxa_extra_tipo_check check (taxa_extra_tipo in ('rs','pct'));

comment on column public.fichas_tecnicas.taxa_extra_tipo is 'Como interpretar o valor guardado em "taxas_extra": ''rs'' (padrão, valor fixo em R$, soma em Custos adicionais) ou ''pct'' (porcentagem sobre o preço de venda deste produto, embutida no preço sugerido junto com os percentuais gerais de Configurações → Taxas e Despesas — nunca soma em Custos adicionais em R$). Ver "Fase 4, parte 40".';

-- =====================================================================
-- FIM. Depois de rodar isto, o campo "Taxas específicas deste produto"
-- ganha um seletor "R$ / %" ao lado — nenhum produto já cadastrado
-- muda de comportamento até a usuária trocar esse seletor manualmente.
-- =====================================================================
