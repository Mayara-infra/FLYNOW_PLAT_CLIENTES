/* =====================================================================
   Smoke test do Ajuste 5 da Etapa 5, num navegador real:
   (1) data de recebimento de uma parcela é editável (não sempre "hoje");
   (2) parcelas de contrato com data prevista aparecem em Entradas como
       "previstas" (com o card "Valor previsto de recebimento do mês"),
       SEM entrar no total real de entradas;
   (3) filtro por ano na tela de Contratos.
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

    const cliente1 = { id:'cliente-1', nome:'Espetaria Central', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };

    // Contrato antigo (2025), já totalmente pago — usado para testar o filtro por ano.
    const contrato2025 = {
      id:'ctr-2025', data:'2025-03-10', clienteId:cliente1.id, status:'encerrado',
      dataInicio:'2025-03-10', dataFim:'2025-06-10', observacoes:'', valor:500,
      parcelas:[{ id:'p-2025-1', numero:1, valor:500, dataPrevista:'2025-03-10', status:'pago', dataRecebimento:'2025-03-10' }],
      criadoEm:new Date().toISOString()
    };

    // Contrato atual (2026), com 3 parcelas: 1 já paga, 1 prevista pra frente (não atrasada),
    // 1 prevista pra trás (atrasada), e 1 de setembro (mês seguinte, não deve aparecer no filtro de agosto).
    const contrato2026 = {
      id:'ctr-2026', data:'2026-08-01', clienteId:cliente1.id, status:'ativo',
      dataInicio:'2026-08-01', dataFim:null, observacoes:'', valor:1600,
      parcelas:[
        { id:'p-2026-paga', numero:1, valor:200, dataPrevista:'2026-08-02', status:'pago', dataRecebimento:'2026-08-02' },
        { id:'p-2026-futura', numero:2, valor:300, dataPrevista:'2026-08-25', status:'pendente', dataRecebimento:null },
        { id:'p-2026-atrasada', numero:3, valor:400, dataPrevista:'2026-08-05', status:'pendente', dataRecebimento:null },
        { id:'p-2026-setembro', numero:4, valor:700, dataPrevista:'2026-09-05', status:'pendente', dataRecebimento:null }
      ],
      criadoEm:new Date().toISOString()
    };

    const entradaReal = { id:'ent-real', data:'2026-08-02', valor:200, categoriaId:null, descricao:'Parcela 1 de contrato', formaPagamento:'', clienteNome:'Espetaria Central', vendaId:null, contratoId:'ctr-2026', criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[entradaReal], saidas:[], planejado:[],
      clientes:[cliente1], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[contrato2025, contrato2026]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes:8, ano:2026 };
    window._filtroContratosAno = null;
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Data de recebimento editável ============ */
  await page.evaluate(() => { abrirParcelasContrato('ctr-2026'); });
  await page.waitForTimeout(150);
  check('Modal de parcelas mostra um campo de data para a parcela pendente futura', await page.evaluate(() => !!document.getElementById('dataRecebParcela_p-2026-futura')));

  await page.fill('#dataRecebParcela_p-2026-futura', '2026-08-22');
  await page.evaluate(() => { confirmarRecebimentoParcela('ctr-2026', 'p-2026-futura'); });
  await page.waitForTimeout(200);
  check('Parcela marcada como recebida usa a data escolhida pelo usuário (22/08), não "hoje"', await page.evaluate(() => Store.getContrato('ctr-2026').parcelas.find(p=>p.id==='p-2026-futura').dataRecebimento === '2026-08-22'));
  check('A Entrada gerada por essa parcela também usa a data escolhida (22/08)', await page.evaluate(() => Store.get().entradas.some(e => e.contratoId==='ctr-2026' && e.data==='2026-08-22' && Math.abs(e.valor-300)<0.001)));

  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(100);

  /* ============ (2) Parcelas previstas em Entradas + KPI ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);
  let entradasTexto = await page.locator('#viewRoot').innerText();

  // Depois do passo anterior, a parcela "futura" já foi recebida — só a "atrasada" (400) continua prevista em agosto.
  check('KPI "Valor previsto de recebimento do mês" aparece', entradasTexto.toLowerCase().includes('valor previsto') && entradasTexto.toLowerCase().includes('recebimento do mês'));
  check('KPI de previsto mostra 400,00 (só a parcela ainda não recebida de agosto)', entradasTexto.includes('400,00'));
  check('Card "Parcelas previstas de contratos" lista a parcela atrasada', entradasTexto.includes('Espetaria Central') && entradasTexto.toUpperCase().includes('ATRASADA'));
  check('Parcela de setembro (fora do mês filtrado) NÃO aparece no card de previstas', !((await page.evaluate(() => document.getElementById('cardParcelasPrevistas').innerText)).includes('700,00')));

  const totalEntradasTexto = await page.evaluate(() => document.querySelector('.kpi-tile.highlight .val').textContent);
  check('Total de entradas do período continua sendo só o valor REAL recebido (200,00 + 300,00 = 500,00), sem incluir a previsão de 400,00', totalEntradasTexto.includes('500,00'));

  check('Nenhum toast de erro disparado até aqui', pageErrors.length === 0);

  /* ============ (3) Filtro por ano em Contratos ============ */
  await page.evaluate(() => { location.hash = '#/contratos'; });
  await page.waitForTimeout(200);
  let contratosTexto = await page.locator('#viewRoot').innerText();
  check('Sem filtro de ano, os 2 contratos (2025 e 2026) aparecem juntos', await page.evaluate(() => document.querySelectorAll('#cardContratos tbody tr').length === 2));
  check('Select de filtro por ano existe na tela de Contratos', await page.evaluate(() => !!document.getElementById('ctr_filtroAno')));

  await page.selectOption('#ctr_filtroAno', '2025');
  await page.waitForTimeout(150);
  check('Filtrando por 2025, só o contrato de 2025 aparece', await page.evaluate(() => document.querySelectorAll('#cardContratos tbody tr').length === 1));
  const textoFiltrado2025 = await page.locator('#viewRoot').innerText();
  check('KPI "Nº de contratos (2025)" reflete o filtro', textoFiltrado2025.includes('(2025)') && textoFiltrado2025.includes('1'));

  await page.selectOption('#ctr_filtroAno', '2026');
  await page.waitForTimeout(150);
  check('Filtrando por 2026, só o contrato de 2026 aparece', await page.evaluate(() => document.querySelectorAll('#cardContratos tbody tr').length === 1));

  await page.selectOption('#ctr_filtroAno', '');
  await page.waitForTimeout(150);
  check('Voltando para "Todos", os 2 contratos aparecem de novo', await page.evaluate(() => document.querySelectorAll('#cardContratos tbody tr').length === 2));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (smoke test do Ajuste 5 — data de recebimento editável, parcelas previstas em Entradas, filtro por ano em Contratos) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
