-- =====================================================================
-- FLYNOW GESTÃO — Liberar Categorias, Vendas, Cartões e Catálogo para
-- o Colaborador (Atendente de caixa / papel "company_user")
-- =====================================================================
-- Pedido da Mayara: "Eu preciso liberar as categorias, vendas, cartões
-- e catálogo para o perfil de colaborador".
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CATEGORIAS, VENDAS (orcamentos) E CARTÕES — nenhuma mudança de
-- política precisa aqui.
-- ---------------------------------------------------------------------
-- Checado contra o estado real do banco antes de escrever esta
-- migration, pra não supor nada:
--   - categorias: a policy "categorias_all" (Etapa 2) nunca teve
--     restrição por papel — já é "company_id = current_company_id()",
--     qualquer papel da empresa. Nada a fazer.
--   - orcamentos / orcamentos_itens ("Vendas" no menu): as policies
--     "orcamentos_all" / "orcamentos_itens_all" (migration 043) também
--     nunca tiveram restrição por papel. Nada a fazer.
--   - cartoes / compras_cartao ("Cartões" no menu): as policies
--     "cartoes_all" / "compras_cartao_all" (migration 023) idem — sem
--     restrição por papel. Nada a fazer.
--
-- O único bloqueio que essas 3 telas tinham para o Colaborador era o
-- "reforço visual" do front-end (ATENDENTE_ROTAS_PERMITIDAS, em
-- js/app.js) — ajustado junto com esta migration (fora do banco).
-- O banco em si já sempre permitiu leitura e escrita nessas 3 telas
-- para qualquer papel da empresa.

-- ---------------------------------------------------------------------
-- 2. CATÁLOGO — aqui sim existe um bloqueio real no banco: toda
-- configuração do Catálogo Online (cor, logo, slogan, ativar/desativar,
-- frete, WhatsApp etc.) é salva na própria linha da empresa, na tabela
-- "companies" (Store.updateMeta) — e a policy "companies_update"
-- (Etapa 1) permite UPDATE só para quem é 'company_admin' (Gerente).
--
-- "companies" também guarda campos que NÃO são do Catálogo e que
-- continuam sendo só do Gerente: identidade da empresa (nome, CNPJ,
-- endereço completo), faturamento médio, saldo inicial de caixa (usado
-- no Dashboard/Financeiro), plano/plan_id, logo do SISTEMA (menu lateral
-- — diferente da logo do Catálogo) e a personalização de abas ocultas
-- do menu.
--
-- Por isso, em vez de simplesmente liberar UPDATE geral em "companies"
-- para o Colaborador (o que vazaria esses campos sensíveis), o ajuste
-- é em duas partes:
--   2.1) a policy de UPDATE passa a aceitar também 'company_user';
--   2.2) um gatilho novo barra, na marra, qualquer tentativa do
--        Colaborador de alterar um campo que NÃO é do Catálogo Online
--        — mesmo que algum código futuro mande esse campo por engano.
--        Isso segue o mesmo princípio já usado no projeto inteiro:
--        nunca confiar só na tela, o banco tem que garantir de verdade.

-- 2.1 Policy de UPDATE: company_admin (Gerente) continua podendo
-- alterar qualquer campo; company_user (Colaborador) passa a poder
-- fazer UPDATE também — o que ele pode de fato mudar é limitado pelo
-- gatilho abaixo, não por esta policy.
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update
  using (id = public.current_company_id() and public.current_papel() in ('company_admin', 'company_user'))
  with check (id = public.current_company_id() and public.current_papel() in ('company_admin', 'company_user'));

-- 2.2 Gatilho: compara OLD x NEW e, se o papel for 'company_user',
-- bloqueia a transação inteira (RAISE EXCEPTION) caso qualquer campo
-- fora da lista de campos do Catálogo Online tenha sido alterado.
-- Lista de campos do Catálogo Online liberados para o Colaborador
-- (os mesmos usados por js/render-catalogo.js via Store.updateMeta):
-- catalogo_ativo, catalogo_slug, whatsapp_catalogo, catalogo_logo_url,
-- catalogo_logo_storage_path, catalogo_cor_primaria,
-- catalogo_cor_secundaria, catalogo_slogan, catalogo_logo_pos_x,
-- catalogo_logo_pos_y, catalogo_logo_escala, catalogo_permite_retirada.
-- Todo o resto da tabela (identidade da empresa, CNPJ, endereço,
-- faturamento, saldo inicial de caixa, plano, logo do sistema, abas
-- ocultas do menu) continua travado para esse papel.
create or replace function public.tg_bloquear_campos_nao_catalogo_atendente()
returns trigger language plpgsql as $$
begin
  if public.current_papel() = 'company_user' then
    if new.id is distinct from old.id
       or new.nome is distinct from old.nome
       or new.status is distinct from old.status
       or new.plano is distinct from old.plano
       or new.plan_id is distinct from old.plan_id
       or new.faturamento_medio_mensal is distinct from old.faturamento_medio_mensal
       or new.segmento_negocio is distinct from old.segmento_negocio
       or new.saldo_inicial_caixa is distinct from old.saldo_inicial_caixa
       or new.saldo_inicial_data is distinct from old.saldo_inicial_data
       or new.saldo_inicial_atualizado_em is distinct from old.saldo_inicial_atualizado_em
       or new.abas_ocultas is distinct from old.abas_ocultas
       or new.logo_sistema_url is distinct from old.logo_sistema_url
       or new.logo_sistema_storage_path is distinct from old.logo_sistema_storage_path
       or new.cnpj is distinct from old.cnpj
       or new.endereco_cep is distinct from old.endereco_cep
       or new.endereco_rua is distinct from old.endereco_rua
       or new.endereco_numero is distinct from old.endereco_numero
       or new.endereco_complemento is distinct from old.endereco_complemento
       or new.endereco_bairro is distinct from old.endereco_bairro
       or new.endereco_cidade is distinct from old.endereco_cidade
       or new.endereco_estado is distinct from old.endereco_estado
       or new.criado_em is distinct from old.criado_em
    then
      raise exception 'Colaborador (Atendente de caixa) só pode alterar as configurações do Catálogo Online. Os demais campos de Configurações só podem ser alterados pelo Gerente.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_companies_bloquear_campos_atendente on public.companies;
create trigger trg_companies_bloquear_campos_atendente before update on public.companies
  for each row execute function public.tg_bloquear_campos_nao_catalogo_atendente();

-- =====================================================================
-- FIM. Depois de rodar esta migration, o Colaborador consegue usar
-- Categorias, Vendas, Cartões e Catálogo normalmente (o front-end foi
-- ajustado junto, em js/app.js — ATENDENTE_NAV_GROUPS e
-- ATENDENTE_ROTAS_PERMITIDAS). As telas que continuavam bloqueadas
-- antes desta mudança (Custos Fixos, Taxas, Planejado x Realizado,
-- Metas, Reservas, Contratos, as 4 Caixinhas, Dashboard, Configurações
-- Gerais) continuam exatamente como estavam — nada nesta migration
-- afeta essas áreas.
-- =====================================================================
