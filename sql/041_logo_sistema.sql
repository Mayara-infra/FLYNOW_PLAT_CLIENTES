-- =====================================================================
-- FLYNOW GESTÃO — Logo do cliente na marca interna (sidebar), no lugar
-- da logo da FLYNOW
-- =====================================================================
-- Pedido da Mayara, olhando a barra lateral do sistema (print): "aqui eu
-- quero que no lugar da logo da flynow fique a logo do cliente, que ele
-- coloque nas configurações. Onde tem FLYNOW GESTÃO fique o nome do
-- cliente e o onde tem o nome do cliente fique flynow gestão."
--
-- Esta logo é diferente da logo da vitrine pública (catalogo_logo_url,
-- ver sql/029/037) — aquela é especificamente pro cabeçalho do catálogo
-- online (que nem toda empresa usa); esta aqui é a marca do sistema em
-- si (barra lateral), cadastrada em Configurações Gerais → "Dados da
-- empresa", e aparece pra QUALQUER empresa, use ela o catálogo ou não.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.companies add column if not exists logo_sistema_url text;
alter table public.companies add column if not exists logo_sistema_storage_path text;

comment on column public.companies.logo_sistema_url is 'URL pública da logo do cliente mostrada na barra lateral do sistema (em vez da logo da FLYNOW) — cadastrada em Configurações Gerais → Dados da empresa. Null = continua mostrando a logo padrão da FLYNOW. Diferente de catalogo_logo_url, que é só pro cabeçalho da vitrine pública do Catálogo Online.';
comment on column public.companies.logo_sistema_storage_path is 'Caminho do arquivo da logo acima dentro do bucket "produtos-fotos" do Storage — guardado só pra conseguir apagar o arquivo antigo quando uma logo nova é enviada, ou quando a logo é removida.';
