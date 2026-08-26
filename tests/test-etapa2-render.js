/* =====================================================================
   Smoke test das telas novas da Etapa 2 (Entradas, Saídas, Categorias,
   Planejado x Realizado) num navegador real, injetando um estado falso
   diretamente no Store (sem precisar de um Supabase de verdade) — só
   para garantir que as telas renderizam sem erro de JS antes de mandar
   pro usuário testar contra o banco real dela.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', msg => {
    // Ignora falhas de rede para o Google Fonts (bloqueado no sandbox de teste,
    // não tem relação com o código da aplicação) — só nos interessam erros de JS.
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  // Injeta um estado falso direto no Store, sem passar pelo login/Supabase real.
  await page.evaluate(() => {
    const cat1 = { id:'cat-entrada-1', nome:'Vendas balcão', tipo:'entrada', criadoEm:new Date().toISOString() };
    const cat2 = { id:'cat-saida-1', nome:'Aluguel', tipo:'saida', criadoEm:new Date().toISOString() };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[cat1, cat2],
      entradas:[{ id:'ent-1', data:'2026-08-05', valor:150, categoriaId:cat1.id, descricao:'Venda', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() }],
      saidas:[{ id:'sai-1', data:'2026-08-10', valor:1200, categoriaId:cat2.id, descricao:'Aluguel do mês', formaPagamento:'Boleto', fornecedor:'Imobiliária X', criadoEm:new Date().toISOString() }],
      planejado:[{ id:'plan-1', categoriaId:cat1.id, mes:8, ano:2026, valorEstimado:500 }],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes:8, ano:2026 };
    window._filtroSaidas = { mes:8, ano:2026 };
    window._filtroPlanejado = { mes:8, ano:2026 };
    window._filtroDashboard = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  const rotas = ['dashboard','entradas','saidas','categorias','planejado'];
  for(const rota of rotas){
    await page.evaluate((r) => { location.hash = '#/' + r; }, rota);
    await page.waitForTimeout(150);
    const texto = await page.locator('#viewRoot').innerText();
    check(`Rota #/${rota} renderiza sem ficar vazia`, texto && texto.trim().length > 0);
  }

  // Conteúdo específico esperado em cada tela nova.
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  check('Tela Entradas mostra o valor da entrada de teste (R$ 150,00)', (await page.locator('#viewRoot').innerText()).includes('150,00'));

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  check('Tela Saídas mostra o fornecedor da saída de teste', (await page.locator('#viewRoot').innerText()).includes('Imobiliária X'));

  await page.evaluate(() => { location.hash = '#/categorias'; });
  await page.waitForTimeout(150);
  // Nota: os nomes de categoria aparecem em CAIXA ALTA na tela (estilo visual
  // do .badge, via CSS text-transform:uppercase) — por isso a comparação
  // aqui ignora maiúsculas/minúsculas; o dado gravado continua no case original.
  const catTexto = (await page.locator('#viewRoot').innerText()).toUpperCase();
  check('Tela Categorias mostra a categoria de entrada', catTexto.includes('VENDAS BALCÃO'));
  check('Tela Categorias mostra a categoria de saída', catTexto.includes('ALUGUEL'));

  await page.evaluate(() => { location.hash = '#/planejado'; });
  await page.waitForTimeout(150);
  const pxrTexto = await page.locator('#viewRoot').innerText();
  check('Tela Planejado x Realizado mostra o valor planejado (R$ 500,00)', pxrTexto.includes('500,00'));
  check('Tela Planejado x Realizado mostra o valor realizado (R$ 150,00)', pxrTexto.includes('150,00'));

  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(150);
  // Os rótulos dos kpi-tile também são CAIXA ALTA por CSS — mesma observação acima.
  // A partir da Etapa 4 (parte 2), o Dashboard passou a chamar essas mesmas somas
  // de Entradas/Saídas do mês de "Faturamento"/"Gastos" (e "Lucro" no lugar de
  // "Saldo do mês") — os valores continuam os mesmos, só o rótulo mudou.
  const dashTexto = (await page.locator('#viewRoot').innerText()).toUpperCase();
  check('Dashboard mostra o KPI Faturamento (soma das entradas do mês, R$ 150,00)', dashTexto.includes('FATURAMENTO') && dashTexto.includes('150,00'));
  check('Dashboard mostra o KPI Gastos (soma das saídas do mês, R$ 1.200,00)', dashTexto.includes('GASTOS') && dashTexto.includes('1.200,00'));
  check('Dashboard mostra o KPI Lucro (150 - 1200 = -1.050,00)', dashTexto.includes('LUCRO') && dashTexto.includes('1.050,00'));

  check('Menu lateral contém os 4 itens novos da Etapa 2', await page.evaluate(() => {
    const rotas = [...document.querySelectorAll('.nav-item')].map(n=>n.dataset.rota);
    return ['entradas','saidas','categorias','planejado'].every(r=>rotas.includes(r));
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-etapa2.png' });

  console.log('=== RESULTADO (smoke test das telas da Etapa 2) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
