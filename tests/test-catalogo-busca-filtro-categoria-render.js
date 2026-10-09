/* =====================================================================
   Pedido da Mayara, com print da lista de Catálogo cheia de produtos
   (53 no caso, rolando a tela toda): "QUERO UM CAMPUS DE PESQUISA E DE
   FILTRO POR CATEGORIA DENTRO DA ABA CATALAGO" — campo de busca e
   filtro por categoria na aba Cadastros → Catálogo.

   Cobre:
   (1) Os controles de busca e filtro de categoria aparecem na tela.
   (2) O select de categoria lista só as categorias que de fato existem
       entre os produtos do catálogo (ordenado, sem repetir).
   (3) Buscar pelo nome filtra a lista (sem acento/maiúscula importa).
   (4) Filtrar por categoria filtra a lista.
   (5) Busca + categoria juntos (E, não OU).
   (6) Texto "Nenhum produto encontrado" quando o filtro não bate com nada.
   (7) Limpar a busca/voltar pra "Todas as categorias" devolve a lista cheia.
   (8) Clicar numa pílula (ex: Visível) com um filtro ativo NÃO reseta o
       filtro nem perde o texto digitado (regressão: pílulas chamavam
       App.rerender() antes, o que resetaria window._catalogoBusca).
   (9) Produto arquivado nunca aparece, mesmo sem filtro nenhum.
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:true, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, estoqueQtd:5, estoqueMinimo:1, estoqueMaximo:10, precioCompra:null, precoCompra:3, precoAtual:6, tipoProduto:'revenda' };
    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'vkshoes', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1, abasOcultas:[] },
      insumos:[],
      fichas:[
        { ...baseFicha, id:'f1', nome:'Nike Amarelo Infantil', categoria:'Sapatos Infantis' },
        { ...baseFicha, id:'f2', nome:'Nike Bco/Uva', categoria:'Sapatos' },
        { ...baseFicha, id:'f3', nome:'Nike Pegasus Trail Branco/Verde', categoria:'Sapatos' },
        { ...baseFicha, id:'f4', nome:'New Balance Rebel', categoria:'Sapatos' },
        { ...baseFicha, id:'f5', nome:'Sandália Rasteira', categoria:'Sandálias' },
        { ...baseFicha, id:'f6', nome:'Produto Descontinuado', categoria:'Sapatos', arquivado:true }
      ],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[],
      vendas:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);

  /* ---------------- (1) Controles aparecem ---------------- */
  check('O campo de busca aparece na aba Catálogo', await page.evaluate(() => !!document.getElementById('cat_busca')));
  check('O select de filtro por categoria aparece na aba Catálogo', await page.evaluate(() => !!document.getElementById('cat_filtroCategoria')));

  /* ---------------- (2) Opções do select = categorias presentes, sem repetir, ordenadas ---------------- */
  check('O select lista "Todas as categorias" + as 3 categorias presentes (Sandálias, Sapatos, Sapatos Infantis), em ordem, sem repetir', await page.evaluate(() => {
    const opts = [...document.getElementById('cat_filtroCategoria').options].map(o=>o.textContent);
    return opts.length === 4 && opts[0]==='Todas as categorias' && opts[1]==='Sandálias' && opts[2]==='Sapatos' && opts[3]==='Sapatos Infantis';
  }));

  /* ---------------- (9) Arquivado nunca aparece, mesmo sem filtro ---------------- */
  check('Produto arquivado não aparece na lista de Catálogo, mesmo sem nenhum filtro', await page.evaluate(() => !document.getElementById('catalogoListaProdutosContainer').textContent.includes('Produto Descontinuado')));

  /* ---------------- (3) Busca por nome (sem acento/maiúscula) ---------------- */
  await page.evaluate(() => { document.getElementById('cat_busca').value = 'SANDALIA'; mudarCatalogoBusca('SANDALIA'); });
  await page.waitForTimeout(80);
  check('Buscar "SANDALIA" (maiúscula, sem acento) encontra "Sandália Rasteira"', await page.evaluate(() => document.getElementById('catalogoListaProdutosContainer').textContent.includes('Sandália Rasteira')));
  check('Buscar "SANDALIA" esconde os outros produtos', await page.evaluate(() => {
    const txt = document.getElementById('catalogoListaProdutosContainer').textContent;
    return !txt.includes('Nike Bco/Uva') && !txt.includes('New Balance Rebel');
  }));

  /* ---------------- (7a) Limpar busca devolve a lista cheia ---------------- */
  await page.evaluate(() => { mudarCatalogoBusca(''); });
  await page.waitForTimeout(80);
  check('Limpar a busca devolve todos os produtos ativos (5)', await page.evaluate(() => document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha').length === 5));

  /* ---------------- (4) Filtro por categoria ---------------- */
  await page.evaluate(() => { document.getElementById('cat_filtroCategoria').value = 'Sapatos'; mudarCatalogoFiltroCategoria('Sapatos'); });
  await page.waitForTimeout(80);
  check('Filtrar por "Sapatos" mostra só os 3 produtos dessa categoria', await page.evaluate(() => document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha').length === 3));
  check('Filtrar por "Sapatos" esconde "Sandália Rasteira" (categoria diferente)', await page.evaluate(() => !document.getElementById('catalogoListaProdutosContainer').textContent.includes('Sandália Rasteira')));

  /* ---------------- (5) Busca + categoria juntos (E) ---------------- */
  await page.evaluate(() => { document.getElementById('cat_busca').value = 'nike'; mudarCatalogoBusca('nike'); });
  await page.waitForTimeout(80);
  check('Busca "nike" + categoria "Sapatos" junta os dois filtros (só Nike Bco/Uva e Nike Pegasus, não o New Balance nem o Nike Infantil de outra categoria)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha')];
    const nomes = linhas.map(l=>l.querySelector('.catalogo-lista-nome').textContent);
    return linhas.length===2 && nomes.includes('Nike Bco/Uva') && nomes.includes('Nike Pegasus Trail Branco/Verde');
  }));

  /* ---------------- (6) Nenhum resultado ---------------- */
  await page.evaluate(() => { document.getElementById('cat_busca').value = 'produto que nao existe'; mudarCatalogoBusca('produto que nao existe'); });
  await page.waitForTimeout(80);
  check('Busca sem nenhum resultado mostra "Nenhum produto encontrado"', await page.evaluate(() => document.getElementById('catalogoListaProdutosContainer').textContent.includes('Nenhum produto encontrado')));

  /* ---------------- (7b) Voltar pra "Todas as categorias" + limpar busca ---------------- */
  await page.evaluate(() => { document.getElementById('cat_busca').value = ''; mudarCatalogoBusca(''); document.getElementById('cat_filtroCategoria').value = 'todas'; mudarCatalogoFiltroCategoria('todas'); });
  await page.waitForTimeout(80);
  check('Limpar busca + voltar pra "Todas as categorias" devolve os 5 produtos ativos', await page.evaluate(() => document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha').length === 5));

  /* ---------------- (8) Clicar numa pílula não reseta o filtro/busca ativo ---------------- */
  await page.evaluate(() => { document.getElementById('cat_busca').value = 'nike'; mudarCatalogoBusca('nike'); });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    const linha = [...document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha')].find(l=>l.textContent.includes('Nike Bco/Uva'));
    linha.querySelector('.catalogo-chip-visivel').click();
  });
  await page.waitForTimeout(80);
  check('Depois de clicar na pílula "Visível", o campo de busca continua com "nike" (não foi resetado)', await page.evaluate(() => document.getElementById('cat_busca').value === 'nike'));
  check('A pílula realmente alternou (produto ficou não-visível)', await page.evaluate(() => Store.getFicha('f2').visivelCatalogo === false));
  check('A lista continua filtrada por "nike" (3 Nikes, não os 5 produtos todos)', await page.evaluate(() => document.querySelectorAll('#catalogoListaProdutosContainer .catalogo-lista-linha').length === 3));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo — busca + filtro por categoria) ===');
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
