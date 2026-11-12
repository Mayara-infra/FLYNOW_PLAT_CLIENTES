/* =====================================================================
   Pedido da Mayara, com print da tela do Orçamento nº 3 (itens "ARISCO -
   MT" e "TRILHO - MT"): "eu quero adicionar um campus para uma
   descrição do produto quando adicionar eu for fazer uma venda. pois as
   vezes precisa especifiicar melhor o produto para o cliente enteder."

   Cobre (ver sql/052):
   (1) O modal "Adicionar produto" tem um campo de Descrição (opcional) —
       o item entra na lista do orçamento já com essa descrição.
   (2) A descrição aparece na tela do orçamento, abaixo do nome do
       produto, e pode ser editada direto ali (mesmo padrão de
       quantidade/preço unitário) enquanto o orçamento não foi aprovado.
   (3) Depois de aprovado, a descrição vira só texto (não editável) —
       mesma trava que já existia pros outros campos do item.
   (4) O PDF gerado mostra a descrição de cada item, logo abaixo do nome
       do produto.
   (5) Item sem descrição continua funcionando normalmente (campo
       totalmente opcional).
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
    window.__patches = [];
    window._sb = () => ({
      from(tabela){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ window.__patches.push({ tabela, patch }); return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:0 };
    Store._state = {
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[], cnpj:'', enderecoRua:'', enderecoCidade:'', enderecoEstado:'' },
      insumos:[],
      fichas:[
        { ...baseFicha, id:'f-arisco', nome:'ARISCO - MT', categoria:'Materiais', precoAtual:80, estoqueQtd:10 },
        { ...baseFicha, id:'f-trilho', nome:'TRILHO - MT', categoria:'Materiais', precoAtual:15, estoqueQtd:10 }
      ],
      categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-rodrigo', nome:'Rodrigo', telefone:'', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Dulce', email:'d@d.com', papel:'company_admin', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });
  await page.waitForTimeout(150);

  const orcId = await page.evaluate(() => Store.addOrcamento({ clienteId:'cli-rodrigo', itens:[] }).id);
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcId);
  await page.waitForTimeout(150);

  /* ---------------- (1) Modal "Adicionar produto" tem o campo Descrição ---------------- */
  await page.evaluate((id) => { abrirAdicionarProdutoOrcamento(id); }, orcId);
  await page.waitForTimeout(80);
  check('O modal "Adicionar produto" tem o campo de Descrição (opcional)', await page.evaluate(() => !!document.getElementById('oit_descricao')));

  await page.evaluate(() => {
    document.getElementById('oit_busca').value = '';
    document.getElementById('oit_ficha').value = 'f-arisco';
    _oit_mudarItem();
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '80';
    document.getElementById('oit_descricao').value = 'Cor areia, acabamento fosco';
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcId);
  await page.waitForTimeout(100);

  // Segundo produto, SEM descrição — confirma que o campo é opcional.
  await page.evaluate(() => {
    document.getElementById('oit_ficha').value = 'f-trilho';
    _oit_mudarItem();
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '15';
  });
  check('O campo de descrição volta vazio pro próximo produto (modal continua aberto)', await page.evaluate(() => document.getElementById('oit_descricao').value === ''));
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcId);
  await page.waitForTimeout(100);
  // Mesmo botão "Concluir" do modal de verdade: fecha E rerenderiza a tela
  // por trás (sem isso, a tela do orçamento ficaria com o HTML antigo,
  // de antes dos itens serem adicionados).
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);

  check('O item do ARISCO foi salvo com a descrição digitada', await page.evaluate(() => {
    const orc = Store.get().orcamentos[0];
    const item = orc.itens.find(it => it.fichaId==='f-arisco');
    return item && item.descricao === 'Cor areia, acabamento fosco';
  }));
  check('O item do TRILHO (sem descrição) ficou com descricao null — opcional não quebra nada', await page.evaluate(() => {
    const orc = Store.get().orcamentos[0];
    const item = orc.itens.find(it => it.fichaId==='f-trilho');
    return item && item.descricao === null;
  }));

  /* ---------------- (2) A descrição aparece e é editável na tela do orçamento ---------------- */
  await page.waitForTimeout(80);
  check('A descrição do ARISCO aparece num textarea na tela do orçamento', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#viewRoot table.data-table tbody tr')];
    const linhaArisco = linhas.find(tr => tr.textContent.includes('ARISCO'));
    const ta = linhaArisco ? linhaArisco.querySelector('textarea') : null;
    return !!ta && ta.value === 'Cor areia, acabamento fosco';
  }));

  // Nota: Store.updateOrcamento REGENERA o id de todo item a cada chamada
  // (ver js/store.js) — igual já acontece com atualizarItemOrcamento (qtd/
  // preço) na tela de verdade, onde cada edição rerenderiza a linha com o
  // id novo já embutido no onclick seguinte. Por isso o teste busca o id
  // ATUAL do item antes de cada chamada, em vez de reaproveitar um id
  // capturado antes de uma edição anterior.
  const idAtualDoArisco = () => page.evaluate(() => Store.get().orcamentos[0].itens.find(it=>it.fichaId==='f-arisco').id);

  await page.evaluate(({orcId, itemId}) => {
    atualizarDescricaoItemOrcamento(orcId, itemId, 'Cor areia, acabamento fosco — ATUALIZADO');
  }, {orcId, itemId: await idAtualDoArisco()});
  await page.waitForTimeout(100);
  check('Editar a descrição direto na tabela atualiza o item de verdade', await page.evaluate(() => {
    const orc = Store.get().orcamentos[0];
    const item = orc.itens.find(it => it.fichaId==='f-arisco');
    return item.descricao === 'Cor areia, acabamento fosco — ATUALIZADO';
  }));
  check('Apagar a descrição (campo vazio) volta pra null, não fica string vazia', await page.evaluate(({orcId, itemId}) => {
    atualizarDescricaoItemOrcamento(orcId, itemId, '   ');
    const orc = Store.get().orcamentos[0];
    return orc.itens.find(it => it.fichaId==='f-arisco').descricao === null;
  }, {orcId, itemId: await idAtualDoArisco()}));
  // Deixa de novo com a descrição preenchida pro resto do teste (PDF).
  await page.evaluate(({orcId, itemId}) => {
    atualizarDescricaoItemOrcamento(orcId, itemId, 'Cor areia, acabamento fosco');
  }, {orcId, itemId: await idAtualDoArisco()});
  await page.waitForTimeout(80);

  /* ---------------- (3) Depois de aprovado, a descrição vira só texto (não editável) ---------------- */
  await page.evaluate((id) => { Store.aprovarOrcamento(id, { status:'pago' }); }, orcId);
  // App.navigate('orcamentos', id) não rerenderizaria aqui — o hash já é
  // esse mesmo (já estávamos nesta tela), e só muda location.hash dispara
  // o render(); App.rerender() força a atualização na mesma rota.
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(100);
  check('Depois de aprovado, a descrição aparece como texto simples (sem textarea editável)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#viewRoot table.data-table tbody tr')];
    const linhaArisco = linhas.find(tr => tr.textContent.includes('ARISCO'));
    return !!linhaArisco && !linhaArisco.querySelector('textarea') && linhaArisco.textContent.includes('Cor areia, acabamento fosco');
  }));

  /* ---------------- (4) PDF mostra a descrição de cada item ---------------- */
  await page.evaluate(() => {
    window.__ultimoPdfCapturado = null;
    const OriginalJsPDF = window.jspdf.jsPDF;
    window.jspdf.jsPDF = function(...args){
      const doc = new OriginalJsPDF(...args);
      const textos = [];
      const origText = doc.text.bind(doc);
      doc.text = function(txt, ...rest){ textos.push(Array.isArray(txt) ? txt.join(' ') : String(txt)); return origText(txt, ...rest); };
      doc.save = function(filename){ window.__ultimoPdfCapturado = { filename, textos }; };
      return doc;
    };
  });
  await page.evaluate((id) => gerarPDFOrcamento(id), orcId);
  await page.waitForTimeout(250);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  const todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('PDF foi gerado com os itens (ARISCO e TRILHO)', !!pdf && /ARISCO/.test(todoTexto) && /TRILHO/.test(todoTexto));
  check('PDF mostra a descrição do item ARISCO, abaixo do nome do produto', /Cor areia, acabamento fosco/.test(todoTexto));
  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Descrição por item do Orçamento) ===');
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
