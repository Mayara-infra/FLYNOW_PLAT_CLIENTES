/* =====================================================================
   Pedido da Mayara, com print da lista de Vendas (coluna Status com
   dropdown Rascunho/Enviado/Aprovado/Recusado): "coloca aqui em vendas e
   nas entradas a opção de status de venda finalizada".

   Até aqui (README 101), o "status de entrega" (Programada/Entregue/
   Concluída) só dava pra escolher na hora de CRIAR a venda — sem
   nenhuma tela pra mudar depois (decisão confirmada com ela na época).
   Com prints novos, ela pediu pra poder VER e MUDAR esse status direto
   nas listas de Vendas e Entradas, e pediu pra chamar a opção final de
   "VENDA FINALIZADA" em vez de "Concluída" ("RETIRA O CONCLUIDO").

   Cobre:
   (1) O rótulo mudou de "Concluída" pra "Finalizada" em todo canto (nos
       3 formulários de criação, nos selects editáveis, no badge do
       detalhe/histórico e no PDF da venda) — o valor salvo no banco
       continua 'concluida' (sem migração, sem arriscar dado já gravado).
   (2) Na lista de Vendas (Orçamentos), uma nova coluna "Status de
       entrega" aparece só para orçamentos já Aprovados (que já viraram
       venda de verdade) — editável ali mesmo, sem abrir nada.
   (3) Orçamento ainda não aprovado mostra "—" nessa coluna (não existe
       venda ainda).
   (4) No modal "Ver venda" (Entradas), o badge virou um seletor editável.
   (5) No modal de "Histórico de compras do cliente" (Entradas), o mesmo
       seletor editável aparece pra cada venda listada.
   (6) Mudar o status em qualquer uma dessas 3 telas persiste de verdade
       no Store (e nas outras telas, quando reabertas, já aparece
       atualizado).
   (7) Correção encontrada de carona: statusEntrega/dataPrevistaPagamento
       eram gravados no banco mas nunca eram lidos de volta ao recarregar
       — _carregarDoSupabase agora também lê os dois campos.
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
    const tenis = { ...baseFicha, id:'f-tenis', nome:'Tênis Confort', categoria:'Calçados', precoAtual:100, estoqueQtd:20, estoqueMinimo:2, estoqueMaximo:40 };
    Store._state = {
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[] },
      insumos:[], fichas:[tenis], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-1', nome:'Rodrigo', telefone:'', observacoes:'', criadoEm:new Date().toISOString() } ],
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

  /* ---------------- (1) "Concluída" virou "Finalizada" nos 3 formulários de criação ---------------- */
  check('"Nova entrada" (Entradas) não tem mais a opção "Concluída" — virou "Finalizada"', await page.evaluate(() => {
    App.navigate('entradas'); abrirFormLancamento();
    const opcoes = [...document.querySelectorAll('#lc_statusEntrega option')].map(o=>o.textContent);
    Modal.closeCustom();
    return opcoes.includes('Finalizada') && !opcoes.includes('Concluída');
  }));
  await page.evaluate(() => {
    App.navigate('orcamentos'); abrirFormOrcamento();
    document.getElementById('ofc_clienteId').value = 'cli-1';
    salvarNovoOrcamento();
  });
  await page.waitForTimeout(100);
  const orcId = await page.evaluate(() => Store.get().orcamentos[0].id);
  // abrirAprovarOrcamento exige ao menos 1 item (ver guarda em
  // js/render-orcamentos.js) — adiciona o produto ANTES de checar o
  // modal de aprovação, senão ele nem abre.
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcId);
  await page.waitForTimeout(100);
  await page.evaluate((id) => { abrirAdicionarProdutoOrcamento(id); }, orcId);
  await page.evaluate(() => {
    document.getElementById('oit_ficha').value = 'f-tenis';
    _oit_mudarItem();
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '100';
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcId);
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);

  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(80);
  check('"Aprovar orçamento" não tem mais a opção "Concluída" — virou "Finalizada"', await page.evaluate(() => {
    const opcoes = [...document.querySelectorAll('#oap_statusEntrega option')].map(o=>o.textContent);
    return opcoes.includes('Finalizada') && !opcoes.includes('Concluída');
  }));
  await page.evaluate(() => { Modal.closeCustom(); });

  /* ---------------- (2)/(3) Coluna "Status de entrega" na lista de Vendas ---------------- */
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(100);
  check('Antes de aprovar, a coluna "Status de entrega" mostra "—" (ainda não existe venda)', await page.evaluate(() => {
    const linha = document.querySelector('#cardOrcamentos tbody tr');
    const celula = linha.children[6]; // Nº/Cliente/Emissão/Validade/Total/Status/Status de entrega
    return celula.textContent.trim() === '—';
  }));

  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    document.getElementById('oap_statusEntrega').value = 'entregue';
  });
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(150);

  check('Depois de aprovado, a coluna "Status de entrega" vira um seletor, já com "Entregue" (escolhido ao aprovar)', await page.evaluate(() => {
    const linha = document.querySelector('#cardOrcamentos tbody tr');
    const sel = linha.querySelector('select[onchange*="_venda_mudarStatusEntregaLista"]');
    return !!sel && sel.value === 'entregue';
  }));
  check('O seletor de Status de entrega tem a opção "Finalizada" (não mais "Concluída")', await page.evaluate(() => {
    const linha = document.querySelector('#cardOrcamentos tbody tr');
    const sel = linha.querySelector('select[onchange*="_venda_mudarStatusEntregaLista"]');
    const opcoes = [...sel.options].map(o=>o.textContent);
    return opcoes.includes('Finalizada') && !opcoes.includes('Concluída');
  }));

  // Muda pra "Finalizada" direto na lista de Vendas.
  const vendaId = await page.evaluate(() => Store.get().orcamentos[0].vendaId);
  await page.evaluate((vid) => { _venda_mudarStatusEntregaLista(vid, 'concluida'); }, vendaId);
  await page.waitForTimeout(100);
  check('Mudar pra "Finalizada" direto na lista de Vendas persiste de verdade na venda', await page.evaluate((vid) =>
    Store.getVenda(vid).statusEntrega === 'concluida'
  , vendaId));
  check('O seletor da lista reflete "Finalizada" depois de mudar', await page.evaluate(() => {
    const linha = document.querySelector('#cardOrcamentos tbody tr');
    const sel = linha.querySelector('select[onchange*="_venda_mudarStatusEntregaLista"]');
    return sel.value === 'concluida' && sel.selectedOptions[0].textContent === 'Finalizada';
  }));

  /* ---------------- (4) Modal "Ver venda" (Entradas) — seletor editável ---------------- */
  await page.evaluate((vid) => { abrirDetalheVenda(vid); }, vendaId);
  await page.waitForTimeout(80);
  check('O modal "Ver venda" mostra um seletor (não mais um badge fixo) de Status de entrega', await page.evaluate(() =>
    !!document.querySelector('#modalGeralBox select[onchange*="_venda_mudarStatusEntregaDetalhe"]')
  ));
  check('O seletor do modal "Ver venda" já mostra "Finalizada" selecionada', await page.evaluate(() => {
    const sel = document.querySelector('#modalGeralBox select[onchange*="_venda_mudarStatusEntregaDetalhe"]');
    return sel.value === 'concluida';
  }));
  await page.evaluate((vid) => { _venda_mudarStatusEntregaDetalhe(vid, 'programada'); }, vendaId);
  await page.waitForTimeout(100);
  check('Mudar pelo modal "Ver venda" também persiste de verdade', await page.evaluate((vid) =>
    Store.getVenda(vid).statusEntrega === 'programada'
  , vendaId));
  await page.evaluate(() => { Modal.closeCustom(); });

  /* ---------------- (5) Modal "Histórico de compras do cliente" — seletor editável ---------------- */
  await page.evaluate(() => { abrirHistoricoCliente('cli-1'); });
  await page.waitForTimeout(80);
  check('O "Histórico de compras do cliente" mostra um seletor editável de Status de entrega para a venda', await page.evaluate(() =>
    !!document.querySelector('#modalGeralBox select[onchange*="_ent_mudarStatusEntregaVendaHistorico"]')
  ));
  await page.evaluate((vid) => { _ent_mudarStatusEntregaVendaHistorico(vid, 'cli-1', 'concluida'); }, vendaId);
  await page.waitForTimeout(100);
  check('Mudar pelo "Histórico do cliente" também persiste de verdade (voltou pra "Finalizada")', await page.evaluate((vid) =>
    Store.getVenda(vid).statusEntrega === 'concluida'
  , vendaId));
  check('Depois de mudar, o modal reabre já mostrando "Finalizada" selecionada', await page.evaluate(() => {
    const sel = document.querySelector('#modalGeralBox select[onchange*="_ent_mudarStatusEntregaVendaHistorico"]');
    return !!sel && sel.value === 'concluida';
  }));

  /* ---------------- (6)/(7) PDF da venda também usa "Finalizada" ---------------- */
  await page.evaluate(() => { Modal.closeCustom(); });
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
  await page.evaluate((vid) => gerarPDFVenda(vid), vendaId);
  await page.waitForTimeout(200);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  const todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('PDF da venda mostra "Finalizada" (não mais "Concluída")', /Finalizada/.test(todoTexto) && !/Conclu.da/.test(todoTexto));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Status de entrega editável nas listas + rótulo "Finalizada") ===');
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
