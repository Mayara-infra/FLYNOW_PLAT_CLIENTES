/* =====================================================================
   Pedido da Mayara: "quero que todas essas mudanças que eu fiz, apareça
   no perfil do colaborador e não so do gerente."

   Investigando o caso concreto que ela deu — "não aparece a caixa de
   descrição do produto" — a causa real não era nenhuma permissão (RLS e
   front-end já liberam Entradas/Vendas/Orçamentos pra qualquer papel):
   era que a Descrição por item (README 106) só existia na tela de
   ORÇAMENTOS ("Adicionar produto"), nunca em "Nova entrada" nem "Nova
   venda" (as telas que o Colaborador mais usa no dia a dia) — e, ao
   aprovar um orçamento, a descrição digitada nem era levada pra venda
   gerada (bug real, achado nesta investigação).

   Cobre (ver sql/054):
   (1) "Nova entrada" (abrirFormLancamento) agora tem o campo "Descrição
       do produto" — só aparece quando um item é escolhido, some/limpa
       se o item for removido.
   (2) A descrição é salva junto com o item da venda.
   (3) "Nova venda" (carrinho de vários itens) também tem o campo por
       item, mostrado no carrinho, e salvo corretamente.
   (4) Aprovar um orçamento LEVA a descrição do item do orçamento pra
       dentro da venda gerada (bug corrigido).
   (5) O modal "Ver venda" mostra/edita a descrição de cada item
       (mesmo padrão de edição do README 109).
   (6) "+ Adicionar item" (numa venda já existente) também aceita uma
       descrição.
   (7) O PDF da venda mostra a descrição, abaixo do nome do produto.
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:10 };
    const tenis = { ...baseFicha, id:'f-tenis', nome:'Tênis Confort', categoria:'Calçados', precoAtual:150, estoqueQtd:20 };
    const bolsa = { ...baseFicha, id:'f-bolsa', nome:'Bolsa Trama', categoria:'Acessórios', precoAtual:80, estoqueQtd:10 };
    Store._state = {
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[] },
      insumos:[], fichas:[tenis, bolsa], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-1', nome:'Rodrigo', telefone:'', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Dulce', email:'d@d.com', papel:'company_user', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });
  await page.waitForTimeout(150);

  /* ================= (1)/(2) "Nova entrada" ================= */
  await page.evaluate(() => { App.navigate('entradas'); abrirFormLancamento(); });
  await page.waitForTimeout(80);
  check('O campo "Descrição do produto" começa escondido (nenhum item escolhido ainda)', await page.evaluate(() => document.getElementById('lc_itemDescricaoWrap').style.display === 'none'));
  await page.evaluate(() => {
    document.getElementById('lc_data').value = '2026-11-13';
    document.getElementById('lc_item').value = 'f-tenis';
    _lanc_mudarItem();
  });
  await page.waitForTimeout(60);
  check('Escolher o produto mostra o campo "Descrição do produto"', await page.evaluate(() => document.getElementById('lc_itemDescricaoWrap').style.display !== 'none'));
  await page.evaluate(() => {
    document.getElementById('lc_quantidade').value = '1';
    document.getElementById('lc_itemDescricao').value = 'Cor areia, sola alta';
  });
  await page.evaluate(() => { salvarLancamento(); });
  await page.waitForTimeout(150);
  check('O item da venda (via Nova entrada) foi salvo com a descrição digitada', await page.evaluate(() => {
    const venda = Store.get().vendas[0];
    return venda && venda.itens[0].descricao === 'Cor areia, sola alta';
  }));

  /* ================= (3) "Nova venda" (carrinho) ================= */
  await page.evaluate(() => { App.navigate('orcamentos'); abrirFormNovaVenda(); });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    document.getElementById('vd_data').value = '2026-11-13';
    document.getElementById('vd_item').value = 'f-bolsa';
    _vd_mudarItem();
    document.getElementById('vd_qtd').value = '1';
    document.getElementById('vd_precoUnit').value = '80';
    document.getElementById('vd_itemDescricao').value = 'Alça de couro extra';
  });
  await page.evaluate(() => { _vd_adicionarItem(); });
  await page.waitForTimeout(60);
  check('O carrinho mostra a descrição do item adicionado', await page.evaluate(() => document.getElementById('vd_carrinho').textContent.includes('Alça de couro extra')));
  check('O campo de descrição volta vazio pro próximo item', await page.evaluate(() => document.getElementById('vd_itemDescricao').value === ''));
  await page.evaluate(() => { salvarVendaDireta(); });
  await page.waitForTimeout(150);
  const vendaDiretaId = await page.evaluate(() => Store.get().vendas.find(v=>v.itens.some(it=>it.fichaId==='f-bolsa')).id);
  check('"Nova venda" salvou o item com a descrição certa', await page.evaluate((vid) => {
    const item = Store.getVenda(vid).itens.find(it=>it.fichaId==='f-bolsa');
    return item && item.descricao === 'Alça de couro extra';
  }, vendaDiretaId));

  /* ================= (4) Aprovar orçamento LEVA a descrição pra venda ================= */
  await page.evaluate(() => {
    App.navigate('orcamentos'); abrirFormOrcamento();
    document.getElementById('ofc_clienteId').value = 'cli-1';
    salvarNovoOrcamento();
  });
  await page.waitForTimeout(100);
  const orcId = await page.evaluate(() => Store.get().orcamentos[0].id);
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcId);
  await page.waitForTimeout(80);
  await page.evaluate((id) => {
    abrirAdicionarProdutoOrcamento(id);
    document.getElementById('oit_ficha').value = 'f-tenis';
    _oit_mudarItem();
    document.getElementById('oit_qtd').value = '2';
    document.getElementById('oit_precoUnit').value = '150';
    document.getElementById('oit_descricao').value = 'Numeração 38, caixa original';
  }, orcId);
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcId);
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);
  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(60);
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(150);
  const vendaAprovadaId = await page.evaluate((id) => Store.getOrcamento(id).vendaId, orcId);
  check('A descrição digitada no item do ORÇAMENTO foi levada pra VENDA gerada na aprovação (bug corrigido)', await page.evaluate((vid) => {
    const venda = Store.getVenda(vid);
    return venda && venda.itens[0].descricao === 'Numeração 38, caixa original';
  }, vendaAprovadaId));

  /* ================= (5) "Ver venda" mostra/edita a descrição do item ================= */
  await page.evaluate((vid) => { abrirDetalheVenda(vid); }, vendaAprovadaId);
  await page.waitForTimeout(80);
  check('O modal "Ver venda" mostra a descrição herdada do orçamento, num textarea editável', await page.evaluate(() => {
    const ta = document.querySelector('#modalGeralBox textarea[onchange*="atualizarDescricaoItemVenda"]');
    return !!ta && ta.value === 'Numeração 38, caixa original';
  }));
  const itemVendaAprovadaId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaAprovadaId);
  await page.evaluate((args) => { atualizarDescricaoItemVenda(args.vid, args.iid, 'Editado: numeração 39'); }, { vid: vendaAprovadaId, iid: itemVendaAprovadaId });
  await page.waitForTimeout(100);
  check('Editar a descrição no "Ver venda" persiste de verdade', await page.evaluate((vid) => Store.getVenda(vid).itens[0].descricao === 'Editado: numeração 39', vendaAprovadaId));

  /* ================= (6) "+ Adicionar item" aceita descrição ================= */
  await page.evaluate((vid) => { abrirAdicionarItemVenda(vid); }, vendaAprovadaId);
  await page.waitForTimeout(60);
  await page.evaluate(() => {
    document.getElementById('vei_item').value = 'f-bolsa';
    _vei_mudarItem();
    document.getElementById('vei_qtd').value = '1';
    document.getElementById('vei_precoUnit').value = '80';
    document.getElementById('vei_descricao').value = 'Combina com o tênis';
  });
  await page.evaluate((vid) => { confirmarAdicionarItemVenda(vid); }, vendaAprovadaId);
  await page.waitForTimeout(100);
  check('O item adicionado via "+ Adicionar item" guardou a descrição', await page.evaluate((vid) => {
    const item = Store.getVenda(vid).itens.find(it=>it.fichaId==='f-bolsa');
    return item && item.descricao === 'Combina com o tênis';
  }, vendaAprovadaId));

  /* ================= (7) PDF mostra a descrição ================= */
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
  await page.evaluate((vid) => gerarPDFVenda(vid), vendaAprovadaId);
  await page.waitForTimeout(200);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  const todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('O PDF da venda mostra a descrição do item', todoTexto.includes('Editado: numeração 39') && todoTexto.includes('Combina com o tênis'));

  await page.evaluate(() => { Modal.closeCustom(); });
  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  const falhas = checks.filter(c => !c.ok);
  console.log(`\n${checks.length - falhas.length}/${checks.length} OK\n`);
  checks.forEach(c => console.log(`${c.ok ? '✅' : '❌'} ${c.name}`));
  if(pageErrors.length){
    console.log('\nErros de JS capturados:');
    pageErrors.forEach(e => console.log('  ' + e));
  }
  await browser.close();
  process.exitCode = falhas.length > 0 ? 1 : 0;
})();
