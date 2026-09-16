/* =====================================================================
   Smoke test do Ajuste 7 da Etapa 5, num navegador real:
   (1) Vendas fundida em Entradas — tela única com KPIs de venda (nº de
       vendas, ticket médio, a receber fiado), botões "Nova venda" e
       "Nova entrada simples", card de vendas fiado pendentes e produtos
       mais vendidos; a rota antiga #/vendas continua funcionando como
       alias (mesmo conteúdo), mas some do menu lateral;
   (2) Tela Clientes mostra "Valor faturado" por cliente (soma só das
       Entradas de verdade geradas por vendas pagas/contratos recebidos,
       ordenado do maior para o menor);
   (3) Dashboard: alternância "Mês" / "Ano inteiro" (KPIs, resumo geral,
       movimentação, resumo de gastos), card "Top 3 clientes", gráfico
       "Meta x Faturamento" com % da meta, card "Ponto de equilíbrio", e
       o plugin de data labels dos gráficos registrado.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', dialog => dialog.accept());
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window._sb = () => ({
      from(){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const cliA = { id:'cli-a', nome:'DONANA ESPETARIA', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };
    const cliB = { id:'cli-b', nome:'Padaria Vitória', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };

    const ficha1 = { id:'ficha-1', nome:'Consultoria - Gestão Financeira', categoria:'Serviços', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:500, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, estoqueReporEm:null, criadoEm:new Date().toISOString() };

    // Vendas de agosto/2026: 2 pagas (cli-a e cli-b) + 1 fiado (cli-a). Venda de julho/2026 (cli-a), só para o teste do modo "Ano inteiro".
    const vAgo1 = { id:'v-ago-1', data:'2026-08-05', clienteId:'cli-a', formaPagamento:'PIX', status:'pago', itens:[{id:'it1',tipo:'produto',fichaId:'ficha-1',servicoId:null,quantidade:2,precoUnitario:500}], valorTotal:1000, criadoEm:new Date().toISOString() };
    const vAgo2 = { id:'v-ago-2', data:'2026-08-10', clienteId:'cli-b', formaPagamento:'Dinheiro', status:'pago', itens:[{id:'it2',tipo:'produto',fichaId:'ficha-1',servicoId:null,quantidade:1,precoUnitario:500}], valorTotal:500, criadoEm:new Date().toISOString() };
    const vAgoFiado = { id:'v-ago-fiado', data:'2026-08-15', clienteId:'cli-a', formaPagamento:'Fiado', status:'fiado', itens:[{id:'it3',tipo:'produto',fichaId:'ficha-1',servicoId:null,quantidade:1,precoUnitario:200}], valorTotal:200, criadoEm:new Date().toISOString() };
    const vJul1 = { id:'v-jul-1', data:'2026-07-05', clienteId:'cli-a', formaPagamento:'PIX', status:'pago', itens:[{id:'it4',tipo:'produto',fichaId:'ficha-1',servicoId:null,quantidade:1,precoUnitario:300}], valorTotal:300, criadoEm:new Date().toISOString() };

    // Entradas reais (ledger) — só as vendas PAGAS geram entrada; a fiado não entra até ser recebida.
    const entAgo1 = { id:'ent-ago-1', data:'2026-08-05', valor:1000, categoriaId:null, descricao:'Venda', formaPagamento:'PIX', clienteNome:'', vendaId:'v-ago-1', contratoId:null, criadoEm:new Date().toISOString() };
    const entAgo2 = { id:'ent-ago-2', data:'2026-08-10', valor:500, categoriaId:null, descricao:'Venda', formaPagamento:'Dinheiro', clienteNome:'', vendaId:'v-ago-2', contratoId:null, criadoEm:new Date().toISOString() };
    const entJul1 = { id:'ent-jul-1', data:'2026-07-05', valor:300, categoriaId:null, descricao:'Venda', formaPagamento:'PIX', clienteNome:'', vendaId:'v-jul-1', contratoId:null, criadoEm:new Date().toISOString() };

    const catAluguel = { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:'fixo', criadoEm:new Date().toISOString() };
    const catMateriais = { id:'cat-materiais', nome:'Materiais', tipo:'saida', grupo:'variavel', criadoEm:new Date().toISOString() };
    const saidaFixo = { id:'s-ago-1', data:'2026-08-03', valor:500, categoriaId:'cat-aluguel', descricao:'Aluguel', formaPagamento:'Boleto', fornecedor:'', criadoEm:new Date().toISOString() };
    const saidaVar = { id:'s-ago-2', data:'2026-08-11', valor:200, categoriaId:'cat-materiais', descricao:'Materiais', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() };

    // Contrato de cli-a — usado só para testar "valor faturado" (vendas + contratos).
    const contratoA = {
      id:'ctr-a', data:'2026-08-01', clienteId:'cli-a', status:'ativo',
      dataInicio:'2026-08-01', dataFim:null, observacoes:'', valor:2000,
      parcelas:[{ id:'p-a-1', numero:1, valor:2000, dataPrevista:'2026-09-01', status:'pendente', dataRecebimento:null }],
      criadoEm:new Date().toISOString()
    };

    // Meta definida só para agosto/2026 (julho fica sem meta — testa o "mesesDefinidos" da meta anual).
    const metaAgo = { id:'meta-ago', mes:8, ano:2026, valor:2000 };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[ficha1], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[catAluguel, catMateriais],
      entradas:[entAgo1, entAgo2, entJul1], saidas:[saidaFixo, saidaVar], planejado:[],
      clientes:[cliA, cliB], vendas:[vAgo1, vAgo2, vAgoFiado, vJul1],
      servicos:[], metas:[metaAgo], reservas:[], contratos:[contratoA],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes:8, ano:2026 };
    window._filtroDashboard = { mes:8, ano:2026 };
    window._modoPeriodoDashboard = 'mes';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Entradas fundida com Vendas ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);
  check('Menu lateral NÃO tem mais o item "Vendas" separado', await page.evaluate(() => ![...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota==='vendas')));
  // Nota (Ajuste pós-7.2): os antigos botões separados "Nova venda" e "Nova entrada
  // simples" foram unificados num único botão "+ Nova entrada" (abrirFormLancamento) —
  // ver tests/test-etapa7-3-entrada-unica-render.js para a cobertura do form novo.
  check('Botão único "+ Nova entrada" aparece na tela de Entradas (substituiu os 2 botões antigos)', await page.evaluate(() => !!document.querySelector('button[onclick="abrirFormLancamento()"]')));
  let entradasTexto = await page.locator('#viewRoot').innerText();
  check('KPI "Total de entradas" mostra só o que já entrou de fato (1.500,00, sem contar o fiado)', entradasTexto.includes('1.500,00'));
  const kpiNumVendas = await page.evaluate(() => {
    // .lbl usa text-transform:uppercase via CSS — comparamos com textContent (texto "cru"
    // do DOM), não innerText (que reflete o texto já transformado visualmente).
    const tile = [...document.querySelectorAll('#viewRoot .kpi-tile')].find(t => (t.querySelector('.lbl')||{}).textContent === 'Nº de vendas');
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('KPI "Nº de vendas" conta as 3 vendas de agosto (2 pagas + 1 fiado)', kpiNumVendas === '3');
  check('KPI "A receber (fiado)" mostra 200,00', entradasTexto.includes('200,00'));
  check('Card "Vendas fiado ainda não recebidas" lista a venda fiado de DONANA ESPETARIA', entradasTexto.includes('DONANA ESPETARIA') && entradasTexto.includes('Vendas fiado ainda não recebidas'));
  check('Card "Produtos mais vendidos no período" aparece (há vendas no mês)', entradasTexto.includes('Produtos mais vendidos no período'));

  // Rota antiga #/vendas continua funcionando como alias, com o mesmo conteúdo de Entradas.
  await page.evaluate(() => { location.hash = '#/vendas'; });
  await page.waitForTimeout(200);
  const vendasAliasTexto = await page.locator('#viewRoot').innerText();
  check('Rota antiga #/vendas ainda renderiza (alias) e mostra o mesmo total de entradas', vendasAliasTexto.includes('1.500,00'));

  /* ============ (2) Clientes — valor faturado ============ */
  await page.evaluate(() => { location.hash = '#/clientes'; });
  await page.waitForTimeout(200);
  const clientesTexto = await page.locator('#viewRoot').innerText();
  // Pedido da usuária: "Valor faturado" passou a somar SÓ as Entradas de
  // verdade (ver Calc.faturamentoPorCliente) — não mais o valor cheio de
  // vendas/contratos, mesmo os ainda não recebidos. DONANA: só as 2 vendas
  // pagas geraram Entrada (1000 + 300 = 1.300,00); a venda fiado (200,
  // ainda não recebida) e o contrato (2000, com a única parcela ainda
  // pendente) NÃO entram, porque nenhum dos dois gerou Entrada ainda.
  // Padaria: vendas (500, entrada gerada) + contrato (0, não tem) = 500,00.
  check('Cliente DONANA ESPETARIA mostra valor faturado de 1.300,00 (só as 2 vendas pagas, sem contar a fiado nem o contrato com parcela pendente)', clientesTexto.includes('1.300,00'));
  check('Cliente Padaria Vitória mostra valor faturado de 500,00 (só vendas, sem contrato)', clientesTexto.includes('500,00'));
  const ordemClientes = await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardClientes tbody tr')];
    return linhas.map(l => l.querySelector('td[data-label="Nome"]').innerText.trim());
  });
  check('Clientes aparecem ordenados do maior para o menor valor faturado (DONANA primeiro)', ordemClientes[0].includes('DONANA'));

  /* ============ (3) Dashboard — modo "Mês" ============ */
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(250);
  let dashTexto = await page.locator('#viewRoot').innerText();
  check('Toggle "Mês" / "Ano inteiro" aparece no Dashboard', await page.evaluate(() => !!document.querySelector('button[onclick="mudarModoPeriodoDashboard(\'mes\')"]') && !!document.querySelector('button[onclick="mudarModoPeriodoDashboard(\'ano\')"]')));
  check('KPI Faturamento (modo Mês) mostra 1.500,00', dashTexto.includes('1.500,00'));
  check('Card "Top 3 clientes" aparece com DONANA ESPETARIA em 1º lugar (1.200,00 em vendas de agosto)', dashTexto.includes('Top 3 clientes') && dashTexto.includes('1.200,00'));
  check('Gráfico "Meta x Faturamento" mostra a % da meta batida (1.500/2.000 = 75%)', dashTexto.includes('Meta x Faturamento') && /75[.,]0?%/.test(dashTexto));
  check('Canvas do gráfico Meta x Faturamento existe (há meta definida em agosto)', await page.evaluate(() => !!document.getElementById('chartDashMetaFaturamento')));
  check('Card "Ponto de equilíbrio do negócio" aparece com um valor calculado (não mensagem de erro)', dashTexto.includes('Ponto de equilíbrio do negócio') && dashTexto.includes('Margem de contribuição'));

  const formattersMes = await page.evaluate(() => Object.keys(window._flynowChartFormatters || {}));
  check('Plugin de data labels registrou formatter para os 5 gráficos do Dashboard', ['chartDashEstimadoReal','chartDashVendasDia','chartDashDistribuicao','chartDashItensMaisVendidos','chartDashMetaFaturamento'].every(id => formattersMes.includes(id)));

  const analiseTextoMes = await page.evaluate(() => document.getElementById('cardAnaliseFlynow').innerText);
  check('Análise FLYNOW continua sempre mensal (menciona Agosto/2026)', analiseTextoMes.includes('Agosto/2026'));

  /* ============ (3b) Dashboard — modo "Ano inteiro" ============ */
  await page.evaluate(() => { mudarModoPeriodoDashboard('ano'); });
  await page.waitForTimeout(250);
  dashTexto = await page.locator('#viewRoot').innerText();
  check('window._modoPeriodoDashboard virou "ano"', await page.evaluate(() => window._modoPeriodoDashboard === 'ano'));
  check('KPI Faturamento (modo Ano) soma agosto + julho (1.500 + 300 = 1.800,00)', dashTexto.includes('1.800,00'));
  check('Meta do ano mostra a soma das metas mensais definidas (só agosto = 2.000,00)', dashTexto.includes('soma de 1 mês(es) com meta definida'));
  check('% da meta no modo Ano recalculada (1.800/2.000 = 90%)', /90[.,]0?%/.test(dashTexto));
  check('Tabela de movimentação passa a ser mensal (12 linhas, 1 por mês do ano)', await page.evaluate(() => document.querySelectorAll('#tabelaMovimentacaoDiaria tbody tr').length === 12));
  check('Top 3 clientes no modo Ano soma agosto + julho (DONANA = 1.500,00)', dashTexto.includes('1.500,00'));

  const analiseTextoAno = await page.evaluate(() => document.getElementById('cardAnaliseFlynow') ? document.getElementById('cardAnaliseFlynow').innerText : '');
  check('Análise FLYNOW NÃO muda no modo Ano (continua mencionando Agosto/2026)', analiseTextoAno.includes('Agosto/2026'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (smoke test do Ajuste 7 — Entradas/Vendas fundidas, valor faturado por cliente, Dashboard ano x mês, top clientes, meta x faturamento, ponto de equilíbrio) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
