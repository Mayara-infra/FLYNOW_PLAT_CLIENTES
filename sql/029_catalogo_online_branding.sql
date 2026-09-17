-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes): logo e cores
-- personalizadas da vitrine
-- =====================================================================
-- Fase 4, parte 37 — a usuária pediu pra vitrine pública deixar de usar
-- só a cor/visual padrão da FLYNOW: quer a logo da própria loja e cores
-- personalizadas. Este arquivo só adiciona os campos; a tela de
-- Configurações (card "Catálogo Online") é quem preenche.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez. Precisa já
-- ter rodado o sql/025 e o sql/028 antes.
-- =====================================================================

alter table public.companies add column if not exists catalogo_logo_url text;
alter table public.companies add column if not exists catalogo_logo_storage_path text;
alter table public.companies add column if not exists catalogo_cor_primaria text;
alter table public.companies add column if not exists catalogo_cor_secundaria text;

comment on column public.companies.catalogo_logo_url is 'URL pública da logo da loja mostrada na vitrine (bucket "produtos-fotos", ver sql/025 — reaproveitado, sem precisar de um bucket novo). Nula = a vitrine mostra só o nome da empresa, sem imagem.';
comment on column public.companies.catalogo_logo_storage_path is 'Caminho do arquivo da logo dentro do bucket "produtos-fotos" — guardado só para dar pra apagar o arquivo do Storage quando a logo for removida/trocada.';
comment on column public.companies.catalogo_cor_primaria is 'Cor principal (hex, ex: "#211F33") do cabeçalho/fundo da vitrine pública. Nula = usa a cor padrão da FLYNOW.';
comment on column public.companies.catalogo_cor_secundaria is 'Cor de destaque (hex, ex: "#6E74B0") de botões/preços/chips selecionados na vitrine pública. Nula = usa a cor padrão da FLYNOW.';

-- Atualiza a view pública (sql/028) para também expor esses 3 campos —
-- continuam sendo dados "de marca" (visual), nunca informação sensível,
-- então não muda nada da lógica de segurança da view, só adiciona colunas.
-- Importante: o Postgres só deixa "CREATE OR REPLACE VIEW" ACRESCENTAR
-- coluna no FINAL da lista do select — nunca inserir uma coluna no meio,
-- porque isso "empurraria" a posição das colunas que já existiam (ex.:
-- produto_id deixaria de ser a 5ª coluna) e o Postgres recusa essa troca
-- com o erro "cannot change name of view column ... to ...". Por isso
-- logo_url/cor_primaria/cor_secundaria entram no FINAL do select, depois
-- de "fotos" — nunca antes de produto_id como numa primeira versão deste
-- arquivo (corrigido depois que a usuária rodou e recebeu esse erro).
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
    select json_agg(json_build_object('tamanho', v.tamanho, 'disponivel', v.estoque_qtd > 0) order by v.tamanho)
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

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online (piloto VK Shoes) — Etapa C/D + branding (logo/cores, Fase 4 parte 37). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por tamanho), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

grant usage on schema public to anon;
grant select on public.vw_catalogo_publico to anon;

-- =====================================================================
-- FIM. A logo é enviada pela tela Configurações → Catálogo Online (usa o
-- mesmo bucket "produtos-fotos" já configurado — nenhum passo manual
-- novo no Storage é necessário).
-- =====================================================================
