/* =====================================================================
   Smoke test da Etapa B do Catálogo Online (piloto VK Shoes) — "Vendas
   exige tamanho" —, num navegador real.

   Cobre, no formulário único "Nova entrada" (js/render-vendas.js):
   (1) Escolher um produto SEM variação de tamanho não mostra o campo
       "Tamanho vendido" (comportamento antigo, intacto).
   (2) Escolher um produto COM variação de tamanho mostra o campo
       "Tamanho vendido", com as opções vindas das variações cadastradas
       (indicando estoque de cada tamanho, ou "esgotado").
   (3) Tentar salvar sem escolher o tamanho é bloqueado com um aviso.
   (4) Salvar com um tamanho que tem estoque desconta só aquele tamanho
       (nunca o "estoque atual" genérico, que é a soma de todos).
   (5) Vender um tamanho esgotado (estoque 0) NÃO é bloqueado — é
       permitido, com um aviso — decisão confirmada com a usuária.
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

    const camiseta = { id:'ficha-camiseta', nome:'Camiseta básica', categoria:'Roupas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:20, precoAtual:40, estoqueQtd:15, estoqueMinimo:5, estoqueMaximo:50, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, visivelCatalogo:false, descricaoCatalogo:'', variacoes:[], fotos:[], criadoPor:null, criadoEm:new Date().toISOString() };
    const tenis = {
      id:'ficha-tenis', nome:'Tênis Casual', categoria:'Calçados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:80, precoAtual:150, estoqueQtd:8, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false,
      temVariacao:true, visivelCatalogo:false, descricaoCatalogo:'', fotos:[],
      variacoes:[33,34,35,36,37,38,39,40,41,42,43,44].map(t=>({ id:'var-'+t, tamanho:t, estoqueQtd: t===38 ? 5 : (t===33 ? 0 : 1) })),
      criadoPor:null, criadoEm:new Date().toISOString()
    };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, catalogoAtivo:true, catalogoSlug:'vk-shoes', whatsappCatalogo:'' },
      insumos:[],
      fichas:[camiseta, tenis],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ {id:'cat-vendas', nome:'Vendas de produtos', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      entradas:[], saidas:[], planejado:[],
      clientes:[{id:'cliente-ana', nome:'Ana', telefone:'', observacoes:'', criadoEm:new Date().toISOString()}],
      vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);

  /* ============ (1) Produto SEM variação não mostra o campo Tamanho ============ */
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  await page.selectOption('#lc_item', 'ficha-camiseta');
  await page.waitForTimeout(100);
  check('Produto sem variação de tamanho NÃO mostra o campo "Tamanho vendido"', await page.evaluate(() => document.getElementById('lc_tamanhoWrap').style.display === 'none'));

  /* ============ (2) Produto COM variação mostra o campo Tamanho, com as opções certas ============ */
  await page.selectOption('#lc_item', 'ficha-tenis');
  await page.waitForTimeout(100);
  check('Produto com variação de tamanho MOSTRA o campo "Tamanho vendido"', await page.evaluate(() => document.getElementById('lc_tamanhoWrap').style.display !== 'none'));
  const opcoesTamanho = await page.evaluate(() => [...document.getElementById('lc_tamanho').options].map(o=>o.textContent));
  check('O seletor de tamanho tem as 12 opções (33 a 44) + o placeholder', opcoesTamanho.length === 13);
  check('Nenhum tamanho vem pré-selecionado (o placeholder vazio é a opção inicial)', await page.evaluate(() => document.getElementById('lc_tamanho').value === ''));
  check('O tamanho com estoque mostra a quantidade (Tam. 38 — estoque: 5)', opcoesTamanho.some(t=>/Tam\. 38.*estoque: 5/.test(t)));
  check('O tamanho zerado mostra "esgotado" (Tam. 33)', opcoesTamanho.some(t=>/Tam\. 33.*esgotado/.test(t)));

  /* ============ (3) Salvar sem escolher tamanho é bloqueado ============ */
  await page.fill('#lc_quantidade', '1');
  const vendasAntesDoBloqueio = await page.evaluate(() => Store.get().vendas.length);
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);
  const vendasDepoisDoBloqueio = await page.evaluate(() => Store.get().vendas.length);
  check('Salvar sem escolher o tamanho NÃO cria a venda (é bloqueado)', vendasDepoisDoBloqueio === vendasAntesDoBloqueio);
  const textoToastBloqueio = await page.locator('#toast').innerText();
  check('Aparece o aviso pedindo pra escolher o tamanho', /escolha o tamanho/i.test(textoToastBloqueio));

  /* ============ (4) Vender um tamanho com estoque (38) desconta só aquele tamanho ============ */
  await page.selectOption('#lc_tamanho', '38');
  await page.waitForTimeout(100);
  const textoAvisoTamanho38 = await page.locator('#lc_avisoEstoque').innerText();
  check('Aviso de estoque mostra o tamanho escolhido (38), não o "estoque atual" genérico', /estoque do tamanho 38/i.test(textoAvisoTamanho38));
  await page.selectOption('#lc_clienteId', 'cliente-ana');
  await page.waitForTimeout(80);
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);

  const tenisAposVenda38 = await page.evaluate(() => Store.getFicha('ficha-tenis'));
  check('Venda do tamanho 38 desconta só esse tamanho (5-1=4)', tenisAposVenda38.variacoes.find(v=>v.tamanho===38).estoqueQtd === 4);
  check('Os outros tamanhos não mudam (39 continua 1)', tenisAposVenda38.variacoes.find(v=>v.tamanho===39).estoqueQtd === 1);
  check('O estoque TOTAL do produto é recalculado (soma de todos os tamanhos)', tenisAposVenda38.estoqueQtd === (4 + 1*10 + 0));
  const vendaTamanho38 = await page.evaluate(() => Store.get().vendas.find(v=>v.clienteId==='cliente-ana'));
  check('A venda salva guarda o tamanho escolhido (38)', !!vendaTamanho38 && vendaTamanho38.itens[0].tamanho === 38);

  /* ============ (5) Vender um tamanho esgotado (33) é permitido, com aviso ============ */
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  await page.selectOption('#lc_item', 'ficha-tenis');
  await page.waitForTimeout(100);
  await page.selectOption('#lc_tamanho', '33');
  await page.waitForTimeout(100);
  const textoAvisoEsgotado = await page.locator('#lc_avisoEstoque').innerText();
  check('Aviso mostra que o tamanho 33 vai ficar negativo', /negativo/i.test(textoAvisoEsgotado));
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);

  const tenisAposVenda33 = await page.evaluate(() => Store.getFicha('ficha-tenis'));
  check('Vender um tamanho esgotado NÃO é bloqueado — a venda é registrada mesmo assim', await page.evaluate(() => Store.get().vendas.some(v=>v.itens.some(it=>it.tamanho===33))));
  check('O estoque do tamanho esgotado fica negativo (0-1=-1)', tenisAposVenda33.variacoes.find(v=>v.tamanho===33).estoqueQtd === -1);
  const textoToastEsgotado = await page.locator('#toast').innerText();
  check('Toast avisa que o tamanho ficou sem estoque, mas confirma que registrou', /sem estoque|negativo/i.test(textoToastEsgotado));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — piloto VK Shoes, Etapa B: Vendas exige tamanho) ===');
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
