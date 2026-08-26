/* =====================================================================
   Testes da Etapa 6.2 — Usuários por empresa (Gerente + Atendente de
   caixa) + criação de empresa/usuário direto da plataforma.

   Duas partes, como nos testes das etapas anteriores:
   1. api/criar-usuario.js — a peça mais sensível de segurança desta
      etapa (decide quem pode criar login de quem). Testada aqui
      chamando a própria função com um `fetch` global falso que
      inspeciona a URL pedida e devolve uma resposta fake — sem
      precisar de Supabase de verdade.
   2. Store/AdminStore (js/store.js, js/store-admin.js) — a parte que
      chama a função de servidor pelo navegador. Testada com o mesmo
      padrão de banco falso das etapas anteriores (vm + supabaseClient
      fake), acrescentando um `fetch` global falso também.

   NÃO testa RLS real nem o comportamento de verdade do Vercel — isso
   só um projeto Supabase + deploy reais permitem (roteiro de teste
   manual no README, seção Etapa 6.2).
   ===================================================================== */
const assert = require('assert');
const path = require('path');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* =====================================================================
   PARTE 1 — api/criar-usuario.js
   ===================================================================== */
async function testarApiCriarUsuario(){
  process.env.SUPABASE_URL = 'https://fake.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key';

  const handler = require(path.join(__dirname, '..', 'api', 'criar-usuario.js'));

  // Banco falso: usuários já existentes (por papel) e empresas já criadas.
  const usersDb = [
    { id: 'flynow-admin-1', papel: 'flynow_admin', company_id: 'comp-flynow' },
    { id: 'gerente-donana', papel: 'company_admin', company_id: 'comp-donana' },
    { id: 'gerente-outraempresa', papel: 'company_admin', company_id: 'comp-outra' },
    { id: 'atendente-donana', papel: 'company_user', company_id: 'comp-donana' }
  ];
  let companiesDb = [];
  let novosAuthUsers = [];
  let novosPerfis = [];
  let authUsersDeletados = [];
  let proximoAuthId = 1;
  // Controla se o próximo insert em public.users deve falhar (para testar o "desfaz o login" quando o perfil não é criado).
  let forcarFalhaInsertPerfil = false;

  function fakeFetch(url, opts){
    opts = opts || {};
    const token = (opts.headers && opts.headers.Authorization) ? opts.headers.Authorization.replace('Bearer ', '') : null;

    // 1. Validação do token de quem chamou (GET /auth/v1/user)
    if(url.endsWith('/auth/v1/user')){
      const chamador = usersDb.find(u => `token-${u.id}` === token);
      if(!chamador) return Promise.resolve({ ok:false, status:401, json: async()=>({}) });
      return Promise.resolve({ ok:true, json: async()=>({ id: chamador.id }) });
    }
    // 2. Busca do perfil do chamador (GET /rest/v1/users?id=eq....)
    if(url.includes('/rest/v1/users?id=eq.')){
      const id = url.split('id=eq.')[1].split('&')[0];
      const perfil = usersDb.find(u=>u.id===id);
      return Promise.resolve({ ok:true, json: async()=> perfil ? [perfil] : [] });
    }
    // 3. Criação de empresa (POST /rest/v1/companies)
    if(url.endsWith('/rest/v1/companies') && opts.method==='POST'){
      const body = JSON.parse(opts.body);
      const nova = { id: `comp-nova-${companiesDb.length+1}`, ...body };
      companiesDb.push(nova);
      return Promise.resolve({ ok:true, json: async()=>[nova] });
    }
    // 4. Criação do login (POST /auth/v1/admin/users)
    if(url.endsWith('/auth/v1/admin/users') && opts.method==='POST'){
      const body = JSON.parse(opts.body);
      if(novosAuthUsers.some(u=>u.email===body.email) || usersDb.some(u=>u.email===body.email)){
        return Promise.resolve({ ok:false, status:422, json: async()=>({ msg:'Email already registered' }) });
      }
      const novo = { id: `auth-novo-${proximoAuthId++}`, email: body.email };
      novosAuthUsers.push(novo);
      return Promise.resolve({ ok:true, json: async()=>novo });
    }
    // 5. Exclusão do login (DELETE /auth/v1/admin/users/:id) — usado no rollback
    if(url.includes('/auth/v1/admin/users/') && opts.method==='DELETE'){
      const id = url.split('/auth/v1/admin/users/')[1];
      authUsersDeletados.push(id);
      novosAuthUsers = novosAuthUsers.filter(u=>u.id!==id);
      return Promise.resolve({ ok:true, json: async()=>({}) });
    }
    // 6. Criação do perfil (POST /rest/v1/users)
    if(url.endsWith('/rest/v1/users') && opts.method==='POST'){
      if(forcarFalhaInsertPerfil){
        return Promise.resolve({ ok:false, status:500, text: async()=>'erro forçado pelo teste' });
      }
      const body = JSON.parse(opts.body);
      novosPerfis.push(body);
      return Promise.resolve({ ok:true, json: async()=>[body] });
    }
    throw new Error('fetch fake não sabe responder a: ' + url);
  }
  global.fetch = fakeFetch;

  function fakeReqRes(body, tokenUserId){
    const req = { method:'POST', headers: tokenUserId ? { authorization: `Bearer token-${tokenUserId}` } : {}, body };
    const res = {
      _status:200, _json:null,
      status(s){ this._status=s; return this; },
      json(j){ this._json=j; return this; }
    };
    return { req, res };
  }

  // ---- Caso: sem token -> 401 ----
  {
    const { req, res } = fakeReqRes({}, null);
    await handler(req, res);
    check('sem token de autenticação -> 401', res._status===401);
  }

  // ---- Caso: método errado -> 405 ----
  {
    const { req, res } = fakeReqRes({}, 'gerente-donana');
    req.method = 'GET';
    await handler(req, res);
    check('método GET (não POST) -> 405', res._status===405);
  }

  // ---- Caso: Atendente (company_user) tentando criar alguém -> 403 ----
  {
    const { req, res } = fakeReqRes({ nome:'X', email:'x@x.com', senha:'123456', companyId:'comp-donana' }, 'atendente-donana');
    await handler(req, res);
    check('Atendente de caixa não pode criar usuário nenhum -> 403', res._status===403);
  }

  // ---- Caso: Gerente da Donana tentando criar usuário em OUTRA empresa -> 403 ----
  {
    const { req, res } = fakeReqRes({ nome:'Espião', email:'espiao@x.com', senha:'123456', companyId:'comp-outra' }, 'gerente-donana');
    await handler(req, res);
    check('Gerente não pode criar usuário fora da própria empresa (isolamento entre empresas) -> 403', res._status===403);
    check('nenhum login foi criado nessa tentativa bloqueada', !novosAuthUsers.some(u=>u.email==='espiao@x.com'));
  }

  // ---- Caso: Gerente da Donana criando Atendente na PRÓPRIA empresa, mas pedindo papel=company_admin -> força para company_user ----
  {
    const { req, res } = fakeReqRes({ nome:'Novo Atendente', email:'atendente2@donana.com', senha:'123456', companyId:'comp-donana', papel:'company_admin' }, 'gerente-donana');
    await handler(req, res);
    check('Gerente criando usuário -> sucesso (200)', res._status===200);
    check('Gerente NÃO consegue criar outro Gerente — papel é forçado para company_user mesmo pedindo company_admin', res._json && res._json.papel==='company_user');
    const perfilCriado = novosPerfis.find(p=>p.email==='atendente2@donana.com');
    check('perfil criado com a empresa correta (isolamento)', !!perfilCriado && perfilCriado.company_id==='comp-donana');
  }

  // ---- Caso: senha curta -> 400 ----
  {
    const { req, res } = fakeReqRes({ nome:'Y', email:'y@donana.com', senha:'123', companyId:'comp-donana' }, 'gerente-donana');
    await handler(req, res);
    check('senha com menos de 6 caracteres -> 400', res._status===400);
  }

  // ---- Caso: e-mail duplicado -> 409 ----
  {
    const { req, res } = fakeReqRes({ nome:'Z', email:'atendente2@donana.com', senha:'123456', companyId:'comp-donana' }, 'gerente-donana');
    await handler(req, res);
    check('e-mail já cadastrado -> 409 (não 500 genérico)', res._status===409);
  }

  // ---- Caso: usuário comum (company_user/company_admin de fora) tentando criar EMPRESA NOVA -> 403 ----
  {
    const { req, res } = fakeReqRes({ nome:'Gerente Novo', email:'gerente@novaempresa.com', senha:'123456', novaEmpresa:{nome:'Empresa Nova'} }, 'gerente-donana');
    await handler(req, res);
    check('Gerente (não FLYNOW) não pode criar empresa nova -> 403', res._status===403);
  }

  // ---- Caso: flynow_admin criando EMPRESA NOVA + primeiro usuário -> sucesso, papel sempre company_admin ----
  {
    const { req, res } = fakeReqRes({ nome:'Dono Novo', email:'dono@empresanova.com', senha:'123456', papel:'company_user', novaEmpresa:{nome:'Empresa Nova LTDA'} }, 'flynow-admin-1');
    await handler(req, res);
    check('flynow_admin cria empresa nova -> sucesso (200)', res._status===200);
    check('primeiro usuário de empresa nova é sempre Gerente, mesmo pedindo Atendente', res._json && res._json.papel==='company_admin');
    check('empresa nova foi realmente criada no banco', companiesDb.some(c=>c.nome==='Empresa Nova LTDA'));
    check('id da empresa devolvido bate com a empresa criada', res._json.companyId === companiesDb.find(c=>c.nome==='Empresa Nova LTDA').id);
  }

  // ---- Caso: falha ao criar o PERFIL depois do login já criado -> desfaz o login (rollback) ----
  {
    forcarFalhaInsertPerfil = true;
    const antesDoTeste = novosAuthUsers.length;
    const { req, res } = fakeReqRes({ nome:'Vai Falhar', email:'vaifalhar@donana.com', senha:'123456', companyId:'comp-donana' }, 'gerente-donana');
    await handler(req, res);
    check('falha ao salvar o perfil -> resposta de erro (não 200)', res._status!==200);
    check('o login criado antes da falha foi desfeito (sem usuário fantasma)', authUsersDeletados.length>0);
    check('nenhum novo login "sobrou" pendurado depois do rollback (voltou pra contagem de antes)', novosAuthUsers.length === antesDoTeste);
    forcarFalhaInsertPerfil = false;
  }
}

