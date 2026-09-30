-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: frase (slogan) abaixo do nome da loja
-- + logo maior e ajustável no cabeçalho da vitrine
-- =====================================================================
-- Pedido da Mayara, junto de um print do cabeçalho da vitrine (fundo rosa
-- com a logo da VK Shoes): "incluir frase no catalago (quero uma opção de
-- colocar tipo um slogan em baixo do nome da marca)" e "incluir logo marca
-- maior na rosa (quero que a logo fique do tamanho desse retângulo rosa,
-- mas que fique encaixada, possa movimentar para encaixar)".
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.companies add column if not exists catalogo_slogan text;
comment on column public.companies.catalogo_slogan is 'Frase curta (slogan) mostrada abaixo do nome da empresa no cabeçalho da vitrine pública do catálogo — opcional, null = não mostra nada. Editado em Cadastros → Catálogo → Configurações da vitrine (ver js/render-catalogo.js).';

-- Ajuste de encaixe da logo (Fase 4, parte 74): a logo no cabeçalho ficou
-- bem maior (ver css/catalogo-publico.css, .cat-logo) — como a logo de cada
-- empresa tem proporção/enquadramento diferentes, estes 3 campos deixam a
-- empresa mover (posição X/Y, tipo "focinho" de uma foto) e dar zoom na
-- imagem dentro da moldura, em vez de simplesmente cortar o meio da imagem
-- sempre. Percentuais (0 a 100) — 50/50 é centralizado (padrão de sempre).
alter table public.companies add column if not exists catalogo_logo_pos_x numeric not null default 50 check (catalogo_logo_pos_x between 0 and 100);
alter table public.companies add column if not exists catalogo_logo_pos_y numeric not null default 50 check (catalogo_logo_pos_y between 0 and 100);
alter table public.companies add column if not exists catalogo_logo_escala numeric not null default 1 check (catalogo_logo_escala between 0.5 and 3);
comment on column public.companies.catalogo_logo_pos_x is 'Posição horizontal da logo dentro da moldura do cabeçalho (0 a 100, "object-position" em %) — 50 = centralizado. Ajustável em Cadastros → Catálogo → Configurações da vitrine.';
comment on column public.companies.catalogo_logo_pos_y is 'Posição vertical da logo dentro da moldura do cabeçalho (0 a 100) — 50 = centralizado.';
comment on column public.companies.catalogo_logo_escala is 'Zoom da logo dentro da moldura (0.5 a 3, 1 = tamanho normal) — usado junto com a posição X/Y pra "encaixar" a imagem quando ela tem bordas/fundo sobrando.';

-- ---------------------------------------------------------------------
-- Vitrine pública (vw_catalogo_publico) — só acrescenta as 4 colunas
-- novas (slogan + os 3 campos de encaixe da logo), sem remover nenhuma
-- coluna existente (mesmo padrão de sql/035).
--
-- IMPORTANTE (corrigido): o Postgres só deixa um "create or replace view"
-- ACRESCENTAR colunas no FINAL da lista — ele recusa a troca (erro
-- "cannot change name of view column ... to ...") se uma coluna nova for
-- inserida NO MEIO, porque isso empurra e "renomeia" todas as colunas
-- que vinham depois dela. Por isso as 4 colunas novas (slogan,
-- logo_pos_x, logo_pos_y, logo_escala) vão no FINAL da lista abaixo —
-- todas as colunas de antes (sql/035) continuam exatamente na mesma
-- ordem/posição. A ordem das colunas não importa para o app (que sempre
-- lê pelo NOME, ex. "produto.slogan"), só importa para o Postgres aceitar
-- o "create or replace view" sem dar erro.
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
  f.destaque_catalogo                   as destaque,
  c.catalogo_slogan                     as slogan,
  c.catalogo_logo_pos_x                 as logo_pos_x,
  c.catalogo_logo_pos_y                 as logo_pos_y,
  c.catalogo_logo_escala                as logo_escala
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39) + destaques (Fase 4 parte 46) + slogan e encaixe de logo (Fase 4 parte 74). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

grant usage on schema public to anon;
grant select on public.vw_catalogo_publico to anon;
