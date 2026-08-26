/* =====================================================================
   Teste de lógica do AdminStore (Etapa 6.1) contra um Supabase FALSO.
   Não testa RLS real (só um projeto Supabase de verdade permite isso —
   ver README para o roteiro manual de teste de isolamento cross-tenant)
   — valida a lógica de CRUD de planos/features, atribuição de plano a
   empresa, bloqueio de exclusão de plano em uso, e KPIs básicos.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const toastLog = [];
const db = { plans:[], plan_features:[], companies:[], users:[], admin_audit_logs:[] };

function builder(table){
  const state = { filters: [], single:false };
  const self = {
    select(){ return self; },
    eq(field, value){ state.filters.push([field,value]); return self; },
    order(){ return self; },
    limit(){ return self; },
    single(){ state.single = true; return self; },
    insert(row){
      const rows = Array.isArray(row) ? row : [row];
      rows.forEach(r=>db[table].push(r));
      return Promise.resolve({ data: rows, error: null });
    },
    update(patch){
      return {
        eq(field, value){
          db[table].filter(r=>r[field]===value).forEach(r=>Object.assign(r, patch));
          return Promise.resolve({ data: db[table].filter(r=>r[field]===value), error: null });
        }
      };
    },
    delete(){
      return {
        eq(field, value){
          db[table] = db[table].filter(r=>r[field]!==value);
          return Promise.resolve({ data:[], error:null });
        }
      };
    },
    upsert(rows, opts){
      const lista = Array.isArray(rows) ? rows : [rows];
      const conflictCols = (opts && opts.onConflict) ? opts.onConflict.split(',') : ['id'];
      lista.forEach(row=>{
        const idx = db[table].findIndex(r=>conflictCols.every(c=>r[c]===row[c]));
        if(idx>=0) db[table][idx] = Object.assign({}, db[table][idx], row);
        else db[table].push(row);
      });
      return Promise.resolve({ data: lista, error: null });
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

const sandbox = {
  console,
  window: {},
  crypto: { randomUUID: () => nodeCrypto.randomUUID() },
  document: {
    getElementById(id){
      if(id==='toast') return { className:'', textContent:'', _timer:null };
      return null;
    }
  },
  showToast: (msg, tipo)=>{ toastLog.push({msg, tipo}); },
  supabaseClient: { from: (table)=>builder(table) },
  // Usuário logado simulado: papel flynow_admin, precisa de companyId próprio
  // (equipe FLYNOW também é "uma empresa" no banco) — igual ao mundo real.
  Auth: { state: { companyId: 'company-flynow-interna', userId: 'user-admin-1', empresaNome: 'FLYNOW Consultoria', papel: 'flynow_admin' } },
  Promise, setTimeout, clearTimeout
};
sandbox.window.crypto = sandbox.crypto;
const context = vm.createContext(sandbox);

function loadInContext(file){
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
  vm.runInContext(code, context, { filename: file });
}
loadInContext('utils.js');
loadInContext('store.js');
loadInContext('store-admin.js');

const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  // Duas empresas de tenants DIFERENTES já cadastradas (simula o que o
  // AdminStore precisa enxergar cross-tenant, liberado pelo RLS real).
  __db.companies.push({ id:'comp-a', nome:'Empresa A (cliente 1)', status:'ativa', plano:'padrao', plan_id:null, faturamento_medio_mensal:12000, segmento_negocio:'Alimentação', criado_em:new Date().toISOString() });
  __db.companies.push({ id:'comp-b', nome:'Empresa B (cliente 2)', status:'teste', plano:'padrao', plan_id:null, faturamento_medio_mensal:null, segmento_negocio:null, criado_em:new Date().toISOString() });
  __db.users.push({ id:'user-a1', nome:'Ana', email:'ana@empresaa.com', papel:'company_admin', company_id:'comp-a', criado_em:new Date().toISOString(), ultimo_acesso:null });
  __db.users.push({ id:'user-b1', nome:'Bruno', email:'bruno@empresab.com', papel:'company_user', company_id:'comp-b', criado_em:new Date().toISOString(), ultimo_acesso:null });

  await AdminStore.init();
  check('AdminStore.init() carrega TODAS as empresas (cross-tenant, não só a da equipe FLYNOW)', AdminStore.get().companies.length === 2);
  check('AdminStore.init() carrega usuários de TODAS as empresas', AdminStore.get().users.length === 2);
  check('usuariosDaEmpresa("comp-a") só traz o usuário da empresa A (não mistura com B)', AdminStore.usuariosDaEmpresa('comp-a').length === 1 && AdminStore.usuariosDaEmpresa('comp-a')[0].nome === 'Ana');

  const flush = () => new Promise(r=>setTimeout(r,0));

  // ---------------- CRUD de planos ----------------
  const planoStart = AdminStore.addPlano({ chave:'start', nome:'FLYNOW START', valorMensal:59, descricao:'Plano de entrada', ativo:true });
  await flush();
  check('addPlano retorna objeto com id', !!planoStart.id);
  check('addPlano grava no banco falso com o valor mensal correto', __db.plans.some(p=>p.id===planoStart.id && p.chave==='start' && Math.abs(p.valor_mensal-59)<0.001));
  check('addPlano registra auditoria administrativa (criar_plano)', __db.admin_audit_logs.some(l=>l.acao==='criar_plano' && l.detalhes && l.detalhes.planoId===planoStart.id));

  AdminStore.updatePlano(planoStart.id, { valorMensal: 65 });
  await flush();
  check('updatePlano atualiza o valor mensal no banco falso (59 -> 65)', Math.abs(__db.plans.find(p=>p.id===planoStart.id).valor_mensal - 65) < 0.001);
  check('updatePlano reflete no cache local também', Math.abs(AdminStore.getPlano(planoStart.id).valorMensal - 65) < 0.001);

  // ---------------- Features do plano ----------------
  check('Plano recém-criado começa sem nenhuma feature marcada', AdminStore.featuresDoPlano(planoStart.id).length === 0);
  AdminStore.definirFeaturePlano(planoStart.id, 'dashboard', true);
  await flush();
  check('definirFeaturePlano grava a feature no banco falso', __db.plan_features.some(f=>f.plan_id===planoStart.id && f.feature_key==='dashboard' && f.enabled===true));
  check('featuresDoPlano reflete a feature recém-ligada', AdminStore.featuresDoPlano(planoStart.id).some(f=>f.featureKey==='dashboard' && f.enabled===true));

  AdminStore.definirFeaturePlano(planoStart.id, 'dashboard', false);
  await flush();
  check('definirFeaturePlano em cima da mesma feature faz upsert (não duplica linha)', __db.plan_features.filter(f=>f.plan_id===planoStart.id && f.feature_key==='dashboard').length === 1);
  check('definirFeaturePlano upsert atualiza enabled (true -> false)', AdminStore.featuresDoPlano(planoStart.id).find(f=>f.featureKey==='dashboard').enabled === false);

  // ---------------- Atribuição de plano a uma empresa ----------------
  AdminStore.atribuirPlanoEmpresa('comp-a', planoStart.id);
  await flush();
  check('atribuirPlanoEmpresa vincula o plano à empresa no banco falso', __db.companies.find(c=>c.id==='comp-a').plan_id === planoStart.id);
  check('atribuirPlanoEmpresa NÃO mexe na empresa B (isolamento entre empresas)', __db.companies.find(c=>c.id==='comp-b').plan_id == null);
  check('atribuirPlanoEmpresa registra auditoria com company_id correto', __db.admin_audit_logs.some(l=>l.acao==='atribuir_plano_empresa' && l.company_id==='comp-a'));

  // ---------------- Exclusão de plano bloqueada quando em uso ----------------
  const removidoBloqueado = AdminStore.removePlano(planoStart.id);
  check('removePlano bloqueia exclusão de plano atribuído a uma empresa', !!removidoBloqueado.erro);
  check('plano em uso continua no banco falso (bloqueio de verdade, não só na UI)', __db.plans.some(p=>p.id===planoStart.id));

  AdminStore.atribuirPlanoEmpresa('comp-a', null);
  await flush();
  const removidoOk = AdminStore.removePlano(planoStart.id);
  await flush();
  check('removePlano funciona depois que nenhuma empresa usa mais o plano', removidoOk.ok === true);
  check('plano removido do banco falso', !__db.plans.some(p=>p.id===planoStart.id));
  check('features do plano removido também somem do cache local', AdminStore.featuresDoPlano(planoStart.id).length === 0);

  // ---------------- KPIs básicos (Etapa 6.1 — sem MRR/churn/trial ainda) ----------------
  const kpis = AdminStore.kpisBasicos();
  check('kpisBasicos conta o total de empresas corretamente', kpis.totalEmpresas === 2);
  check('kpisBasicos separa por status corretamente (1 ativa, 1 teste)', kpis.porStatus.ativa === 1 && kpis.porStatus.teste === 1);
  check('kpisBasicos conta o total de usuários de todas as empresas', kpis.totalUsuarios === 2);

  check('nenhum toast de erro disparado durante o teste', __toastLog.filter(t=>t.tipo==='erro').length === 0);

  console.log('=== RESULTADO (mock AdminStore / lógica, sem RLS real) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? '\\nTODOS OS TESTES PASSARAM' : '\\nALGUM TESTE FALHOU');
  __setExit(allOk?0:1);
})().catch(e=>{ console.error('ERRO NO TESTE:', e); __setExit(1); });
`;

sandbox.__db = db;
sandbox.__toastLog = toastLog;
sandbox.__setExit = (code)=>{ process.exitCode = code; };

vm.runInContext(testBody, context, { filename: 'test-body.js' });
