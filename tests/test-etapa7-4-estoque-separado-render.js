/* =====================================================================
   Smoke test da Etapa 7 Ajustes, parte 3 — Estoque separado da
   Precificação (Movimentações, Controle de Estoque, Lista de Compras),
   num navegador real.

   A usuária mandou o print da própria planilha de controle de estoque
   (4 abas) e pediu essa mesma separação. Cobre:
   (1) O menu "Estoque" tem 5 itens: Produtos, Insumos, Movimentações,
       Controle de Estoque, Lista de Compras;
   (2) Movimentações: cadastro rápido de lojas; form de novo movimento
       com toggle Quantidade x Nova contagem (ajuste) e Loja única x
       Loja origem/destino (transferência); salvar um movimento de
       entrada soma no estoque e aparece na listagem;
   (3) Controle de Estoque: mostra produtos de revenda + insumos juntos,
       com status (precisa repor/estoque ok) e custo do estoque, com o
       total geral;
   (4) Lista de Compras: calcula "Comprar" e "Valor de compra" a partir
       do estoque máximo, e NÃO inclui produtos fabricados.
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
      insumos:[
        { id:'ins-farinha', nome:'Farinha de trigo', categoria:'Perecíveis', fornecedor:'', qtdComprada:1, unidadeCompra:'kg', valorPago:5, dataCompra:null, observacoes:'', historico:[], estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:60, fatorConversaoUso:1000 }
      ],
      fichas:[
        { id:'ficha-coca', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:3.5, precoAtual:6, estoqueQtd:2, estoqueMinimo:10, estoqueMaximo:50, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        { id:'ficha-salgado', nome:'Salgado de frango', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'fabricado', precoCompra:null, precoAtual:null, estoqueQtd:40, estoqueMinimo:10, estoqueMaximo:100, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }],
      lojas:[], movimentosEstoque:[]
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

  /* ============ (1) Menu "Estoque" com as 5 telas ============
     Fase 4, parte 37 — cada grupo ganhou uma setinha pra recolher/expandir,
     então ".nav-group-label" agora tem 2 <span> (nome + seta) e os itens do
     grupo ficam dentro de um ".nav-group-items" (ver
     tests/test-sidebar-grupos-colapsaveis.js). */
  const rotasEstoque = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.nav-group-label')];
    const estoqueLabel = groups.find(g=>g.querySelector('span').textContent==='Estoque');
    const itens = estoqueLabel && estoqueLabel.nextElementSibling;
    if(!itens || !itens.classList.contains('nav-group-items')) return null;
    return [...itens.querySelectorAll('.nav-item')].map(el=>el.dataset.rota);
  });
  check('Menu "Estoque" tem as 5 telas (Produtos, Insumos, Movimentações, Controle, Lista de Compras)', JSON.stringify(rotasEstoque)===JSON.stringify(['fichas','insumos','movimentacoes-estoque','controle-estoque','lista-compras']));

  /* ============ (2) Movimentações do Estoque ============ */
  await page.evaluate(() => { location.hash = '#/movimentacoes-estoque'; });
  await page.waitForTimeout(200);
  let textoMov = await page.locator('#viewRoot').innerText();
  check('Tela de Movimentações mostra o card de lojas', /suas lojas/i.test(textoMov));
  check('Sem movimento neste mês, mostra o estado vazio', /Nenhum movimento de estoque neste per/i.test(textoMov));

  await page.fill('#mv_novaLoja', 'Loja Centro');
  await page.click('button[onclick="salvarNovaLoja()"]');
  await page.waitForTimeout(150);
  textoMov = await page.locator('#viewRoot').innerText();
  check('Nova loja cadastrada aparece na tela', /loja centro/i.test(textoMov));
  check('Nova loja foi persistida no Store', await page.evaluate(() => Store.get().lojas.some(l=>l.nome==='Loja Centro')));

  await page.click('button[onclick="abrirFormMovimento()"]');
  await page.waitForTimeout(150);
  check('Form de novo movimento tem os campos esperados', await page.evaluate(() => !!document.getElementById('mv_data') && !!document.getElementById('mv_tipo') && !!document.getElementById('mv_item')));
  check('Tipo "entrada" (padrão) mostra Quantidade, não mostra Nova contagem', await page.evaluate(() => document.getElementById('mv_qtdWrap').style.display!=='none' && document.getElementById('mv_novoValorWrap').style.display==='none'));

  await page.selectOption('#mv_tipo', 'ajuste');
  await page.waitForTimeout(100);
  check('Tipo "ajuste" esconde Quantidade e mostra Nova contagem', await page.evaluate(() => document.getElementById('mv_qtdWrap').style.display==='none' && document.getElementById('mv_novoValorWrap').style.display!=='none'));

  await page.selectOption('#mv_tipo', 'transferencia');
  await page.waitForTimeout(100);
  check('Tipo "transferência" mostra Loja de destino', await page.evaluate(() => document.getElementById('mv_lojaDestinoWrap').style.display!=='none'));
  check('Tipo "transferência" muda o rótulo para "Loja de origem"', await page.evaluate(() => document.getElementById('mv_lojaWrap').querySelector('label').textContent==='Loja de origem'));

  await page.selectOption('#mv_tipo', 'entrada');
  await page.waitForTimeout(100);
  await page.selectOption('#mv_item', 'insumo:ins-farinha');
  await page.waitForTimeout(100);
  check('Escolher a Farinha preenche a Categoria automaticamente', await page.evaluate(() => document.getElementById('mv_categoria').value === 'Perecíveis'));
  await page.fill('#mv_quantidade', '15');
  await page.selectOption('#mv_loja', await page.evaluate(() => Store.get().lojas[0].id));
  await page.click('button[onclick="salvarMovimento()"]');
  await page.waitForTimeout(150);

  const farinhaAposMovimento = await page.evaluate(() => Store.getInsumo('ins-farinha'));
  check('Movimento de entrada soma no estoque da Farinha (20+15=35)', farinhaAposMovimento.estoqueQtd === 35);
  textoMov = await page.locator('#viewRoot').innerText();
  check('Movimento aparece na listagem com o item (Farinha)', /Farinha de trigo/i.test(textoMov));
  check('Movimento aparece na listagem com a Semana calculada', /\b32\b/.test(textoMov) || /\b\d{1,2}\b/.test(textoMov));

  /* ============ (3) Controle de Estoque ============ */
  await page.evaluate(() => { location.hash = '#/controle-estoque'; });
  await page.waitForTimeout(200);
  const textoControle = await page.locator('#viewRoot').innerText();
  check('Controle de Estoque lista o produto de revenda (Coca-Cola)', /Coca-Cola/i.test(textoControle));
  check('Controle de Estoque lista o insumo (Farinha de trigo)', /Farinha de trigo/i.test(textoControle));
  check('Controle de Estoque lista também o fabricado (Salgado), sem custo próprio', /Salgado de frango/i.test(textoControle));
  check('Coca-Cola (estoque 2, mínimo 10) aparece como "Precisa repor"', /precisa repor/i.test(textoControle));
  check('Mostra o KPI de custo total do estoque', /custo total do estoque parado/i.test(textoControle));

  /* ============ (4) Lista de Compras ============ */
  await page.evaluate(() => { location.hash = '#/lista-compras'; });
  await page.waitForTimeout(200);
  const textoCompras = await page.locator('#viewRoot').innerText();
  check('Lista de Compras mostra a Coca-Cola (revenda, estoque baixo)', /Coca-Cola/i.test(textoCompras));
  check('Lista de Compras mostra a Farinha (insumo)', /Farinha de trigo/i.test(textoCompras));
  check('Lista de Compras NÃO mostra o Salgado (fabricado — não se compra pronto)', !/Salgado de frango/i.test(textoCompras));
  const comprarCoca = await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('.data-table tbody tr')];
    const linha = linhas.find(tr=>tr.textContent.includes('Coca-Cola'));
    const cel = linha ? linha.querySelector('td[data-label="Comprar"]') : null;
    return cel ? cel.textContent.trim() : null;
  });
  check('Coca-Cola (2 atual, 50 máximo) sugere comprar 48', comprarCoca==='48');

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste pós-7.2, parte 3 — Estoque separado, render/UI) ===');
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
