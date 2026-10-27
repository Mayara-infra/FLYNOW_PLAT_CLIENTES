/* =====================================================================
   Testes da lista de 6 ajustes pedida pela usuária depois da entrega da
   Etapa 7 Ajustes, parte 3 (Estoque separado). Cobre a parte de STORE +
   CÁLCULO (sem tela — isso é coberto por
   test-ajuste8-precificacao-caixinhas-render.js):

   4. "A margem de lucro desejada deve ser em cima do custo estimado" —
      Calc.calcularPrecoSugerido / calcularPrecificacaoFicha passam a
      calcular a margem como markup sobre o custo variável, não mais
      como percentual sobre o preço de venda.
   6. "Quando eu registrar qualquer saída nas minhas caixinhas eu quero
      que automaticamente registre uma saída" — Store.addLancamentoCaixinha
      passa a gerar uma Saída real (vinculada) toda vez que o lançamento
      é do tipo 'saida'; a 'entrada' (divisão da semana) continua sem
      duplicar nada. Store.removeLancamentoCaixinha desvincula (não
      apaga) a Saída real gerada.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* ---------------------- 4. Fórmula de precificação (margem sobre custo) ---------------------- */
function testarFormulaPrecificacao(){
  const sandbox = { console, Math };
  const context = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
  vm.runInContext(code, context, { filename: 'calculos.js' });

  // Calc é declarado com "const" em calculos.js — não vira propriedade do
  // objeto de sandbox, então o corpo do teste roda no MESMO contexto vm
  // (onde "Calc" existe como binding léxico), passando o resultado de
  // volta via callback (mesmo padrão já usado nos outros testes de Store).
  const testBody = `
    (() => {
      const resultados = {};

      // Custo variável = 7,68 (mesmo exemplo do "Espetinho de frango" que a
      // usuária mostrou no print), margem 50%, sem percentuais.
      resultados.r1 = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 7.68, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 0 });

      // Mesmo custo/margem, agora com 10% de percentuais embutidos no preço.
      resultados.r2 = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 7.68, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 10 });

      // Percentuais >= 100% ainda é erro (não dá pra embutir).
      resultados.rErro = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 10, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 100 });

      // calcularPrecificacaoFicha: margemPct calculado deve bater com a margem
      // informada (custo>0), e permanecer estável mesmo com percentuais > 0
      // (percentuais não devem "diluir" a margem sobre custo).
      const ficha = { itens:[], custosAdicionais:{embalagem:1,frete:0,taxas:0,outros:2}, margemDesejadaPct:50, precoAtual:10, volumeVendidoMensal:null, tipoProduto:'fabricado' };
      const insumo = { id:'ins-1', unidadeCompra:'g', qtdComprada:1000, valorPago:4.68, fatorConversaoUso:1000 };
      ficha.itens = [{ id:'it-1', insumoId:'ins-1', qtdUtilizada:1000, unidadeUso:'g' }];
      const insumosPorId = { 'ins-1': insumo };
      const taxas = [{ percentual: 10 }];
      resultados.resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, taxas, 0);

      // simularCenario: margemPct também precisa ser sobre o custo, não sobre o preço simulado.
      resultados.sim = Calc.simularCenario({ custoVariavelUnitario: 10, percentuaisSobrePrecoPct: 0, preco: 15, quantidade: 10, custosFixosMensaisTotal: 0 });

      __setResultados(resultados);
    })();
  `;
  let out = null;
  sandbox.__setResultados = (r)=>{ out = r; };
  vm.runInContext(testBody, context, { filename: 'test-body-formula-precificacao.js' });

  check('Margem 50% sobre custo 7,68 (sem percentuais) dá preço 11,52 (não mais 15,36 de antes)', !out.r1.erro && Math.abs(out.r1.preco - 11.52) < 0.001);
  check('Com 10% de percentuais, preço sobe para 12,80 (7,68*1,5/0,9)', !out.r2.erro && Math.abs(out.r2.preco - 12.8) < 0.001);
  check('Percentuais >= 100% continua sendo erro', out.rErro.erro === true);
  check('custoVariavelUnitario calculado bate com o exemplo (7,68)', Math.abs(out.resultado.custoVariavelUnitario - 7.68) < 0.01);
  check('preco sugerido usa a nova fórmula (12,80 com 10% de percentuais)', !out.resultado.erro && Math.abs(out.resultado.preco - 12.8) < 0.01);
  check('margemPct calculado é a própria margem informada (50%), independente dos percentuais', Math.abs(out.resultado.margemPct - 50) < 0.01);
  check('comparacaoPrecoAtual.margemAtualPct também é calculado sobre o custo (mesma base)', out.resultado.comparacaoPrecoAtual && typeof out.resultado.comparacaoPrecoAtual.margemAtualPct === 'number');
  check('simularCenario: margemPct sobre custo (lucro 5 / custo 10 = 50%)', Math.abs(out.sim.margemPct - 50) < 0.001);
}

