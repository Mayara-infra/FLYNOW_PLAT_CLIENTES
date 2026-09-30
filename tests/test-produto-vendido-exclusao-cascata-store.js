/* =====================================================================
   Pedido da usuária: "Não tenho mais nenhum registro de venda do
   determinado produto pois apaguei, mas mesmo assim ele não deixa eu
   apagar o produto. eu preciso que o sistema entenda se eu apago uma
   entrada ou um saida ele suma de todos os historico, vendas, estoque,
   produto, ele não contabilize mais em nada."

   Investigação: excluir uma Entrada gerada por uma Venda (o único caso
   real de acoplamento — Saídas nunca tiveram nenhum vínculo com
   estoque/produto) só apagava a linha financeira — Store.removeEntrada
   nunca checava `entrada.vendaId`. A Venda (com seus itens, ligados ao
   produto) e a baixa de estoque causada por ela continuavam existindo
   pra sempre, órfãs — por isso o produto continuava bloqueado em "já
   foi vendido" mesmo sem nenhuma Entrada visível, e o estoque descontado
   nunca era devolvido.

   Testes de STORE (sem tela — cobertura de tela em
   tests/test-produto-vendido-exclusao-cascata-render.js):
   1. Store.removeEntrada de uma entrada SEM venda vinculada continua
      funcionando exatamente como antes (nenhuma mudança).
   2. Store.removeEntrada de uma entrada DE VENDA remove a venda inteira
      junto (soma dos efeitos de Store.removeVenda).
   3. O estoque descontado pela venda é devolvido.
   4. Depois disso, Store.removeFicha do produto NÃO é mais bloqueada
      por "já foi vendido".
   5. O mesmo vale para uma venda "fiado" recebida depois (marcarVendaRecebida
      gera a Entrada só no recebimento — o vínculo vendaId é o mesmo).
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

  /* ---------------- 1. Entrada SEM venda vinculada — comportamento intacto ---------------- */
  const entradaManual = Store.addEntrada({ data:'2026-09-01', valor: 50, categoriaId:null, descricao:'Lançamento manual', formaPagamento:'Dinheiro' });
  await flush();
  Store.removeEntrada(entradaManual.id);
  await flush();
  check('Entrada manual (sem venda) continua sendo removida normalmente', !Store.get().entradas.some(e=>e.id===entradaManual.id));
  check('Nenhuma venda foi mexida por causa da entrada manual', Store.get().vendas.length===0);

  /* ---------------- 2/3/4. Entrada de uma venda "pago" — cascata completa ---------------- */
  const produto = Store.addFicha({ nome:'Bolo de cenoura', categoria:'Bolos', unidadeVenda:'1 fatia', tipoProduto:'revenda', precoCompra:10, precoAtual:25, estoqueQtd:10, estoqueMinimo:2 });
  await flush();
  check('produto nasce com estoque 10', Store.getFicha(produto.id).estoqueQtd===10);

  const venda = Store.addVenda({ data:'2026-09-05', status:'pago', formaPagamento:'Pix', itens:[{ tipo:'produto', fichaId: produto.id, quantidade: 4, precoUnitario: 25 }] });
  await flush();
  check('addVenda descontou o estoque (10-4=6)', Store.getFicha(produto.id).estoqueQtd===6);
  check('addVenda gerou uma Entrada vinculada (vendaId)', Store.get().entradas.some(e=>e.vendaId===venda.id));

  const bloqueadoAntes = Store.removeFicha(produto.id);
  check('ANTES de excluir a entrada, removeFicha ainda bloqueia (produto já foi vendido)', !!bloqueadoAntes.erro);

  const entradaDaVenda = Store.get().entradas.find(e=>e.vendaId===venda.id);
  Store.removeEntrada(entradaDaVenda.id);
  await flush();

  check('excluir a Entrada da venda também remove a Venda do estado', !Store.get().vendas.some(v=>v.id===venda.id));
  check('excluir a Entrada da venda remove a própria Entrada', !Store.get().entradas.some(e=>e.id===entradaDaVenda.id));
  check('o estoque descontado pela venda foi devolvido (6+4=10)', Store.getFicha(produto.id).estoqueQtd===10);
  check('a Venda foi removida do banco falso também (não só do cache local)', !__db.vendas.some(v=>v.id===venda.id));

  const liberadoDepois = Store.removeFicha(produto.id);
  check('DEPOIS de excluir a entrada, removeFicha não bloqueia mais o produto', liberadoDepois.ok===true);
  check('o produto foi removido de verdade do banco falso', !__db.fichas_tecnicas.some(f=>f.id===produto.id));

  /* ---------------- 5. Venda fiado recebida depois — mesmo vínculo ---------------- */
  const produto2 = Store.addFicha({ nome:'Torta de limão', categoria:'Tortas', unidadeVenda:'1 fatia', tipoProduto:'revenda', precoCompra:8, precoAtual:20, estoqueQtd:5, estoqueMinimo:1 });
  await flush();
  const vendaFiado = Store.addVenda({ data:'2026-09-10', status:'fiado', formaPagamento:'Fiado', itens:[{ tipo:'produto', fichaId: produto2.id, quantidade: 2, precoUnitario: 20 }] });
  await flush();
  check('venda fiado NÃO gera Entrada na hora', !Store.get().entradas.some(e=>e.vendaId===vendaFiado.id));
  check('venda fiado já descontou o estoque (5-2=3)', Store.getFicha(produto2.id).estoqueQtd===3);

  Store.marcarVendaRecebida(vendaFiado.id, '2026-09-12');
  await flush();
  const entradaDoRecebimento = Store.get().entradas.find(e=>e.vendaId===vendaFiado.id);
  check('marcar como recebida agora gera a Entrada vinculada', !!entradaDoRecebimento);

  Store.removeEntrada(entradaDoRecebimento.id);
  await flush();
  check('excluir a Entrada do recebimento também remove a venda fiado', !Store.get().vendas.some(v=>v.id===vendaFiado.id));
  check('e devolve o estoque dela também (3+2=5)', Store.getFicha(produto2.id).estoqueQtd===5);

  /* ---------------- 6. Store.listarVendasOrfas — vendas de ANTES da correção (continuação: "AInda ta com esse problema") ---------------- */
  // Simula o cenário real da usuária: uma venda 'pago' cuja Entrada já não
  // existe mais (excluída antes de "removeEntrada" cascatear pra venda, ou
  // por qualquer outro motivo) — sem NENHUMA entrada com vendaId apontando
  // pra ela. Diferente dos casos acima (que passam por removeEntrada), aqui
  // a Entrada nunca é removida por código nenhum — simula o dado já órfão.
  const produto3 = Store.addFicha({ nome:'Sapato 1', categoria:'Calçados', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:30, precoAtual:85, estoqueQtd:15, estoqueMinimo:null });
  await flush();
  const vendaOrfa1 = Store.addVenda({ data:'2026-09-01', status:'pago', formaPagamento:'Pix', itens:[{ tipo:'produto', fichaId: produto3.id, quantidade: 1, precoUnitario: 85 }] });
  await flush();
  const vendaOrfa2 = Store.addVenda({ data:'2026-09-02', status:'pago', formaPagamento:'Dinheiro', itens:[{ tipo:'produto', fichaId: produto3.id, quantidade: 1, precoUnitario: 85 }] });
  await flush();
  // Remove só as Entradas geradas (direto do array, sem passar por
  // removeEntrada) — reproduz o estado órfão de antes da correção existir.
  Store._state.entradas = Store._state.entradas.filter(e=>e.vendaId!==vendaOrfa1.id && e.vendaId!==vendaOrfa2.id);

  check('listarVendasOrfas encontra as 2 vendas "pago" sem nenhuma Entrada vinculada', await (async()=>{
    const orfas = Store.listarVendasOrfas();
    return orfas.length===2 && orfas.some(v=>v.id===vendaOrfa1.id) && orfas.some(v=>v.id===vendaOrfa2.id);
  })());
  check('removeFicha do produto continua bloqueada por causa das vendas órfãs', !!Store.removeFicha(produto3.id).erro);

  const vendaFiadoPendente = Store.addVenda({ data:'2026-09-15', status:'fiado', formaPagamento:'Fiado', itens:[{ tipo:'produto', fichaId: produto3.id, quantidade: 1, precoUnitario: 85 }] });
  await flush();
  check('uma venda "fiado" ainda não recebida NÃO entra em listarVendasOrfas (é esperado ela não ter Entrada ainda)', !Store.listarVendasOrfas().some(v=>v.id===vendaFiadoPendente.id));

  Store.listarVendasOrfas().forEach(v=>Store.removeVenda(v.id));
  await flush();
  check('depois de excluir as vendas órfãs, listarVendasOrfas fica vazio (a fiado pendente continua fora, de propósito)', Store.listarVendasOrfas().length===0);
  check('o estoque das 2 vendas órfãs foi devolvido (15-1-1-1[fiado]=12, +1+1 devolvidos=14)', Store.getFicha(produto3.id).estoqueQtd===14);
  check('as 2 vendas órfãs sumiram do banco falso também', !__db.vendas.some(v=>v.id===vendaOrfa1.id) && !__db.vendas.some(v=>v.id===vendaOrfa2.id));

  __setResultados(checks);
})().catch(e=>{ __reject(e); });
`;
    sandbox.__db = db;
    sandbox.__toastLog = toastLog;
    sandbox.__setResultados = (r)=>{ r.forEach(c=>check(c.name, c.ok)); resolve(); };
    sandbox.__reject = reject;
    try{
      vm.runInContext(testBody, context, { filename: 'test-body-produto-vendido-exclusao-cascata-store.js' });
    }catch(e){ reject(e); }
  });
}

(async () => {
  try{
    await testar();
  }catch(e){
    console.error('ERRO NO TESTE:', e);
  }

  console.log('=== RESULTADO (Excluir Entrada de uma Venda exclui tudo em cascata — Store) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exitCode = allOk ? 0 : 1;
})();
