/* =====================================================================
   FLYNOW GESTÃO — api/criar-usuario.js (Etapa 6.2)
   ---------------------------------------------------------------------
   Função de SERVIDOR (roda no Vercel, nunca no navegador). É a única
   parte do sistema que tem acesso à "service role key" do Supabase —
   a chave que consegue criar logins de verdade (auth.users). Essa
   chave fica só aqui, guardada como variável de ambiente no painel do
   Vercel (SUPABASE_SERVICE_ROLE_KEY) — nunca aparece em nenhum arquivo
   de código, nunca vai para o GitHub, nunca chega ao navegador de
   ninguém.

   O QUE ESTA FUNÇÃO FAZ, passo a passo:
     1. Confirma quem está pedindo (valida o token de login de quem
        chamou, usando o próprio Supabase Auth).
     2. Confere se essa pessoa TEM PERMISSÃO para o que está pedindo:
          - Criar uma empresa nova + primeiro usuário (Gerente):
            só quem é flynow_admin.
          - Criar um usuário numa empresa que já existe:
            flynow_admin (qualquer empresa, qualquer papel) OU
            Gerente (company_admin) da PRÓPRIA empresa, e só podendo
            criar Atendente de caixa (nunca outro Gerente).
     3. Só depois de aprovar, cria o login (auth.users) e o perfil
        (public.users) — se o passo do perfil falhar por qualquer
        motivo, desfaz o login criado, para nunca deixar um login
        "fantasma" sem empresa/papel.

   Não depende de nenhuma biblioteca externa (sem npm/package.json) —
   fala direto com a API HTTP do Supabase usando fetch, que já vem
   pronto no Node.js do Vercel. Isso mantém o projeto exatamente como
   já era (só arquivos, sem instalação nenhuma).

   IMPORTANTE (formato do arquivo): como este projeto não tem
   package.json, o Node.js trata todo ".js" como CommonJS por padrão —
   por isso "module.exports" abaixo, e não "export default" (que exige
   um package.json com "type":"module" para funcionar). Não trocar essa
   linha sem adicionar um package.json — senão o Vercel quebra com
   "Unexpected token 'export'" ao rodar a função.
   ===================================================================== */

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error('[api/criar-usuario] Variáveis de ambiente ausentes: SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY não configuradas no Vercel.');
    res.status(500).json({ error: 'O servidor ainda não foi configurado (variáveis de ambiente do Supabase ausentes). Veja o README, seção "Etapa 6.2".' });
    return;
  }

  // ---------------------------------------------------------------
  // 1. Quem está chamando? (valida o token de login enviado pela tela)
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
    console.error('[api/criar-usuario] Falha ao validar token do usuário:', e);
    res.status(502).json({ error: 'Não foi possível validar sua sessão agora. Tente novamente.' });
    return;
  }

  // Busca o perfil (papel + empresa) do usuário que está chamando,
  // direto pela REST API com a service role (ignora RLS de propósito
  // aqui — quem decide a permissão é ESTA função, não uma policy).
  let callerPerfil;
  try {
    const respPerfil = await fetch(
      `${SUPABASE_URL}/rest/v1/users?id=eq.${callerAuthUser.id}&select=id,papel,company_id`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } }
    );
    const linhas = await respPerfil.json();
    callerPerfil = Array.isArray(linhas) ? linhas[0] : null;
  } catch (e) {
    console.error('[api/criar-usuario] Falha ao buscar perfil do solicitante:', e);
    res.status(502).json({ error: 'Não foi possível confirmar sua permissão agora. Tente novamente.' });
    return;
  }
  if (!callerPerfil) {
    res.status(403).json({ error: 'Seu login não está vinculado a nenhuma empresa cadastrada.' });
    return;
  }

  // ---------------------------------------------------------------
  // 2. O que está sendo pedido, e a pessoa tem permissão?
  // ---------------------------------------------------------------
  const body = req.body || {};
  const nome = (body.nome || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const senha = body.senha || '';
  const novaEmpresa = body.novaEmpresa || null; // { nome, faturamentoMedioMensal, segmentoNegocio } — opcional
  let companyId = body.companyId || null;
  let papelNovoUsuario = body.papel || 'company_user';

  if (!nome || !email || !senha) {
    res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
    return;
  }
  if (senha.length < 6) {
    res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres.' });
    return;
  }

  const chamadorEhFlynowAdmin = callerPerfil.papel === 'flynow_admin';
  const chamadorEhGerente = callerPerfil.papel === 'company_admin';

  if (novaEmpresa) {
    // Caso 1: criar uma EMPRESA NOVA + o primeiro usuário dela (Gerente).
    // Só a equipe FLYNOW pode fazer isso.
    if (!chamadorEhFlynowAdmin) {
      res.status(403).json({ error: 'Só a equipe FLYNOW pode cadastrar uma empresa nova.' });
      return;
    }
    if (!novaEmpresa.nome || !novaEmpresa.nome.trim()) {
      res.status(400).json({ error: 'Informe o nome da nova empresa.' });
      return;
    }
    // O primeiro usuário de uma empresa nova é sempre Gerente — não faz
    // sentido uma empresa nascer só com um Atendente de caixa e ninguém
    // com acesso completo.
    papelNovoUsuario = 'company_admin';
  } else {
    // Caso 2: criar um usuário numa empresa que JÁ EXISTE.
    if (!companyId) {
      res.status(400).json({ error: 'Informe a empresa do novo usuário.' });
      return;
    }
    if (chamadorEhFlynowAdmin) {
      // Equipe FLYNOW pode criar em qualquer empresa, com qualquer papel
      // (útil para provisionar o Gerente de uma empresa que já existe
      // sem Gerente, por exemplo). Usa o papel que veio no pedido.
      if (papelNovoUsuario !== 'company_admin' && papelNovoUsuario !== 'company_user') {
        res.status(400).json({ error: 'Papel inválido.' });
        return;
      }
    } else if (chamadorEhGerente) {
      // Gerente só cria dentro da PRÓPRIA empresa, e só Atendente de
      // caixa — nunca outro Gerente, nunca flynow_admin (mesma regra
      // que já está garantida no banco pela policy users_insert, esta
      // checagem aqui é a mesma regra reforçada na aplicação).
      if (companyId !== callerPerfil.company_id) {
        res.status(403).json({ error: 'Você só pode criar usuários dentro da sua própria empresa.' });
        return;
      }
      papelNovoUsuario = 'company_user';
    } else {
      res.status(403).json({ error: 'Você não tem permissão para criar usuários.' });
      return;
    }
  }

  // ---------------------------------------------------------------
  // 3. Cria a empresa (se for o caso), o login e o perfil.
  // ---------------------------------------------------------------
  const headersEscrita = {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation'
  };

  try {
    if (novaEmpresa) {
      const respEmpresa = await fetch(`${SUPABASE_URL}/rest/v1/companies`, {
        method: 'POST',
        headers: headersEscrita,
        body: JSON.stringify({
          nome: novaEmpresa.nome.trim(),
          status: novaEmpresa.status || 'teste',
          faturamento_medio_mensal: novaEmpresa.faturamentoMedioMensal ?? null,
          segmento_negocio: novaEmpresa.segmentoNegocio || null
        })
      });
      if (!respEmpresa.ok) {
        const err = await respEmpresa.text();
        console.error('[api/criar-usuario] Falha ao criar empresa:', err);
        res.status(502).json({ error: 'Não foi possível cadastrar a empresa agora.' });
        return;
      }
      const empresaCriada = (await respEmpresa.json())[0];
      companyId = empresaCriada.id;
    }

    // Cria o login (auth.users) via API administrativa do Supabase.
    const respAuthUser = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: headersEscrita,
      body: JSON.stringify({ email, password: senha, email_confirm: true, user_metadata: { nome } })
    });
    const authUserJson = await respAuthUser.json();
    if (!respAuthUser.ok) {
      const msg = (authUserJson && authUserJson.msg) || (authUserJson && authUserJson.message) || 'Não foi possível criar o login.';
      const jaExiste = /already.*registered|already.*exists/i.test(msg);
      res.status(jaExiste ? 409 : 502).json({ error: jaExiste ? 'Já existe um login cadastrado com este e-mail.' : msg });
      return;
    }
    const novoAuthUserId = authUserJson.id;

    // Cria o perfil (public.users) — é isso que liga o login a uma
    // empresa e a um papel. Sem esta linha, o login existe mas fica
    // "órfão" (a tela de login já bloqueia esse caso, mas evitamos
    // deixar isso acontecer).
    const respPerfilNovo = await fetch(`${SUPABASE_URL}/rest/v1/users`, {
      method: 'POST',
      headers: headersEscrita,
      body: JSON.stringify({ id: novoAuthUserId, company_id: companyId, nome, email, papel: papelNovoUsuario })
    });
    if (!respPerfilNovo.ok) {
      const err = await respPerfilNovo.text();
      console.error('[api/criar-usuario] Falha ao criar perfil — desfazendo o login criado. Detalhe:', err);
      // Desfaz o login para não deixar um usuário "fantasma" sem perfil.
      await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${novoAuthUserId}`, {
        method: 'DELETE',
        headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` }
      }).catch(()=>{});
      res.status(502).json({ error: 'Não foi possível concluir o cadastro do usuário agora. Nada foi criado — tente novamente.' });
      return;
    }

    res.status(200).json({ ok: true, userId: novoAuthUserId, companyId, papel: papelNovoUsuario });
  } catch (e) {
    console.error('[api/criar-usuario] Erro inesperado:', e);
    res.status(500).json({ error: 'Erro inesperado ao criar o usuário. Tente novamente.' });
  }
}
