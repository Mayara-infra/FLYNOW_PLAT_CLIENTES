-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: tamanhos/variações flexíveis
-- (Fase 4, parte 39 — Etapa E)
-- =====================================================================
-- Até aqui, a variação de um produto (fichas_tecnicas.tem_variacao=true)
-- só podia ser um número de calçado, de 33 a 44 (faixa fixa, decisão
-- da Etapa A — sql/025 — porque o primeiro cliente do catálogo, VK
-- Shoes, revende sapatos). A Mayara pediu pra generalizar: qualquer
-- empresa cliente, de qualquer ramo, precisa poder definir a própria
-- lista de variações por produto — "P/M/G" pra roupa, "300g/500g/1kg"
-- pra um produto vendido em porções, etc. Ver "FLYNOW GESTÃO - Catálogo
-- Online - Tamanhos Flexíveis (Etapa E) - Análise Técnica" no projeto.
--
-- O QUE MUDA: a coluna "tamanho" deixa de ser número (smallint, 33-44)
-- e vira texto livre. Como texto não dá pra ordenar nem alfabética nem
-- numericamente de forma confiável ("PP, P, M, G, GG" em ordem alfabética
-- ficaria G, GG, M, P, PP — errado), esta migração acrescenta uma coluna
-- nova, "ordem", só pra controlar em que ordem cada variação aparece nas
-- telas — independente do texto do rótulo.
--
-- NÃO PERDE NENHUM DADO JÁ CADASTRADO: produtos que já têm variações
-- numéricas (ex: os da VK Shoes, 33 a 44) continuam funcionando
-- exatamente como hoje, sem precisar recadastrar nada — a ordem de
-- exibição de "33, 34, 35..." é preservada automaticamente porque o
-- passo 2 abaixo copia o próprio número pra dentro da nova coluna
-- "ordem" ANTES de "tamanho" virar texto.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez (os "if not
-- exists"/"if exists" fazem cada passo não dar erro numa segunda
-- execução). Precisa já ter rodado o sql/025 antes.
-- =====================================================================

-- 1. Coluna nova, só pra ordenar a exibição das variações — nada a ver
--    com o texto do rótulo em si.
alter table public.fichas_tecnicas_variacoes add column if not exists ordem smallint;

-- 2. Preenche "ordem" com o valor numérico que "tamanho" já tem HOJE
--    (ainda é smallint neste passo) — assim, um produto que já tinha
--    variações 33 a 44 continua aparecendo na mesma ordem de sempre,
--    sem precisar editar nada.
update public.fichas_tecnicas_variacoes set ordem = tamanho where ordem is null;

alter table public.fichas_tecnicas_variacoes alter column ordem set not null;
alter table public.fichas_tecnicas_variacoes alter column ordem set default 0;

-- 3. Só agora "tamanho" vira texto — os valores existentes (33, 34...)
--    são convertidos automaticamente para '33', '34'... sem perder nada.
--
--    Correção pós-entrega nº1: o Postgres recusa "alter column ... type"
--    enquanto existir qualquer view que dependa da coluna (mesmo que a
--    dependência seja só dentro de uma subquery, como é o caso aqui —
--    vw_catalogo_publico lê "tamanho" no select interno da coluna
--    "tamanhos"). Erro visto ao rodar: "cannot alter type of a column
--    used by a view or rule". Por isso a view é removida aqui e
--    recriada mais abaixo, já apontando pro tipo novo — o "create or
--    replace view" de baixo faz esse papel (funciona tanto pra recriar
--    quanto pra criar do zero).
drop view if exists public.vw_catalogo_publico;

-- Remove a trava antiga "entre 33 e 44" (sql/025) ANTES de trocar o tipo
-- da coluna. Correção pós-entrega nº2: fazer isso depois (como a primeira
-- versão deste arquivo fazia) dá erro — "operator does not exist: text >=
-- integer" — porque, ao trocar o tipo da coluna, o Postgres revalida a
-- constraint que ainda existe na coluna contra o tipo novo, e "tamanho
-- between 33 and 44" (uma comparação numérica) não faz sentido pra uma
-- coluna que já virou texto. Só depois de trocar o tipo é que a
-- constraint nova (texto não-vazio) é criada.
alter table public.fichas_tecnicas_variacoes drop constraint if exists fichas_tecnicas_variacoes_tamanho_check;

alter table public.fichas_tecnicas_variacoes alter column tamanho type text using tamanho::text;

-- 4. Trava nova: aceita qualquer texto não vazio (a validação de "não
--    pode ficar em branco" continua existindo, só que agora é sobre
--    texto, não sobre faixa numérica).
alter table public.fichas_tecnicas_variacoes add constraint fichas_tecnicas_variacoes_tamanho_check check (length(trim(tamanho)) > 0);

