/* =====================================================================
   Smoke test (navegador real) de dois pontos de melhoria que a usuária
   trouxe depois de usar o sistema ao vivo com uma cliente:

   1. "esse item em vermelho, tem que ser verde, informando que o lucro
      será positivo se ela manter o preço atual" — o card "Diferença" (em
      Precificação > detalhe do produto) comparava só "preço sugerido -
      preço atual" pra decidir a cor, o que ficava VERMELHO sempre que ela
      cobrava MAIS que o preço sugerido — mesmo isso sendo bom pra ela
      (mais lucro). A cor agora reflete se o LUCRO estimado no preço atual
      é positivo (verde) ou realmente negativo/prejuízo (vermelho).

   2. "Produtos e insumos, quero que fique em ordem alfabetica e tenha um
      campus para procurar o produto" — as duas telas agora ordenam por
      nome e têm um campo de busca que filtra pelo nome (ignorando
      acento/maiúscula).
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:50, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', tipoProduto:'fabricado', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null };
    const baseInsumo = { categoria:'Outros', tipoOrigem:'comprado', unidadeCompra:'un', qtdComprada:1, valorPago:1, fornecedor:'Fornecedor X', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, fatorConversaoUso:1, itensPreparo:[], historico:[] };
    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[
        { ...baseInsumo, id:'ins-zebra', nome:'Zebra Insumo' },
        { ...baseInsumo, id:'ins-agua', nome:'Água' },
        { ...baseInsumo, id:'ins-farinha', nome:'Farinha' }
      ],
      fichas:[
        // Caso 1 (o da usuária): preço atual BEM acima do sugerido — lucro
        // positivo mantendo o preço atual. custoVariavelUnitario=5 (só
        // "outros"), margem 50%, sem taxas/percentuais => sugerido = 5/(1-0.5) = 10.
        // precoAtual=16 => diferencaRS = 10-16 = -6 (negativo, ANTES ficava
        // vermelho) mas lucroAtualEstimado = 16-5 = 11 (positivo) => DEVE ficar verde.
        { ...baseFicha, id:'ficha-verde', nome:'Combo Verde', categoria:'Combos', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:5}, precoAtual:16, precoCompra:null },
        // Caso 2 (o oposto, prova que a correção também pega o caso real de
        // prejuízo): custoVariavelUnitario=20, margem 50% => sugerido=40.
        // precoAtual=10 (bem abaixo do custo!) => diferencaRS = 40-10=30
        // (positivo, ANTES ficava verde) mas lucroAtualEstimado = 10-20=-10
        // (prejuízo de verdade) => DEVE ficar vermelho.
        { ...baseFicha, id:'ficha-vermelha', nome:'Combo Vermelho', categoria:'Combos', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:20}, precoAtual:10, precoCompra:null },
        // Só para o teste de ordenação/busca:
        { ...baseFicha, id:'ficha-zebra', nome:'Zebra Suco', categoria:'Bebidas', precoAtual:8, precoCompra:3, tipoProduto:'revenda' },
        { ...baseFicha, id:'ficha-agua', nome:'Água de Coco', categoria:'Bebidas', precoAtual:6, precoCompra:2, tipoProduto:'revenda' },
        { ...baseFicha, id:'ficha-espetinho', nome:'Espetinho de Frango', categoria:'Espetinhos', precoAtual:12, precoCompra:null }
      ],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[], lojas:[], movimentosEstoque:[]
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

  /* ============ (1) Card "Diferença": verde quando o lucro atual é positivo, mesmo cobrando mais que o sugerido ============ */
  await page.evaluate(() => { location.hash = '#/precificacao/ficha-verde'; });
  await page.waitForTimeout(150);
  const estiloVerde = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => t.querySelector('.lbl') && t.querySelector('.lbl').textContent.trim()==='Diferença');
    return tile ? tile.querySelector('.val').getAttribute('style') : null;
  });
  check('Caso "cobra mais que o sugerido, lucro positivo": card Diferença fica VERDE (não vermelho)', estiloVerde && estiloVerde.includes('var(--verde-600)') && !estiloVerde.includes('var(--erro)'));

  /* ============ (2) Card "Diferença": vermelho quando o lucro atual é realmente negativo ============ */
  await page.evaluate(() => { location.hash = '#/precificacao/ficha-vermelha'; });
  await page.waitForTimeout(150);
  const estiloVermelho = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => t.querySelector('.lbl') && t.querySelector('.lbl').textContent.trim()==='Diferença');
    return tile ? tile.querySelector('.val').getAttribute('style') : null;
  });
  check('Caso "preço atual abaixo do custo, prejuízo real": card Diferença fica VERMELHO (não verde, mesmo com diferença numérica positiva)', estiloVermelho && estiloVermelho.includes('var(--erro)') && !estiloVermelho.includes('var(--verde-600)'));

  /* ============ (3) Produtos: ordem alfabética por padrão ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  const nomesProdutos = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaFichas table tbody tr td[data-label="Produto"] b')).map(el=>el.textContent.trim()));
  const nomesEsperados = ['Água de Coco','Combo Verde','Combo Vermelho','Espetinho de Frango','Zebra Suco'];
  check('Produtos aparecem em ordem alfabética por padrão', JSON.stringify(nomesProdutos) === JSON.stringify(nomesEsperados));

  /* ============ (4) Produtos: campo de busca filtra pelo nome (ignorando acento) ============ */
  check('Campo de busca de Produtos existe', await page.evaluate(() => !!document.getElementById('fi_busca')));
  await page.fill('#fi_busca', 'agua');
  await page.waitForTimeout(80);
  const nomesBuscaProdutos = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaFichas table tbody tr td[data-label="Produto"] b')).map(el=>el.textContent.trim()));
  check('Buscar "agua" (sem acento) encontra "Água de Coco" e só ela', nomesBuscaProdutos.length===1 && nomesBuscaProdutos[0]==='Água de Coco');

  await page.fill('#fi_busca', 'combo');
  await page.waitForTimeout(80);
  const nomesBuscaCombo = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaFichas table tbody tr td[data-label="Produto"] b')).map(el=>el.textContent.trim()));
  check('Buscar "combo" encontra os 2 produtos com esse nome, em ordem alfabética', JSON.stringify(nomesBuscaCombo)===JSON.stringify(['Combo Verde','Combo Vermelho']));

  await page.fill('#fi_busca', 'produto que não existe');
  await page.waitForTimeout(80);
  const textoSemResultado = await page.locator('#cardListaFichas').innerText();
  check('Busca sem resultado mostra mensagem clara (não uma tabela vazia)', /nenhum produto encontrado/i.test(textoSemResultado));

  /* ============ (5) A busca é reiniciada ao voltar pra tela ============ */
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(100);
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  const buscaReiniciada = await page.evaluate(() => document.getElementById('fi_busca').value);
  check('O campo de busca de Produtos volta vazio ao reabrir a tela', buscaReiniciada === '');

  /* ============ (6) Insumos: mesma ordenação alfabética e busca ============ */
  await page.evaluate(() => { location.hash = '#/insumos'; });
  await page.waitForTimeout(150);
  const nomesInsumos = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaInsumos table tbody tr td[data-label="Nome"] b')).map(el=>el.textContent.trim()));
  check('Insumos aparecem em ordem alfabética por padrão', JSON.stringify(nomesInsumos) === JSON.stringify(['Água','Farinha','Zebra Insumo']));

  check('Campo de busca de Insumos existe', await page.evaluate(() => !!document.getElementById('ins_busca')));
  await page.fill('#ins_busca', 'zebra');
  await page.waitForTimeout(80);
  const nomesBuscaInsumos = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaInsumos table tbody tr td[data-label="Nome"] b')).map(el=>el.textContent.trim()));
  check('Buscar "zebra" em Insumos encontra só "Zebra Insumo"', nomesBuscaInsumos.length===1 && nomesBuscaInsumos[0]==='Zebra Insumo');

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Cor do card Diferença + busca/ordenação em Produtos e Insumos) ===');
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
