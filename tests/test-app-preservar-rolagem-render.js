/* =====================================================================
   Pedido da usuária: "toda vida que seleciona um item, ele sobe para
   inicio da pagina, tem como alterar isso?" — reportado depois de ver
   que marcar/desmarcar uma pílula na lista do Catálogo (Visível/Pronta
   entrega/Sob encomenda, entrega #76) jogava a tela de volta pro topo,
   mesmo a pessoa continuando na MESMA lista, só um pouco mais abaixo.

   Causa: App.render() sempre chamava window.scrollTo({top:0}) — e
   App.render() é chamado tanto por uma navegação de verdade (clicar num
   item do menu, abrir outro produto) quanto por App.rerender(), usado
   em centenas de lugares do sistema só pra atualizar a tela depois de
   qualquer gravação no Store (ex: marcar uma pílula, salvar um campo),
   mesmo ficando exatamente na mesma tela.

   Corrigido: App.render() só rola pro topo quando a ROTA (ou o
   parâmetro, ex: trocar de produto) realmente muda — comparando com
   this.rotaAtual/this.paramAtual da renderização anterior. Uma
   atualização da MESMA tela (App.rerender() sem trocar de rota)
   preserva a posição de rolagem.

   Cobre:
   (1) Rolar a lista do Catálogo e clicar numa pílula (App.rerender(),
       mesma rota) — a posição de rolagem NÃO muda.
   (2) Navegar de verdade pra outra rota (App.navigate pra uma rota
       diferente) — a tela volta pro topo normalmente (comportamento
       de sempre, continua certo).
   (3) Abrir um produto diferente dentro da mesma rota "catalogo" (rota
       igual, PARÂMETRO diferente) — também volta pro topo, porque é
       uma tela de conteúdo diferente, mesmo sendo a mesma rota.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1400, height: 700 } });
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
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ return { eq(field, value){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });
    const mk = (i, over) => Object.assign({ id:'f'+i, nome:'Produto '+i, categoria:'Doces', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:10, precoAtual:20, estoqueQtd:1, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], aceitaEncomenda:false, prazoEncomenda:null, criadoPor:null, criadoEm:new Date().toISOString() }, over);
    const fichas = [];
    for(let i=1;i<=30;i++) fichas.push(mk(i, { nome:'Produto '+String(i).padStart(2,'0') }));
    Store._state = {
      meta:{ empresa:'Doce & Cia', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'docecia', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:false, abasOcultas:[] },
      insumos:[], fichas, custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], fretes:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona Doce', email:'doce@docecia.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-docecia';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Doce', email:'doce@docecia.com', papel:'company_admin', companyId:'company-docecia', empresaNome:'Doce & Cia' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('catalogo');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1) Rerender na MESMA rota preserva a rolagem ---------------- */
  await page.evaluate(() => window.scrollTo({top: 400}));
  await page.waitForTimeout(80);
  const scrollAntesClique = await page.evaluate(() => window.scrollY);
  check('Conseguiu rolar a página antes do teste (pré-condição)', scrollAntesClique > 0);

  await page.evaluate(() => {
    const linha = document.querySelector('.catalogo-lista-linha');
    linha.querySelector('.catalogo-chip-visivel').click();
  });
  await page.waitForTimeout(150);
  const scrollDepoisClique = await page.evaluate(() => window.scrollY);
  check('Clicar numa pílula (App.rerender(), mesma rota) NÃO rola a página de volta pro topo', scrollDepoisClique === scrollAntesClique);

  /* ---------------- (2) Navegar pra OUTRA rota volta ao topo (comportamento normal) ---------------- */
  await page.evaluate(() => window.scrollTo({top: 400}));
  await page.waitForTimeout(80);
  await page.evaluate(() => App.navigate('dashboard'));
  await page.waitForTimeout(150);
  check('Navegar pra uma rota DIFERENTE (Dashboard) continua voltando pro topo, como sempre', await page.evaluate(() => window.scrollY === 0));

  /* ---------------- (3) Mesma rota, PARÂMETRO diferente (outro produto) também volta ao topo ---------------- */
  await page.evaluate(() => App.navigate('catalogo'));
  await page.waitForTimeout(150);
  await page.evaluate(() => App.navigate('catalogo', 'f1'));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo({top: 300}));
  await page.waitForTimeout(80);
  await page.evaluate(() => App.navigate('catalogo', 'f2'));
  await page.waitForTimeout(150);
  check('Trocar de produto dentro da mesma rota (parâmetro diferente) também volta pro topo', await page.evaluate(() => window.scrollY === 0));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (App — preservar rolagem ao atualizar a MESMA tela) ===');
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
