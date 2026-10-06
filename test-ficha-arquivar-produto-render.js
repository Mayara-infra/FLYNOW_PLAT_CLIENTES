/* =====================================================================
   Pedido da Mayara, depois de esbarrar no bloqueio de excluir um produto
   já vendido (queria recadastrar produtos de cores separadas num produto
   único com cores): "qual sua alternativa para essa transição?" — e, na
   sequência, depois de saber que o sistema bloqueia a exclusão de
   propósito (preserva o histórico de vendas): "quero um item de arquivar
   produto, pois assim não fica vários itens nos produtos e catálogo.
   quero que fique separado com uma setinha para mostar ou não dentro da
   aba produtos."

   Cobre:
   (1) Cada linha ativa da tabela de Produtos ganha um botão "Arquivar".
   (2) Arquivar funciona MESMO para um produto já vendido (nunca esbarra
       no bloqueio de excluirFicha — arquivar não apaga nada).
   (3) Produto arquivado some da lista ativa de Produtos e aparece numa
       seção separada "Produtos arquivados", recolhida por padrão (setinha).
   (4) Arquivar desliga "visível no catálogo" automaticamente — o produto
       também some da lista de Cadastros → Catálogo.
   (5) Desarquivar devolve o produto pra lista ativa.
   (6) Arquivar em massa (selecionar vários + "Arquivar selecionados").
   (7) Tela de detalhe do produto mostra o badge "Arquivado" e troca o
       botão "Arquivar produto" por "Desarquivar produto".
   (8) Nada é apagado de verdade: Store.getFicha continua resolvendo o
       produto arquivado (histórico de vendas/relatórios intacto).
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false };
    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'donana', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1, abasOcultas:[] },
      insumos:[],
      fichas:[
        { ...baseFicha, id:'f1', nome:'Produto A (nunca vendido)', categoria:'Bebidas', tipoProduto:'revenda', precoCompra:3, precoAtual:6, estoqueQtd:10, estoqueMinimo:2, estoqueMaximo:20 },
        { ...baseFicha, id:'f2', nome:'Produto B (já vendido)', categoria:'Espetinhos', tipoProduto:'fabricado', precoCompra:null, precoAtual:8, estoqueQtd:5, estoqueMinimo:1, estoqueMaximo:15 },
        { ...baseFicha, id:'f3', nome:'Produto C (visível no catálogo)', categoria:'Bebidas', tipoProduto:'revenda', precoCompra:2, precoAtual:5, estoqueQtd:3, estoqueMinimo:5, estoqueMaximo:10, visivelCatalogo:true }
      ],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[],
      vendas:[ { id:'v1', itens:[{ id:'vi1', fichaId:'f2', quantidade:1, tipo:'produto' }] } ],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  await page.evaluate(() => { App.navigate('fichas'); });
  await page.waitForTimeout(150);

  /* ---------------- (1) Botão "Arquivar" em cada linha ativa ---------------- */
  check('Cada linha ativa tem um botão "Arquivar" (ícone 📦)', await page.evaluate(() => {
    const linhas = document.querySelectorAll('#cardListaFichas table tbody tr');
    return linhas.length===3 && [...linhas].every(tr => !!tr.querySelector('button[title="Arquivar"]'));
  }));

  /* ---------------- Sem nenhum arquivado ainda, a seção fica escondida ---------------- */
  check('Sem nenhum produto arquivado, o card "Produtos arquivados" fica escondido', await page.evaluate(() => document.getElementById('cardFichasArquivadas').style.display === 'none'));

  /* ---------------- (2) Arquivar um produto JÁ VENDIDO funciona (não bloqueia) ---------------- */
  await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardListaFichas table tbody tr')].find(tr=>tr.textContent.includes('Produto B'));
    tr.querySelector('button[title="Arquivar"]').click();
  });
  await page.waitForTimeout(150);

  check('Arquivar um produto já vendido funciona (nunca esbarra no bloqueio de exclusão)', await page.evaluate(() => Store.getFicha('f2').arquivado === true));

  /* ---------------- (3) Some da lista ativa, aparece na seção separada (recolhida) ---------------- */
  check('Produto B some da lista ATIVA de Produtos', await page.evaluate(() => ![...document.querySelectorAll('#cardListaFichas table tbody tr')].some(tr=>tr.textContent.includes('Produto B'))));
  check('O card "Produtos arquivados" aparece agora (1 produto)', await page.evaluate(() => {
    const card = document.getElementById('cardFichasArquivadas');
    return card.style.display !== 'none' && /1/.test(card.querySelector('.badge').textContent);
  }));
  check('A seção começa RECOLHIDA (setinha ▸, sem tabela visível)', await page.evaluate(() => !document.querySelector('#cardFichasArquivadas table')));

  await page.evaluate(() => { toggleFichasArquivadasColapsada(); });
  await page.waitForTimeout(100);
  check('Clicar na setinha abre a seção e mostra o produto arquivado', await page.evaluate(() => {
    const tabela = document.querySelector('#cardFichasArquivadas table');
    return !!tabela && tabela.textContent.includes('Produto B');
  }));

  /* ---------------- (4) Arquivar desliga "visível no catálogo" + some do Catálogo admin ---------------- */
  await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardListaFichas table tbody tr')].find(tr=>tr.textContent.includes('Produto C'));
    tr.querySelector('button[title="Arquivar"]').click();
  });
  await page.waitForTimeout(150);
  check('Arquivar um produto que estava visível no catálogo desliga visivelCatalogo automaticamente', await page.evaluate(() => Store.getFicha('f3').visivelCatalogo === false));

  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  const textoCatalogo = await page.locator('#viewRoot').innerText();
  check('Produto C (arquivado) não aparece mais na lista de Cadastros → Catálogo', !textoCatalogo.includes('Produto C (visível no catálogo)'));
  check('Produto A (nunca arquivado) continua aparecendo normalmente no Catálogo', textoCatalogo.includes('Produto A'));

  /* ---------------- (5) Desarquivar devolve pra lista ativa ---------------- */
  /* (a seção já ficou expandida no passo (3) — o estado "colapsada" persiste
     em localStorage entre navegações, então não precisa (e não deve) togglear
     de novo aqui, senão ela fecha.) */
  await page.evaluate(() => { App.navigate('fichas'); });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardFichasArquivadas table tbody tr')].find(tr=>tr.textContent.includes('Produto B'));
    tr.querySelector('button').click(); // "Desarquivar"
  });
  await page.waitForTimeout(150);
  check('Desarquivar devolve o produto pra lista ATIVA de Produtos', await page.evaluate(() => [...document.querySelectorAll('#cardListaFichas table tbody tr')].some(tr=>tr.textContent.includes('Produto B'))));
  check('Store.getFicha confirma arquivado:false depois de desarquivar', await page.evaluate(() => Store.getFicha('f2').arquivado === false));

  /* ---------------- (6) Arquivar em massa ---------------- */
  await page.evaluate(() => {
    const marcar = (nomeParcial) => {
      const tr = [...document.querySelectorAll('#cardListaFichas table tbody tr')].find(tr=>tr.textContent.includes(nomeParcial));
      const chk = tr.querySelector('.fi-check-item');
      chk.checked = true;
      chk.dispatchEvent(new Event('change'));
    };
    marcar('Produto A');
    marcar('Produto B');
  });
  await page.waitForTimeout(80);
  check('Botão "Arquivar selecionados" aparece na barra de seleção', await page.evaluate(() => !!document.querySelector('button[onclick="arquivarFichasSelecionadas()"]')));
  await page.click('button:has-text("Arquivar selecionados")');
  await page.waitForTimeout(150);
  check('Arquivar selecionados arquiva os 2 produtos marcados', await page.evaluate(() => Store.getFicha('f1').arquivado===true && Store.getFicha('f2').arquivado===true));
  check('A lista ativa fica vazia (só sobrou o Produto C, que já estava arquivado)', await page.evaluate(() => document.querySelectorAll('#cardListaFichas table tbody tr').length === 0));
  check('O card de arquivados agora mostra 3', await page.evaluate(() => /3/.test(document.getElementById('cardFichasArquivadas').querySelector('.badge').textContent)));

  /* ---------------- (7) Tela de detalhe: badge "Arquivado" + botão trocado ---------------- */
  await page.evaluate(() => { App.navigate('fichas','f1'); });
  await page.waitForTimeout(150);
  let textoDetalhe = await page.locator('#viewRoot').innerText();
  check('A tela de detalhe mostra o badge "Arquivado"', /arquivado/i.test(textoDetalhe));
  check('O botão vira "Desarquivar produto" (em vez de "Arquivar produto")', await page.evaluate(() => !!document.querySelector('button[onclick="desarquivarFicha(\'f1\')"]') && !document.querySelector('button[onclick="arquivarFicha(\'f1\')"]')));

  await page.evaluate(() => { desarquivarFicha('f1'); });
  await page.waitForTimeout(150);
  textoDetalhe = await page.locator('#viewRoot').innerText();
  check('Depois de desarquivar pela tela de detalhe, o badge "Arquivado" some', !/arquivado/i.test(textoDetalhe));

  /* ---------------- (8) Nada é apagado de verdade — histórico intacto ---------------- */
  check('Produto B (arquivado, já vendido) continua existindo inteiro no Store (histórico preservado)', await page.evaluate(() => {
    const f = Store.getFicha('f2');
    return !!f && f.nome === 'Produto B (já vendido)';
  }));
  check('A venda que referencia o produto arquivado continua intacta', await page.evaluate(() => Store.get().vendas.some(v=>v.itens.some(it=>it.fichaId==='f2'))));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO ("Arquivar produto" — Produtos + Catálogo) ===');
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
