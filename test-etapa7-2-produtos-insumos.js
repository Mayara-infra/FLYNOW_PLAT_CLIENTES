/* =====================================================================
   Testes da Etapa 7.2 — Cadastro de produtos e insumos
   ---------------------------------------------------------------------
   Duas partes:
   1. Calc — funções puras novas (produtosComEstoqueBaixo com fallback,
      insumosComEstoqueBaixo, quantidadeParaComprar). Sem banco.
   2. Store — addFicha/updateFicha/addInsumo/updateInsumo com os campos
      novos (tipoProduto, estoqueMinimo/Maximo, fatorConversaoUso) e
      atualizarFuncaoColaborador, contra um banco falso em memória (o
      mesmo padrão de mock usado em test-store-mock.js).

   NÃO testa RLS real — isso já foi validado à parte, direto contra um
   Postgres real (ver README, seção 10.3/11 e sql/010, sql/011).
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* =====================================================================
   PARTE 1 — Calc (funções puras, sem precisar carregar o Store)
   ===================================================================== */
function testarCalc(){
  const sandbox = { console };
  const context = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
  vm.runInContext(code, context, { filename: 'calculos.js' });

  // "const Calc" no topo de calculos.js cria uma binding léxica dentro do
  // contexto do vm, mas NÃO vira propriedade do objeto sandbox (mesmo
  // comportamento de "let/const" no escopo global de qualquer JS) — por
  // isso os checks rodam DENTRO do mesmo contexto (via outro
  // runInContext), em vez de tentar ler "context.Calc" do lado de fora.
  const testBody = `
(() => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  // produtosComEstoqueBaixo — usa estoqueMinimo quando presente
  const fichaComMinimo = { id:'f1', estoqueQtd: 8, estoqueMinimo: 10, estoqueReporEm: null };
  check('produtosComEstoqueBaixo inclui produto com estoqueQtd <= estoqueMinimo', Calc.produtosComEstoqueBaixo([fichaComMinimo]).length===1);

  const fichaAcimaDoMinimo = { id:'f2', estoqueQtd: 20, estoqueMinimo: 10, estoqueReporEm: null };
  check('produtosComEstoqueBaixo NÃO inclui produto acima do mínimo', Calc.produtosComEstoqueBaixo([fichaAcimaDoMinimo]).length===0);

  // fallback: sem estoqueMinimo, mas com o antigo estoqueReporEm (dado ainda não migrado)
  const fichaSoComReporEm = { id:'f3', estoqueQtd: 4, estoqueMinimo: null, estoqueReporEm: 5 };
  check('produtosComEstoqueBaixo cai para estoqueReporEm quando estoqueMinimo ainda não foi migrado', Calc.produtosComEstoqueBaixo([fichaSoComReporEm]).length===1);

  const fichaSemNenhumAlerta = { id:'f4', estoqueQtd: 4, estoqueMinimo: null, estoqueReporEm: null };
  check('produtosComEstoqueBaixo NÃO inclui produto sem nenhum alerta configurado', Calc.produtosComEstoqueBaixo([fichaSemNenhumAlerta]).length===0);

  // insumosComEstoqueBaixo
  const insumoBaixo = { id:'i1', estoqueQtd: 2, estoqueMinimo: 5 };
  const insumoOk = { id:'i2', estoqueQtd: 50, estoqueMinimo: 5 };
  const insumoNaoControlado = { id:'i3', estoqueQtd: null, estoqueMinimo: null };
  const baixos = Calc.insumosComEstoqueBaixo([insumoBaixo, insumoOk, insumoNaoControlado]);
  check('insumosComEstoqueBaixo encontra só o insumo abaixo do mínimo', baixos.length===1 && baixos[0].id==='i1');

  // quantidadeParaComprar
  check('quantidadeParaComprar calcula máximo - atual', Calc.quantidadeParaComprar({estoqueQtd:8, estoqueMaximo:50})===42);
  check('quantidadeParaComprar nunca é negativo (item acima do máximo)', Calc.quantidadeParaComprar({estoqueQtd:60, estoqueMaximo:50})===0);
  check('quantidadeParaComprar é null quando falta estoqueMaximo', Calc.quantidadeParaComprar({estoqueQtd:8, estoqueMaximo:null})===null);
  check('quantidadeParaComprar é null quando falta estoqueQtd (não controlado)', Calc.quantidadeParaComprar({estoqueQtd:null, estoqueMaximo:50})===null);

  __setResultadoCalc(checks);
})();
`;
  let checksCalc = [];
  sandbox.__setResultadoCalc = (chks)=>{ checksCalc = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-calc.js' });
  checksCalc.forEach(c=>check(c.name, c.ok));
}

/* =====================================================================
   PARTE 2 — Store (banco falso em memória, mesmo padrão de test-store-mock.js)
   ===================================================================== */
async function testarStore(){
  const db = {
    companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[],
    custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[],
    clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[],
    contratos_parcelas:[], orcamentos:[], orcamentos_itens:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[]
  };
  db.companies['company-teste'] = { id:'company-teste', nome:'Donana Lanchonete', faturamento_medio_mensal: 15000 };
  // Colaborador pré-existente, pra testar atualizarFuncaoColaborador.
  db.users.push({ id:'colab-1', company_id:'company-teste', nome:'Ana Caixa', email:'ana@donana.com', papel:'company_user', funcao:null, criado_em:'2026-08-01T00:00:00Z' });
  // Ficha pré-existente com dado "não migrado" (só estoque_repor_em, sem estoque_minimo) — testa o fallback do mapeamento em carregar().
  db.fichas_tecnicas.push({
    id:'ficha-legado', company_id:'company-teste', nome:'Produto Antigo', categoria:'Outros', unidade_venda:'1 unidade',
    embalagem:0, frete:0, taxas_extra:0, outros_custos:0, margem_desejada_pct:30, aviso_custo_alterado:false,
    codigo:'', fornecedor:'', estoque_qtd:3, estoque_repor_em:5, tipo_produto:null, estoque_minimo:null, estoque_maximo:null,
    criado_em:'2026-08-01T00:00:00Z'
  });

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

  // ---- Fallback de mapeamento: ficha "legado" (só estoque_repor_em) ----
  const legado = Store.getFicha('ficha-legado');
  check('carregar() usa estoque_repor_em como fallback de estoqueMinimo em ficha ainda não migrada', legado.estoqueMinimo===5);

  // ---- addFicha com tipoProduto/estoqueMinimo/estoqueMaximo ----
  const nova = Store.addFicha({ nome:'Coca-Cola 350ml', tipoProduto:'revenda', estoqueQtd:8, estoqueMinimo:10, estoqueMaximo:50 });
  check('addFicha grava tipoProduto no objeto local', nova.tipoProduto==='revenda');
  check('addFicha grava estoqueMinimo/estoqueMaximo no objeto local', nova.estoqueMinimo===10 && nova.estoqueMaximo===50);
  check('addFicha espelha estoqueMinimo em estoqueReporEm (compatibilidade)', nova.estoqueReporEm===10);

  console.log('=== RESULTADO (Store — Etapa 7.2, parte 1) ===');
  __setResultadoParcial(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store, parte 1):', e); __setResultadoParcial([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  // "db" vive no Node, fora do sandbox do vm — por isso os checks que
  // precisam olhar o banco falso diretamente (ex: conferir a linha
  // persistida) são feitos aqui fora, depois do vm rodar (ver mais abaixo).
  let checksParte1 = [];
  sandbox.__setResultadoParcial = (chks)=>{ checksParte1 = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-etapa7-2-parte1.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksParte1.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo a linha persistida no banco falso (fora do vm) ----
  const linhaFichaNova = db.fichas_tecnicas.find(f=>f.nome==='Coca-Cola 350ml');
  check('addFicha persiste tipo_produto/estoque_minimo/estoque_maximo no banco', linhaFichaNova && linhaFichaNova.tipo_produto==='revenda' && linhaFichaNova.estoque_minimo===10 && linhaFichaNova.estoque_maximo===50);
  check('addFicha persiste estoque_repor_em espelhado (compatibilidade)', linhaFichaNova && linhaFichaNova.estoque_repor_em===10);

  // ---- updateFicha muda estoqueMinimo e mantém o espelho em estoqueReporEm ----
  const testBody2 = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }
  const ficha = Store._state.fichas.find(f=>f.nome==='Coca-Cola 350ml');
  Store.updateFicha(ficha.id, { estoqueMinimo: 15 });
  check('updateFicha atualiza estoqueMinimo no objeto local', ficha.estoqueMinimo===15);
  check('updateFicha espelha a mudança em estoqueReporEm também', ficha.estoqueReporEm===15);

  // ---- addInsumo com saldo de estoque ----
  const insumo = Store.addInsumo({ nome:'Farinha', unidadeCompra:'kg', qtdComprada:1, valorPago:5, estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:100, fatorConversaoUso:1000 });
  check('addInsumo grava estoqueQtd/estoqueMinimo/estoqueMaximo/fatorConversaoUso no objeto local', insumo.estoqueQtd===20 && insumo.estoqueMinimo===5 && insumo.estoqueMaximo===100 && insumo.fatorConversaoUso===1000);

  // ---- updateInsumo muda só o saldo, preserva o resto ----
  Store.updateInsumo(insumo.id, { estoqueQtd: 18 });
  check('updateInsumo atualiza estoqueQtd', insumo.estoqueQtd===18);
  check('updateInsumo preserva estoqueMinimo (não apagou o que não foi enviado nesta chamada)', insumo.estoqueMinimo===5);

  // ---- atualizarFuncaoColaborador ----
  Store._state.usuariosEmpresa = [{ id:'colab-1', nome:'Ana Caixa', email:'ana@donana.com', papel:'company_user', funcao:'' }];
  await Store.atualizarFuncaoColaborador('colab-1', 'Caixa');
  const colab = Store._state.usuariosEmpresa.find(u=>u.id==='colab-1');
  check('atualizarFuncaoColaborador atualiza a função no cache local', colab.funcao==='Caixa');

  const r = await Store.atualizarFuncaoColaborador('id-que-nao-existe', 'Cozinha');
  check('atualizarFuncaoColaborador não quebra ao receber um id desconhecido, devolve erro', r && r.error);

  console.log('=== RESULTADO (Store — Etapa 7.2, parte 2) ===');
  __setResultadoParcial2(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Store, parte 2):', e); __setResultadoParcial2([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksParte2 = [];
  sandbox.__setResultadoParcial2 = (chks)=>{ checksParte2 = chks; };
  vm.runInContext(testBody2, context, { filename: 'test-body-etapa7-2-parte2.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksParte2.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo no banco falso que updateInsumo/updateFicha/atualizarFuncaoColaborador persistiram de verdade ----
  const linhaInsumo = db.insumos.find(i=>i.nome==='Farinha');
  check('updateInsumo persiste estoque_qtd novo no banco', linhaInsumo && linhaInsumo.estoque_qtd===18);
  const linhaFichaAtualizada = db.fichas_tecnicas.find(f=>f.nome==='Coca-Cola 350ml');
  check('updateFicha persiste estoque_minimo e estoque_repor_em espelhado no banco', linhaFichaAtualizada && linhaFichaAtualizada.estoque_minimo===15 && linhaFichaAtualizada.estoque_repor_em===15);
  const linhaColab = db.users.find(u=>u.id==='colab-1');
  check('atualizarFuncaoColaborador persiste a função no banco (users.funcao)', linhaColab && linhaColab.funcao==='Caixa');

  check('nenhum toast de erro disparado durante o teste', !toastLog.some(t=>t.tipo==='erro'));
}

(async () => {
  testarCalc();
  await testarStore();

  console.log('\\n=== RESULTADO FINAL (Etapa 7.2 — Cadastro de produtos e insumos) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\\nTODOS OS ${checks.length} TESTES PASSARAM` : '\\nALGUM TESTE FALHOU — veja acima.');
  process.exit(allOk ? 0 : 1);
})();
