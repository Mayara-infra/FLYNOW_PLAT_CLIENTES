/* =====================================================================
   Pedido da Mayara, com print da tela "Base de Insumos" (cadastro do
   insumo "treliça", unidade de compra kg/g/litro/ml/unidade/dúzia/
   caixa/pacote/outra): "Adicione m e cm".

   Cobre:
   (1) O seletor "Unidade de compra" do cadastro de insumo tem as opções
       "m" e "cm".
   (2) Um insumo comprado em "m" é salvo corretamente.
   (3) Conversão automática m -> cm dentro de uma Ficha Técnica (mesmo
       princípio já usado para kg/g e litro/ml): comprar em metro, usar
       em centímetro, custo convertido corretamente (ver família
       "comprimento" em Calc.FAMILIAS_UNIDADE/FATORES_UNIDADE).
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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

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
      meta:{ empresa:'Demétrio Construções', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[] },
      insumos:[], fichas:[], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[], vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-demetrio';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Demétrio', email:'d@d.com', papel:'company_admin', companyId:'comp-demetrio', empresaNome:'Demétrio Construções' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('insumos');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1) Opções "m" e "cm" no seletor de unidade ---------------- */
  await page.evaluate(() => { abrirFormInsumo(); });
  await page.waitForTimeout(80);
  check('Seletor "Unidade de compra" tem a opção "m"', await page.evaluate(() =>
    [...document.getElementById('fi_unidade').options].some(o=>o.value==='m' && o.textContent==='m')
  ));
  check('Seletor "Unidade de compra" tem a opção "cm"', await page.evaluate(() =>
    [...document.getElementById('fi_unidade').options].some(o=>o.value==='cm' && o.textContent==='cm')
  ));

  /* ---------------- (2) Salvar insumo comprado em "m" ---------------- */
  await page.evaluate(() => {
    document.getElementById('fi_nome').value = 'Treliça';
    document.getElementById('fi_categoria').value = 'Ferragens';
    document.getElementById('fi_qtd').value = '6';
    document.getElementById('fi_unidade').value = 'm';
    document.getElementById('fi_valor').value = '120.00';
    salvarInsumo(null);
  });
  await page.waitForTimeout(150);
  check('Insumo "Treliça" foi salvo com unidadeCompra="m"', await page.evaluate(() => {
    const i = Store.get().insumos.find(i=>i.nome==='Treliça');
    return !!i && i.unidadeCompra==='m' && i.qtdComprada===6 && i.valorPago===120;
  }));

  /* ---------------- (3) Conversão automática m -> cm numa Ficha Técnica ---------------- */
  await page.evaluate(() => { App.navigate('fichas'); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { abrirFormNovaFicha(); });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    document.getElementById('nf_nome').value = 'Portão de Treliça';
    // nf_tipoProduto já é "fabricado" por padrão (tem receita, usa insumos).
    salvarNovaFicha();
  });
  await page.waitForTimeout(150);
  const fichaId = await page.evaluate(() => Store.get().fichas.find(f=>f.nome==='Portão de Treliça').id);
  check('Ficha técnica "Portão de Treliça" foi criada', !!fichaId);

  await page.evaluate((id) => { abrirAdicionarInsumoFicha(id); }, fichaId);
  await page.waitForTimeout(80);
  const trelicaId = await page.evaluate(() => Store.get().insumos.find(i=>i.nome==='Treliça').id);
  await page.evaluate((id) => {
    document.getElementById('ai_insumo').value = id;
    atualizarUnidadesUso();
  }, trelicaId);
  await page.waitForTimeout(60);
  check('Unidades disponíveis pra uso do item incluem "cm" (mesma família "comprimento" de "m")', await page.evaluate(() =>
    [...document.getElementById('ai_unidade').options].some(o=>o.value==='cm')
  ));
  await page.evaluate(() => {
    document.getElementById('ai_unidade').value = 'cm';
    document.getElementById('ai_qtd').value = '50';
    atualizarPreviewItemFicha();
  });
  await page.waitForTimeout(60);
  // 6m por R$120 = R$20/m = R$0,20/cm · 50cm = R$10,00.
  check('Preview do item calcula o custo convertido corretamente (50cm de treliça = R$ 10,00)', await page.evaluate(() =>
    document.getElementById('ai_preview').textContent.includes('10,00')
  ));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Unidades de compra "m" e "cm" para Insumos) ===');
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
