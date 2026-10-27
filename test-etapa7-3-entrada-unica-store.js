/* =====================================================================
   Testes da Etapa 7 Ajustes, parte 2 — "Nova entrada" única (Store).
   ---------------------------------------------------------------------
   1. Calc.semanaDoAno — número da semana a partir de uma data.
   2. Store.addVenda com os campos novos (categoriaId, clienteNome,
      descricao, taxas, desconto) — persistidos na venda E propagados
      para a Entrada gerada automaticamente.
   3. Store.marcarVendaRecebida propaga os mesmos campos para a Entrada
      gerada no recebimento do fiado.
   4. Store.addEntrada/updateEntrada com taxas/desconto (entrada simples,
      sem item vinculado).

   NÃO testa o formulário único em si (toggle de campos, cálculo do
   valor sugerido, aviso de estoque) — isso é coberto pelo teste de
   navegador real, tests/test-etapa7-3-entrada-unica-render.js.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* =====================================================================
   PARTE 1 — Calc.semanaDoAno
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

  check('semanaDoAno de 2026-08-03 é 32 (mesma semana que a usuária viu na planilha dela)', Calc.semanaDoAno('2026-08-03') === 32);
  check('semanaDoAno de 2026-08-18 é 34', Calc.semanaDoAno('2026-08-18') === 34);
  check('semanaDoAno de 2026-01-01 é 1', Calc.semanaDoAno('2026-01-01') === 1);
  check('semanaDoAno de data vazia é null (não quebra o form)', Calc.semanaDoAno('') === null);
  check('semanaDoAno de data inválida é null', Calc.semanaDoAno('abacate') === null);

  __setResultado(checks);
})();
`;
  let resultado = [];
  sandbox.__setResultado = (chks)=>{ resultado = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-calc-semana.js' });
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

  const cat = Store.addCategoria ? null : null; // categorias não têm addCategoria testado aqui — usamos id direto.
  const catVendasId = 'cat-vendas-balcao';
  Store._state.categorias.push({ id: catVendasId, nome:'Vendas de produtos', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString() });

  const patePorFrango = Store.addFicha({ nome:'Patê de frango - 1kg', tipoProduto:'revenda', precoCompra: 20, precoAtual: 60, estoqueQtd: 10, estoqueMinimo: 3 });

  // ---- addVenda com item único (caminho da "Nova entrada" única quando um produto é escolhido) ----
  const venda1 = Store.addVenda({
    data:'2026-08-03', clienteNome:'Josy', categoriaId: catVendasId, descricao:'Patê de frango - 1 kg',
    formaPagamento:'Pix', status:'pago', taxas: 2.5, desconto: null,
    itens: [{ tipo:'produto', fichaId: patePorFrango.id, quantidade: 1, precoUnitario: 60 }]
  });
  check('addVenda grava clienteNome livre (sem exigir cliente cadastrado)', venda1.clienteNome === 'Josy');
  check('addVenda grava categoriaId', venda1.categoriaId === catVendasId);
  check('addVenda grava descricao', venda1.descricao === 'Patê de frango - 1 kg');
  check('addVenda grava taxas (informativo)', venda1.taxas === 2.5);
  check('addVenda grava valorTotal correto (1 x 60 = 60)', venda1.valorTotal === 60);

  const fichaAposVenda = Store.getFicha(patePorFrango.id);
  check('addVenda baixa o estoque automaticamente (10 - 1 = 9)', fichaAposVenda.estoqueQtd === 9);

  const entradaGerada = Store._state.entradas.find(e=>e.vendaId===venda1.id);
  check('addVenda (status pago) gera a Entrada automaticamente', !!entradaGerada);
  check('Entrada gerada herda o clienteNome da venda', entradaGerada && entradaGerada.clienteNome === 'Josy');
  check('Entrada gerada herda a categoriaId da venda', entradaGerada && entradaGerada.categoriaId === catVendasId);
  check('Entrada gerada herda a descricao da venda', entradaGerada && entradaGerada.descricao === 'Patê de frango - 1 kg');
  check('Entrada gerada herda as taxas da venda', entradaGerada && entradaGerada.taxas === 2.5);
  check('Entrada gerada herda o valor correto (60)', entradaGerada && entradaGerada.valor === 60);

  // ---- venda fiado: entrada só nasce no recebimento, com os mesmos campos propagados ----
  const vendaFiado = Store.addVenda({
    data:'2026-08-05', clienteNome:'Maria', categoriaId: catVendasId, descricao:'Bolo Pudim - 700g',
    formaPagamento:'Fiado', status:'fiado', taxas: null, desconto: 5,
    itens: [{ tipo:'produto', fichaId: patePorFrango.id, quantidade: 1, precoUnitario: 55 }]
  });
  check('Venda fiado NÃO gera entrada na hora', !Store._state.entradas.some(e=>e.vendaId===vendaFiado.id));
  Store.marcarVendaRecebida(vendaFiado.id, '2026-08-06');
  const entradaRecebida = Store._state.entradas.find(e=>e.vendaId===vendaFiado.id);
  check('Ao marcar como recebida, gera a Entrada', !!entradaRecebida);
  check('Entrada do recebimento herda clienteNome/categoria/descricao/desconto da venda', entradaRecebida
    && entradaRecebida.clienteNome==='Maria' && entradaRecebida.categoriaId===catVendasId
    && entradaRecebida.descricao==='Bolo Pudim - 700g' && entradaRecebida.desconto===5);

  // ---- entrada simples (sem item) — caminho quando nenhum produto é escolhido no form único ----
  // Nota: o estoque já está em 8 neste ponto (10 - 1 da venda1 - 1 da vendaFiado —
  // a baixa de estoque acontece na hora da venda mesmo quando ela é fiado, como já
  // documentado em Store.addVenda). O que importa aqui é que uma Entrada SEM item
  // vinculado não mexe em estoque nenhum.
  const estoqueAntesDaEntradaSimples = Store.getFicha(patePorFrango.id).estoqueQtd;
  const entradaSimples = Store.addEntrada({ data:'2026-08-07', valor:80, categoriaId: catVendasId, formaPagamento:'Dinheiro', clienteNome:'Mãe', descricao:'', taxas: null, desconto: 10 });
  check('addEntrada simples grava desconto informativo', entradaSimples.desconto === 10);
  check('addEntrada simples NÃO tem vendaId (não é uma venda)', entradaSimples.vendaId === null);
  const fichaInalterada = Store.getFicha(patePorFrango.id);
  check('Entrada simples (sem item) não mexe no estoque', fichaInalterada.estoqueQtd === estoqueAntesDaEntradaSimples);

  Store.updateEntrada(entradaSimples.id, { valor: 95, desconto: 15 });
  const entradaAtualizada = Store.getEntrada(entradaSimples.id);
  check('updateEntrada persiste o novo desconto', entradaAtualizada.desconto === 15);

  console.log('=== RESULTADO (Store — Ajuste pós-7.2, Nova entrada única) ===');
  __setResultadoStore(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store):', e); __setResultadoStore([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksStore = [];
  sandbox.__setResultadoStore = (chks)=>{ checksStore = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-entrada-unica-store.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksStore.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo persistência no banco falso (colunas novas realmente gravadas) ----
  const linhaVenda1 = db.vendas.find(v=>v.descricao==='Patê de frango - 1 kg');
  check('Venda persiste cliente_nome/categoria_id/descricao/taxas no banco', linhaVenda1
    && linhaVenda1.cliente_nome==='Josy' && linhaVenda1.categoria_id==='cat-vendas-balcao'
    && linhaVenda1.taxas===2.5);
  const linhaEntradaSimples = db.entradas.find(e=>e.cliente_nome==='Mãe');
  check('Entrada simples persiste taxas/desconto no banco', linhaEntradaSimples && linhaEntradaSimples.desconto===15);

  check('nenhum toast de erro disparado durante o teste', !toastLog.some(t=>t.tipo==='erro'));
}

(async () => {
  testarCalc();
  await testarStore();

  console.log('\n=== RESULTADO FINAL (Ajuste pós-7.2 — Nova entrada única: Store) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exit(allOk ? 0 : 1);
})();