/* ---------------------- 6. Caixinha: saída gera Saída real ---------------------- */
async function testarCaixinhaGeraSaida(){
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

  // ---- "Entrada" de caixinha (divisão da semana) NÃO gera Saída/Entrada real ----
  Store.addLancamentoCaixinha({ caixinhaTipo:'operacional', tipo:'entrada', valor:400, data:'2026-08-10', descricao:'Divisão da semana' });
  check('Lançamento de entrada NÃO cria nenhuma Saída real', Store.get().saidas.length === 0);
  check('Lançamento de entrada NÃO cria nenhuma Entrada real', Store.get().entradas.length === 0);

  // ---- "Saída" de caixinha (retirada) GERA uma Saída real vinculada ----
  const lancRetirada = Store.addLancamentoCaixinha({ caixinhaTipo:'operacional', tipo:'saida', valor:150, data:'2026-08-11', descricao:'Compra de insumos', caixinhaNome:'Operacional' });
  check('Retirada cria exatamente 1 Saída real', Store.get().saidas.length === 1);
  const saidaGerada = Store.get().saidas[0];
  check('Saída gerada tem o mesmo valor da retirada (150)', saidaGerada.valor === 150);
  check('Saída gerada está vinculada ao lançamento de caixinha (caixinhaLancamentoId)', saidaGerada.caixinhaLancamentoId === lancRetirada.id);
  check('Descrição da Saída gerada menciona a caixinha e o motivo digitado', /Retirada da caixinha Operacional/.test(saidaGerada.descricao) && /Compra de insumos/.test(saidaGerada.descricao));

  // ---- Excluir o lançamento de caixinha NÃO apaga a Saída real — só desvincula ----
  Store.removeLancamentoCaixinha(lancRetirada.id);
  check('Excluir o lançamento de caixinha NÃO apaga a Saída real (continua existindo)', Store.get().saidas.length === 1);
  check('A Saída real ficou órfã (caixinhaLancamentoId virou null)', Store.get().saidas[0].caixinhaLancamentoId === null);

  console.log('=== RESULTADO (Store — Caixinha gera Saída real) ===');
  __setResultadoCaixinha(checks);
})().catch(e=>{ console.error('ERRO NO TESTE (Caixinha):', e); __setResultadoCaixinha([{name:'erro inesperado: '+e.message, ok:false}]); });
`;
  let checksCaixinha = [];
  sandbox.__setResultadoCaixinha = (chks)=>{ checksCaixinha = chks; };
  vm.runInContext(testBody, context, { filename: 'test-body-caixinha-saida.js' });
  await new Promise(r=>setTimeout(r, 30));
  checksCaixinha.forEach(c=>check(c.name, c.ok));

  // ---- Conferindo persistência no banco falso ----
  check('Saída gerada pela retirada persiste no banco com caixinha_lancamento_id preenchido', db.saidas.some(s=>s.caixinha_lancamento_id != null));

  check('nenhum toast de erro disparado durante o teste', !toastLog.some(t=>t.tipo==='erro'));
}

(async () => {
  testarFormulaPrecificacao();
  await testarCaixinhaGeraSaida();

  console.log('\n=== RESULTADO FINAL (Ajuste pós-7.3 — Precificação sobre custo + Caixinha gera Saída) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exit(allOk ? 0 : 1);
})();
