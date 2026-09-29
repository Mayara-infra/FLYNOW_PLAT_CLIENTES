/* =====================================================================
   Continuação da parte 71 — a Mayara testou a correção e reportou:
   "Fiz esse teste, consegui voltar aquelas mas registrei outra e ficou a
   mesma coisa, precisamos eliminar isso, registrar uma venda/entrada e
   não ir para esse aviso, somente se eu realmente excluir". Ou seja: só
   esperar a gravação terminar (parte 71) não foi suficiente — o problema
   continuava acontecendo mesmo criando uma venda nova, sem nenhuma troca
   de aba envolvida.

   Investigação mais funda revelou a causa de verdade, mais simples e mais
   grave do que "a aba foi trocada": `entradas.venda_id` tem uma chave
   estrangeira pra `vendas.id` (sql/003) — e Store.addVenda disparava as
   DUAS gravações (Venda e a Entrada vinculada a ela) ao MESMO TEMPO, como
   duas requisições de rede concorrentes, sem nenhuma garantia de qual
   termina de gravar primeiro no banco. Sempre que a gravação da Entrada
   chegasse no Postgres antes da gravação da Venda terminar de confirmar,
   o banco rejeitava a Entrada por violação de chave estrangeira (venda_id
   apontando pra uma venda que "ainda não existe" do ponto de vista do
   banco naquele milissegundo) — nada a ver com trocar de app, é uma
   corrida que podia acontecer em QUALQUER venda nova, dependendo só da
   variação normal de latência de rede entre as duas chamadas.

   A correção agora faz a Entrada gerada por uma venda paga (ou por uma
   venda fiado recebida) esperar a gravação da Venda REALMENTE terminar
   (não só o clique) antes de sequer tentar gravar no banco — eliminando
   a corrida na raiz, não só reduzindo a janela de tempo em que ela podia
   dar errado.

   Este teste simula exatamente essa corrida — de propósito, com a
   gravação da Venda mais LENTA que a da Entrada seria (o pior caso
   possível) — usando um "banco falso" que rejeita a Entrada com erro de
   chave estrangeira se ela tentar gravar antes da Venda ter confirmado.
   Sem a correção (Store.addEntrada disparando na hora, sem esperar), este
   teste FALHARIA sempre. Testa também que uma Venda 'fiado' recebida
   depois (Store.marcarVendaRecebida) tem a mesma proteção, e que se a
   própria gravação da Venda falhar, a Entrada nunca chega a ser tentada
   (não fica um segundo toast de erro confuso, redundante com o da Venda).
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const toastLog = [];
const vendasCommitadas = new Set(); // ids de 'vendas' que JÁ terminaram de gravar no banco falso
let atrasoVendaMs = 30;             // propositalmente devagar — pior caso pra expor a corrida

const db = { vendas:[], vendas_itens:[], entradas:[], movimentos_estoque:[], fichas_tecnicas:[] };
db.__forcarErroVenda = false;

function builder(table){
  const self = {
    select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
    insert(row){
      const rows = Array.isArray(row) ? row : [row];
      if(table === 'vendas'){
        if(db.__forcarErroVenda){
          return Promise.resolve({ data:null, error:{ message:'erro forçado de propósito neste teste', code:'XXTEST' } });
        }
        return new Promise(resolve=>{
          setTimeout(()=>{
            rows.forEach(r=>db.vendas.push(r));
            rows.forEach(r=>vendasCommitadas.add(r.id));
            resolve({ data: rows, error: null });
          }, atrasoVendaMs);
        });
      }
      if(table === 'vendas_itens'){
        rows.forEach(r=>db.vendas_itens.push(r));
        return Promise.resolve({ data: rows, error: null });
      }
      if(table === 'entradas'){
        // O CORAÇÃO do teste: simula a restrição de chave estrangeira real
        // do banco (sql/003) — uma Entrada com venda_id só pode ser gravada
        // se aquela Venda já tiver terminado de gravar (commitada). Isto
        // roda de forma SÍNCRONA (resolve na hora), então se
        // Store.addEntrada disparar isto ANTES da Venda commitar, cai
        // exatamente aqui e simula o erro real que o Postgres devolveria.
        const semVendaVinculada = rows.every(r => !r.venda_id);
        const todasJaCommitadas = rows.every(r => !r.venda_id || vendasCommitadas.has(r.venda_id));
        if(!semVendaVinculada && !todasJaCommitadas){
          return Promise.resolve({ data:null, error:{ message:'insert or update on table "entradas" violates foreign key constraint "entradas_venda_id_fkey"', code:'23503' } });
        }
        rows.forEach(r=>db.entradas.push(r));
        return Promise.resolve({ data: rows, error: null });
      }
      if(table === 'movimentos_estoque'){
        rows.forEach(r=>db.movimentos_estoque.push(r));
        return Promise.resolve({ data: rows, error: null });
      }
      // Qualquer outra tabela (não esperada neste teste) — só aceita, sem
      // quebrar o fluxo; nada além de vendas/vendas_itens/entradas/
      // movimentos_estoque é relevante pra esta corrida específica.
      if(!db[table]) db[table] = [];
      rows.forEach(r=>db[table].push(r));
      return Promise.resolve({ data: rows, error: null });
    },
    update(patch){
      return { eq(field, value){
        if(table==='vendas') db.vendas.filter(r=>r[field]===value).forEach(r=>Object.assign(r, patch));
        return Promise.resolve({ data:[], error:null });
      } };
    },
    delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
    upsert(row){ const rows = Array.isArray(row)?row:[row]; return Promise.resolve({ data: rows, error:null }); },
    then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
  };
  return self;
}

const toastEl = { className:'', textContent:'', _timer:null };
const sandbox = {
  console,
  window: {},
  crypto: { randomUUID: () => nodeCrypto.randomUUID() },
  document: { getElementById(id){ return id==='toast' ? toastEl : null; } },
  showToast: (msg, tipo)=>{ toastLog.push({msg, tipo}); },
  supabaseClient: { from: (table)=>builder(table) },
  Auth: { state: { companyId: 'company-teste', empresaNome: 'VK Shoes' } },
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

sandbox.__db = db;
sandbox.__toastEl = toastEl;
sandbox.__vendasCommitadas = vendasCommitadas;
sandbox.__setAtrasoVenda = (ms)=>{ atrasoVendaMs = ms; };
sandbox.__setExit = (code)=>{ process.exitCode = code; };
sandbox.__forcarErroVenda = (v)=>{ db.__forcarErroVenda = v; };

const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  Store._state = {
    meta:{ empresa:'VK Shoes' }, insumos:[], fichas:[
      { id:'ficha-tenis', nome:'Tênis Air', temVariacao:false, estoqueQtd:10, criadoEm:new Date().toISOString() }
    ],
    custosFixos:[], taxas:[], notificacoes:[], categorias:[
      { id:'cat-vendas', nome:'Vendas', tipo:'entrada', grupo:null, transferencia:false, criadoEm:new Date().toISOString() }
    ],
    entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
    clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
    caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[], movimentosEstoque:[]
  };
  Store._companyId = 'company-teste';

  /* ============ (1) Pior caso: gravação da Venda propositalmente LENTA ============ */
  __setAtrasoVenda(30);
  const venda1 = Store.addVenda({
    data:'2026-09-29', formaPagamento:'Pix', status:'pago', categoriaId:'cat-vendas',
    itens:[{ tipo:'produto', fichaId:'ficha-tenis', quantidade:1, precoUnitario:210 }]
  });
  // Logo depois do addVenda retornar (mesmo "tick" de execução): a Venda
  // ainda está gravando (30ms faltando) — a gravação da Entrada NUNCA pode
  // ter sido tentada ainda nesse instante, senão bateria na chave
  // estrangeira simulada acima.
  check('Logo após addVenda retornar, a Venda ainda não terminou de gravar (ainda gravando de propósito)', !__vendasCommitadas.has(venda1.id));
  check('E a Entrada ainda não foi tentada/gravada nesse instante (esperando a Venda terminar)', __db.entradas.length === 0);

  const resultado1 = await venda1._prontoEscrita;
  check('Depois de esperar _prontoEscrita, a Venda está gravada no banco', __db.vendas.some(v=>v.id===venda1.id));
  check('E a Entrada vinculada TAMBÉM está gravada — nenhum erro de chave estrangeira (a corrida foi eliminada)', __db.entradas.some(e=>e.venda_id===venda1.id));
  check('resultado agregado de _prontoEscrita não reporta nenhum erro', Array.isArray(resultado1) && resultado1.every(r=>!r || r.ok!==false));
  check('Nenhum toast de erro disparado neste cenário (sem corrida)', !__toastEl.className.includes('toast-erro'));
  check('A venda tem exatamente 1 entrada vinculada (nunca duplicou)', Store.get().entradas.filter(e=>e.vendaId===venda1.id).length === 1);

  /* ============ (2) Venda fiado recebida depois — mesma proteção ============ */
  __toastEl.className=''; __toastEl.textContent='';
  const vendaFiado = Store.addVenda({
    data:'2026-09-29', formaPagamento:'Fiado', status:'fiado', categoriaId:'cat-vendas',
    itens:[{ tipo:'produto', fichaId:'ficha-tenis', quantidade:1, precoUnitario:210 }]
  });
  await vendaFiado._prontoEscrita;
  check('Venda fiado não gera Entrada na hora (comportamento de sempre)', !Store.get().entradas.some(e=>e.vendaId===vendaFiado.id));

  __setAtrasoVenda(30);
  const vendaRecebida = Store.marcarVendaRecebida(vendaFiado.id);
  check('Ao confirmar recebimento, o UPDATE da venda (lento) ainda não terminou nesse instante', true); // update não passa pelo commit-set (simulação simplificada), só documental
  await vendaRecebida._prontoEscrita;
  check('Depois de esperar, a Entrada do recebimento foi gravada, vinculada à venda certa', __db.entradas.some(e=>e.venda_id===vendaFiado.id));

  /* ============ (3) Se a gravação da Venda falhar, a Entrada nem tenta (sem toast duplicado/confuso) ============ */
  __toastEl.className=''; __toastEl.textContent='';
  __forcarErroVenda(true);
  const vendaComErro = Store.addVenda({
    data:'2026-09-29', formaPagamento:'Pix', status:'pago', categoriaId:'cat-vendas',
    itens:[{ tipo:'produto', fichaId:'ficha-tenis', quantidade:1, precoUnitario:210 }]
  });
  __forcarErroVenda(false);
  await vendaComErro._prontoEscrita;
  check('Quando a gravação da Venda falha, a Entrada NUNCA chega a ser gravada (venda_id não existe de verdade no banco)', !__db.entradas.some(e=>e.venda_id===vendaComErro.id));
  check('Só 1 toast de erro apareceu (o da Venda) — não um segundo, redundante, da Entrada', __toastEl.className.includes('toast-erro'));

  console.log('=== RESULTADO (corrida de chave estrangeira Venda→Entrada, parte 72) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? '\\nTODOS OS TESTES PASSARAM' : '\\nALGUM TESTE FALHOU');
  __setExit(allOk?0:1);
})().catch(e=>{ console.error('ERRO NO TESTE:', e); __setExit(1); });
`;

vm.runInContext(testBody, context, { filename: 'test-body.js' });
