/* =====================================================================
   Testes de STORE/CÁLCULO para os pontos 2, 3 e 5 do Ajuste 19 (a lista
   de 5 melhorias que a usuária trouxe depois de usar o sistema com uma
   cliente real — pontos 1 e 4 já foram cobertos em
   test-ajuste19-cor-diferenca-busca-ordenacao-render.js). Sem tela —
   isso é coberto por test-ajuste19-transferencia-vencimento-rateio-render.js.

   PONTO 2 — "adicionar uma categoria na entrada e saida 'Transferencia
   entre contas' e o sistema entender que essa categoria é só registro e
   não der baixa no faturamento (nem entrada e saida)":
     - Store._garantirCategoriasEspeciais cria as duas categorias de
       sistema (entrada + saída) automaticamente no primeiro Store.init(),
       de forma idempotente (não duplica num segundo init()).
     - Store.removeCategoria bloqueia excluir uma categoria de sistema.
     - addEntrada/addSaida/updateEntrada/updateSaida marcam ehTransferencia
       corretamente a partir da categoria escolhida.
     - Calc.somaLancamentos exclui lançamentos de transferência do total
       — testado tanto direto quanto através de resumoMovimentacaoMes.
     - Calc.planejadoXRealizado e Calc.custosPorGrupo nunca mostram a
       categoria de transferência como uma linha (seria sempre R$0,00).

   PONTO 3 — "Adicionar um campo de vencimento dos produtos e insumos, e
   alerta quando tiver com 15 dias próximo do vencimento":
     - Store.addFicha/updateFicha/addInsumo/updateInsumo persistem
       dataVencimento.
     - Store.addMovimentoEstoque, numa ENTRADA com dataVencimento
       informado, atualiza o vencimento do produto/insumo (além do saldo
       de estoque, como sempre).
     - Calc.produtosComVencimentoProximo/insumosComVencimentoProximo (15
       dias, incluindo já vencido) e Alertas.gerar gerando os alertas
       correspondentes (nível atenção x crítico).

   PONTO 5 — "quero que os custos fixos cadastrados seja usado
   automaticamente dentro das fichas técnicas, que o valor já venha como
   indicação pra ser usado por produto" — metodologia confirmada: rateio
   proporcional ao volume vendido mensal:
     - Calc.custoFixoSugeridoPorUnidade calcula a taxa por unidade certa,
       e devolve null quando não há base suficiente (sem custo fixo
       cadastrado, ou nenhum produto com volume informado).
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

async function main(){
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
  loadInContext('alertas.js');

  await new Promise((resolve, reject)=>{
    const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }
  const flush = () => new Promise(r=>setTimeout(r,0));

  /* ================= PONTO 2 — Transferência entre contas ================= */
  await Store.init();
  await flush();

  const catsIniciais = Store.get().categorias;
  check('Store.init() cria a categoria de sistema de ENTRADA automaticamente', catsIniciais.some(c=>c.tipo==='entrada' && c.transferencia && c.nome==='Transferência entre contas'));
  check('Store.init() cria a categoria de sistema de SAÍDA automaticamente', catsIniciais.some(c=>c.tipo==='saida' && c.transferencia && c.nome==='Transferência entre contas'));
  check('as duas categorias de sistema foram persistidas no banco falso', __db.categorias.filter(c=>c.transferencia===true).length===2);

  // Um segundo carregamento (simulando reabrir o sistema) não duplica.
  await Store.init();
  await flush();
  check('um segundo Store.init() NÃO duplica as categorias de sistema (idempotente)', Store.get().categorias.filter(c=>c.transferencia).length===2);
  check('banco falso também continua com só 2 linhas de transferência', __db.categorias.filter(c=>c.transferencia===true).length===2);

  const catTransfEntrada = Store.get().categorias.find(c=>c.tipo==='entrada' && c.transferencia);
  const catTransfSaida = Store.get().categorias.find(c=>c.tipo==='saida' && c.transferencia);

  const bloqueado1 = Store.removeCategoria(catTransfEntrada.id);
  check('removeCategoria BLOQUEIA excluir a categoria de sistema (entrada)', !!bloqueado1.erro);
  const bloqueado2 = Store.removeCategoria(catTransfSaida.id);
  check('removeCategoria BLOQUEIA excluir a categoria de sistema (saída)', !!bloqueado2.erro);
  check('categorias de sistema continuam no cache local depois da tentativa de exclusão', Store.get().categorias.some(c=>c.id===catTransfEntrada.id) && Store.get().categorias.some(c=>c.id===catTransfSaida.id));

  // Categorias normais, de controle.
  const catVendas = Store.addCategoria({ nome:'Vendas balcão', tipo:'entrada' });
  const catAluguel = Store.addCategoria({ nome:'Aluguel', tipo:'saida', grupo:'fixo' });
  await flush();

  const hoje = new Date().toISOString().substring(0,10);
  const entradaTransf = Store.addEntrada({ data: hoje, valor: 500, categoriaId: catTransfEntrada.id, clienteNome:'Transferência da conta poupança' });
  const entradaNormal = Store.addEntrada({ data: hoje, valor: 300, categoriaId: catVendas.id, clienteNome:'Cliente balcão' });
  const saidaTransf = Store.addSaida({ data: hoje, valor: 200, categoriaId: catTransfSaida.id, descricao:'Transferência para poupança' });
  const saidaNormal = Store.addSaida({ data: hoje, valor: 100, categoriaId: catAluguel.id, descricao:'Aluguel do mês' });
  await flush();

  check('addEntrada marca ehTransferencia=true quando a categoria é a de sistema', Store.getEntrada(entradaTransf.id).ehTransferencia===true);
  check('addEntrada marca ehTransferencia=false numa categoria normal', Store.getEntrada(entradaNormal.id).ehTransferencia===false);
  check('addSaida marca ehTransferencia=true quando a categoria é a de sistema', Store.getSaida(saidaTransf.id).ehTransferencia===true);
  check('addSaida marca ehTransferencia=false numa categoria normal', Store.getSaida(saidaNormal.id).ehTransferencia===false);

  check('Calc.somaLancamentos EXCLUI a transferência do total de entradas', Calc.somaLancamentos(Store.get().entradas)===300);
  check('Calc.somaLancamentos EXCLUI a transferência do total de saídas', Calc.somaLancamentos(Store.get().saidas)===100);

  const [mesAtual, anoAtual] = (()=>{ const d=new Date(); return [d.getMonth()+1, d.getFullYear()]; })();
  const resumoMes = Calc.resumoMovimentacaoMes(Store.get().entradas, Store.get().saidas, mesAtual, anoAtual);
  check('Calc.resumoMovimentacaoMes também exclui as transferências (entradas)', resumoMes.totalEntradas===300);
  check('Calc.resumoMovimentacaoMes também exclui as transferências (saídas)', resumoMes.totalSaidas===100);

  // Editar uma entrada normal para virar transferência (e vice-versa) atualiza o sinal.
  Store.updateEntrada(entradaNormal.id, { categoriaId: catTransfEntrada.id });
  await flush();
  check('updateEntrada recalcula ehTransferencia ao trocar para a categoria de sistema', Store.getEntrada(entradaNormal.id).ehTransferencia===true);
  check('depois da edição, o total de entradas cai pra 0 (as duas agora são transferência)', Calc.somaLancamentos(Store.get().entradas)===0);
  Store.updateEntrada(entradaNormal.id, { categoriaId: catVendas.id });
  await flush();
  check('updateEntrada recalcula ehTransferencia ao trocar de volta pra categoria normal', Store.getEntrada(entradaNormal.id).ehTransferencia===false);

  const planejado = Calc.planejadoXRealizado(Store.get(), mesAtual, anoAtual);
  check('Calc.planejadoXRealizado NUNCA mostra a categoria de transferência como linha', !planejado.some(l=>l.categoria.transferencia));

  const grupoCustos = Calc.custosPorGrupo(Store.get(), mesAtual, anoAtual);
  check('Calc.custosPorGrupo (fixos) não inclui a categoria de transferência', !grupoCustos.fixos.linhas.some(l=>l.categoria.transferencia));
  check('Calc.custosPorGrupo (não classificados) não inclui a categoria de transferência', !grupoCustos.naoClassificados.linhas.some(l=>l.categoria.transferencia));
  check('Calc.custosPorGrupo ainda mostra a categoria normal "Aluguel" certinho', grupoCustos.fixos.linhas.some(l=>l.categoria.id===catAluguel.id && l.realizado===100));

  /* ================= PONTO 3 — Vencimento de produtos/insumos ================= */
  function dataMaisDias(dias){ const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()+dias); return d.toISOString().substring(0,10); }

  const fichaPerto = Store.addFicha({ nome:'Iogurte natural', categoria:'Laticínios', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:3, precoAtual:6, dataVencimento: dataMaisDias(10) });
  await flush();
  check('addFicha grava dataVencimento no cache local', fichaPerto.dataVencimento===dataMaisDias(10));
  check('addFicha persiste data_vencimento no banco falso', __db.fichas_tecnicas.some(f=>f.id===fichaPerto.id && f.data_vencimento===dataMaisDias(10)));

  const fichaLonge = Store.addFicha({ nome:'Refrigerante lata', categoria:'Bebidas', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:2, precoAtual:5 });
  Store.updateFicha(fichaLonge.id, { dataVencimento: dataMaisDias(60) });
  await flush();
  check('updateFicha atualiza dataVencimento no cache local', Store.get().fichas.find(f=>f.id===fichaLonge.id).dataVencimento===dataMaisDias(60));
  check('updateFicha persiste data_vencimento no banco falso', __db.fichas_tecnicas.find(f=>f.id===fichaLonge.id).data_vencimento===dataMaisDias(60));

  const fichaVencida = Store.addFicha({ nome:'Salada de frutas', categoria:'Perecíveis', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:4, precoAtual:9, dataVencimento: dataMaisDias(-2) });
  await flush();

  const insumoPerto = Store.addInsumo({ nome:'Leite integral', categoria:'Perecíveis', tipoOrigem:'comprado', unidadeCompra:'l', qtdComprada:10, valorPago:50, dataVencimento: dataMaisDias(5) });
  await flush();
  check('addInsumo grava dataVencimento no cache local', insumoPerto.dataVencimento===dataMaisDias(5));
  check('addInsumo persiste data_vencimento no banco falso', __db.insumos.some(i=>i.id===insumoPerto.id && i.data_vencimento===dataMaisDias(5)));

  const insumoLonge = Store.addInsumo({ nome:'Açúcar', categoria:'Alimentos', tipoOrigem:'comprado', unidadeCompra:'kg', qtdComprada:20, valorPago:80 });
  Store.updateInsumo(insumoLonge.id, { dataVencimento: dataMaisDias(90) });
  await flush();
  check('updateInsumo atualiza dataVencimento no cache local', Store.get().insumos.find(i=>i.id===insumoLonge.id).dataVencimento===dataMaisDias(90));

  const produtosVenc = Calc.produtosComVencimentoProximo(Store.get().fichas);
  check('produtosComVencimentoProximo inclui produto vencendo em 10 dias', produtosVenc.some(f=>f.id===fichaPerto.id));
  check('produtosComVencimentoProximo NÃO inclui produto vencendo em 60 dias', !produtosVenc.some(f=>f.id===fichaLonge.id));
  check('produtosComVencimentoProximo inclui produto já vencido (2 dias atrás)', produtosVenc.some(f=>f.id===fichaVencida.id && f.diasParaVencer===-2));

  const insumosVenc = Calc.insumosComVencimentoProximo(Store.get().insumos);
  check('insumosComVencimentoProximo inclui insumo vencendo em 5 dias', insumosVenc.some(i=>i.id===insumoPerto.id));
  check('insumosComVencimentoProximo NÃO inclui insumo vencendo em 90 dias', !insumosVenc.some(i=>i.id===insumoLonge.id));

  // Registrar uma ENTRADA de estoque com data de vencimento atualiza o cadastro (versão simples, sobrepõe).
  const movEntrada = Store.addMovimentoEstoque({ data: hoje, tipoMovimento:'entrada', fichaId: fichaLonge.id, quantidade: 15, origem:'compra', dataVencimento: dataMaisDias(12) });
  await flush();
  check('addMovimentoEstoque (entrada) atualiza a data de vencimento do produto', Store.getFicha(fichaLonge.id).dataVencimento===dataMaisDias(12));
  check('addMovimentoEstoque (entrada) também soma a quantidade no estoque normalmente', Store.getFicha(fichaLonge.id).estoqueQtd===15);
  check('produto que estava "longe" do vencimento agora aparece no alerta, depois da nova entrada', Calc.produtosComVencimentoProximo(Store.get().fichas).some(f=>f.id===fichaLonge.id));

  // Uma saída de estoque não deve mexer na data de vencimento.
  Store.addMovimentoEstoque({ data: hoje, tipoMovimento:'saida', fichaId: fichaLonge.id, quantidade: 3, origem:'uso_interno' });
  await flush();
  check('uma SAÍDA de estoque não altera a data de vencimento cadastrada', Store.getFicha(fichaLonge.id).dataVencimento===dataMaisDias(12));

  const alertas = Alertas.gerar([], Store.get());
  const alertasProduto = alertas.filter(a=>a.tipo==='produto_vencimento');
  const alertasInsumo = alertas.filter(a=>a.tipo==='insumo_vencimento');
  check('gera alerta de ATENÇÃO para produto vencendo em 10 dias', alertasProduto.some(a=>a.fichaId===fichaPerto.id && a.nivel==='atencao'));
  check('gera alerta CRÍTICO para produto já vencido', alertasProduto.some(a=>a.fichaId===fichaVencida.id && a.nivel==='critico'));
  check('gera exatamente 1 alerta (nem duplicado) para o produto que passou a vencer em 12 dias depois da nova entrada', alertasProduto.filter(a=>a.fichaId===fichaLonge.id).length===1);
  check('gera alerta de ATENÇÃO para insumo vencendo em 5 dias', alertasInsumo.some(a=>a.insumoId===insumoPerto.id && a.nivel==='atencao'));
  check('NÃO gera alerta para insumo vencendo em 90 dias', !alertasInsumo.some(a=>a.insumoId===insumoLonge.id));
  check('mensagem do alerta de produto vencido menciona "vencido"', alertasProduto.find(a=>a.fichaId===fichaVencida.id).mensagem.includes('vencido'));

  /* ================= PONTO 5 — Rateio de custo fixo por volume ================= */
  check('custoFixoSugeridoPorUnidade devolve null sem nenhum custo fixo cadastrado', Calc.custoFixoSugeridoPorUnidade(Store.get().fichas, 0)===null);

  Store.addCustoFixo({ categoria:'Aluguel', descricao:'Loja', valorMensal:800 });
  Store.addCustoFixo({ categoria:'Internet', descricao:'', valorMensal:200 });
  await flush();
  const totalFixo = Calc.totalCustosFixos(Store.get().custosFixos);
  check('total de custos fixos cadastrados está certo (800+200)', totalFixo===1000);

  check('custoFixoSugeridoPorUnidade devolve null quando NENHUM produto tem volume informado', Calc.custoFixoSugeridoPorUnidade(Store.get().fichas, totalFixo)===null);

  Store.updateFicha(fichaPerto.id, { volumeVendidoMensal: 100 });
  Store.updateFicha(fichaLonge.id, { volumeVendidoMensal: 400 });
  await flush();
  const rateio = Calc.custoFixoSugeridoPorUnidade(Store.get().fichas, totalFixo);
  check('custoFixoSugeridoPorUnidade calcula a taxa certa: 1000 / (100+400) = 2', rateio && rateio.taxaPorUnidade===2);
  check('custoFixoSugeridoPorUnidade soma só os produtos com volume preenchido', rateio.somaVolumes===500);
  check('custoFixoSugeridoPorUnidade conta 2 produtos considerados (fichaVencida não tem volume)', rateio.produtosConsiderados===2);

  // Um produto SEM volume não afeta a taxa (continua 2), mas também não é "beneficiado" por ela sozinho.
  check('produto sem volumeVendidoMensal não é contado na soma (fichaVencida)', !Store.get().fichas.find(f=>f.id===fichaVencida.id).volumeVendidoMensal);

  check('nenhum toast de erro disparado durante o teste', __toastLog.filter(t=>t.tipo==='erro').length === 0);

  __setResultados(checks);
})().catch(e=>{ __reject(e); });
`;
    sandbox.__db = db;
    sandbox.__toastLog = toastLog;
    sandbox.__setResultados = (r)=>{ r.forEach(c=>check(c.name, c.ok)); resolve(); };
    sandbox.__reject = reject;
    try{
      vm.runInContext(testBody, context, { filename: 'test-body-ajuste19-transf-venc-rateio-store.js' });
    }catch(e){ reject(e); }
  });
}

(async () => {
  try{
    await main();
  }catch(e){
    console.error('ERRO NO TESTE:', e);
  }

  console.log('=== RESULTADO (Ajuste 19, pontos 2/3/5 — Store/Cálculo) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exitCode = allOk ? 0 : 1;
})();
