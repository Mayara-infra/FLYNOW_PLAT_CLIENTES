/* =====================================================================
   FLYNOW GESTÃO — api/excluir-usuario.js
   ---------------------------------------------------------------------
   Função de SERVIDOR (roda no Vercel, nunca no navegador) — irmã de
   api/criar-usuario.js, mesmo padrão e mesmas garantias de segurança
   (só ela tem acesso à service role key, valida quem está chamando e
   confere permissão antes de fazer qualquer coisa).

   Pedido da usuária: "preciso que nos usuarios o gerente e admin tenha
   a opção de excluir usuarios" — Gerente (company_admin) e Admin FLYNOW
   (flynow_admin) precisam conseguir excluir um usuário.

   REGRAS DE PERMISSÃO:
     - Ninguém pode excluir a si mesmo (evita "se trancar para fora" do
       próprio sistema por engano).
     - Gerente (company_admin) só pode excluir um Colaborador (company_user)
       da PRÓPRIA empresa — nunca outro Gerente, nunca um Admin FLYNOW.
       (mesma restrição espelhada de api/criar-usuario.js: Gerente só cria
       Colaborador, então só desfaz o que ele mesmo tem permissão de criar).
     - Admin FLYNOW (flynow_admin) pode excluir qualquer Gerente ou
       Colaborador de qualquer empresa.

   O QUE ACONTECE COM OS DADOS DO USUÁRIO EXCLUÍDO:
   Excluir o login (auth.users) apaga em cascata a linha correspondente
   em public.users (FK "on delete cascade", sql/001_...). Mas os
   lançamentos que essa pessoa criou (entradas, saídas, fichas técnicas
   — coluna "criado_por") NÃO são apagados: a FK dessas colunas é
   "on delete set null" (sql/009_...), então o registro financeiro
   continua existindo, só perde a referência de quem o criou. Mesmo
   princípio de "nunca perder dado financeiro" já usado em vendas/
   contratos/caixinhas.
   ===================================================================== */

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error('[api/excluir-usuario] Variáveis de ambiente ausentes: SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY não configuradas no Vercel.');
    res.status(500).json({ error: 'O servidor ainda não foi configurado (variáveis de ambiente do Supabase ausentes).' });
    return;
  }

  // ---------------------------------------------------------------
  // 1. Quem está chamando?
  // ---------------------------------------------------------------
  const authHeader = req.headers['authorization'] || '';
  const callerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!callerToken) {
    res.status(401).json({ error: 'Não autenticado.' });
    return;
  }

  let callerAuthUser;
  try {
    const respUser = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${callerToken}` }
    });
    if (!respUser.ok) {
      res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
      return;
    }
    callerAuthUser = await respUser.json();
  } catch (e) {
    console.error('[api/excluir-usuario] Falha ao validar token do usuário:', e);
    res.status(502).json({ error: 'Não foi possível validar sua sessão agora. Tente novamente.' });
    return;
  }

  let callerPerfil;
  try {
    const respPerfil = await fetch(
      `${SUPABASE_URL}/rest/v1/users?id=eq.${callerAuthUser.id}&select=id,papel,company_id`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } }
    );
    const linhas = await respPerfil.json();
    callerPerfil = Array.isArray(linhas) ? linhas[0] : null;
  } catch (e) {
    console.error('[api/excluir-usuario] Falha ao buscar perfil do solicitante:', e);
    res.status(502).json({ error: 'Não foi possível confirmar sua permissão agora. Tente novamente.' });
    return;
  }
  if (!callerPerfil) {
    res.status(403).json({ error: 'Seu login não está vinculado a nenhuma empresa cadastrada.' });
    return;
  }

  // ---------------------------------------------------------------
  // 2. Quem vai ser excluído, e o solicitante tem permissão?
  // ---------------------------------------------------------------
  const body = req.body || {};
  const userId = (body.userId || '').trim();
  if (!userId) {
    res.status(400).json({ error: 'Informe o usuário a excluir.' });
    return;
  }
  if (userId === callerAuthUser.id) {
    res.status(400).json({ error: 'Você não pode excluir seu próprio usuário.' });
    return;
  }

  let alvoPerfil;
  try {
    const respAlvo = await fetch(
      `${SUPABASE_URL}/rest/v1/users?id=eq.${userId}&select=id,papel,company_id,nome`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } }
    );
    const linhas = await respAlvo.json();
    alvoPerfil = Array.isArray(linhas) ? linhas[0] : null;
  } catch (e) {
    console.error('[api/excluir-usuario] Falha ao buscar perfil do usuário-alvo:', e);
    res.status(502).json({ error: 'Não foi possível confirmar os dados deste usuário agora. Tente novamente.' });
    return;
  }
  if (!alvoPerfil) {
    res.status(404).json({ error: 'Usuário não encontrado (pode já ter sido excluído).' });
    return;
  }

  const chamadorEhFlynowAdmin = callerPerfil.papel === 'flynow_admin';
  const chamadorEhGerente = callerPerfil.papel === 'company_admin';

  if (chamadorEhFlynowAdmin) {
    // Admin FLYNOW pode excluir qualquer Gerente ou Colaborador de qualquer empresa.
  } else if (chamadorEhGerente) {
    if (alvoPerfil.company_id !== callerPerfil.company_id) {
      res.status(403).json({ error: 'Você só pode excluir usuários da sua própria empresa.' });
      return;
    }
    if (alvoPerfil.papel !== 'company_user') {
      res.status(403).json({ error: 'Como Gerente, você só pode excluir Colaboradores — não outro Gerente ou Admin FLYNOW.' });
      return;
    }
  } else {
    res.status(403).json({ error: 'Você não tem permissão para excluir usuários.' });
    return;
  }

  // ---------------------------------------------------------------
  // 3. Exclui o login (cascade apaga o perfil; "criado_por" só fica nulo).
  // ---------------------------------------------------------------
  try {
    const respDelete = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` }
    });
    if (!respDelete.ok) {
      const err = await respDelete.text();
      console.error('[api/excluir-usuario] Falha ao excluir login:', err);
      res.status(502).json({ error: 'Não foi possível excluir este usuário agora. Tente novamente.' });
      return;
    }
    res.status(200).json({ ok: true, userId });
  } catch (e) {
    console.error('[api/excluir-usuario] Erro inesperado:', e);
    res.status(500).json({ error: 'Erro inesperado ao excluir o usuário. Tente novamente.' });
  }
}
