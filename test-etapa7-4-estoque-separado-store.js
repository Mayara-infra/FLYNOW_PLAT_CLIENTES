/* =====================================================================
   Testes da Etapa 7 Ajustes, parte 3 — Estoque separado da Precificação
   (Store: Lojas + Movimentações do Estoque).
   ---------------------------------------------------------------------
   1. Store.addLoja/getLoja/removeLoja.
   2. Store.addMovimentoEstoque: entrada (soma), saída (subtrai), ajuste
      (recontagem absoluta, quantidade calculada como diferença), e
      transferência (NÃO muda o saldo total, só fica registrada).
   3. Store.addVenda passa a gravar um movimento de saída automático
      (origem='venda') toda vez que desconta estoque — e removeVenda
      gera o estorno (entrada, origem='ajuste') ao excluir a venda.

   NÃO testa as telas (Movimentações, Controle de Estoque, Lista de
   Compras) — isso é coberto pelo teste de navegador real,
   tests/test-etapa7-4-estoque-separado-render.js.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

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

  // ---- Lojas ----
  const lojaCentro = Store.addLoja({ nome: 'Loja Centro' });
  const lojaBairro = Store.addLoja({ nome: 'Loja Bairro' });
  check('addLoja grava o nome', lojaCentro.nome === 'Loja Centro');
  check('getLoja encontra a loja pelo id', Store.getLoja(lojaBairro.id).nome === 'Loja Bairro');
  check('Store.get().lojas lista as 2 lojas', Store.get().lojas.length === 2);

  // ---- Insumo e produto de revenda com estoque controlado ----
  const farinha = Store.addInsumo({ nome:'Farinha de trigo', categoria:'Perecíveis', unidadeCompra:'kg', qtdComprada:1, valorPago:5, estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:60 });
  const coca = Store.addFicha({ nome:'Coca-Cola 350ml', tipoProduto:'revenda', precoCompra:3.5, precoAtual:6, estoqueQtd:30, estoqueMinimo:10, estoqueMaximo:50 });

  // ---- Movimento tipo ENTRADA (reposição) ----
  const movEntrada = Store.addMovimentoEstoque({ data:'2026-08-10', tipoMovimento:'entrada', origem:'compra', insumoId:farinha.id, quantidade:10, lojaId:lojaCentro.id, observacao:'Compra semanal' });
  check('addMovimentoEstoque (entrada) soma no saldo do insumo (20+10=30)', Store.getInsumo(farinha.id).estoqueQtd === 30);
  check('Movimento de entrada grava estoqueAntes/estoqueDepois corretos', movEntrada.estoqueAntes === 20 && movEntrada.estoqueDepois === 30);
  check('Movimento de entrada grava a loja informada', movEntrada.lojaId === lojaCentro.id);

  // ---- Movimento tipo SAÍDA (uso interno) ----
  const movSaida = Store.addMovimentoEstoque({ data:'2026-08-11', tipoMovimento:'saida', origem:'uso_interno', fichaId:coca.id, quantidade:5, observacao:'Consumo interno' });
  check('addMovimentoEstoque (saída) subtrai do saldo do produto (30-5=25)', Store.getFicha(coca.id).estoqueQtd === 25);
  check('Movimento de saída grava estoqueDepois correto', movSaida.estoqueDepois === 25);

  // ---- Movimento tipo AJUSTE (recontagem física) ----
  const movAjuste = Store.addMovimentoEstoque({ data:'2026-08-12', tipoMovimento:'ajuste', origem:'ajuste', fichaId:coca.id, novoValor:22, observacao:'Contagem física' });
  check('addMovimentoEstoque (ajuste) define o saldo para o valor contado (22)', Store.getFicha(coca.id).estoqueQtd === 22);
  check('Movimento de ajuste calcula a quantidade como a diferença (25 -> 22 = 3)', Math.abs(movAjuste.quantidade - 3) < 0.001);

  // ---- Movimento tipo TRANSFERÊNCIA (não muda o saldo total) ----
  const antesTransferencia = Store.getFicha(coca.id).estoqueQtd;
  const movTransf = Store.addMovimentoEstoque({ data:'2026-08-13', tipoMovimento:'transferencia', origem:'transferencia', fichaId:coca.id, quantidade:8, lojaId:lojaCentro.id, lojaDestinoId:lojaBairro.id, observacao:'Reforço para a loja do bairro' });
  check('Transferência NÃO muda o saldo total (continua 22)', Store.getFicha(coca.id).estoqueQtd === antesTransferencia);
  check('Transferência grava loja de origem e destino', movTransf.lojaId === lojaCentro.id && movTransf.lojaDestinoId === lojaBairro.id);
  check('Transferência ainda assim registra a quantidade movimentada (8)', movTransf.quantidade === 8);

  check('Store.get().movimentosEstoque acumulou os 4 movimentos', Store.get().movimentosEstoque.length === 4);

  // ---- Rastreabilidade: uma venda gera automaticamente um movimento de saída ----
  const antesVenda = Store.getFicha(coca.id).estoqueQtd;
  const venda1 = Store.addVenda({ data:'2026-08-14', clienteNome:'Maria', itens:[{ tipo:'produto', fichaId:coca.id, quantidade:2, precoUnitario:6 }] });
  check('Venda desconta o estoque (via addMovimentoEstoque por trás)', Store.getFicha(coca.id).estoqueQtd === antesVenda - 2);
  const movimentoDaVenda = Store.get().movimentosEstoque.find(m=>m.origemVendaId===venda1.id);
  check('Venda gera um movimento de estoque rastreável (origem=venda, origemVendaId preenchido)', !!movimentoDaVenda && movimentoDaVenda.tipoMovimento==='saida' && movimentoDaVenda.origem==='venda');

  // ---- Excluir a venda estorna o estoque E gera um movimento de entrada (ajuste) ----
  const antesExcluir = Store.getFicha(coca.id).estoqueQtd;
  Store.removeVenda(venda1.id);
  check('Excluir a venda devolve o estoque (estorno)', Store.getFicha(coca.id).estoqueQtd === antesExcluir + 2);
  const movimentoEstorno = Store.get().movimentosEstoque.find(m=>m.observacao && m.observacao.includes('Estorno'));
  check('Excluir a venda gera um movimento de estorno rastreável (entrada, origem=ajuste)', !!movimentoEstorno && movimentoEstorno.tipoMovimento==='entrada' && movimentoEstorno.origem==='ajuste');

  console.log('=== RESULTADO (Store — Ajuste pós-7.2, parte 3: Lojas + Movimentações) ===');
  __setResultadoStore(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store):', e); __setResultadoStore([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksStore = [];
  sandbox.__setResultadoStore = (chks)=>{ checksStore = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-estoque-separado-store.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksStore.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo persistência no banco falso ----
  check('Loja persiste no banco', db.lojas.some(l=>l.nome==='Loja Centro'));
  check('Movimentos persistem no banco com estoque_antes/estoque_depois/loja_id', db.movimentos_estoque.some(m=>m.tipo_movimento==='entrada' && m.estoque_antes===20 && m.estoque_depois===30));
  check('Movimento de transferência persiste loja_id e loja_destino_id', db.movimentos_estoque.some(m=>m.tipo_movimento==='transferencia' && m.loja_destino_id));

  check('nenhum toast de erro disparado durante o teste', !toastLog.some(t=>t.tipo==='erro'));
}

(async () => {
  await testarStore();

  console.log('\n=== RESULTADO FINAL (Ajuste pós-7.2, parte 3 — Estoque separado: Store) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exit(allOk ? 0 : 1);
})();
