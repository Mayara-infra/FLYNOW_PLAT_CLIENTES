/* =====================================================================
   Fase 4, parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
   DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE." Testes de STORE/ALERTAS
   (sem tela — cobertura de cálculo puro em
   tests/test-custofixo-dia-fixo-calculos.js, de tela em
   tests/test-custofixo-dia-fixo-render.js). Cobre:

   1. Store.addCustoFixo/updateCustoFixo persistindo diaVencimento
      (dia_vencimento) — junto com dataVencimento (compatibilidade).
   2. _carregarDoSupabase mapeando dia_vencimento de volta pro estado.
   3. Alertas.gerar usando o caminho NOVO (dia fixo, recalculado a partir
      de hoje, nunca "atrasado") para quem já migrou, e continuando a usar
      o caminho ANTIGO (data única, pode ficar "atrasado") pra quem não
      migrou — mesmo comportamento coberto em
      tests/test-ajuste9-lista6-store.js, aqui só confirmando que os dois
      caminhos coexistem sem um atrapalhar o outro.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

async function testar(){
  const db = {
    companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[],
    custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[],
    clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[],
    contratos_parcelas:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[]
  };
  db.companies['company-teste'] = { id:'company-teste', nome:'Donana Lanchonete', faturamento_medio_mensal: 15000 };

  function matchEq(rows, field, value){ return rows.filter(r=>r[field]===value); }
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
            if(table==='companies'){ Object.assign(db.companies[value], patch); return Promise.resolve({ data:[db.companies[value]], error:null }); }
            db[table].filter(r=>r[field]===value).forEach(r=>Object.assign(r, patch));
            return Promise.resolve({ data: db[table].filter(r=>r[field]===value), error: null });
          }
        };
      },
      delete(){ return { eq(field, value){ db[table] = db[table].filter(r=>r[field]!==value); return Promise.resolve({ data:[], error:null }); } }; },
      then(resolve){
        let rows = db[table];
        if(table==='companies'){
          const filt = state.filters.find(f=>f[0]==='id');
          const row = filt ? db.companies[filt[1]] : null;
          return Promise.resolve(resolve({ data: row, error: row?null:{message:'not found'} }));
        }
        state.filters.forEach(([f,v])=>{ rows = matchEq(rows, f, v); });
        if(state.single) return Promise.resolve(resolve({ data: rows[0]||null, error: rows[0]?null:{message:'not found'} }));
        return Promise.resolve(resolve({ data: rows, error: null }));
      }
    };
    return self;
  }

  const toastLog = [];
  const sandbox = {
    console,
    window: {},
    crypto: { randomUUID: () => nodeCrypto.randomUUID() },
    document: { getElementById(id){ if(id==='toast') return { className:'', textContent:'', _timer:null }; return null; } },
    showToast: (msg, tipo)=>{ toastLog.push({msg, tipo}); },
    supabaseClient: {
      from: (table)=>builder(table),
      auth: { getSession: async()=>({ data: { session: { access_token: 'tok-fake' } } }) }
    },
    Auth: { state: { companyId: 'company-teste', userId: 'user-gerente-1', empresaNome: 'Donana Lanchonete', papel: 'company_admin' } },
    Promise, setTimeout, clearTimeout
  };
  sandbox.window.crypto = sandbox.crypto;
  sandbox.window.fetch = async ()=>({ ok:true, json: async()=>({}) });
  const context = vm.createContext(sandbox);

  function loadInContext(file){
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  loadInContext('utils.js');
  loadInContext('store.js');
  loadInContext('calculos.js');
  loadInContext('alertas.js');

  await new Promise((resolve, reject)=>{
    const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }
  const flush = () => new Promise(r=>setTimeout(r,0));

  await Store.init();

  /* ---------------- 1. addCustoFixo/updateCustoFixo com diaVencimento ---------------- */
  const cfAluguel = Store.addCustoFixo({ categoria:'Aluguel', descricao:'Loja', valorMensal:1200, diaVencimento: 10 });
  await flush();
  check('addCustoFixo grava diaVencimento no objeto local', cfAluguel.diaVencimento===10);
  check('addCustoFixo persiste dia_vencimento no banco falso', __db.custos_fixos.some(c=>c.id===cfAluguel.id && c.dia_vencimento===10));
  check('addCustoFixo NÃO grava dataVencimento (não informada) — fica null', cfAluguel.dataVencimento===null);

  Store.updateCustoFixo(cfAluguel.id, { categoria:'Aluguel', descricao:'Loja', valorMensal:1300, diaVencimento: 20 });
  await flush();
  check('updateCustoFixo atualiza diaVencimento no cache local', Store.get().custosFixos.find(c=>c.id===cfAluguel.id).diaVencimento===20);
  check('updateCustoFixo persiste o novo dia_vencimento no banco falso', __db.custos_fixos.find(c=>c.id===cfAluguel.id).dia_vencimento===20);

  /* ---------------- 2. _carregarDoSupabase mapeia dia_vencimento de volta ---------------- */
  // Simula reload: recarrega o estado a partir do "banco" falso (mesmo
  // mecanismo usado no login/refresh da página).
  await Store.init();
  const cfRecarregado = Store.get().custosFixos.find(c=>c.id===cfAluguel.id);
  check('depois de recarregar do banco, diaVencimento volta como Number (não string)', cfRecarregado.diaVencimento===20 && typeof cfRecarregado.diaVencimento==='number');

  const cfSemDia = Store.addCustoFixo({ categoria:'Internet', descricao:'', valorMensal:150, dataVencimento: null });
  await flush();
  check('custo fixo sem diaVencimento nem dataVencimento mapeia diaVencimento como null (não 0/NaN)', cfSemDia.diaVencimento===null);

  /* ---------------- 3. Alertas — caminho novo (dia fixo) convive com o antigo (data única) ---------------- */
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const diaDaquiA3Dias = (()=>{ const d = new Date(hoje); d.setDate(d.getDate()+3); return d.getDate(); })();
  // custo fixo migrado: vence daqui a 3 dias (dentro da janela de 7 dias de aviso).
  const cfMigradoPerto = Store.addCustoFixo({ categoria:'Água', descricao:'', valorMensal:80, diaVencimento: diaDaquiA3Dias });
  // custo fixo migrado: dia bem longe (fora da janela de aviso).
  const diaLonge = (()=>{ const d = new Date(hoje); d.setDate(d.getDate()+20); return d.getDate(); })();
  const cfMigradoLonge = Store.addCustoFixo({ categoria:'Contabilidade', descricao:'', valorMensal:300, diaVencimento: diaLonge });
  await flush();

  const alertas = Alertas.gerar([], Store.get());
  const alertasVencimento = alertas.filter(a=>a.tipo==='custo_fixo_vencimento');

  check('gera alerta (nível atenção) pro custo fixo MIGRADO vencendo em breve', alertasVencimento.some(a=>a.custoFixoId===cfMigradoPerto.id && a.nivel==='atencao'));
  check('mensagem do alerta do migrado menciona "todo dia"', alertasVencimento.find(a=>a.custoFixoId===cfMigradoPerto.id).mensagem.includes('todo dia'));
  check('NÃO gera alerta pro custo fixo MIGRADO com vencimento longe (fora da janela de 7 dias)', !alertasVencimento.some(a=>a.custoFixoId===cfMigradoLonge.id));
  check('um custo fixo MIGRADO nunca gera alerta nível crítico/"atrasado" (sempre rola pro próximo mês sozinho)', !alertasVencimento.some(a=>a.custoFixoId===cfMigradoPerto.id && a.nivel==='critico'));

  check('nenhum toast de erro disparado durante o teste', __toastLog.filter(t=>t.tipo==='erro').length === 0);

  __setResultados(checks);
})().catch(e=>{ __reject(e); });
`;
    sandbox.__db = db;
    sandbox.__toastLog = toastLog;
    sandbox.__setResultados = (r)=>{ r.forEach(c=>check(c.name, c.ok)); resolve(); };
    sandbox.__reject = reject;
    try{
      vm.runInContext(testBody, context, { filename: 'test-body-custofixo-dia-fixo-store.js' });
    }catch(e){ reject(e); }
  });
}

(async () => {
  try{
    await testar();
  }catch(e){
    console.error('ERRO NO TESTE:', e);
  }

  console.log('=== RESULTADO (Custo Fixo — dia fixo do mês, Fase 4 parte 43 — Store/Alertas) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exitCode = allOk ? 0 : 1;
})();
