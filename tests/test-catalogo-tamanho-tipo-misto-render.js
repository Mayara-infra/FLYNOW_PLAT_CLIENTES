/* =====================================================================
   Pedido da usuária: "MESMO COM O TAMANHO NO CATALAGO, ELE DIZ QUE ESTA
   ESGOTADO E NÇAO COLOCA NO CARRINHO."

   Investigação: um tamanho aparecia disponível na vitrine (chip
   habilitado) mas, ao clicar em "Adicionar ao carrinho", a checagem de
   disponibilidade não achava aquele tamanho e mostrava "Esse tamanho
   está esgotado" — sem adicionar nada. Causa: em alguns registros o
   valor de "tamanho" chega como NÚMERO (ex: de um produto cadastrado
   antes da migração que tornou o tamanho um texto livre —
   sql/031_catalogo_online_tamanho_flexivel.sql) em vez de TEXTO, e o
   clique no chip sempre gera uma STRING — "41" (texto) !== 41 (número)
   numa comparação estrita, então o item "sumia" mesmo estando
   genuinamente disponível.

   Este teste reproduz exatamente esse cenário (mistura NÚMERO/TEXTO no
   mesmo catálogo, igual pode acontecer com dado real) e confirma que a
   correção (_catTamanhoEq, usada em toda comparação de tamanho da
   vitrine) resolve — sem quebrar nada do cenário já coberto por
   tests/test-catalogo-online-vitrine-render.js (que só usa tamanhos em
   texto, do jeito "normal").
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

const MOCK_DATA = [
  {
    slug: 'sapataria-teste', empresa_nome: 'Sapataria Teste', whatsapp: '5585999999999',
    produto_id: 'prod-sapato-legado', produto_nome: 'Sapato Casual (cadastro antigo)', categoria: 'Calçados',
    descricao: '', preco: 85, tem_variacao: true, disponivel: null,
    // "tamanho" chega como NÚMERO aqui de propósito — simula um produto
    // cadastrado antes da migração pra texto livre (ou qualquer outra
    // razão pela qual o banco devolvesse um tipo diferente de string).
    tamanhos: [
      { tamanho: 33, ordem: 1, disponivel: false },
      { tamanho: 38, ordem: 6, disponivel: false },
      { tamanho: 41, ordem: 9, disponivel: true },
      { tamanho: 44, ordem: 12, disponivel: false }
    ],
    fotos: []
  }
];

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

  async function carregarCatalogo(url, mockData){
    await page.goto(url);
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
      window.__toasts = [];
      const catToastOriginal = window.catToast;
      window.catToast = (msg) => { window.__toasts.push(msg); return catToastOriginal(msg); };
      await iniciarCatalogo();
    }, mockData);
    await page.waitForTimeout(150);
  }

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=sapataria-teste', MOCK_DATA);

  check('O tamanho 41 (disponível, vindo como NÚMERO) aparece habilitado na vitrine', await page.evaluate(() => !document.getElementById('cat-tamanho-prod-sapato-legado-41').disabled));
  check('O tamanho 33 (esgotado, vindo como NÚMERO) aparece desabilitado', await page.evaluate(() => document.getElementById('cat-tamanho-prod-sapato-legado-33').disabled));

  await page.click('#cat-tamanho-prod-sapato-legado-41');
  await page.waitForTimeout(100);
  check('Clicar no tamanho 41 marca o chip como selecionado (mesmo vindo como número)', await page.evaluate(() => document.getElementById('cat-tamanho-prod-sapato-legado-41').classList.contains('selecionado')));
  check('Depois de selecionar, "Adicionar ao carrinho" habilita', await page.evaluate(() => !document.getElementById('cat-add-prod-sapato-legado').disabled));

  await page.click('#cat-add-prod-sapato-legado');
  await page.waitForTimeout(150);

  check('NÃO mostra o toast de "esgotado" (esse era o bug — o tamanho está disponível de verdade)', await page.evaluate(() => !window.__toasts.some(t=>/esgotado/i.test(t))));
  check('O item FOI adicionado ao carrinho de verdade', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '1'));

  // Abre o carrinho e confere que o item e o tamanho aparecem certinhos.
  await page.click('#catCarrinhoBtn');
  await page.waitForTimeout(100);
  const textoCarrinho = await page.locator('#catCarrinhoItens').innerText();
  check('O carrinho mostra o produto com o tamanho 41', /sapato casual/i.test(textoCarrinho) && /41/.test(textoCarrinho));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — tamanho como número não trava mais o carrinho) ===');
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
