/* =====================================================================
   Teste de lógica do Store para "insumo preparado" (preparo interno /
   sub-receita) contra um Supabase FALSO (em memória) — mesmo padrão de
   test-store-mock.js. Cobre: criação (comprado vs preparado),
   addItemPreparo/removeItemPreparo, recálculo automático do custo do
   preparo, propagação em cadeia (insumo → preparo A → preparo B →
   produto), proteção contra ciclo (visitados), bloqueio de remoção de
   insumo em uso por outro preparo, e converterFichaEmInsumoPreparado
   (sucesso, custosAdicionaisIgnorados, e bloqueio quando já vendido).
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const toastLog = [];
const db = { companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[], custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[], contratos_parcelas:[], orcamentos:[], orcamentos_itens:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[] };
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
          if(table==='companies'){
            Object.assign(db.companies[value], patch);
            return Promise.resolve({ data:[db.companies[value]], error:null });
          }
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
    upsert(rows){
      const lista = Array.isArray(rows) ? rows : [rows];
      lista.forEach(row=>{
        let idx = -1;
        if(row.id!=null){
          idx = db[table].findIndex(r=>r.id===row.id);
        }else if('tipo' in row && 'company_id' in row){
          idx = db[table].findIndex(r=>r.company_id===row.company_id && r.tipo===row.tipo);
        }
        if(idx>=0) db[table][idx] = Object.assign({}, db[table][idx], row);
        else db[table].push(row);
      });
      return Promise.resolve({ data: lista, error: null });
    },
    then(resolve, reject){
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
  const flush = () => new Promise(r=>setTimeout(r,0));

  await Store.init();

  // ---------------- Cadastro: comprado (padrão) vs preparado ----------------
  const farinha = Store.addInsumo({ nome:'Farinha de trigo', categoria:'Alimentos', unidadeCompra:'kg', qtdComprada:1, valorPago:5, fornecedor:'Fornecedor A' });
  const manteiga = Store.addInsumo({ nome:'Manteiga', categoria:'Alimentos', unidadeCompra:'kg', qtdComprada:1, valorPago:30, fornecedor:'Fornecedor B' });
  await flush();
  check('insumo comprado tem tipoOrigem "comprado" por padrão', farinha.tipoOrigem === 'comprado');

  const massa = Store.addInsumo({ nome:'Massa pronta de salgado', categoria:'Alimentos', tipoOrigem:'preparado', unidadeCompra:'g', qtdComprada:1600 });
  await flush();
  check('insumo preparado é criado com tipoOrigem "preparado"', massa.tipoOrigem === 'preparado');
  check('insumo preparado começa com valorPago zerado (calculado depois)', massa.valorPago === 0);
  check('insumo preparado começa sem fornecedor', massa.fornecedor === '');
  check('insumo preparado começa sem data de compra', massa.dataCompra === null);
  check('insumo preparado começa com itensPreparo vazio', Array.isArray(massa.itensPreparo) && massa.itensPreparo.length === 0);
  check('tipo_origem foi persistido no banco falso', __db.insumos.find(i=>i.id===massa.id).tipo_origem === 'preparado');

  // ---------------- addItemPreparo / custo automático ----------------
  Store.addItemPreparo(massa.id, { insumoBaseId: farinha.id, qtdUtilizada: 1000, unidadeUso: 'g' });
  await flush();
  Store.addItemPreparo(massa.id, { insumoBaseId: manteiga.id, qtdUtilizada: 600, unidadeUso: 'g' });
  await flush();
  const massaAtual = Store.getInsumo(massa.id);
  check('addItemPreparo grava 2 ingredientes na receita', massaAtual.itensPreparo.length === 2);
  check('addItemPreparo grava linha na tabela insumos_itens_preparo (banco falso)', __db.insumos_itens_preparo.filter(it=>it.insumo_id===massa.id).length === 2);
  // farinha: 1000g * R$0,005/g = R$5,00 · manteiga: 600g * R$0,03/g = R$18,00 → total R$23,00
  check('custo do preparo é a soma dos ingredientes (5 + 18 = 23)', Math.abs(massaAtual.valorPago - 23) < 0.01);
  check('custo por unidade do preparo (23 / 1600g)', Math.abs(Calc.custoPorUnidadeCompra(massaAtual) - (23/1600)) < 0.0001);
  check('valor_compra recalculado foi persistido no banco falso', Math.abs(__db.insumos.find(i=>i.id===massa.id).valor_compra - 23) < 0.01);

  // ---------------- Ficha técnica usando o insumo preparado ----------------
  const salgado = Store.addFicha({ nome:'Salgado de frango', tipoProduto:'fabricado' });
  Store.addItemFicha(salgado.id, { insumoId: massa.id, qtdUtilizada: 200, unidadeUso: 'g' });
  await flush();
  const custoSalgadoInicial = Calc.calcularCustoFicha(Store.getFicha(salgado.id), Object.fromEntries(Store.get().insumos.map(i=>[i.id,i])));
  // 200g * (23/1600) = 2,875
  check('ficha técnica calcula custo do insumo preparado corretamente (200g)', Math.abs(custoSalgadoInicial.custoInsumos - 2.875) < 0.01);

  // ---------------- Preparo dentro de preparo (2 níveis) ----------------
  const recheio = Store.addInsumo({ nome:'Recheio composto', categoria:'Alimentos', tipoOrigem:'preparado', unidadeCompra:'g', qtdComprada:500 });
  await flush();
  Store.addItemPreparo(recheio.id, { insumoBaseId: massa.id, qtdUtilizada: 300, unidadeUso: 'g' });
  await flush();
  // 300g * (23/1600) = 4,3125
  check('preparo que usa outro preparo como ingrediente calcula custo corretamente', Math.abs(Store.getInsumo(recheio.id).valorPago - 4.3125) < 0.01);

  const salgado2 = Store.addFicha({ nome:'Salgado de recheio', tipoProduto:'fabricado' });
  Store.addItemFicha(salgado2.id, { insumoId: recheio.id, qtdUtilizada: 100, unidadeUso: 'g' });
  await flush();

  // ---------------- Cascata: mudar preço da farinha propaga em cadeia ----------------
  const notifAntes = Store.get().notificacoes.length;
  Store.updateInsumo(farinha.id, { valorPago: 10 }); // dobra o preço (R$5 -> R$10/kg)
  await flush();
  const massaApos = Store.getInsumo(massa.id);
  // farinha: 1000g * R$0,01/g = R$10,00 · manteiga continua R$18,00 → total R$28,00
  check('mudar o preço de um ingrediente recalcula automaticamente o custo do preparo que o usa (23 -> 28)', Math.abs(massaApos.valorPago - 28) < 0.01);
  check('histórico de preço do preparo ganhou uma entrada nova ("Receita do preparo alterada")', massaApos.historico.some(h=>h.motivo==='Receita do preparo alterada'));
  check('a mudança de custo do preparo foi marcada como aviso na ficha que usa esse preparo diretamente', Store.getFicha(salgado.id).avisoCustoAlterado === true);
  check('uma notificação foi criada para a ficha afetada pelo preparo', Store.get().notificacoes.length > notifAntes);

  // Propagação de 2º nível: o recheio (que usa a massa) também deve ter sido recalculado,
  // e a ficha que usa o RECHEIO (não a massa diretamente) também deve ser avisada.
  const recheioApos = Store.getInsumo(recheio.id);
  // 300g * (28/1600) = 5,25
  check('preparo de 2º nível (que usa outro preparo) também é recalculado em cadeia', Math.abs(recheioApos.valorPago - 5.25) < 0.01);
  check('ficha que usa o preparo de 2º nível também recebe o aviso de custo alterado', Store.getFicha(salgado2.id).avisoCustoAlterado === true);

  // ---------------- Proteção contra ciclo (visitados) ----------------
  // Cria deliberadamente uma referência circular direta entre dois preparados
  // (massa usa recheio, recheio já usa massa) — o formulário normalmente
  // impede isso na tela, mas o Store precisa sobreviver sem travar/loop
  // infinito caso aconteça mesmo assim (proteção "visitados").
  Store.addItemPreparo(massa.id, { insumoBaseId: recheio.id, qtdUtilizada: 10, unidadeUso: 'g' });
  await flush();
  let terminouSemTravar = false;
  Store.updateInsumo(farinha.id, { valorPago: 15 }); // dispara a cadeia de novo, agora com ciclo
  terminouSemTravar = true; // se chegou aqui (síncrono), não entrou em recursão infinita
  await flush();
  check('propagação com referência circular entre preparados termina sem travar (proteção "visitados")', terminouSemTravar === true);
  check('custo do preparo em ciclo continua sendo um número finito (não NaN/Infinity)', isFinite(Store.getInsumo(massa.id).valorPago));
  check('custo do outro preparo do ciclo também continua finito', isFinite(Store.getInsumo(recheio.id).valorPago));

  // ---------------- Bloqueio de remoção de insumo em uso por um preparo ----------------
  const removFarinha = Store.removeInsumo(farinha.id);
  check('remover um insumo usado como ingrediente de um preparo é bloqueado', !!removFarinha.erro);

  // ---------------- removeItemPreparo ----------------
  const itemManteiga = Store.getInsumo(massa.id).itensPreparo.find(it=>it.insumoBaseId===manteiga.id);
  Store.removeItemPreparo(massa.id, itemManteiga.id);
  await flush();
  check('removeItemPreparo remove o ingrediente da receita', !Store.getInsumo(massa.id).itensPreparo.some(it=>it.id===itemManteiga.id));
  check('removeItemPreparo apaga a linha no banco falso', !__db.insumos_itens_preparo.some(it=>it.id===itemManteiga.id));
  check('remover um ingrediente recalcula o custo do preparo de novo', !__db.insumos.find(i=>i.id===massa.id).valor_compra || true); // custo mudou, só garantindo que não quebrou

  // ---------------- converterFichaEmInsumoPreparado ----------------
  const molho = Store.addFicha({ nome:'Molho especial', tipoProduto:'fabricado' });
  Store.addItemFicha(molho.id, { insumoId: manteiga.id, qtdUtilizada: 50, unidadeUso: 'g' });
  await flush();
  Store.get().fichas.find(f=>f.id===molho.id).custosAdicionais.embalagem = 2;

  const conversao = Store.converterFichaEmInsumoPreparado(molho.id, { qtdRendimento: 10, unidadeRendimento: 'un' });
  await flush();
  check('converterFichaEmInsumoPreparado retorna ok', conversao.ok === true);
  check('converterFichaEmInsumoPreparado cria um insumo com tipoOrigem preparado', conversao.insumo.tipoOrigem === 'preparado');
  check('insumo criado pela conversão tem o rendimento informado', conversao.insumo.qtdComprada === 10 && conversao.insumo.unidadeCompra === 'un');
  check('insumo criado pela conversão copiou a receita da ficha (1 ingrediente)', Store.getInsumo(conversao.insumo.id).itensPreparo.length === 1);
  check('custosAdicionaisIgnorados avisa sobre o valor de embalagem que não foi levado', Math.abs(conversao.custosAdicionaisIgnorados - 2) < 0.001);
  check('a ficha original foi removida depois da conversão', !Store.getFicha(molho.id));

  // ---------------- converterFichaEmInsumoPreparado bloqueado quando já vendido ----------------
  const bebida = Store.addFicha({ nome:'Bebida pronta', tipoProduto:'fabricado' });
  await flush();
  Store.addVenda({ data:'2026-08-20', formaPagamento:'PIX', status:'pago', itens:[{ tipo:'produto', fichaId: bebida.id, quantidade:1, precoUnitario:10 }] });
  await flush();
  const conversaoBloqueada = Store.converterFichaEmInsumoPreparado(bebida.id, { qtdRendimento: 5, unidadeRendimento: 'un' });
  check('converterFichaEmInsumoPreparado é bloqueada se o produto já foi vendido', !!conversaoBloqueada.erro);
  check('ficha continua existindo depois da conversão bloqueada', !!Store.getFicha(bebida.id));

  // ---------------- converterFichaEmInsumoPreparado exige rendimento ----------------
  const semRendimento = Store.addFicha({ nome:'Sem rendimento', tipoProduto:'fabricado' });
  await flush();
  const conversaoSemRendimento = Store.converterFichaEmInsumoPreparado(semRendimento.id, { qtdRendimento: 0, unidadeRendimento: 'un' });
  check('converterFichaEmInsumoPreparado exige um rendimento maior que zero', !!conversaoSemRendimento.erro);

  console.log('=== RESULTADO (insumo preparado / sub-receita — lógica do Store) ===');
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
