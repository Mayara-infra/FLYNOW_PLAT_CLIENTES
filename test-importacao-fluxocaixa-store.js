/* =====================================================================
   Teste de lógica do Store para a importação de relatório de fluxo de
   caixa (entradas/saídas de outro sistema) contra um Supabase FALSO (em
   memória) — mesmo padrão de test-insumo-preparado-store.js. Cobre:
   addEntrada/addSaida persistindo referenciaExterna, o carregamento do
   Supabase mapeando referencia_externa de volta, e
   Store.importarLancamentosFluxoCaixa: roteamento entrada x saída,
   validação de data/valor, e lançamentos manuais (sem referenciaExterna)
   nunca sendo tratados como duplicados entre si.

   Ajuste — "quando eu colocar relatorios ele não duplique, substitua":
   reimportar a mesma referenciaExterna (mesmo entre chamadas separadas,
   simulando reimportar o mesmo arquivo ou uma versão corrigida dele) não
   duplica o lançamento — em vez disso ATUALIZA o lançamento existente com
   os dados novos. Testado também: duas linhas com a mesma referência
   dentro do MESMO arquivo se sobrepõem entre si (a última vence).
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

  // ---------------- addEntrada/addSaida persistem referenciaExterna ----------------
  const e1 = Store.addEntrada({ data:'2026-08-30', valor:59.9, formaPagamento:'Dinheiro', clienteNome:'(não informado)', referenciaExterna:'81668' });
  await flush();
  check('addEntrada guarda referenciaExterna em memória', e1.referenciaExterna==='81668');
  const linhaDb = __db.entradas.find(r=>r.id===e1.id);
  check('addEntrada persiste referencia_externa no banco', linhaDb && linhaDb.referencia_externa==='81668');

  const s1 = Store.addSaida({ data:'2026-08-24', valor:120, formaPagamento:'PIX', fornecedor:'Fornecedor X', referenciaExterna:'sai-001' });
  await flush();
  check('addSaida guarda referenciaExterna em memória', s1.referenciaExterna==='sai-001');
  const linhaDbSaida = __db.saidas.find(r=>r.id===s1.id);
  check('addSaida persiste referencia_externa no banco', linhaDbSaida && linhaDbSaida.referencia_externa==='sai-001');

  // lançamento manual, sem referência externa — não deve ganhar nenhum valor "fantasma"
  const manual = Store.addEntrada({ data:'2026-08-25', valor:30, formaPagamento:'Dinheiro' });
  await flush();
  check('entrada manual (sem referenciaExterna) fica com o campo null', manual.referenciaExterna===null);

  // ---------------- recarrega do "Supabase" (_carregarDoSupabase) e confere o mapeamento de volta ----------------
  await Store.init();
  const recarregada = Store.get().entradas.find(e=>e.id===e1.id);
  check('_carregarDoSupabase mapeia referencia_externa de volta pra entradas', recarregada && recarregada.referenciaExterna==='81668');
  const recarregadaSaida = Store.get().saidas.find(s=>s.id===s1.id);
  check('_carregarDoSupabase mapeia referencia_externa de volta pra saidas', recarregadaSaida && recarregadaSaida.referenciaExterna==='sai-001');

  const antesEntradas = Store.get().entradas.length;
  const antesSaidas = Store.get().saidas.length;

  // ---------------- importarLancamentosFluxoCaixa: roteamento entrada x saída ----------------
  const r1 = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'90001', data:'2026-08-26', valor:100, tipo:'entrada', formaPagamento:'PIX', clienteNome:'(não informado)' },
    { referenciaExterna:'90002', data:'2026-08-26', valor:45, tipo:'saida', formaPagamento:'Dinheiro', clienteNome:'Fornecedor Y' }
  ]);
  await flush();
  check('importarLancamentosFluxoCaixa importa 1 entrada', r1.importadosEntrada===1);
  check('importarLancamentosFluxoCaixa importa 1 saída', r1.importadosSaida===1);
  check('nenhum atualizado na primeira importação (nada existia antes com essas referências)', r1.atualizadosEntrada===0 && r1.atualizadosSaida===0);
  check('nenhum erro na primeira importação', r1.erros.length===0);
  check('a entrada nova realmente entrou no estado', Store.get().entradas.length===antesEntradas+1);
  check('a saída nova realmente entrou no estado', Store.get().saidas.length===antesSaidas+1);
  const entradaImportada = Store.get().entradas.find(e=>e.referenciaExterna==='90001');
  check('entrada importada guarda a referenciaExterna certa', !!entradaImportada);
  check('entrada importada guarda o valor certo', entradaImportada && entradaImportada.valor===100);

  // ---------------- Ajuste "não duplique, substitua": reimportar as MESMAS referências, com valores CORRIGIDOS, atualiza em vez de duplicar ----------------
  const r2 = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'90001', data:'2026-08-26', valor:150, tipo:'entrada', formaPagamento:'Cartão', clienteNome:'Cliente Corrigido' },
    { referenciaExterna:'90002', data:'2026-08-26', valor:60, tipo:'saida', formaPagamento:'PIX', clienteNome:'Fornecedor Corrigido' }
  ]);
  await flush();
  check('reimportar as mesmas referências não cria lançamento novo', r2.importadosEntrada===0 && r2.importadosSaida===0);
  check('reimportar as mesmas referências ATUALIZA os 2 lançamentos existentes', r2.atualizadosEntrada===1 && r2.atualizadosSaida===1);
  check('o total de entradas NÃO cresceu depois da reimportação (substituiu, não duplicou)', Store.get().entradas.length===antesEntradas+1);
  check('o total de saídas NÃO cresceu depois da reimportação (substituiu, não duplicou)', Store.get().saidas.length===antesSaidas+1);
  const entradaAtualizada = Store.get().entradas.find(e=>e.referenciaExterna==='90001');
  check('a entrada existente foi realmente atualizada com o valor novo', entradaAtualizada && entradaAtualizada.valor===150 && entradaAtualizada.formaPagamento==='Cartão' && entradaAtualizada.clienteNome==='Cliente Corrigido');
  const saidaAtualizada = Store.get().saidas.find(s=>s.referenciaExterna==='90002');
  check('a saída existente foi realmente atualizada com o valor novo', saidaAtualizada && saidaAtualizada.valor===60 && saidaAtualizada.formaPagamento==='PIX' && saidaAtualizada.fornecedor==='Fornecedor Corrigido');
  check('o id da entrada não mudou (foi atualizada, não recriada)', entradaAtualizada && entradaAtualizada.id===entradaImportada.id);

  // a mesma lógica vale contra o que já existia ANTES de qualquer chamada a importarLancamentosFluxoCaixa
  // (ex: '81668' foi criada via addEntrada direto, simulando uma importação anterior)
  const r3 = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'81668', data:'2026-08-30', valor:70, tipo:'entrada', formaPagamento:'Dinheiro', clienteNome:'Cliente Novo' }
  ]);
  await flush();
  check('atualiza referência que já existia antes desta chamada, em vez de pular', r3.atualizadosEntrada===1 && r3.importadosEntrada===0);
  const entrada81668 = Store.get().entradas.find(e=>e.referenciaExterna==='81668');
  check('a entrada 81668 (criada fora da importação) foi atualizada com o valor novo', entrada81668 && entrada81668.valor===70 && entrada81668.clienteNome==='Cliente Novo');

  // ---------------- duas linhas com a MESMA referência dentro do MESMO arquivo se sobrepõem (a última vence) ----------------
  const antesEntradasDupInterna = Store.get().entradas.length;
  const r3b = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'dup-interna-1', data:'2026-08-31', valor:10, tipo:'entrada', formaPagamento:'Dinheiro', clienteNome:'Primeira leitura' },
    { referenciaExterna:'dup-interna-1', data:'2026-08-31', valor:99, tipo:'entrada', formaPagamento:'PIX', clienteNome:'Segunda leitura (vence)' }
  ]);
  await flush();
  check('linha 1 do arquivo cria o lançamento, linha 2 (mesma referência) atualiza em vez de duplicar', r3b.importadosEntrada===1 && r3b.atualizadosEntrada===1);
  check('só 1 lançamento novo entrou no estado (não 2)', Store.get().entradas.length===antesEntradasDupInterna+1);
  const dupInterna = Store.get().entradas.find(e=>e.referenciaExterna==='dup-interna-1');
  check('a última linha do arquivo é a que prevaleceu', dupInterna && dupInterna.valor===99 && dupInterna.clienteNome==='Segunda leitura (vence)');

  // ---------------- lançamentos SEM referenciaExterna nunca são tratados como duplicados entre si ----------------
  const r4 = Store.importarLancamentosFluxoCaixa([
    { data:'2026-08-27', valor:20, tipo:'entrada', formaPagamento:'Dinheiro', clienteNome:'(não informado)' },
    { data:'2026-08-27', valor:20, tipo:'entrada', formaPagamento:'Dinheiro', clienteNome:'(não informado)' }
  ]);
  await flush();
  check('linhas sem referenciaExterna nunca são consideradas duplicadas entre si', r4.importadosEntrada===2 && r4.atualizadosEntrada===0);

  // ---------------- validação: data ou valor inválido vira erro, não lançamento fantasma ----------------
  const antesEntradas2 = Store.get().entradas.length;
  const antesSaidas2 = Store.get().saidas.length;
  const r5 = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'ruim-1', data:'', valor:50, tipo:'entrada' },
    { referenciaExterna:'ruim-2', data:'2026-08-28', valor:0, tipo:'entrada' },
    { referenciaExterna:'ruim-3', data:'2026-08-28', valor:-10, tipo:'saida' }
  ]);
  await flush();
  check('data vazia gera erro e não importa', r5.erros.length===3);
  check('nada foi importado com data/valor inválidos', r5.importadosEntrada===0 && r5.importadosSaida===0);
  check('nenhum lançamento fantasma foi criado', Store.get().entradas.length===antesEntradas2 && Store.get().saidas.length===antesSaidas2);

  // ---------------- cliente "(não informado)" quando não vem nome ----------------
  const r6 = Store.importarLancamentosFluxoCaixa([
    { referenciaExterna:'sem-nome-1', data:'2026-08-29', valor:15, tipo:'entrada', formaPagamento:'Dinheiro' }
  ]);
  await flush();
  const semNome = Store.get().entradas.find(e=>e.referenciaExterna==='sem-nome-1');
  check('sem clienteNome informado, cai pra "(não informado)"', semNome && semNome.clienteNome==='(não informado)');

  console.log('=== RESULTADO (importação de fluxo de caixa — lógica do Store) ===');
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
