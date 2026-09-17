/* =====================================================================
   Smoke test dos grupos recolhíveis do menu lateral (Fase 4, parte 37) —
   pedido da usuária: "quero que cada categoria do menu tenha a setinha
   para abrir as opções para ficar mais organizado". Cobre: cada grupo
   com rótulo (Painel Gerencial, Fluxo de Caixa, Estoque, Precificação,
   Cadastros, Configurações) ganha uma seta clicável; clicar recolhe/
   expande só aquele grupo; o estado fica lembrado (localStorage) entre
   remontagens do menu (equivalente a trocar de tela ou recarregar).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    Store._state = {
      meta:{ empresa:'VK Shoes' },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    Auth.state = { papel: 'company_admin' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  const rotulos = ['Painel Gerencial', 'Fluxo de Caixa', 'Estoque', 'Precificação', 'Cadastros', 'Configurações'];

  check('Todos os 6 grupos com rótulo aparecem no menu', await page.evaluate((rots) => {
    const labels = [...document.querySelectorAll('.nav-group-label span:first-child')].map(s=>s.textContent);
    return rots.every(r => labels.includes(r));
  }, rotulos));

  check('Cada grupo começa expandido por padrão (sem nenhum ".colapsado")', await page.evaluate(() => document.querySelectorAll('.nav-group-items.colapsado').length === 0));

  check('Cada cabeçalho de grupo mostra a setinha (▾ quando expandido)', await page.evaluate(() => {
    const chevrons = [...document.querySelectorAll('.nav-group-chevron')];
    return chevrons.length > 0 && chevrons.every(c => c.textContent === '▾');
  }));

  // A rota "catalogo" (Fase 4, parte 37) entrou no grupo Cadastros — confere
  // que a reorganização do menu não perdeu esse item.
  check('O grupo "Cadastros" tem o item "Catálogo" (nova tela, ver render-catalogo.js)', await page.evaluate(() => !!document.querySelector('.nav-item[data-rota="catalogo"]')));

  // ---------- Clicar na seta de "Estoque" recolhe só aquele grupo ----------
  await page.evaluate(() => { App.toggleNavGrupo('Estoque'); });
  await page.waitForTimeout(100);
  check('Clicar na seta de "Estoque" recolhe aquele grupo (▸, itens escondidos)', await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.nav-group-label')];
    const estoque = labels.find(l => l.querySelector('span').textContent === 'Estoque');
    const itens = estoque.nextElementSibling;
    return estoque.querySelector('.nav-group-chevron').textContent === '▸' && itens.classList.contains('colapsado');
  }));
  check('Os outros grupos continuam expandidos (não afeta o resto do menu)', await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.nav-group-label')];
    const cadastros = labels.find(l => l.querySelector('span').textContent === 'Cadastros');
    return !cadastros.nextElementSibling.classList.contains('colapsado');
  }));

  // ---------- O estado recolhido é lembrado entre remontagens do menu ----------
  check('O estado recolhido fica salvo (localStorage) e sobrevive a montarMenu() de novo', await page.evaluate(() => {
    App.montarMenu();
    const labels = [...document.querySelectorAll('.nav-group-label')];
    const estoque = labels.find(l => l.querySelector('span').textContent === 'Estoque');
    return estoque.nextElementSibling.classList.contains('colapsado');
  }));

  // ---------- Clicar de novo expande de volta ----------
  await page.evaluate(() => { App.toggleNavGrupo('Estoque'); });
  await page.waitForTimeout(100);
  check('Clicar de novo na seta expande o grupo (▾, itens visíveis)', await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.nav-group-label')];
    const estoque = labels.find(l => l.querySelector('span').textContent === 'Estoque');
    return estoque.querySelector('.nav-group-chevron').textContent === '▾' && !estoque.nextElementSibling.classList.contains('colapsado');
  }));

  // ---------- Navegar para uma rota continua funcionando normalmente ----------
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  check('Navegar por um item de um grupo (Catálogo, dentro de Cadastros) ainda funciona depois do recolhe/expande', await page.evaluate(() => location.hash === '#/catalogo'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Menu lateral — grupos recolhíveis) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
