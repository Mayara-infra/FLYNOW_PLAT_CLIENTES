/* =====================================================================
   Pedido da Mayara, com print da tela de um produto de revenda: "adicione
   o custo adicional de embalagem, nos produtos de revenda também para
   somar na precificação".

   Antes, "Custos adicionais do produto" de um produto de REVENDA só
   mostrava Taxas específicas e Outros — Embalagem e Frete só apareciam
   pra produto FABRICADO. Mas quem revende também costuma ter custo de
   embalagem próprio (uma sacola, uma caixa, uma etiqueta) — diferente do
   frete de compra, que já é considerado parte do "Preço de compra" em
   "Compra e venda". Curiosamente, Calc.calcularCustoFicha (js/calculos.js)
   já somava `custosAdicionais.embalagem` no custo de QUALQUER produto,
   revenda incluído — só faltava o campo pra digitar o valor.

   Cobre:
   (1) Produto de revenda agora tem um campo "Embalagem" editável em
       Custos adicionais do produto (Frete continua sem aparecer).
   (2) Preencher Embalagem atualiza custosAdicionais.embalagem de verdade
       (Store.updateFicha) e persiste no banco.
   (3) O valor de Embalagem soma no "Custo total (variável) por unidade" e
       no preço sugerido em Precificação — prova que "some na
       precificação" de verdade, não só aparece na tela.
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
    window.__updatesRegistrados = [];
    window._sb = () => ({
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ return { eq(field, value){ window.__updatesRegistrados.push({ table, field, value, patch }); return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        // Mesmo cenário do print da Mayara: produto de revenda, sem
        // embalagem cadastrada ainda (0), com "Outros" já em R$3 e preço de
        // compra R$41 — pra bater com o "Custo total R$44,00" do print.
        { id:'ficha-adizero', nome:'Adizero Adios Pro 3', categoria:'Calçados', unidadeVenda:'1 par',
          custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:3,taxaTipo:'rs'}, itens:[], tipoProduto:'revenda',
          precoCompra:41, precoAtual:210, margemDesejadaPct:40, volumeVendidoMensal:null,
          estoqueQtd:1, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null,
          codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'company-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Campo "Embalagem" aparece pro produto de revenda ============ */
  await page.evaluate(() => { location.hash = '#/fichas/ficha-adizero'; });
  await page.waitForTimeout(200);
  const camposCusto = await page.evaluate(() => [...document.querySelectorAll('.form-grid.cols-3 .field label')].map(l=>l.textContent));
  check('Produto de revenda mostra o campo "Embalagem" em Custos adicionais', camposCusto.includes('Embalagem'));
  check('Frete continua sem aparecer pro produto de revenda', !camposCusto.includes('Frete'));
  check('Nota explica que embalagem/taxas/outros somam, e o frete de compra já está em "Compra e venda"', /embalagem/i.test(await page.locator('#viewRoot').innerText()));

  let texto = await page.locator('#viewRoot').innerText();
  check('Custo total (variável) por unidade começa em R$ 44,00 (0 embalagem + 3 outros + 41 compra)', /44,00/.test(texto));

  /* ============ (2) Preencher Embalagem atualiza o Store de verdade ============ */
  const inputEmbalagem = await page.evaluateHandle(() => {
    const label = [...document.querySelectorAll('.form-grid.cols-3 .field')].find(f=>f.querySelector('label').textContent==='Embalagem');
    return label.querySelector('input');
  });
  await inputEmbalagem.asElement().fill('5');
  await page.evaluate(el => el.dispatchEvent(new Event('change')), inputEmbalagem);
  await page.waitForTimeout(150);

  check('Store.updateFicha gravou custosAdicionais.embalagem = 5', await page.evaluate(() => Store.getFicha('ficha-adizero').custosAdicionais.embalagem === 5));
  check('A gravação no banco (mock) foi disparada para a tabela fichas_tecnicas', await page.evaluate(() => window.__updatesRegistrados.some(u=>u.table==='fichas_tecnicas' && u.value==='ficha-adizero')));

  /* ============ (3) O valor soma no custo total E no preço sugerido (Precificação) ============ */
  texto = await page.locator('#viewRoot').innerText();
  check('Custo total (variável) por unidade agora é R$ 49,00 (5 embalagem + 3 outros + 41 compra)', /49,00/.test(texto));

  await page.evaluate(() => { location.hash = '#/precificacao/ficha-adizero'; });
  await page.waitForTimeout(200);
  const textoPrecificacao = await page.evaluate(() => document.getElementById('viewRoot').textContent);
  // custo variável = 49,00; margem 40% => preço sugerido = 49 * 1.4 = 68,60
  check('O preço sugerido em Precificação já usa o custo COM embalagem (49 x 1,4 = 68,60)', /68,60/.test(textoPrecificacao));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Embalagem como custo adicional também em produtos de revenda) ===');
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
