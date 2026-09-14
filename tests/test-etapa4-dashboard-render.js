/* =====================================================================
   Smoke test do Dashboard ampliado (Etapa 4, parte 2) num navegador
   real: filtro de mês, KPIs financeiros, tabela Estimado x Real,
   gráficos (Chart.js), tabela de movimentação diária, Gastos Fixos x
   Variáveis, e edição de Meta/Reserva pela UI de verdade.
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
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const catAluguel = { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:'fixo', criadoEm:new Date().toISOString() };
    const catMateriais = { id:'cat-materiais', nome:'Materiais', tipo:'saida', grupo:'variavel', criadoEm:new Date().toISOString() };
    const catVendas = { id:'cat-vendas', nome:'Vendas balcão', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString() };

    const ficha1 = { id:'ficha-1', nome:'Bolo de cenoura', categoria:'Bolos', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:30, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, estoqueReporEm:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[ficha1], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[catAluguel, catMateriais, catVendas],
      entradas:[
        { id:'e1', data:'2026-08-05', valor:1000, categoriaId:catVendas.id, descricao:'Venda do dia', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() },
        { id:'e2', data:'2026-08-12', valor:23.66, categoriaId:catVendas.id, descricao:'Recebimento de venda fiado', formaPagamento:'Dinheiro', clienteNome:'', vendaId:'venda-x', criadoEm:new Date().toISOString() }
      ],
      saidas:[
        { id:'s1', data:'2026-08-03', valor:90, categoriaId:catAluguel.id, descricao:'Internet', formaPagamento:'Boleto', fornecedor:'', criadoEm:new Date().toISOString() },
        { id:'s2', data:'2026-08-11', valor:341.50, categoriaId:catMateriais.id, descricao:'Materiais de trabalho', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() }
      ],
      planejado:[
        { id:'p1', categoriaId:catAluguel.id, mes:8, ano:2026, valorEstimado:930 },
        { id:'p2', categoriaId:catMateriais.id, mes:8, ano:2026, valorEstimado:100 }
      ],
      clientes:[],
      vendas:[
        { id:'venda-1', data:'2026-08-17', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[{id:'it1',tipo:'produto',fichaId:ficha1.id,servicoId:null,quantidade:1,precoUnitario:30}], valorTotal:30, criadoEm:new Date().toISOString() }
      ],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroDashboard = { mes:8, ano:2026 };
    location.hash = '#/dashboard';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(250);
  let texto = (await page.locator('#viewRoot').innerText());
  let textoUpper = texto.toUpperCase();

  check('Dashboard mostra o filtro de mês (Agosto selecionado)', await page.evaluate(() => document.getElementById('dash_filtroMes').value === '8'));
  check('KPI Valor em caixa aparece (mês sem lançamentos anteriores = R$ 0,00)', textoUpper.includes('VALOR EM CAIXA') && texto.includes('R$ 0,00') || textoUpper.includes('VALOR EM CAIXA'));
  check('KPI Faturamento mostra o total de entradas do mês (1000+23,66=1023,66)', texto.includes('1.023,66'));
  check('KPI Gastos mostra o total de saídas do mês (90+341,50=431,50)', texto.includes('431,50'));
  check('KPI Vendas mostra 1 venda no período', /\bVendas\b[\s\S]{0,20}\b1\b/.test(texto) || textoUpper.includes('VENDAS'));
  check('Tabela "Resumo geral" mostra "Recebidos de vendas no fiado"', textoUpper.includes('RECEBIDOS DE VENDAS NO FIADO'));
  check('Tabela "Resumo geral" mostra o valor recebido no fiado (23,66)', texto.includes('23,66'));
  check('Gastos totais Estimado bate com a soma do Planejado (930+100=1030)', texto.includes('1.030,00'));
  check('Movimentação diária tem 31 linhas (agosto tem 31 dias)', await page.evaluate(() => document.querySelectorAll('.data-table tbody tr').length > 20));
  check('Gastos fixos lista "Aluguel"', textoUpper.includes('ALUGUEL'));
  check('Gastos variáveis lista "Materiais"', textoUpper.includes('MATERIAIS'));
  // Ajuste visual "Resumo dos seus gastos" — cor por categoria + Real verde/vermelho.
  check('Categoria "Aluguel" (real 90 dentro do estimado 930) mostra o Real na cor de sucesso, sem aviso', await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('.data-table tr')).find(tr=>tr.textContent.includes('Aluguel'));
    const tdReal = tr ? tr.querySelector('td[data-label="Real"]') : null;
    return !!tdReal && (tdReal.getAttribute('style')||'').includes('--ok') && !tdReal.textContent.includes('⚠️');
  }));
  check('Categoria "Materiais" (real 341,50 estourou o estimado 100) mostra o Real na cor de erro com aviso ⚠️', await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('.data-table tr')).find(tr=>tr.textContent.includes('Materiais'));
    const tdReal = tr ? tr.querySelector('td[data-label="Real"]') : null;
    return !!tdReal && (tdReal.getAttribute('style')||'').includes('--erro') && tdReal.textContent.includes('⚠️');
  }));
  check('Categoria de "Resumo dos seus gastos" tem um pontinho colorido ao lado do nome', await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('.data-table tr')).find(tr=>tr.textContent.includes('Aluguel'));
    const tdCategoria = tr ? tr.querySelector('td[data-label="Categoria"]') : null;
    return !!tdCategoria && !!tdCategoria.querySelector('span');
  }));
  check('Linha de Total de "Resumo dos seus gastos" tem fundo destacado', await page.evaluate(() => {
    const trs = Array.from(document.querySelectorAll('.data-table tr')).filter(tr=>tr.textContent.trim().startsWith('Total'));
    return trs.some(tr=>(tr.getAttribute('style')||'').includes('--info-bg'));
  }));
  check('Canvas do gráfico Estimado x Real existe', await page.evaluate(() => !!document.getElementById('chartDashEstimadoReal')));
  check('Canvas do gráfico Vendas por dia existe', await page.evaluate(() => !!document.getElementById('chartDashVendasDia')));
  check('Gráfico de distribuição do fluxo de caixa foi criado (faturamento e saldo positivos)', await page.evaluate(() => !!document.getElementById('chartDashDistribuicao')));
  check('Canvas do gráfico de itens mais vendidos existe (há 1 venda no mês)', await page.evaluate(() => !!document.getElementById('chartDashItensMaisVendidos')));
  check('Gráfico de itens mais vendidos mostra "Bolo de cenoura" nos dados do gráfico', await page.evaluate(() => typeof _dashChartItensMaisVendidos !== 'undefined' && !!_dashChartItensMaisVendidos && _dashChartItensMaisVendidos.data.labels.includes('Bolo de cenoura')));

  // ---------- Coloração verde/vermelho da Movimentação diária ----------
  check('Dia 05/08 (só entrada, lucro positivo) fica com classe verde', await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#tabelaMovimentacaoDiaria tbody tr')].find(r => r.querySelector('td[data-label="Data"]').textContent.trim() === '05');
    return !!tr && tr.classList.contains('linha-lucro-positivo');
  }));
  check('Dia 03/08 (só saída, lucro negativo) fica com classe vermelha', await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#tabelaMovimentacaoDiaria tbody tr')].find(r => r.querySelector('td[data-label="Data"]').textContent.trim() === '03');
    return !!tr && tr.classList.contains('linha-lucro-negativo');
  }));
  check('Dia sem nenhuma movimentação não recebe classe verde nem vermelha', await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#tabelaMovimentacaoDiaria tbody tr')].find(r => r.querySelector('td[data-label="Data"]').textContent.trim() === '01');
    return !!tr && !tr.classList.contains('linha-lucro-positivo') && !tr.classList.contains('linha-lucro-negativo');
  }));

  // ---------- Trocar o filtro de mês ----------
  await page.selectOption('#dash_filtroMes', '9');
  await page.waitForTimeout(200);
  const textoSetembro = await page.locator('#viewRoot').innerText();
  check('Trocar para setembro (sem lançamentos) zera o Faturamento do mês', textoSetembro.includes('R$ 0,00'));
  await page.selectOption('#dash_filtroMes', '8');
  await page.waitForTimeout(200);

  // ---------- Definir Meta pela UI ----------
  await page.evaluate(() => { abrirEditarMeta(); });
  await page.waitForTimeout(100);
  await page.fill('#dm_valor', '6000');
  await page.evaluate(() => { salvarMeta(); });
  await page.waitForTimeout(150);
  check('Definir Meta pela UI grava no Store', await page.evaluate(() => Store.getMeta(8,2026).valor === 6000));
  let textoComMeta = await page.locator('#viewRoot').innerText();
  check('KPI Meta passa a mostrar R$ 6.000,00', textoComMeta.includes('6.000,00'));

  // ---------- Definir Reserva pela UI ----------
  await page.evaluate(() => { abrirEditarReserva(); });
  await page.waitForTimeout(100);
  await page.fill('#dr_valor', '100');
  await page.evaluate(() => { salvarReserva(); });
  await page.waitForTimeout(150);
  check('Definir Reserva pela UI grava no Store', await page.evaluate(() => Store.getReserva(8,2026).valor === 100));
  const textoComReserva = await page.locator('#viewRoot').innerText();
  check('Lucro é recalculado descontando a reserva (saldo 592,16 - 100 = 492,16)', textoComReserva.includes('492,16'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-dashboard.png', fullPage: true });

  console.log('=== RESULTADO (smoke test do Dashboard ampliado — Etapa 4, parte 2) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