/* =====================================================================
   PARTE 2 — Store.criarAtendente / AdminStore.criarEmpresaComGerente
   (banco falso + fetch falso, mesmo padrão de test-etapa6-1-store-mock.js)
   ===================================================================== */
async function testarStoreEAdminStore(){
  const fs = require('fs');
  const vm = require('vm');
  const nodeCrypto = require('crypto');

  const toastLog = [];
  const db = { plans:[], plan_features:[], companies:[], users:[] };

  function builder(table){
    if(!db[table]) db[table] = [];
    const state = { filters: [], single:false };
    const self = {
      select(){ return self; }, eq(f,v){ state.filters.push([f,v]); return self; },
      order(){ return self; }, limit(){ return self; }, single(){ state.single=true; return self; },
      insert(row){
        const rows = Array.isArray(row) ? row : [row];
        rows.forEach(r=>db[table].push(r));
        return Promise.resolve({ data: rows, error: null });
      },
      update(patch){
        return { eq(f,v){ db[table].filter(r=>r[f]===v).forEach(r=>Object.assign(r,patch)); return Promise.resolve({data:db[table].filter(r=>r[f]===v), error:null}); } };
      },
      then(resolve){
        let rows = db[table];
        state.filters.forEach(([f,v])=>{ rows = rows.filter(r=>r[f]===v); });
        if(state.single) return Promise.resolve(resolve({ data: rows[0]||null, error: rows[0]?null:{message:'not found'} }));
        return Promise.resolve(resolve({ data: rows, error: null }));
      }
    };
    return self;
  }

  let chamadasApi = [];
  const sandbox = {
    console,
    window: {},
    crypto: { randomUUID: () => nodeCrypto.randomUUID() },
    fetch: async (url, opts)=>{ chamadasApi.push({url, opts}); return { ok:true, json: async()=>({}) }; },
    supabaseClient: {
      from: (table)=>builder(table),
      auth: { getSession: async()=>({ data: { session: { access_token: 'tok-fake' } } }) }
    },
    Auth: { state: { companyId: 'comp-donana', userId: 'gerente-1', empresaNome: 'Donana', papel: 'company_admin' } },
    Promise, setTimeout, clearTimeout
  };
  sandbox.window.crypto = sandbox.crypto;
  sandbox.window.fetch = sandbox.fetch;
  const context = vm.createContext(sandbox);

  function loadInContext(file){
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  loadInContext('utils.js');
  loadInContext('store.js');
  loadInContext('store-admin.js');

  // Sobrescreve chamarApiCriarUsuario dentro do sandbox para não depender
  // do fetch de verdade — testamos aqui só se Store/AdminStore chamam com
  // os parâmetros certos e atualizam o cache local corretamente.
  const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  let ultimaChamada = null;
  let proximoResultado = null;
  chamarApiCriarUsuario = async (payload) => {
    ultimaChamada = payload;
    if(proximoResultado && proximoResultado.erro) throw new Error(proximoResultado.erro);
    return proximoResultado;
  };

  // ---- Store.criarAtendente ----
  proximoResultado = { ok:true, userId:'novo-atendente-1', companyId:'comp-donana', papel:'company_user' };
  Store._companyId = 'comp-donana';
  Store._state = { usuariosEmpresa: [] };
  const r1 = await Store.criarAtendente({ nome:'Ana Caixa', email:'ana@donana.com', senha:'123456' });
  check('Store.criarAtendente chama a API com a empresa do próprio usuário logado (nunca outra)', ultimaChamada.companyId==='comp-donana');
  check('Store.criarAtendente sempre pede papel company_user (nunca deixa escolher outro no front)', ultimaChamada.papel==='company_user');
  check('Store.criarAtendente adiciona o novo usuário no cache local (aparece na tela sem precisar recarregar)', Store._state.usuariosEmpresa.some(u=>u.email==='ana@donana.com'));
  check('Store.criarAtendente devolve o resultado da API', r1.userId==='novo-atendente-1');

  // ---- Store.criarAtendente propaga erro da API (ex: e-mail duplicado) ----
  proximoResultado = { erro: 'Já existe um login cadastrado com este e-mail.' };
  let erroCapturado = null;
  try{ await Store.criarAtendente({ nome:'Dup', email:'ana@donana.com', senha:'123456' }); }
  catch(e){ erroCapturado = e.message; }
  check('erro da API (ex: e-mail duplicado) chega até quem chamou Store.criarAtendente, não é escondido', erroCapturado === 'Já existe um login cadastrado com este e-mail.');

  // ---- Store.nomeUsuario ----
  check('Store.nomeUsuario resolve o nome certo pelo id', Store.nomeUsuario('novo-atendente-1')==='Ana Caixa');
  check('Store.nomeUsuario devolve travessão para id desconhecido (lançamento antigo, sem autor)', Store.nomeUsuario('id-que-nao-existe')==='—');
  check('Store.nomeUsuario devolve travessão para nulo/vazio', Store.nomeUsuario(null)==='—');

  // ---- AdminStore.criarEmpresaComGerente ----
  proximoResultado = { ok:true, userId:'gerente-novo-1', companyId:'comp-nova-99', papel:'company_admin' };
  AdminStore._state = { plans:[], planFeatures:[], companies:[], users:[] };
  const r2 = await AdminStore.criarEmpresaComGerente(
    { nome:'Empresa Teste LTDA', segmentoNegocio:'Varejo' },
    { nome:'Dono Teste', email:'dono@teste.com', senha:'123456' }
  );
  check('AdminStore.criarEmpresaComGerente manda os dados da empresa nova pra API', ultimaChamada.novaEmpresa && ultimaChamada.novaEmpresa.nome==='Empresa Teste LTDA');
  check('AdminStore.criarEmpresaComGerente adiciona a empresa nova no cache local', AdminStore._state.companies.some(c=>c.nome==='Empresa Teste LTDA'));
  check('AdminStore.criarEmpresaComGerente adiciona o gerente novo no cache local, já vinculado à empresa certa', AdminStore._state.users.some(u=>u.email==='dono@teste.com' && u.companyId==='comp-nova-99'));
  check('AdminStore.criarEmpresaComGerente devolve o id da empresa criada', r2.companyId==='comp-nova-99');

  console.log('=== RESULTADO (Store/AdminStore — Etapa 6.2) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  __setResultado(allOk, checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store/AdminStore):', e); __setResultado(false, [{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let resultadoParte2 = { ok:false, checks:[] };
  sandbox.__setResultado = (ok, chks)=>{ resultadoParte2 = { ok, checks: chks }; };
  vm.runInContext(testBody, context, { filename: 'test-body-etapa6-2.js' });
  // A IIFE acima é async — espera um instante para ela terminar antes de seguir.
  await new Promise(r=>setTimeout(r, 50));
  resultadoParte2.checks.forEach(c=>check(c.name, c.ok));
}

(async () => {
  await testarApiCriarUsuario();
  await testarStoreEAdminStore();

  console.log('=== RESULTADO GERAL — Etapa 6.2 (Usuários por empresa) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU');
  process.exitCode = allOk ? 0 : 1;
})().catch(e=>{
  console.error('ERRO GERAL NO ARQUIVO DE TESTE:', e);
  process.exitCode = 1;
});
