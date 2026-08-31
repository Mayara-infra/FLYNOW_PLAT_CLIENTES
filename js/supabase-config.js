/* =====================================================================
   FLYNOW GESTÃO — Configuração de conexão com o banco de dados (Supabase)
   ---------------------------------------------------------------------
   PREENCHA os dois valores abaixo com os dados do SEU projeto Supabase:

   1. Crie uma conta gratuita em https://supabase.com e um novo projeto.
   2. No projeto, rode o script em /sql/001_etapa1_login_empresa_seguranca.sql
      (Menu "SQL Editor" → New query → cole o conteúdo → Run).
   3. Em "Project Settings" → "API", copie:
        - "Project URL"        → cole em SUPABASE_URL abaixo
        - "anon public" key    → cole em SUPABASE_ANON_KEY abaixo
      (a chave "anon" é pública por natureza — protegida pelas regras de
      Row Level Security do banco, não precisa ser tratada como segredo).
   4. Crie a primeira empresa e o primeiro usuário administrador (veja
      instruções no README) antes de tentar fazer login.
   ===================================================================== */

const SUPABASE_URL = 'COLE_AQUI_A_URL_DO_SEU_PROJETO_SUPABASE';
const SUPABASE_ANON_KEY = 'COLE_AQUI_A_CHAVE_ANON_PUBLIC_DO_SEU_PROJETO_SUPABASE';

const SUPABASE_CONFIGURADO = !!(
  SUPABASE_URL && SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes('COLE_AQUI') && !SUPABASE_ANON_KEY.includes('COLE_AQUI')
);

const supabaseClient = SUPABASE_CONFIGURADO
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    })
  : null;
