/* =====================================================================
   Testes da Etapa 7.3 (parte 1) — Preço de compra em produtos de
   revenda + lucro automático.
   ---------------------------------------------------------------------
   1. Calc.lucroRevenda — função pura, sem banco.
   2. Store.addFicha/updateFicha persistindo precoCompra/precoAtual
      (mesmo padrão de mock em memória usado desde test-store-mock.js).

   NÃO testa a reorganização do menu (grupo "Estoque") nem os toggles
   de campos revenda/fabricado nos formulários — isso é coberto pelo
   teste de navegador real, tests/test-etapa7-3-estoque-render.js.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* =====================================================================
   PARTE 1 — Calc.lucroRevenda
   ===================================================================== */
function testarCalc(){
  const sandbox = { console };
  const context = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
  vm.runInContext(code, context, { filename: 'calculos.js' });

  const testBody = `
(() => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  const r1 = Calc.lucroRevenda({precoCompra: 10, precoVenda: 15});
  check('lucroRevenda calcula lucro em R$ (venda - compra)', r1.lucroRS === 5);
  check('lucroRevenda calcula % sobre o CUSTO (markup), não sobre a venda', Math.abs(r1.lucroPctSobreCusto - 50) < 0.001);

  const r2 = Calc.lucroRevenda({precoCompra: null, precoVenda: 15});
  check('lucroRevenda é null quando falta o preço de compra', r2.lucroRS === null && r2.lucroPctSobreCusto === null);

  const r3 = Calc.lucroRevenda({precoCompra: 10, precoVenda: null});
  check('lucroRevenda é null quando falta o preço de venda', r3.lucroRS === null && r3.lucroPctSobreCusto === null);

  const r4 = Calc.lucroRevenda({precoCompra: 0, precoVenda: 20});
  check('lucroRevenda não divide por zero quando o preço de compra é 0 (% fica null, R$ continua calculado)', r4.lucroRS === 20 && r4.lucroPctSobreCusto === null);

  const r5 = Calc.lucroRevenda({precoCompra: 20, precoVenda: 15});
  check('lucroRevenda aceita lucro negativo (venda abaixo do custo) sem esconder o problema', r5.lucroRS === -5);

  __setResultado(checks);
})();
`;
  let resultado = [];
  sandbox.__setResultado = (chks)=>{ resultado = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-calc.js' });
  resultado.forEach(c=>check(c.name, c.ok));
}

/* =====================================================================
   PARTE 2 — Store (banco falso em memória)
   ===================================================================== */
async function testarStore(){
  const db = {
    companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[],
    custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[],
    clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[],
    contratos_parcelas:[], orcamentos:[], orcamentos_itens:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[]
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
      upsert(rows){
        const lista = Array.isArray(rows) ? rows : [rows];
        lista.forEach(row=>{
          let idx = -1;
          if(row.id!=null) idx = db[table].findIndex(r=>r.id===row.id);
          if(idx>=0) db[table][idx] = Object.assign({}, db[table][idx], row);
          else db[table].push(row);
        });
        return Promise.resolve({ data: lista, error: null });
      },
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
    supabaseClient: { from: (table)=>builder(table) },
    Auth: { state: { companyId: 'company-teste', empresaNome: 'Donana Lanchonete' } },
    Promise, setTimeout, clearTimeout
  };
  sandbox.window.crypto = sandbox.crypto;
  const context = vm.createContext(sandbox);

  function loadInContext(file){
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  loadInContext('utils.js');
  loadInContext('calculos.js');
  loadInContext('store.js');

  const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await Store.init();

  // ---- addFicha revenda com preço de compra/venda ----
  const coca = Store.addFicha({ nome:'Coca-Cola 350ml', tipoProduto:'revenda', precoCompra: 3.5, precoAtual: 6 });
  check('addFicha grava precoCompra no objeto local', coca.precoCompra === 3.5);
  check('addFicha grava precoAtual (preço de venda) no objeto local', coca.precoAtual === 6);
  const lucroCoca = Calc.lucroRevenda({precoCompra: coca.precoCompra, precoVenda: coca.precoAtual});
  check('lucro automático da Coca-Cola bate (6 - 3.5 = 2.5)', Math.abs(lucroCoca.lucroRS - 2.5) < 0.001);

  // ---- addFicha fabricado NÃO deveria receber precoCompra (fica null por padrão) ----
  const salgado = Store.addFicha({ nome:'Salgado de frango', tipoProduto:'fabricado' });
  check('addFicha de produto fabricado não recebe precoCompra por padrão', salgado.precoCompra === null);

  console.log('=== RESULTADO (Store — Etapa 7.3, parte 1) ===');
  __setResultadoParcial(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store, parte 1):', e); __setResultadoParcial([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksParte1 = [];
  sandbox.__setResultadoParcial = (chks)=>{ checksParte1 = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-etapa7-3-parte1.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksParte1.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo no banco falso que addFicha persistiu preco_compra/preco_atual ----
  const linhaCoca = db.fichas_tecnicas.find(f=>f.nome==='Coca-Cola 350ml');
  check('addFicha persiste preco_compra/preco_atual no banco', linhaCoca && linhaCoca.preco_compra===3.5 && linhaCoca.preco_atual===6);

  // ---- updateFicha muda preco de compra, sem afetar o resto ----
  const testBody2 = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }
  const ficha = Store._state.fichas.find(f=>f.nome==='Coca-Cola 350ml');
  Store.updateFicha(ficha.id, { precoCompra: 4 });
  check('updateFicha atualiza precoCompra no objeto local', ficha.precoCompra === 4);
  check('updateFicha preserva precoAtual (não apagou o que não foi enviado)', ficha.precoAtual === 6);
  console.log('=== RESULTADO (Store — Etapa 7.3, parte 2) ===');
  __setResultadoParcial2(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store, parte 2):', e); __setResultadoParcial2([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksParte2 = [];
  sandbox.__setResultadoParcial2 = (chks)=>{ checksParte2 = chks; };
  vm.runInContext(testBody2, context, { filename: 'test-body-etapa7-3-parte2.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksParte2.forEach(c=>check(c.name, c.ok));

  const linhaCocaAtualizada = db.fichas_tecnicas.find(f=>f.nome==='Coca-Cola 350ml');
  check('updateFicha persiste preco_compra novo no banco, preco_atual continua o mesmo', linhaCocaAtualizada && linhaCocaAtualizada.preco_compra===4 && linhaCocaAtualizada.preco_atual===6);

  check('nenhum toast de erro disparado durante o teste', !toastLog.some(t=>t.tipo==='erro'));
}

(async () => {
  testarCalc();
  await testarStore();

  console.log('\n=== RESULTADO FINAL (Etapa 7.3 — Produtos de revenda: preço de compra/venda/lucro) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exit(allOk ? 0 : 1);
})();
