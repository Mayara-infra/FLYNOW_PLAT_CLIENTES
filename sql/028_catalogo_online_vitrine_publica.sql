-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes): vitrine pública
-- =====================================================================
-- Etapas C (vitrine pública, só leitura) e D (carrinho + pedido via
-- WhatsApp) da análise técnica salva no projeto. Depende de sql/025
-- (fotos, variação de tamanho, campos de catálogo) já rodado.
--
-- Esta etapa NÃO cria pedido nenhum no banco: o botão "Fazer pedido" da
-- vitrine só monta uma mensagem de texto e abre o WhatsApp da loja
-- (decisão já tomada com a Mayara: sem pagamento/checkout online nesta
-- fase). Por isso o único objeto novo aqui é uma VIEW de leitura.
--
-- SEGURANÇA: esta view é a ÚNICA porta de entrada pública (sem login)
-- pro catálogo. Ela nunca expõe: quantidade exata de estoque (só
-- "disponível: sim/não" por tamanho), preço de compra/custo, fornecedor,
-- ficha técnica interna, ou qualquer dado de outra empresa — só produtos
-- com visivel_catalogo=true de empresas com catalogo_ativo=true (ver
-- sql/025). As tabelas de verdade (fichas_tecnicas, variações, fotos,
-- companies) continuam 100% protegidas por RLS pra qualquer outro
-- acesso — só ganham essa "janela" bem estreita através da view.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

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
  )                                      as fotos
from public.fichas_tecnicas f
join public.companies c on c.id = f.company_id
where c.catalogo_ativo = true
  and c.catalogo_slug is not null
  and f.visivel_catalogo = true;

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online (piloto VK Shoes) — Etapa C/D. Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por tamanho), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view.';

-- ---------------------------------------------------------------------
-- Leitura pública (sem login) só desta view — nunca das tabelas por trás
-- dela. Views do Postgres, por padrão, rodam com a permissão de quem
-- criou a view (aqui, o dono do projeto no SQL Editor, que sempre
-- enxerga tudo), não de quem está consultando — então o "anon" consegue
-- ler a view sem precisar de nenhuma política de RLS nova em
-- fichas_tecnicas/companies/etc. O filtro WHERE acima é o controle de
-- acesso real.
-- ---------------------------------------------------------------------
grant usage on schema public to anon;
grant select on public.vw_catalogo_publico to anon;

-- =====================================================================
-- FIM. Depois de rodar este arquivo, ative o catálogo pela tela
-- Configurações do sistema (Catálogo Online): marque "Ativar catálogo",
-- defina um identificador (slug) e o WhatsApp que recebe os pedidos.
-- =====================================================================
