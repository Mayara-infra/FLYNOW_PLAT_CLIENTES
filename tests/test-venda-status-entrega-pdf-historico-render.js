/* =====================================================================
   Pedido da Mayara, com 2 prints (lista de Vendas com orçamento "ENVIADO"
   e lista de Entradas com uma venda fiado): "Quero que os status
   adicione: Venda concluída, orçamento enviado, venda entregue, venda
   programada. E que nas entradas eu consiga ver e imprimir em PDF a
   venda também igual do orçamento. E quero que em entradas eu consiga
   puxar tudo que o cliente me comprou."

   Esclarecido com a Mayara antes de construir: "status de entrega"
   (Programada/Entregue/Concluída) é um campo NOVO e SEPARADO do status
   de pagamento (Pago/Fiado) que já existia, escolhido uma única vez na
   criação da venda, sem tela de edição depois. "Orçamento enviado" já
   existia (status 'enviado' do Orçamento) — nada novo precisou ser feito
   para ele.

   Cobre:
   (1) Dropdown "Status de entrega" nos 3 fluxos de criação de venda
       (Nova entrada = 1 item só, Nova venda = carrinho, Aprovar
       orçamento) — default "Programada", valor escolhido é gravado na
       venda.
   (2) gerarPDFVenda gera o PDF sem erro, com o título "VENDA" e os dados
       certos (cliente, status de pagamento/entrega, itens, total).
   (3) abrirDetalheVenda (tela de Entradas → 👁️ "Ver venda") mostra os
       dados certos e tem o botão de gerar PDF.
   (4) abrirHistoricoCliente ("puxar tudo que o cliente me comprou")
       mostra a lista combinada de vendas (qualquer status) + entradas
       avulsas desse cliente, SEM duplicar a entrada gerada
       automaticamente por uma venda paga, com o total certo.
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
    const bolo = { ...baseFicha, id:'f-bolo', nome:'Bolo de Cenoura', categoria:'Doces', precoAtual:40, estoqueQtd:20, estoqueMinimo:2, estoqueMaximo:40 };
    Store._state = {
      meta:{ empresa:'Doceria Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[], whatsappCatalogo:'', logoSistemaUrl:null, cnpj:'', enderecoCep:'', enderecoRua:'', enderecoNumero:'', enderecoComplemento:'', enderecoBairro:'', enderecoCidade:'', enderecoEstado:'' },
      insumos:[], fichas:[bolo], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[ { id:'cat-vendas', nome:'Vendas', tipo:'entrada' } ], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[
        { id:'cli-1', nome:'Cliente Programada', telefone:'', observacoes:'', criadoEm:new Date().toISOString() },
        { id:'cli-2', nome:'Cliente Entregue', telefone:'', observacoes:'', criadoEm:new Date().toISOString() },
        { id:'cli-3', nome:'Cliente Historico', telefone:'', observacoes:'', criadoEm:new Date().toISOString() }
      ],
      vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-doceria';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Doceria', email:'d@d.com', papel:'company_admin', companyId:'comp-doceria', empresaNome:'Doceria Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('entradas');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1a) "Nova entrada" — dropdown "Status de entrega" ---------------- */
  await page.evaluate(() => { abrirFormLancamento(); });
  await page.waitForTimeout(80);
  check('"Status de entrega" (Nova entrada) fica escondido sem item escolhido', await page.evaluate(() => document.getElementById('lc_statusEntregaWrap').style.display==='none'));
  await page.evaluate(() => {
    document.getElementById('lc_item').value = 'f-bolo';
    _lanc_mudarItem();
  });
  await page.waitForTimeout(60);
  check('"Status de entrega" (Nova entrada) aparece ao escolher um item, com default "Programada"', await page.evaluate(() => {
    const wrap = document.getElementById('lc_statusEntregaWrap');
    const sel = document.getElementById('lc_statusEntrega');
    return wrap.style.display!=='none' && sel.value==='programada';
  }));
  await page.evaluate(() => {
    document.getElementById('lc_clienteId').value = 'cli-1';
    document.getElementById('lc_quantidade').value = '1';
    // Deixa "Programada" (default) sem mudar, pra cobrir o caso default.
    salvarLancamento();
  });
  await page.waitForTimeout(200);
  check('Venda (via Nova entrada) foi criada com statusEntrega="programada" (default)', await page.evaluate(() => {
    const v = Store.get().vendas.find(v=>v.clienteId==='cli-1');
    return !!v && v.statusEntrega==='programada';
  }));
  await page.evaluate(() => Modal.closeCustom());

  /* ---------------- (1b) "Nova venda" (carrinho) — escolhendo "Entregue" ---------------- */
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    abrirFormNovaVenda();
    document.getElementById('vd_clienteId').value = 'cli-2';
    document.getElementById('vd_item').value = 'f-bolo';
    _vd_mudarItem();
    document.getElementById('vd_qtd').value = '2';
    _vd_adicionarItem();
    document.getElementById('vd_statusEntrega').value = 'entregue';
    salvarVendaDireta();
  });
  await page.waitForTimeout(200);
  check('Venda (via Nova venda) foi criada com statusEntrega="entregue" (escolhido no form)', await page.evaluate(() => {
    const v = Store.get().vendas.find(v=>v.clienteId==='cli-2');
    return !!v && v.statusEntrega==='entregue' && v.status==='pago';
  }));

  /* ---------------- (1c) Aprovar orçamento — dropdown "Status de entrega" ---------------- */
  await page.evaluate(() => {
    Store.addOrcamento({
      clienteId: 'cli-3', itens: [{ tipo:'produto', fichaId:'f-bolo', quantidade:1, precoUnitario:40 }]
    });
  });
  await page.waitForTimeout(80);
  const orcId = await page.evaluate(() => Store.get().orcamentos[0].id);
  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(80);
  check('Dropdown "Status de entrega" existe no modal de aprovar orçamento, default "Programada"', await page.evaluate(() => {
    const sel = document.getElementById('oap_statusEntrega');
    return !!sel && sel.value==='programada';
  }));
  await page.evaluate(() => { document.getElementById('oap_statusEntrega').value = 'concluida'; });
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(200);
  check('Venda gerada ao aprovar orçamento tem statusEntrega="concluida" (escolhido no form)', await page.evaluate(() => {
    const v = Store.get().vendas.find(v=>v.clienteId==='cli-3');
    return !!v && v.statusEntrega==='concluida';
  }));

  /* ---------------- (2) gerarPDFVenda ---------------- */
  const vendaCli2Id = await page.evaluate(() => Store.get().vendas.find(v=>v.clienteId==='cli-2').id);
  async function gerarEcapturarPdfVenda(vendaId){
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
    await page.evaluate((id) => gerarPDFVenda(id), vendaId);
    await page.waitForTimeout(250);
    return page.evaluate(() => window.__ultimoPdfCapturado);
  }
  const pdfVenda = await gerarEcapturarPdfVenda(vendaCli2Id);
  check('gerarPDFVenda gerou um PDF (doc.save foi chamado)', !!pdfVenda);
  check('PDF da venda tem o título "VENDA"', !!pdfVenda && pdfVenda.textos.includes('VENDA'));
  check('PDF da venda mostra o nome do cliente', !!pdfVenda && pdfVenda.textos.some(t=>t.includes('Cliente Entregue')));
  check('PDF da venda mostra o status de entrega "Entregue"', !!pdfVenda && pdfVenda.textos.some(t=>t.includes('Entregue')));
  check('PDF da venda mostra "Pago" como status de pagamento', !!pdfVenda && pdfVenda.textos.some(t=>t.includes('Pago')));
  check('PDF da venda mostra o nome do produto vendido', !!pdfVenda && pdfVenda.textos.some(t=>t.includes('Bolo de Cenoura')));

  /* ---------------- (3) abrirDetalheVenda na tela de Entradas ---------------- */
  await page.evaluate(() => { App.navigate('entradas'); });
  await page.waitForTimeout(150);
  check('Botão "Ver venda" (👁️) aparece na tabela de Entradas para uma entrada vinculada a venda', await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.data-table .btn-icon')];
    return btns.some(b=>b.title==='Ver venda');
  }));
  await page.evaluate((id) => { abrirDetalheVenda(id); }, vendaCli2Id);
  await page.waitForTimeout(80);
  const htmlDetalhe = await page.evaluate(() => document.getElementById('modalGeralBox').innerHTML);
  check('Modal de detalhe da venda mostra o cliente certo', htmlDetalhe.includes('Cliente Entregue'));
  check('Modal de detalhe da venda mostra o badge de status de entrega "Entregue"', htmlDetalhe.includes('Entregue'));
  check('Modal de detalhe da venda tem o botão "Gerar PDF"', htmlDetalhe.includes('Gerar PDF'));
  await page.evaluate(() => Modal.closeCustom());

  /* ---------------- (4) abrirHistoricoCliente ---------------- */
  // Entrada avulsa (sem venda/contrato) do mesmo cliente — deve aparecer no histórico.
  await page.evaluate(() => {
    const e = Store.addEntrada({ data:'2026-10-01', valor: 15, clienteId:'cli-2', clienteNome:'Cliente Entregue', descricao:'Gorjeta' });
  });
  await page.waitForTimeout(100);
  await page.evaluate((id) => { abrirHistoricoCliente(id); }, 'cli-2');
  await page.waitForTimeout(80);
  const htmlHistorico = await page.evaluate(() => document.getElementById('modalGeralBox').innerHTML);
  check('Modal de histórico mostra o nome do cliente no título', htmlHistorico.includes('Cliente Entregue'));
  check('Modal de histórico mostra a venda (resumo do item)', htmlHistorico.includes('Bolo de Cenoura'));
  check('Modal de histórico mostra a entrada avulsa (Gorjeta)', htmlHistorico.includes('Gorjeta'));
  check('Modal de histórico NÃO duplica a entrada gerada automaticamente pela venda paga', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#modalGeralBox tbody tr')];
    // Deve ter exatamente 2 linhas: a venda + a entrada avulsa (Gorjeta) — nunca 3.
    return linhas.length === 2;
  }));
  check('Total do histórico soma venda (2x40=80) + entrada avulsa (15) = R$ 95,00', htmlHistorico.includes('95,00') || htmlHistorico.includes('95,00'.replace('.',',')));
  await page.evaluate(() => Modal.closeCustom());

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Status de entrega + PDF de Venda + Histórico de compras do cliente) ===');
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
