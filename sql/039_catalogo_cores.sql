-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: cores por produto (bolinhas +
-- numerações disponíveis por cor)
-- =====================================================================
-- Pedido da Mayara (lista de ajustes do catálogo, item 1): "Incluir
-- cores em um único produto ex: Hoje eu cadastro SAPATO 01 BRANCO,
-- SAPATO 1 PRETO... Eu quero cadastrar um único produto e cadastrar as
-- cores deles, e no catálogo ficar as bolinhas com as cores
-- correspondentes e numerações disponíveis". Decisões já tomadas com a
-- Mayara: estoque separado por cor E tamanho (cada cor tem sua própria
-- grade de tamanhos, com estoque independente) + uma ferramenta pra
-- juntar automaticamente produtos hoje cadastrados em separado (ver
-- Store.mesclarFichasEmCores em js/store.js).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CORES de um produto (ex: "Branco", "Preto") — cada uma com sua
--    própria grade de tamanhos em fichas_tecnicas_variacoes (cor_id
--    abaixo), estoque totalmente independente de cor pra cor.
-- ---------------------------------------------------------------------
create table if not exists public.fichas_tecnicas_cores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete cascade,
  nome text not null,
  hex text not null default '#CCCCCC',
  ordem smallint not null default 0,
  criado_em timestamptz not null default now(),
  unique (ficha_id, nome)
);

comment on table public.fichas_tecnicas_cores is 'Cores cadastradas de um produto com fichas_tecnicas.tem_cor=true (ex: "Branco", "Preto") — cada cor tem sua própria grade de tamanhos (fichas_tecnicas_variacoes.cor_id), com estoque independente. "hex" é usado para desenhar a bolinha da cor no catálogo e na tela de cadastro.';
comment on column public.fichas_tecnicas_cores.hex is 'Cor em hexadecimal (ex: "#FFFFFF") usada para desenhar a "bolinha" da cor — escolhida pela empresa ao cadastrar, não inferida do nome.';

alter table public.fichas_tecnicas add column if not exists tem_cor boolean not null default false;
comment on column public.fichas_tecnicas.tem_cor is 'true = este produto tem cores cadastradas (fichas_tecnicas_cores), cada uma com sua própria grade de tamanhos/estoque. Quando true, a grade de tamanhos do produto (fichas_tecnicas_variacoes) é sempre por cor — nunca uma grade "sem cor" ao mesmo tempo.';

-- ---------------------------------------------------------------------
-- 2. fichas_tecnicas_variacoes ganha "cor_id" (nulo pra produto sem
--    cor, preenchido pra cada linha de tamanho de uma cor específica).
--    A trava antiga "unique (ficha_id, tamanho)" impediria duas cores
--    diferentes de terem o mesmo rótulo de tamanho (ex: "38" em Branco
--    E em Preto) — por isso troca pra "unique (ficha_id, cor_id, tamanho)".
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas_variacoes add column if not exists cor_id uuid references public.fichas_tecnicas_cores(id) on delete cascade;
comment on column public.fichas_tecnicas_variacoes.cor_id is 'Nulo = produto sem cor (comportamento de sempre). Preenchido = esta linha de tamanho/estoque pertence a esta cor específica do produto (fichas_tecnicas.tem_cor=true) — ver Store.criarVariacoesTamanho/updateEstoqueVariacao (parâmetro corId).';

alter table public.fichas_tecnicas_variacoes drop constraint if exists fichas_tecnicas_variacoes_ficha_id_tamanho_key;
alter table public.fichas_tecnicas_variacoes add constraint fichas_tecnicas_variacoes_ficha_cor_tamanho_key unique (ficha_id, cor_id, tamanho);

-- ---------------------------------------------------------------------
-- 3. vendas_itens e movimentos_estoque ganham "cor_id" (rastreio de qual
--    cor foi vendida/movimentada) + "cor_nome" (fotografia do nome da
--    cor NA HORA — mesmo princípio de vendas_itens.preco_unitario: se a
--    cor for renomeada ou removida depois, o histórico não muda).
-- ---------------------------------------------------------------------
alter table public.vendas_itens add column if not exists cor_id uuid references public.fichas_tecnicas_cores(id) on delete set null;
alter table public.vendas_itens add column if not exists cor_nome text;
comment on column public.vendas_itens.cor_id is 'Cor vendida, só para produtos com fichas_tecnicas.tem_cor=true — ver sql/039. Nulo para produtos sem cor e para serviços.';
comment on column public.vendas_itens.cor_nome is 'Nome da cor NO MOMENTO da venda (fotografia, como preco_unitario) — histórico não muda mesmo se a cor for renomeada/removida depois.';

alter table public.movimentos_estoque add column if not exists cor_id uuid references public.fichas_tecnicas_cores(id) on delete set null;
alter table public.movimentos_estoque add column if not exists cor_nome text;
comment on column public.movimentos_estoque.cor_id is 'Cor afetada por esta movimentação, só para produtos com fichas_tecnicas.tem_cor=true — ver sql/039. Nulo para produtos sem cor e para insumos.';
comment on column public.movimentos_estoque.cor_nome is 'Nome da cor NO MOMENTO da movimentação (fotografia) — histórico não muda mesmo se a cor for renomeada/removida depois.';

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY — mesmo padrão de sempre.
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas_cores enable row level security;

drop policy if exists fichas_tecnicas_cores_all on public.fichas_tecnicas_cores;
create policy fichas_tecnicas_cores_all on public.fichas_tecnicas_cores for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- ---------------------------------------------------------------------
-- 5. Vitrine pública (vw_catalogo_publico) — produto com tem_cor=true
--    passa a expor "cores": [{id, nome, hex, tamanhos:[...]}] em vez de
--    "tamanhos" direto (que continua existindo, mas fica null nesse
--    caso — mesmo princípio de "nunca mostrar dois formatos ao mesmo
--    tempo" já usado entre tem_variacao true/false).
--
-- IMPORTANTE (corrigido, mesmo motivo do sql/037/038): o Postgres só
-- deixa um "create or replace view" ACRESCENTAR colunas no FINAL da
-- lista — por isso "tem_cor" e "cores" vão depois de TODAS as colunas de
-- antes (na mesma ordem de sql/038, já corrigida), nunca no meio. A
-- lógica de "tamanhos"/"disponivel" olharem pra f.tem_cor continua igual
-- — isso é lógica de CASE, não depende de posição de coluna nenhuma.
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
  case when f.tem_variacao or f.tem_cor then null else (coalesce(f.estoque_qtd, 0) > 0) end as disponivel,
  case when f.tem_cor then null when f.tem_variacao then (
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
  c.catalogo_permite_retirada           as permite_retirada,
  f.tem_cor                             as tem_cor,
  case when f.tem_cor then (
    select json_agg(json_build_object(
      'id', cor.id, 'nome', cor.nome, 'hex', cor.hex,
      'tamanhos', (
        select json_agg(json_build_object('tamanho', v.tamanho, 'ordem', v.ordem, 'disponivel', v.estoque_qtd > 0) order by v.ordem)
        from public.fichas_tecnicas_variacoes v
        where v.cor_id = cor.id
      )
    ) order by cor.ordem)
    from public.fichas_tecnicas_cores cor
    where cor.ficha_id = f.id
  ) else null end                       as cores
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39/Etapa E) + destaques (Fase 4 parte 46) + slogan/logo (Fase 4 parte 74) + frete/retirada (Fase 4 parte 75) + cores por produto (Fase 4 parte 76, ver sql/039). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação/cor), custo ou dado interno.';

grant select on public.vw_catalogo_publico to anon;
