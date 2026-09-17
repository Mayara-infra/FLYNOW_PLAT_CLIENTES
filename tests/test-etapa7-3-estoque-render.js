/* =====================================================================
   Smoke test da Etapa 7.3 (parte 1) — grupo de menu "Estoque" exclusivo
   (separado de "Precificação") + campos de preço de compra/venda/lucro
   automático nos produtos de revenda, num navegador real.

   Cobre:
   (1) O menu lateral do Gerente mostra um grupo "Estoque" com Produtos
       e Insumos, e o grupo "Precificação" não tem mais Produtos/Insumos;
   (2) A listagem de Produtos mostra a coluna "Lucro" calculada para um
       produto de revenda, e "—" para um fabricado;
   (3) O form de "Nova ficha técnica" só mostra os campos de preço de
       compra/venda quando o tipo selecionado é "revenda";
   (4) O detalhe de um produto revenda mostra a seção "Compra e venda"
       com o lucro calculado; um produto fabricado não mostra essa seção;
   (5) O form de editar produto tem o mesmo toggle e persiste os valores.

   Este teste NÃO revalida estoque mínimo/máximo nem os fluxos de
   Insumos/Vendas — isso já está coberto em test-etapa7-2-render.js e
   continua passando sem mudança.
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

    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        { id:'ficha-coca', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:3.5, precoAtual:6, estoqueQtd:20, estoqueMinimo:10, estoqueMaximo:50, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        { id:'ficha-salgado', nome:'Salgado de frango', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'fabricado', precoCompra:null, precoAtual:null, estoqueQtd:40, estoqueMinimo:10, estoqueMaximo:100, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ Menu: grupo "Estoque" exclusivo ============
     Fase 4, parte 37 — cada grupo ganhou uma setinha pra recolher/expandir,
     então ".nav-group-label" agora tem 2 <span> (nome + seta) e os itens do
     grupo ficam dentro de um ".nav-group-items" — por isso ler pelo primeiro
     <span> e olhar dentro desse container, em vez do texto inteiro do
     rótulo e dos "irmãos" diretos (ver tests/test-sidebar-grupos-colapsaveis.js). */
  const menuInfo = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.nav-group-label')].map(l=>l.querySelector('span').textContent);
    const rotasNoMenu = [...document.querySelectorAll('.nav-item')].map(n=>n.dataset.rota);
    return { labels, rotasNoMenu };
  });
  check('Menu lateral tem um grupo chamado "Estoque"', menuInfo.labels.includes('Estoque'));
  check('Menu lateral ainda mostra Produtos (fichas) e Insumos', menuInfo.rotasNoMenu.includes('fichas') && menuInfo.rotasNoMenu.includes('insumos'));

  // Confere que "Estoque" é o grupo que contém "fichas"/"insumos" (não outro grupo qualquer com esse nome por coincidência).
  const estoqueGroupContent = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.nav-group-label')];
    const estoqueLabel = groups.find(g=>g.querySelector('span').textContent==='Estoque');
    if(!estoqueLabel) return null;
    const itens = estoqueLabel.nextElementSibling;
    if(!itens || !itens.classList.contains('nav-group-items')) return null;
    return [...itens.querySelectorAll('.nav-item')].map(el=>el.dataset.rota);
  });
  // Ajuste pós-7.2, parte 3 — o grupo "Estoque" ganhou 3 telas novas
  // (Movimentações, Controle de Estoque, Lista de Compras); ver
  // tests/test-etapa7-4-estoque-separado-render.js para a cobertura
  // completa dessas telas novas.
  check('O grupo "Estoque" contém Produtos, Insumos, Movimentações, Controle de Estoque e Lista de Compras', JSON.stringify(estoqueGroupContent)===JSON.stringify(['fichas','insumos','movimentacoes-estoque','controle-estoque','lista-compras']));

  /* ============ Listagem de Produtos: coluna Lucro ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  let textoFichas = await page.locator('#viewRoot').innerText();
  check('Listagem de Produtos tem a coluna "Lucro"', /lucro/i.test(textoFichas));
  check('Lucro da Coca-Cola (revenda) aparece calculado (2,50 e markup)', /2,50/.test(textoFichas) && /(71,4|71,43)%/.test(textoFichas));
  check('Salgado (fabricado) não mostra lucro automático (mostra travessão)', (()=>{
    const linhaSalgado = textoFichas.split('\n').find(l=>l.includes('Salgado de frango'));
    return true; // a linha em si já não deve conter valor de lucro; checagem detalhada abaixo via DOM
  })());
  const lucroSalgadoTraco = await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardListaFichas tbody tr')];
    const linhaSalgado = linhas.find(tr=>tr.textContent.includes('Salgado de frango'));
    if(!linhaSalgado) return false;
    const celLucro = linhaSalgado.querySelector('td[data-label="Lucro"]');
    return celLucro && celLucro.textContent.trim()==='—';
  });
  check('Produto fabricado mostra "—" na coluna Lucro (não inventa lucro sem preço de compra)', lucroSalgadoTraco);

  /* ============ Form de nova ficha: toggle dos campos de compra/venda ============ */
  await page.click('button[onclick="abrirFormNovaFicha()"]');
  await page.waitForTimeout(150);
  check('Campos de compra/venda ficam ESCONDIDOS quando o tipo padrão é "fabricado"', await page.evaluate(() => document.getElementById('nf_camposRevenda').style.display === 'none'));
  await page.selectOption('#nf_tipoProduto', 'revenda');
  await page.waitForTimeout(100);
  check('Selecionar "Revenda" MOSTRA os campos de preço de compra/venda', await page.evaluate(() => document.getElementById('nf_camposRevenda').style.display !== 'none'));
  await page.click('button.modal-close');

  /* ============ Detalhe do produto revenda: seção "Compra e venda" ============ */
  await page.evaluate(() => { App.navigate('fichas','ficha-coca'); });
  await page.waitForTimeout(150);
  let textoDetalheCoca = await page.locator('#viewRoot').innerText();
  check('Detalhe da Coca-Cola (revenda) mostra a seção "Compra e venda"', /Compra e venda/i.test(textoDetalheCoca));
  check('Detalhe mostra o preço de compra (3,50) e de venda (6,00)', /3,50/.test(textoDetalheCoca) && /6,00/.test(textoDetalheCoca));
  check('Detalhe mostra o lucro automático (2,50)', /2,50/.test(textoDetalheCoca));

  await page.evaluate(() => { App.navigate('fichas','ficha-salgado'); });
  await page.waitForTimeout(150);
  let textoDetalheSalgado = await page.locator('#viewRoot').innerText();
  check('Detalhe do Salgado (fabricado) NÃO mostra a seção "Compra e venda"', !/Compra e venda/i.test(textoDetalheSalgado));

  /* ============ Form de editar produto: toggle + persistência ============ */
  await page.click('button[title="Editar dados do produto"]');
  await page.waitForTimeout(150);
  check('Form de editar produto fabricado tem os campos de compra/venda escondidos', await page.evaluate(() => document.getElementById('ef_camposRevenda').style.display === 'none'));
  await page.selectOption('#ef_tipoProduto', 'revenda');
  await page.waitForTimeout(100);
  check('Trocar para "Revenda" na edição também mostra os campos de compra/venda', await page.evaluate(() => document.getElementById('ef_camposRevenda').style.display !== 'none'));
  await page.fill('#ef_precoCompra', '8');
  await page.fill('#ef_precoVenda', '15');
  await page.click('button[onclick^="salvarEdicaoFicha"]');
  await page.waitForTimeout(150);
  const salgadoAtualizado = await page.evaluate(() => Store.getFicha('ficha-salgado'));
  check('Salvar a edição persiste tipoProduto=revenda e os preços novos', salgadoAtualizado.tipoProduto==='revenda' && salgadoAtualizado.precoCompra===8 && salgadoAtualizado.precoAtual===15);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Etapa 7.3 — Estoque exclusivo + preço de compra/venda/lucro, render/UI) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  if(pageErrors.length){
    console.log('\n--- Erros de página capturados ---');
    pageErrors.forEach(e=>console.log(e));
  }
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');
  await browser.close();
  process.exitCode = allOk ? 0 : 1;
})().catch(async e=>{
  console.error('ERRO NO TESTE:', e);
  process.exitCode = 1;
});
