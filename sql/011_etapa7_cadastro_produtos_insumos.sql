-- =====================================================================
-- FLYNOW GESTÃO — Etapa 7.2: Cadastro de produtos e insumos
-- =====================================================================
-- Única mudança de BANCO desta sub-etapa: a policy que faltava para o
-- Gerente conseguir editar a "Função" de um Colaborador da própria
-- empresa (identificada como pendência já na Etapa 7.1). O resto desta
-- sub-etapa é só tela (tipo de produto, estoque mínimo/máximo, saldo
-- de insumo, busca) — sem mudança de estrutura de banco.
--
-- Hoje a única policy de UPDATE em "users" é "users_update_self" (cada
-- pessoa só edita o próprio cadastro) — por isso o Gerente não
-- conseguiria salvar a função de um Colaborador sem esta policy nova.
--
-- Segurança: esta policy é aditiva (Postgres combina policies
-- permissivas com OR) e propositalmente restrita nos dois lados —
-- USING (quem pode ser alvo) e WITH CHECK (o que o resultado da
-- edição tem que continuar sendo):
--   - só o Gerente (company_admin) da MESMA empresa do usuário alvo;
--   - o alvo tem que ser (antes E depois da edição) um Colaborador
--     (company_user) da própria empresa do Gerente.
-- Ou seja: um Gerente não consegue, por esta policy, promover um
-- Colaborador a Gerente (o WITH CHECK exige papel='company_user' no
-- resultado), nem mover um usuário para outra empresa (exige
-- company_id = a própria empresa do Gerente nos dois lados), nem
-- editar outro Gerente ou o Admin FLYNOW.
--
-- Esta migration NÃO apaga nem altera nenhuma linha das Etapas
-- anteriores. É seguro rodar mais de uma vez.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute.
-- =====================================================================

drop policy if exists users_update_gerente on public.users;
create policy users_update_gerente on public.users
  for update
  using (
    public.current_papel() = 'company_admin'
    and company_id = public.current_company_id()
    and papel = 'company_user'
  )
  with check (
    public.current_papel() = 'company_admin'
    and company_id = public.current_company_id()
    and papel = 'company_user'
  );