comment on table public.fichas_tecnicas_variacoes is 'Estoque por variação (tamanho, cor, porção etc.) de um produto com fichas_tecnicas.tem_variacao=true. "tamanho" é texto livre (ex: "38", "P", "300g") — o rótulo digitado no cadastro. "ordem" controla a ordem de exibição nas telas (não dá pra ordenar texto como "PP, P, M, G, GG" nem alfabética nem numericamente). fichas_tecnicas.estoque_qtd é sempre recalculado como a soma destas linhas para o produto — ver Store.updateEstoqueVariacao em js/store.js.';
comment on column public.fichas_tecnicas_variacoes.tamanho is 'Rótulo da variação, texto livre (ex: "38", "P", "300g") — definido no cadastro do produto, por um dos 3 caminhos: preset "Calçados" (33 a 44), preset "Roupas" (PP a XG) ou lista personalizada digitada pela empresa.';
comment on column public.fichas_tecnicas_variacoes.ordem is 'Posição de exibição da variação nas telas (grade de cadastro, seletor de venda, vitrine pública) — não é o valor do tamanho, é só a ordem. Definida na criação da grade (pela ordem do preset ou pela ordem digitada) e reaproveitada ao adicionar uma linha nova.';

-- ---------------------------------------------------------------------
-- Vitrine pública (vw_catalogo_publico, ver sql/028/029): o JSON de
-- tamanhos passa a vir ordenado por "ordem" (em vez do próprio valor,
-- que agora é texto) e a incluir o campo "ordem" também, pra a vitrine
-- conseguir montar o filtro na ordem certa sem precisar adivinhar.
-- Isso só troca o CONTEÚDO de uma coluna que já existia no select
-- ("tamanhos") — não adiciona nem reordena coluna nenhuma da view, então
-- não esbarra na trava do Postgres pra "create or replace view"
-- (documentada no sql/029, depois do erro que a usuária recebeu).
-- ---------------------------------------------------------------------
create or replace view public.vw_catalogo_publico as
select
  c.id                                  as company_id,
  c.catalogo_slug                       as slug,
  c.nome                                as empresa_nome,
  c.whatsapp_catalogo                   as whatsapp,
  f.id                                  as produto_id,
  f.nome                                as produto_nome,
  coalesce(f.categoria, 'Outros')       as categoria,
  coalesce(f.descricao_catalogo, '')    as descricao,
  f.preco_atual                         as preco,
  f.tem_variacao                        as tem_variacao,
  case when f.tem_variacao then null else (coalesce(f.estoque_qtd, 0) > 0) end as disponivel,
  case when f.tem_variacao then (
    select json_agg(json_build_object('tamanho', v.tamanho, 'ordem', v.ordem, 'disponivel', v.estoque_qtd > 0) order by v.ordem)
    from public.fichas_tecnicas_variacoes v
    where v.ficha_id = f.id
  ) else null end                       as tamanhos,
  (
    select json_agg(json_build_object('url', ft.url, 'capa', ft.capa) order by ft.ordem)
    from public.fichas_tecnicas_fotos ft
    where ft.ficha_id = f.id
  )                                      as fotos,
  c.catalogo_logo_url                   as logo_url,
  c.catalogo_cor_primaria               as cor_primaria,
  c.catalogo_cor_secundaria             as cor_secundaria
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

grant usage on schema public to anon;
grant select on public.vw_catalogo_publico to anon;

-- ---------------------------------------------------------------------
-- vendas_itens.tamanho e movimentos_estoque.tamanho (sql/027) também
-- guardam esse mesmo valor (qual tamanho foi vendido / qual tamanho
-- teve uma entrada ou saída) — precisam virar texto pela mesma razão,
-- senão gravar "P" ou "300g" nessas colunas continuaria dando erro de
-- tipo mesmo depois da fichas_tecnicas_variacoes já aceitar texto.
-- Nenhuma das duas tem uma coluna "ordem" própria — cada linha aqui é um
-- registro histórico (uma venda específica, uma movimentação específica),
-- não uma "grade" que precise ser reordenada na tela.
-- ---------------------------------------------------------------------
-- (mesma ordem da correção pós-entrega nº2 acima: derruba a constraint
-- antiga ANTES de trocar o tipo da coluna, senão o Postgres tenta
-- revalidar "tamanho between 33 and 44" contra o tipo texto e dá erro.)
alter table public.vendas_itens drop constraint if exists vendas_itens_tamanho_check;
alter table public.vendas_itens alter column tamanho type text using tamanho::text;
comment on column public.vendas_itens.tamanho is 'Tamanho/variação vendido (texto livre, ex: "38", "P"), só para produtos com fichas_tecnicas.tem_variacao=true — ver sql/025 e sql/031. Nulo para produtos sem variação e para serviços.';

alter table public.movimentos_estoque drop constraint if exists movimentos_estoque_tamanho_check;
alter table public.movimentos_estoque alter column tamanho type text using tamanho::text;
comment on column public.movimentos_estoque.tamanho is 'Tamanho/variação (texto livre, ex: "38", "P") afetado por esta movimentação, só para produtos com fichas_tecnicas.tem_variacao=true — ver sql/025 e sql/031. Nulo para produtos sem variação de tamanho e para insumos.';

-- =====================================================================
-- FIM. Depois de rodar isto, o cadastro (Cadastros → Catálogo → produto)
-- passa a oferecer 3 jeitos de montar a grade de variações de um produto:
-- preset "Calçados" (33 a 44, igual sempre foi), preset "Roupas" (PP a
-- XG) ou "Personalizado" (lista digitada, na ordem desejada) — e dá pra
-- adicionar/remover uma linha avulsa depois de criada.
-- =====================================================================
