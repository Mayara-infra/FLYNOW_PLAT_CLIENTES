-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online: pronta entrega + sob encomenda
-- =====================================================================
-- Pedido da Mayara, pra uma nova cliente que vende doces e salgados (sem
-- numeração de tamanho): "ela vai disponibilizar os itens que estão
-- disponível para pronta entrega e outros para encomenda". Decisões já
-- tomadas com a Mayara: um produto pode estar disponível AGORA (com
-- estoque de verdade, "pronta entrega") E, ao mesmo tempo, aceitar
-- encomenda — quando o estoque dele zera, o produto NUNCA fica
-- "esgotado" de verdade, só passa a mostrar "Sob encomenda" em vez de
-- indisponível; o prazo de encomenda é um texto livre por produto
-- (opcional); e a mensagem pronta pro WhatsApp avisa quais itens do
-- pedido são sob encomenda.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Produto ganha "aceita encomenda" (independente de ter estoque
--    cadastrado, de temVariacao ou de temCor) + o prazo, texto livre.
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas add column if not exists aceita_encomenda boolean not null default false;
alter table public.fichas_tecnicas add column if not exists prazo_encomenda text;
comment on column public.fichas_tecnicas.aceita_encomenda is 'true = este produto aceita encomenda mesmo sem estoque disponível agora — nunca aparece "Esgotado" na vitrine pública, aparece "Sob encomenda" em vez disso (ver js/catalogo-publico.js). Independente de ter estoque: um produto pode estar disponível AGORA (estoque > 0) e, ao mesmo tempo, aceitar encomenda — quando o estoque zerar, continua disponível via encomenda. Editável em Cadastros → Catálogo → produto.';
comment on column public.fichas_tecnicas.prazo_encomenda is 'Texto livre opcional (ex: "2 dias de antecedência", "só fins de semana") mostrado na vitrine pública junto com "Sob encomenda" e incluído na mensagem do pedido pelo WhatsApp quando o produto é adicionado ao carrinho sem estoque disponível. Null = sem prazo informado (só a etiqueta "Sob encomenda" aparece).';

-- ---------------------------------------------------------------------
-- 2. Vitrine pública (vw_catalogo_publico) — só acrescenta as 2 colunas
--    novas (aceita_encomenda + prazo_encomenda) no FINAL da lista, sem
--    reordenar nem remover nenhuma coluna existente.
--
-- IMPORTANTE: o Postgres só deixa um "create or replace view" ACRESCENTAR
-- colunas no FINAL da lista — inserir uma coluna nova NO MEIO empurra (e
-- o Postgres trata como "renomear") todas as colunas que vinham depois
-- dela, e ele recusa a troca (erro "cannot change name of view column").
-- Isso já aconteceu de verdade com sql/037/038/039 (corrigido depois) —
-- por isso aqui as 2 colunas novas vão SEMPRE no final, depois de todas
-- as colunas de sql/039. A ordem das colunas não importa pro app (que
-- sempre lê pelo nome, ex. "produto.aceitaEncomenda"), só importa pro
-- Postgres aceitar o "create or replace view" sem dar erro.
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
  ) else null end                       as cores,
  f.aceita_encomenda                    as aceita_encomenda,
  f.prazo_encomenda                     as prazo_encomenda
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (Fase 4 parte 37) + variações flexíveis (Fase 4 parte 39/Etapa E) + destaques (Fase 4 parte 46) + slogan/logo (Fase 4 parte 74) + frete/retirada (Fase 4 parte 75) + cores por produto (Fase 4 parte 76) + pronta entrega/encomenda (Fase 4 parte 77, ver sql/040). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por variação/cor), custo ou dado interno.';

grant select on public.vw_catalogo_publico to anon;
