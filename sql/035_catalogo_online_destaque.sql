-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: produtos em destaque
-- (Fase 4, parte 46 — Redesenho da vitrine pública)
-- =====================================================================
-- Pedido da usuária: redesenhar a vitrine pública no estilo de um
-- e-commerce comum (sidebar de categorias, busca, "ordenar por") com uma
-- faixa de "Destaques" no topo — ver "Análise UX e Arquitetura do
-- Sistema (Setembro 2026)" no projeto. Como marcar um produto pra
-- aparecer nessa faixa é uma escolha da empresa (não é automático), esta
-- migração acrescenta um campo próprio, do mesmo jeito que
-- visivel_catalogo (sql/025) e descricao_catalogo (sql/025) já existem —
-- um booleano simples, editado na tela Cadastros → Catálogo → produto.
--
-- NÃO precisa estar visível no catálogo pra virar destaque, mas a
-- vitrine pública (vw_catalogo_publico) já filtra por visivel_catalogo=
-- true antes de chegar na tela — então, na prática, só um produto já
-- visível é que aparece na faixa de Destaques.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.fichas_tecnicas add column if not exists destaque_catalogo boolean not null default false;

comment on column public.fichas_tecnicas.destaque_catalogo is 'true = este produto aparece na faixa de "Destaques" no topo da vitrine pública do catálogo (vw_catalogo_publico). Marcado manualmente pela empresa em Cadastros → Catálogo → produto (Fase 4, parte 46). Não substitui visivel_catalogo — um produto fora do catálogo (visivel_catalogo=false) nunca aparece em Destaques, mesmo marcado.';

-- ---------------------------------------------------------------------
-- Vitrine pública (vw_catalogo_publico, ver sql/028/029/031): só troca o
-- CONTEÚDO do select, acrescentando a coluna "destaque" — não reordena
-- nem remove nenhuma coluna existente.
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
  c.catalogo_cor_secundaria             as cor_secundaria,
  f.destaque_catalogo                   as destaque
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39) + destaques (Fase 4 parte 46). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

grant usage on schema public to anon;
grant select on public.vw_catalogo_publico to anon;

-- =====================================================================
-- FIM. Depois de rodar isto, a tela Cadastros → Catálogo → produto ganha
-- um segundo interruptor ao lado de "Visível no catálogo": "⭐ Mostrar em
-- destaque" — e a vitrine pública passa a mostrar uma faixa "Destaques"
-- no topo sempre que existir pelo menos um produto marcado.
-- =====================================================================
