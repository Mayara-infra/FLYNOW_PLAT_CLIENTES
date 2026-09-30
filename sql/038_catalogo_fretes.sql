-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: frete por localidade + retirada em loja
-- =====================================================================
-- Pedido da Mayara (lista de ajustes do catálogo, item 2): "incluir no
-- catálogo localidades e valores do frete... quando o cliente entrar no
-- catálogo apareça flutuante para ele colocar a localidade e no carrinho
-- já apareça o valor do frete de acordo com a localidade, e quando for
-- para wpp ela já vá dizendo onde entregar (e tenha também a opção de
-- retirada em loja)".
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. FRETES (cada empresa cadastra suas próprias localidades e valores —
--    a FLYNOW nunca sugere ou calcula um valor de frete sozinha).
-- ---------------------------------------------------------------------
create table if not exists public.fretes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  localidade text not null,
  valor numeric not null default 0 check (valor >= 0),
  criado_em timestamptz not null default now(),
  unique (company_id, localidade)
);

comment on table public.fretes is 'Localidades e valores de frete cadastrados por cada empresa, usados na vitrine pública do catálogo (widget flutuante + carrinho) — ver js/render-catalogo.js e js/catalogo-publico.js. Sem linha padrão nenhuma: só aparece o que a empresa realmente cadastrou.';

alter table public.fretes enable row level security;

drop policy if exists fretes_all on public.fretes;
create policy fretes_all on public.fretes for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- ---------------------------------------------------------------------
-- 2. "Retirar na loja" — opção independente das localidades cadastradas
--    acima (sem custo de frete). Ligada/desligada pela empresa; padrão
--    ligada, porque é a opção mais comum de negócio pequeno.
-- ---------------------------------------------------------------------
alter table public.companies add column if not exists catalogo_permite_retirada boolean not null default true;
comment on column public.companies.catalogo_permite_retirada is 'Se true, a vitrine pública oferece a opção "Retirar na loja" (sem custo de frete) além das localidades cadastradas em "fretes". Editável em Cadastros → Catálogo → Configurações da vitrine.';

-- ---------------------------------------------------------------------
-- 3. Vitrine pública — nova view só com as localidades/valores de frete
--    (dado separado dos produtos, então não faz sentido repetir isso em
--    todas as linhas de vw_catalogo_publico; o app público faz uma
--    segunda consulta, mesmo padrão de sempre pra dado público via view).
-- ---------------------------------------------------------------------
create or replace view public.vw_catalogo_fretes_publico as
select
  c.catalogo_slug as slug,
  f.id             as frete_id,
  f.localidade,
  f.valor
from public.fretes f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
order by f.localidade;

comment on view public.vw_catalogo_fretes_publico is 'Localidades e valores de frete cadastrados pela empresa, expostos à vitrine pública do catálogo (widget de escolha de localidade) — mesmo princípio de vw_catalogo_publico: só leitura, sem RLS (RLS não se aplica a chave anônima), nunca expõe nada além do necessário.';

grant select on public.vw_catalogo_fretes_publico to anon;

-- ---------------------------------------------------------------------
-- 4. vw_catalogo_publico ganha a coluna "permite_retirada" (repetida em
--    cada linha de produto, mesmo padrão já usado por empresa_nome,
--    whatsapp, logo_url etc.) — sem remover/reordenar nada existente.
--
-- IMPORTANTE (corrigido, mesmo motivo do sql/037): o Postgres só deixa um
-- "create or replace view" ACRESCENTAR colunas no FINAL da lista — por
-- isso "permite_retirada" vai depois de TODAS as colunas de antes (na
-- mesma ordem de sql/037, já corrigida), nunca no meio.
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
  c.catalogo_logo_escala                as logo_escala,
  c.catalogo_permite_retirada           as permite_retirada
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39) + destaques (Fase 4 parte 46) + slogan e encaixe de logo (Fase 4 parte 74) + frete/retirada (Fase 4 parte 75, ver também vw_catalogo_fretes_publico). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

grant select on public.vw_catalogo_publico to anon;
