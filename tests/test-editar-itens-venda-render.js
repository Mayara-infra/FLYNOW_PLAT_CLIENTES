/* =====================================================================
   Pedido da Mayara: "depois que eu vendi eu quero editar ou adicionar
   mais um item mesmo depois que finalizado."

   Confirmado com ela (duas perguntas):
     1) Editar quantidade/preço, ou adicionar/remover um item de uma
        venda já registrada, AJUSTA O ESTOQUE automaticamente (devolve
        ou desconta a diferença).
     2) Se a venda já tem uma Entrada financeira vinculada (já paga), o
        VALOR dessa Entrada é atualizado automaticamente junto.

   Cobre (ver Store.updateVenda, js/render-vendas.js):
   (1) O modal "Ver venda" agora tem os campos de quantidade/preço
       editáveis e um botão "Remover" por item — mesmo numa venda já
       marcada como "Finalizada" (statusEntrega='concluida').
   (2) Editar a quantidade de um item ajusta o estoque do produto na
       diferença certa (pra mais e pra menos).
   (3) Editar o preço de um item recalcula o valor total da venda.
   (4) A Entrada financeira já gerada (venda paga) tem seu valor
       sincronizado automaticamente com o novo total.
   (5) "+ Adicionar item" soma um novo item (produto com tamanho) à
       venda, descontando o estoque certo e atualizando o total/Entrada.
   (6) Remover um item devolve o estoque dele e atualiza o total/Entrada.
   (7) Não é possível remover o último item (a venda precisa ficar com
       ao menos 1) — tem que excluir a venda inteira pra isso.
   (8) Tudo isso funciona numa venda fiado (sem Entrada ainda) sem
       quebrar — só não tem nenhuma Entrada pra sincronizar.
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
    Auth.state = { session:{}, userId:'user-1', nome:'Dulce', email:'d@d.com', papel:'company_admin', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });
  await page.waitForTimeout(150);

  /* ================= Monta uma venda PAGA (gera Entrada) e marca como Finalizada ================= */
  const vendaId = await page.evaluate(() => {
    const venda = Store.addVenda({
      data: '2026-11-12', clienteId: 'cli-1', clienteNome: 'Rodrigo', status: 'pago', formaPagamento: 'Dinheiro',
      itens: [{ tipo:'produto', fichaId:'f-tenis', quantidade: 2, precoUnitario: 150 }]
    });
    Store.mudarStatusEntregaVenda(venda.id, 'concluida');
    return venda.id;
  });
  await page.waitForTimeout(80);
  check('A venda nasceu com estoque descontado (20-2=18) e uma Entrada de R$300 gerada', await page.evaluate(() => {
    const ficha = Store.get().fichas.find(f=>f.id==='f-tenis');
    const entrada = Store.get().entradas.find(e=>e.vendaId);
    return ficha.estoqueQtd===18 && entrada && entrada.valor===300;
  }));

  await page.evaluate((vid) => { App.navigate('entradas'); abrirDetalheVenda(vid); }, vendaId);
  await page.waitForTimeout(80);
  check('O modal "Ver venda" (numa venda já Finalizada) mostra campos editáveis de quantidade/preço', await page.evaluate(() => {
    const box = document.getElementById('modalGeralBox');
    return !!box.querySelector('input[onchange*="atualizarItemVenda"][onchange*="quantidade"]') && !!box.querySelector('input[onchange*="atualizarItemVenda"][onchange*="precoUnitario"]');
  }));
  check('Tem um botão "Remover" por item e um botão "+ Adicionar item"', await page.evaluate(() => {
    const box = document.getElementById('modalGeralBox');
    return !!box.querySelector('button[onclick*="removerItemVenda"]') && !!box.querySelector('button[onclick*="abrirAdicionarItemVenda"]');
  }));

  /* ================= (2)/(3)/(4) Editar a quantidade ajusta estoque, total e a Entrada ================= */
  const itemTenisId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaId);
  await page.evaluate((args) => { atualizarItemVenda(args.vid, args.iid, 'quantidade', '3'); }, { vid: vendaId, iid: itemTenisId });
  await page.waitForTimeout(100);
  check('Aumentar a quantidade de 2 pra 3 desconta mais 1 do estoque (18→17)', await page.evaluate(() => Store.get().fichas.find(f=>f.id==='f-tenis').estoqueQtd === 17));
  check('O total da venda foi recalculado (3 × 150 = 450)', await page.evaluate((vid) => Store.getVenda(vid).valorTotal === 450, vendaId));
  check('A Entrada financeira já gerada foi sincronizada pro novo valor (450)', await page.evaluate((vid) => {
    const entrada = Store.get().entradas.find(e=>e.vendaId===vid);
    return entrada && entrada.valor === 450;
  }, vendaId));

  // Edita o preço unitário também.
  const itemAtualId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaId);
  await page.evaluate((args) => { atualizarItemVenda(args.vid, args.iid, 'precoUnitario', '140'); }, { vid: vendaId, iid: itemAtualId });
  await page.waitForTimeout(100);
  check('Editar o preço unitário (150→140) recalcula o total (3×140=420) e a Entrada', await page.evaluate((vid) => {
    const venda = Store.getVenda(vid);
    const entrada = Store.get().entradas.find(e=>e.vendaId===vid);
    return venda.valorTotal === 420 && entrada.valor === 420;
  }, vendaId));

  /* ================= (5) "+ Adicionar item" ================= */
  const itemAntesAddId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaId);
  await page.evaluate((vid) => { abrirAdicionarItemVenda(vid); }, vendaId);
  await page.waitForTimeout(60);
  await page.evaluate(() => {
    document.getElementById('vei_item').value = 'f-bolsa';
    _vei_mudarItem();
    document.getElementById('vei_qtd').value = '1';
    document.getElementById('vei_precoUnit').value = '80';
  });
  await page.evaluate((vid) => { confirmarAdicionarItemVenda(vid); }, vendaId);
  await page.waitForTimeout(100);
  check('A Bolsa foi adicionada como um 2º item da venda', await page.evaluate((vid) => Store.getVenda(vid).itens.length === 2, vendaId));
  check('O estoque da Bolsa foi descontado (10→9)', await page.evaluate(() => Store.get().fichas.find(f=>f.id==='f-bolsa').estoqueQtd === 9));
  check('O total da venda somou a Bolsa (420+80=500) e a Entrada acompanhou', await page.evaluate((vid) => {
    const venda = Store.getVenda(vid);
    const entrada = Store.get().entradas.find(e=>e.vendaId===vid);
    return venda.valorTotal === 500 && entrada.valor === 500;
  }, vendaId));

  /* ================= (6)/(7) Remover item devolve estoque; não deixa remover o último ================= */
  const itemBolsaId = await page.evaluate((vid) => Store.getVenda(vid).itens.find(it=>it.fichaId==='f-bolsa').id, vendaId);
  await page.evaluate((args) => { removerItemVenda(args.vid, args.iid); }, { vid: vendaId, iid: itemBolsaId });
  await page.waitForTimeout(100);
  check('Remover a Bolsa devolve o estoque dela (9→10) e o total volta pra 420', await page.evaluate((vid) => {
    const ficha = Store.get().fichas.find(f=>f.id==='f-bolsa');
    const venda = Store.getVenda(vid);
    return ficha.estoqueQtd===10 && venda.valorTotal===420 && venda.itens.length===1;
  }, vendaId));

  const ultimoItemId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaId);
  await page.evaluate((args) => { removerItemVenda(args.vid, args.iid); }, { vid: vendaId, iid: ultimoItemId });
  await page.waitForTimeout(80);
  check('Não deixa remover o último item restante (a venda continua com 1 item)', await page.evaluate((vid) => Store.getVenda(vid).itens.length === 1, vendaId));

  /* ================= (8) Funciona numa venda FIADO (sem Entrada ainda) sem quebrar ================= */
  const vendaFiadoId = await page.evaluate(() => Store.addVenda({
    data: '2026-11-12', clienteId: 'cli-1', clienteNome: 'Rodrigo', status: 'fiado',
    itens: [{ tipo:'produto', fichaId:'f-bolsa', quantidade: 1, precoUnitario: 80 }]
  }).id);
  await page.waitForTimeout(60);
  const itemFiadoId = await page.evaluate((vid) => Store.getVenda(vid).itens[0].id, vendaFiadoId);
  await page.evaluate((args) => { atualizarItemVenda(args.vid, args.iid, 'quantidade', '2'); }, { vid: vendaFiadoId, iid: itemFiadoId });
  await page.waitForTimeout(80);
  check('Numa venda fiado (sem Entrada ainda), editar o item funciona sem erro e atualiza o total', await page.evaluate((vid) => Store.getVenda(vid).valorTotal === 160, vendaFiadoId));
  check('E continua sem gerar nenhuma Entrada (só quando for recebida)', await page.evaluate((vid) => !Store.get().entradas.some(e=>e.vendaId===vid), vendaFiadoId));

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
