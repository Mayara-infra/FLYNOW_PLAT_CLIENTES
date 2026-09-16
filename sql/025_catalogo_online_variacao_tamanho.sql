-- =====================================================================
-- FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes): fotos, variação de
-- tamanho e campos de catálogo
-- =====================================================================
-- Pedido da cliente VK Shoes (revende sapatos), trazido pela Mayara:
-- um catálogo online, com fotos e descrição, ligado ao estoque real.
-- Ver "FLYNOW GESTÃO - Catálogo Online (piloto VK Shoes) - Análise
-- Técnica" no projeto — este arquivo é a Etapa A dessa análise: só o
-- CADASTRO (fotos, tamanhos, campos de catálogo). A vitrine pública e o
-- carrinho com pedido via WhatsApp vêm em etapas seguintes.
--
-- Decisões já tomadas com a Mayara: tamanhos de calçado de 33 a 44
-- (faixa fixa, não é uma numeração livre por produto); WhatsApp do
-- catálogo é o mesmo já usado pela empresa; escopo é um piloto pra VK
-- Shoes (mas dentro do mesmo modelo multiempresa de sempre — qualquer
-- empresa cliente pode ativar depois, sem precisar reescrever nada).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
--
-- PASSO MANUAL ADICIONAL (fora do SQL Editor, uma vez só): crie o bucket
-- de fotos no Supabase Dashboard → Storage → New bucket → nome
-- "produtos-fotos" → marque "Public bucket" (leitura pública, sem
-- login) → Save. Sem isso, o upload de foto dos produtos não funciona.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. VARIAÇÃO DE TAMANHO (calçado) — faixa fixa 33 a 44
-- ---------------------------------------------------------------------
-- Um produto com variação de tamanho (fichas_tecnicas.tem_variacao=true)
-- tem uma linha aqui pra cada tamanho de 33 a 44, cada uma com seu
-- próprio estoque. fichas_tecnicas.estoque_qtd passa a ser SEMPRE a
-- soma dessas linhas pra esse produto (nunca editado direto na tela
-- quando tem_variacao=true) — assim o resto do sistema (alertas de
-- estoque baixo, Lista de Compras, Controle de Estoque) continua
-- funcionando sem nenhuma mudança, só lendo estoque_qtd como sempre.
create table if not exists public.fichas_tecnicas_variacoes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete cascade,
  tamanho smallint not null check (tamanho between 33 and 44),
  estoque_qtd numeric not null default 0 check (estoque_qtd >= 0),
  criado_em timestamptz not null default now(),
  unique (ficha_id, tamanho)
);

comment on table public.fichas_tecnicas_variacoes is 'Estoque por tamanho (33 a 44) de um produto com fichas_tecnicas.tem_variacao=true. fichas_tecnicas.estoque_qtd é sempre recalculado como a soma destas linhas para o produto — ver Store.updateEstoqueVariacao em js/store.js.';

-- ---------------------------------------------------------------------
-- 2. FOTOS DO PRODUTO
-- ---------------------------------------------------------------------
create table if not exists public.fichas_tecnicas_fotos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete cascade,
  url text not null,
  storage_path text not null,
  capa boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

comment on table public.fichas_tecnicas_fotos is 'Fotos de um produto (bucket de Storage "produtos-fotos", público pra leitura). storage_path é o caminho dentro do bucket, guardado pra dar pra apagar o arquivo do Storage quando a foto for removida. capa=true marca a foto usada como capa (só uma por produto) — ver Store.definirFotoCapa.';

-- ---------------------------------------------------------------------
-- 3. CAMPOS NOVOS EM fichas_tecnicas (catálogo + variação)
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas add column if not exists tem_variacao boolean not null default false;
alter table public.fichas_tecnicas add column if not exists visivel_catalogo boolean not null default false;
alter table public.fichas_tecnicas add column if not exists descricao_catalogo text;

comment on column public.fichas_tecnicas.tem_variacao is 'true = este produto tem estoque controlado por tamanho (fichas_tecnicas_variacoes, faixa fixa 33-44) em vez de um único estoque_qtd editado direto.';
comment on column public.fichas_tecnicas.visivel_catalogo is 'true = este produto aparece na vitrine pública do catálogo online (Etapa C/D da análise técnica) — false por padrão, a empresa escolhe produto a produto o que mostrar.';
comment on column public.fichas_tecnicas.descricao_catalogo is 'Texto descritivo voltado para o cliente final, mostrado na vitrine pública — pode ser diferente de qualquer descrição/observação interna do produto.';

-- ---------------------------------------------------------------------
-- 4. CAMPOS NOVOS EM companies (configuração do catálogo da empresa)
-- ---------------------------------------------------------------------
alter table public.companies add column if not exists catalogo_ativo boolean not null default false;
alter table public.companies add column if not exists catalogo_slug text unique;
alter table public.companies add column if not exists whatsapp_catalogo text;

comment on column public.companies.catalogo_ativo is 'true = esta empresa tem o catálogo online habilitado (piloto: só VK Shoes por enquanto).';
comment on column public.companies.catalogo_slug is 'Identificador curto usado na URL pública do catálogo (ex: "vk-shoes"). Único entre todas as empresas.';
comment on column public.companies.whatsapp_catalogo is 'Número de WhatsApp (com DDI+DDD, ex: 5585999999999) que recebe os pedidos feitos pelo catálogo online.';

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY — mesmo padrão de sempre (só a própria empresa)
-- ---------------------------------------------------------------------
alter table public.fichas_tecnicas_variacoes enable row level security;
alter table public.fichas_tecnicas_fotos enable row level security;

drop policy if exists fichas_tecnicas_variacoes_all on public.fichas_tecnicas_variacoes;
create policy fichas_tecnicas_variacoes_all on public.fichas_tecnicas_variacoes for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists fichas_tecnicas_fotos_all on public.fichas_tecnicas_fotos;
create policy fichas_tecnicas_fotos_all on public.fichas_tecnicas_fotos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

-- =====================================================================
-- FIM. Depois de rodar este arquivo, não esqueça o passo manual do
-- bucket "produtos-fotos" no Storage (ver início deste arquivo).
-- =====================================================================
