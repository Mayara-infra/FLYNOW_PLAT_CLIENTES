/* =====================================================================
   Botão do carrinho no cabeçalho sempre visível (mesmo zerado) + novo
   botão flutuante do carrinho (FAB) no rodapé, que acompanha a rolagem —
   pedido da Mayara: "além do carrinho em cima (que quero fixo mesmo
   zerado), ele ficasse volante em baixo, tipo uma bolinha que
   acompanhasse a página".

   Cobre:
   (1) O ícone do cabeçalho aparece desde o início, com "0", sem esperar
       o primeiro item ser adicionado (antes ficava com display:none até
       o carrinho ter pelo menos 1 item).
   (2) O botão flutuante (FAB) existe, fica fixo na tela (position:fixed)
       e também mostra "0" de início.
   (3) Adicionar um item atualiza os dois badges juntos, com o mesmo
       número.
   (4) Clicar no FAB abre o mesmo painel do carrinho de sempre.
   (5) Remover o item some com a diferença mas os dois badges continuam
       visíveis, mostrando "0" outra vez (nenhum dos dois volta a sumir).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

const MOCK_DATA = [
  {
    slug: 'vk-shoes', empresa_nome: 'VK Shoes', whatsapp: '5585999999999',
    produto_id: 'prod-tenis', produto_nome: 'Tênis Casual', categoria: 'Calçados',
    descricao: 'Tênis confortável pro dia a dia', preco: 150, tem_variacao: false,
    disponivel: true, tamanhos: null, fotos: []
  }
];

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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vk-shoes');
  await page.waitForTimeout(250);
  await page.evaluate(async (dados) => {
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(){
        return {
          select(){ return this; },
          eq(_campo, valor){
            return Promise.resolve({ data: dados.filter(r => r.slug === valor), error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  }, MOCK_DATA);
  await page.waitForTimeout(150);

  /* ============ (1) Ícone do cabeçalho visível desde o início, zerado ============ */
  check('O ícone do carrinho no cabeçalho está visível assim que a página carrega (não espera o 1º item)', await page.evaluate(() => {
    const btn = document.getElementById('catCarrinhoBtn');
    return getComputedStyle(btn).display !== 'none';
  }));
  check('...e mostra "0" (carrinho ainda vazio)', await page.locator('#catCarrinhoQtd').innerText() === '0');

  /* ============ (2) FAB existe, fixo na tela, zerado ============ */
  check('O botão flutuante do carrinho (FAB) existe na página', await page.locator('#catCarrinhoFab').count() === 1);
  check('O FAB fica fixo na tela (position:fixed, acompanha a rolagem)', await page.evaluate(() => {
    return getComputedStyle(document.getElementById('catCarrinhoFab')).position === 'fixed';
  }));
  check('O FAB também está visível desde o início, com "0"', await page.locator('#catCarrinhoFabQtd').innerText() === '0');

  /* ============ (3) Adicionar 1 item atualiza os dois badges juntos ============ */
  await page.click('.cat-btn-add');
  await page.waitForTimeout(150);
  check('Depois de adicionar 1 item, o badge do cabeçalho mostra "1"', await page.locator('#catCarrinhoQtd').innerText() === '1');
  check('...e o badge do FAB mostra o mesmo número ("1")', await page.locator('#catCarrinhoFabQtd').innerText() === '1');
  check('O ícone do cabeçalho continua visível (nunca escondeu)', await page.evaluate(() => getComputedStyle(document.getElementById('catCarrinhoBtn')).display !== 'none'));

  /* ============ (4) Clicar no FAB abre o mesmo painel do carrinho ============ */
  await page.click('#catCarrinhoFab');
  await page.waitForTimeout(150);
  check('Clicar no FAB abre o painel do carrinho de sempre', await page.evaluate(() => getComputedStyle(document.getElementById('catCarrinhoOverlay')).display !== 'none'));
  check('...com o item certo dentro (Tênis Casual)', /Tênis Casual/.test(await page.locator('#catCarrinhoItens').innerText()));
  await page.click('#catCarrinhoOverlay .cat-fechar');
  await page.waitForTimeout(150);

  /* ============ (5) Remover o item: os dois badges voltam a "0", mas continuam visíveis ============ */
  await page.click('#catCarrinhoBtn');
  await page.waitForTimeout(150);
  await page.click('.cat-carrinho-item-remover');
  await page.waitForTimeout(150);
  check('Depois de remover, o badge do cabeçalho volta a "0"', await page.locator('#catCarrinhoQtd').innerText() === '0');
  check('...o badge do FAB também volta a "0"', await page.locator('#catCarrinhoFabQtd').innerText() === '0');
  check('...e o ícone do cabeçalho continua visível mesmo zerado (o pedido da Mayara)', await page.evaluate(() => getComputedStyle(document.getElementById('catCarrinhoBtn')).display !== 'none'));
  check('...o FAB também continua visível zerado', await page.evaluate(() => getComputedStyle(document.getElementById('catCarrinhoFab')).display !== 'none'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — carrinho fixo no cabeçalho + botão flutuante no rodapé) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  for(const c of checks){
    console.log((c.ok ? 'OK  ' : 'FALHOU') + ' - ' + c.name);
    if(!c.ok) allOk = false;
  }
  console.log('');
  console.log(allOk ? 'TODOS OS TESTES PASSARAM' : 'ALGUM TESTE FALHOU');
  await browser.close();
  process.exit(allOk ? 0 : 1);
})();
