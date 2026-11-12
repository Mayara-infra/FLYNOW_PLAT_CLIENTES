/* =====================================================================
   Pedido da Mayara, com print do form "Nova entrada" (abrirFormLancamento,
   em render-vendas.js — forma de pagamento Dinheiro/PIX/Cartão de débito/
   Cartão de crédito/Boleto/Transferência/Fiado a prazo/Outra): "Nas
   entradas, as vezes o cliente paga em duas ou mais formas de pagamento,
   adiciona um campos para caso isso ocorra."

   Confirmado com ela (duas perguntas — ver README 108):
     1) O VALOR é dividido entre as formas (não é só marcar várias formas
        sem valor).
     2) Vale nas três telas que criam uma venda/entrada: "Nova entrada",
        "Nova venda" e "Aprovar orçamento".

   Cobre (ver sql/053 e o bloco "PAGAMENTO DIVIDIDO" em js/utils.js):
   (1) "Nova entrada" (lc): checkbox aparece, marca e mostra a área de
       linhas forma+valor, soma errada bloqueia salvar, soma certa salva
       a entrada com forma_pagamento = resumo ("Dinheiro + PIX") e o
       array formasPagamento completo.
   (2) A coluna "Forma de pagamento" da lista de Entradas mostra o
       detalhamento (cada forma + valor) numa linha secundária.
   (3) "Nova venda" (vd): mesma divisão, inclusive repassada de carona
       pra Entrada financeira gerada automaticamente (venda paga).
   (4) "Aprovar orçamento" (oap): aqui não tem campo de Valor próprio —
       a soma das formas precisa bater com o TOTAL do orçamento; soma
       errada bloqueia a aprovação, soma certa aprova e persiste a
       divisão na venda gerada — visível também no modal "Ver venda".
   (5) Desmarcar o checkbox volta pro <select> único de sempre, sem
       nenhuma linha sobrando.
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

  /* ================= (1) "Nova entrada" — checkbox, soma errada bloqueia, soma certa salva ================= */
  await page.evaluate(() => { App.navigate('entradas'); abrirFormLancamento(); });
  await page.waitForTimeout(80);
  check('"Nova entrada" tem o checkbox "pagou em mais de uma forma"', await page.evaluate(() => !!document.getElementById('lc_pagDivididoChk')));
  check('A área de linhas começa escondida', await page.evaluate(() => document.getElementById('lc_pagDivididoArea').style.display === 'none'));

  await page.evaluate(() => {
    document.getElementById('lc_data').value = '2026-11-12';
    document.getElementById('lc_valor').value = '100';
    document.getElementById('lc_pagDivididoChk').checked = true;
    _pagDividido_toggle('lc');
  });
  await page.waitForTimeout(50);
  check('Marcar o checkbox mostra a área de linhas, já com 2 linhas em branco', await page.evaluate(() => {
    const area = document.getElementById('lc_pagDivididoArea');
    return area.style.display !== 'none' && area.querySelectorAll('select').length === 2;
  }));
  check('Marcar o checkbox esconde o campo de forma de pagamento única', await page.evaluate(() => {
    const campoUnico = document.getElementById('lc_formaPagamento').closest('.field');
    return campoUnico.style.display === 'none';
  }));

  // Soma errada (60+30=90 != 100) — não deve salvar.
  await page.evaluate(() => {
    _pagDividido_atualizar('lc', 0, 'forma', 'Dinheiro');
    _pagDividido_atualizar('lc', 0, 'valor', '60');
    _pagDividido_atualizar('lc', 1, 'forma', 'PIX');
    _pagDividido_atualizar('lc', 1, 'valor', '30');
  });
  await page.evaluate(() => { salvarLancamento(); });
  await page.waitForTimeout(100);
  check('Soma das formas (90) diferente do valor total (100) bloqueia o salvamento', await page.evaluate(() => Store.get().entradas.length === 0));
  check('O toast de erro de soma aparece', await page.evaluate(() => document.getElementById('toast').textContent.includes('precisa ser igual ao valor total')));

  // Corrige a 2ª linha pra 40 (soma = 100) — agora deve salvar.
  await page.evaluate(() => { _pagDividido_atualizar('lc', 1, 'valor', '40'); });
  await page.evaluate(() => { salvarLancamento(); });
  await page.waitForTimeout(150);
  check('Com a soma certa (60+40=100), a entrada é salva', await page.evaluate(() => Store.get().entradas.length === 1));
  check('A entrada salva com forma_pagamento = resumo das formas escolhidas', await page.evaluate(() => Store.get().entradas[0].formaPagamento === 'Dinheiro + PIX'));
  check('A entrada guarda o array completo [{forma,valor}]', await page.evaluate(() => {
    const fp = Store.get().entradas[0].formasPagamento;
    return Array.isArray(fp) && fp.length===2 && fp[0].forma==='Dinheiro' && fp[0].valor===60 && fp[1].forma==='PIX' && fp[1].valor===40;
  }));

  /* ================= (2) Lista de Entradas mostra o detalhamento ================= */
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(100);
  check('A coluna "Forma de pagamento" na lista mostra o resumo + o detalhamento de cada forma', await page.evaluate(() => {
    const linha = document.querySelector('.data-table tbody tr');
    const celula = linha.children[7];
    return celula.textContent.includes('Dinheiro + PIX') && celula.textContent.includes('Dinheiro') && celula.textContent.includes('PIX');
  }));

  /* ================= (5) Desmarcar o checkbox volta pro select único, sem linha sobrando ================= */
  await page.evaluate(() => { abrirFormLancamento(); });
  await page.waitForTimeout(60);
  await page.evaluate(() => {
    document.getElementById('lc_pagDivididoChk').checked = true;
    _pagDividido_toggle('lc');
    document.getElementById('lc_pagDivididoChk').checked = false;
    _pagDividido_toggle('lc');
  });
  check('Desmarcar o checkbox esconde a área de linhas e mostra de volta o select único', await page.evaluate(() => {
    const area = document.getElementById('lc_pagDivididoArea');
    const campoUnico = document.getElementById('lc_formaPagamento').closest('.field');
    return area.style.display === 'none' && campoUnico.style.display === '' && window._pagDividido['lc'].length === 0;
  }));
  await page.evaluate(() => { Modal.closeCustom(); });

  /* ================= (3) "Nova venda" — divisão repassada de carona pra Entrada gerada ================= */
  await page.evaluate(() => { App.navigate('orcamentos'); abrirFormNovaVenda(); });
  await page.waitForTimeout(80);
  check('"Nova venda" também tem o checkbox de pagamento dividido', await page.evaluate(() => !!document.getElementById('vd_pagDivididoChk')));
  await page.evaluate(() => {
    document.getElementById('vd_data').value = '2026-11-12';
    document.getElementById('vd_clienteId').value = 'cli-1';
    document.getElementById('vd_item').value = 'f-tenis';
    _vd_mudarItem();
    document.getElementById('vd_qtd').value = '1';
    document.getElementById('vd_precoUnit').value = '150';
    _vd_adicionarItem();
  });
  await page.waitForTimeout(60);
  check('O valor total foi preenchido automaticamente a partir do carrinho (150)', await page.evaluate(() => document.getElementById('vd_valor').value === '150.00'));
  await page.evaluate(() => {
    document.getElementById('vd_pagDivididoChk').checked = true;
    _pagDividido_toggle('vd');
    _pagDividido_atualizar('vd', 0, 'forma', 'Cartão de crédito');
    _pagDividido_atualizar('vd', 0, 'valor', '100');
    _pagDividido_atualizar('vd', 1, 'forma', 'Dinheiro');
    _pagDividido_atualizar('vd', 1, 'valor', '50');
  });
  await page.evaluate(() => { salvarVendaDireta(); });
  await page.waitForTimeout(150);
  const vendaDiretaId = await page.evaluate(() => Store.get().vendas[0] ? Store.get().vendas[0].id : null);
  check('"Nova venda" com pagamento dividido foi registrada', await page.evaluate(() => Store.get().vendas.length === 1));
  check('A venda guarda a divisão completa', await page.evaluate(() => {
    const v = Store.get().vendas[0];
    return v.formaPagamento === 'Cartão de crédito + Dinheiro' && Array.isArray(v.formasPagamento) && v.formasPagamento.length===2;
  }));
  check('A Entrada financeira gerada automaticamente (venda paga) herda a MESMA divisão', await page.evaluate((vid) => {
    const entradaGerada = Store.get().entradas.find(e=>e.vendaId===vid);
    return !!entradaGerada && entradaGerada.formaPagamento === 'Cartão de crédito + Dinheiro' && Array.isArray(entradaGerada.formasPagamento) && entradaGerada.formasPagamento.length===2;
  }, vendaDiretaId));

  /* ================= (4) "Aprovar orçamento" — soma precisa bater com o TOTAL do orçamento (não tem campo de Valor) ================= */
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
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '200';
  }, orcId);
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcId);
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);

  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(80);
  check('"Aprovar orçamento" também tem o checkbox de pagamento dividido', await page.evaluate(() => !!document.getElementById('oap_pagDivididoChk')));
  await page.evaluate(() => {
    document.getElementById('oap_pagDivididoChk').checked = true;
    _pagDividido_toggle('oap');
    // Soma errada (100+50=150) contra o total do orçamento (200) — deve bloquear.
    _pagDividido_atualizar('oap', 0, 'forma', 'Boleto');
    _pagDividido_atualizar('oap', 0, 'valor', '100');
    _pagDividido_atualizar('oap', 1, 'forma', 'PIX');
    _pagDividido_atualizar('oap', 1, 'valor', '50');
  });
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(100);
  check('Soma (150) diferente do total do orçamento (200) bloqueia a aprovação', await page.evaluate((id) => Store.getOrcamento(id).status !== 'aprovado', orcId));

  // Corrige pra 120+80=200 — agora aprova.
  await page.evaluate(() => { _pagDividido_atualizar('oap', 0, 'valor', '120'); _pagDividido_atualizar('oap', 1, 'valor', '80'); });
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(150);
  check('Com a soma certa (120+80=200), o orçamento é aprovado', await page.evaluate((id) => Store.getOrcamento(id).status === 'aprovado', orcId));
  const vendaAprovadaId = await page.evaluate((id) => Store.getOrcamento(id).vendaId, orcId);
  check('A venda gerada pela aprovação guarda a divisão', await page.evaluate((vid) => {
    const v = Store.getVenda(vid);
    return v.formaPagamento === 'Boleto + PIX' && Array.isArray(v.formasPagamento) && v.formasPagamento.length===2 && v.formasPagamento[0].valor===120 && v.formasPagamento[1].valor===80;
  }, vendaAprovadaId));

  // "Ver venda" mostra o detalhamento.
  await page.evaluate((vid) => { abrirDetalheVenda(vid); }, vendaAprovadaId);
  await page.waitForTimeout(80);
  check('O modal "Ver venda" mostra o detalhamento de cada forma de pagamento', await page.evaluate(() => {
    const box = document.getElementById('modalGeralBox');
    return box.textContent.includes('Boleto + PIX') && box.textContent.includes('Boleto') && box.textContent.includes('PIX');
  }));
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
