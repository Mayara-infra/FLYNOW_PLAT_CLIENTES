/* =====================================================================
   FLYNOW GESTÃO — api/excluir-empresa.js (Fase 4, parte 53)
   ---------------------------------------------------------------------
   Função de SERVIDOR (roda no Vercel, nunca no navegador) — irmã de
   api/criar-usuario.js e api/excluir-usuario.js, mesmo padrão e mesmas
   garantias de segurança (só ela tem acesso à service role key, valida
   quem está chamando e confere permissão antes de fazer qualquer coisa).

   Pedido da usuária, com um print do Admin Flynow → Empresas cheio de
   linhas duplicadas/de teste (várias "Donana", "Flynow"/"FLYNOW", 0
   usuários): "quero conseguir excluir contas inativas".

   REGRAS DE PERMISSÃO:
     - Só Admin FLYNOW (flynow_admin) pode excluir uma empresa — nunca
       Gerente nem Colaborador, de nenhuma empresa (nem da própria).

   PRÉ-REQUISITO (protegido em 2 camadas — aqui E no banco):
     A empresa só pode ser excluída se NÃO tiver mais nenhum usuário
     vinculado. Isso já é garantido no banco por
     "public.users.company_id references public.companies(id)
     on delete restrict" (sql/001) — mas checamos aqui antes de tentar,
     pra devolver uma mensagem clara ("exclua os usuários primeiro") em
     vez de um erro cru de violação de chave estrangeira. Excluir os
     usuários é feito à parte, um por um, pela tela de detalhe da
     empresa (botão que já existe, ver api/excluir-usuario.js) — de
     propósito: nunca uma ação em massa escondida atrás de "excluir
     empresa", sempre uma decisão explícita por usuário.

   O QUE ACONTECE COM OS DADOS DA EMPRESA EXCLUÍDA:
   Todas as outras tabelas (entradas, saídas, fichas técnicas, vendas,
   clientes, contratos, caixinhas, etc.) têm "company_id ... on delete
   cascade" (ver qualquer sql/0xx) — excluir a linha de "companies"
   apaga em cascata TODOS os dados daquela empresa, em todas as tabelas,
   de uma vez. É permanente e não pode ser desfeito — por isso a tela
   exige duas confirmações antes de chamar esta função (mesmo padrão já
   usado em "Apagar todos os dados desta empresa", em Configurações →
   Zona de risco).

   LIMITAÇÃO CONHECIDA (documentada, não resolvida aqui): arquivos já
   enviados para o Supabase Storage (fotos de produtos, logo da vitrine)
   NÃO são apagados por este cascade — só as linhas do banco. Ficam
   órfãos no Storage. Limpeza de Storage em massa fica para uma etapa
   futura, se a FLYNOW precisar.
   ===================================================================== */

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error('[api/excluir-empresa] Variáveis de ambiente ausentes: SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY não configuradas no Vercel.');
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
    console.error('[api/excluir-empresa] Falha ao validar token do usuário:', e);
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
    console.error('[api/excluir-empresa] Falha ao buscar perfil do solicitante:', e);
    res.status(502).json({ error: 'Não foi possível confirmar sua permissão agora. Tente novamente.' });
    return;
  }
  if (!callerPerfil || callerPerfil.papel !== 'flynow_admin') {
    res.status(403).json({ error: 'Você não tem permissão para excluir uma empresa.' });
    return;
  }

  // ---------------------------------------------------------------
  // 2. Qual empresa, e ela já está sem nenhum usuário?
  // ---------------------------------------------------------------
  const body = req.body || {};
  const companyId = (body.companyId || '').trim();
  if (!companyId) {
    res.status(400).json({ error: 'Informe a empresa a excluir.' });
    return;
  }

  let empresa;
  try {
    const respEmpresa = await fetch(
      `${SUPABASE_URL}/rest/v1/companies?id=eq.${companyId}&select=id,nome`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } }
    );
    const linhas = await respEmpresa.json();
    empresa = Array.isArray(linhas) ? linhas[0] : null;
  } catch (e) {
    console.error('[api/excluir-empresa] Falha ao buscar a empresa:', e);
    res.status(502).json({ error: 'Não foi possível confirmar os dados desta empresa agora. Tente novamente.' });
    return;
  }
  if (!empresa) {
    res.status(404).json({ error: 'Empresa não encontrada (pode já ter sido excluída).' });
    return;
  }

  let qtdUsuarios;
  try {
    const respUsuarios = await fetch(
      `${SUPABASE_URL}/rest/v1/users?company_id=eq.${companyId}&select=id`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } }
    );
    const linhas = await respUsuarios.json();
    qtdUsuarios = Array.isArray(linhas) ? linhas.length : 0;
  } catch (e) {
    console.error('[api/excluir-empresa] Falha ao checar usuários da empresa:', e);
    res.status(502).json({ error: 'Não foi possível confirmar se a empresa ainda tem usuários. Tente novamente.' });
    return;
  }
  if (qtdUsuarios > 0) {
    res.status(409).json({ error: `Esta empresa ainda tem ${qtdUsuarios} usuário(s) vinculado(s). Exclua os usuários dela primeiro (na tela de detalhe da empresa) antes de excluir a empresa.` });
    return;
  }

  // ---------------------------------------------------------------
  // 3. Exclui a empresa — cascade apaga todos os dados dela em todas
  //    as tabelas (entradas, saídas, fichas, vendas, clientes...).
  // ---------------------------------------------------------------
  try {
    const respDelete = await fetch(`${SUPABASE_URL}/rest/v1/companies?id=eq.${companyId}`, {
      method: 'DELETE',
      headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` }
    });
    if (!respDelete.ok) {
      const err = await respDelete.text();
      console.error('[api/excluir-empresa] Falha ao excluir a empresa:', err);
      res.status(502).json({ error: 'Não foi possível excluir esta empresa agora. Tente novamente.' });
      return;
    }
    res.status(200).json({ ok: true, companyId, nome: empresa.nome });
  } catch (e) {
    console.error('[api/excluir-empresa] Erro inesperado:', e);
    res.status(500).json({ error: 'Erro inesperado ao excluir a empresa. Tente novamente.' });
  }
}
