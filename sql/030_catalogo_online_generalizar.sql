-- FLYNOW GESTÃO — Catálogo Online: deixa de ser piloto restrito à VK Shoes
-- (Fase 4, parte 38)
--
-- O Catálogo Online (fichas_tecnicas com fotos/descrição/tamanhos + vitrine
-- pública em vw_catalogo_publico) sempre foi construído dentro do modelo
-- multiempresa padrão do sistema — nenhuma empresa nunca foi bloqueada por
-- código ou por RLS de usar o recurso. "Piloto: só VK Shoes por enquanto"
-- era só uma frase no comentário da coluna (documentação), não uma trava
-- de fato: qualquer empresa cliente já podia (e pode) ativar o catálogo
-- sozinha em Configurações → Catálogo Online, com seu próprio slug/WhatsApp/
-- logo/cores.
--
-- Esta migração não muda nenhuma coluna, tabela, view, policy ou dado —
-- só atualiza o texto do "comment on column" pra não falar mais em piloto,
-- já que a usuária pediu pra deixar isso claro: o catálogo é um recurso
-- padrão do FLYNOW GESTÃO, aberto a qualquer empresa, de qualquer ramo
-- (calçados, roupas, alimentos, doces etc.) — ver sql/025 pra entender por
-- que a variação de tamanho (33 a 44) continua específica de calçados por
-- ora.

comment on column public.companies.catalogo_ativo is 'true = esta empresa tem o catálogo online habilitado. Recurso padrão do sistema, disponível para qualquer empresa cliente, de qualquer ramo — não é restrito a nenhum cliente específico.';

comment on column public.companies.catalogo_slug is 'Identificador curto usado na URL pública do catálogo (ex: "minha-loja"). Único entre todas as empresas.';

comment on view public.vw_catalogo_publico is 'Vitrine pública do catálogo online — Etapa C/D + branding (logo/cores, Fase 4 parte 37). Único ponto de leitura sem login. Nunca expõe estoque exato (só disponível sim/não por tamanho), custo ou dado interno. O filtro catalogo_ativo/visivel_catalogo já está embutido na própria view. Disponível para qualquer empresa cliente que ativar o catálogo em Configurações.';
