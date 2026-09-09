/* =====================================================================
   Ajuste "Montar combos" (Produtos)
   ---------------------------------------------------------------------
   Pedido pontual da cliente Surreal Doces, que monta pacotes de coffee
   break: um botão "Montar combos" em Produtos abre uma tela onde dá para
   selecionar produtos já cadastrados, informar a quantidade de cada um,
   um campo "para quantas pessoas" (só informativo), ver o custo e o
   lucro do combo calculados ao vivo a partir do preço/custo ATUAL de
   cada produto, e emitir um PDF de proposta comercial (só dados de
   venda — nome, quantidade, preço, pessoas, data — nunca custo/lucro)
   para enviar ao cliente. Combos ficam salvos como cadastro reutilizável.

   Cobre:
   (1) Botão "🎁 Montar combos" existe em Produtos e navega para #/combos.
   (2) Criar um combo (nome + pessoas) e adicionar produtos com
       quantidade — custo/preço/lucro calculados ao vivo, corretos.
   (3) Editar a quantidade de um item recalcula os totais.
   (4) Preço de venda do combo pode ser sobrescrito manualmente (em vez
       da soma sugerida dos itens).
   (5) Remover um item do combo recalcula os totais.
   (6) Um produto que está em uso num combo não pode ser excluído em
       Produtos (mesma proteção de "já foi vendido").
   (7) O PDF de proposta mostra nome/quantidade/preço/pessoas, mas NUNCA
       custo ou lucro (dado interno).
   (8) Excluir o combo funciona e volta para a lista.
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
      meta:{ empresa:'Surreal Doces', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[
        { id:'ins-farinha', nome:'Farinha', unidadeCompra:'kg', qtdComprada:1, valorPago:5, criadoEm:new Date().toISOString() }
      ],
      fichas:[
        { id:'ficha-quiche', nome:'Mini quiche', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[{insumoId:'ins-farinha', qtdUtilizada:0.1, unidadeUso:'kg'}], tipoProduto:'fabricado', precoCompra:null, precoAtual:8, margemDesejadaPct:30, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:null, estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        { id:'ficha-suco', nome:'Suco natural', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:2, precoAtual:5, margemDesejadaPct:30, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:null, estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], lojas:[], movimentosEstoque:[],
      combos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Mayara (Gerente)', email:'mayara@surrealdoces.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-surreal';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Mayara', email:'mayara@surrealdoces.com', papel:'company_admin', companyId:'comp-surreal', empresaNome:'Surreal Doces' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Botão em Produtos navega para combos ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  check('Botão "🎁 Montar combos" existe na tela de Produtos', await page.evaluate(() => !!document.querySelector('button[onclick="App.navigate(\'combos\')"]')));
  await page.click('button[onclick="App.navigate(\'combos\')"]');
  await page.waitForTimeout(150);
  check('Clicar no botão navega para #/combos', await page.evaluate(() => location.hash === '#/combos'));

  /* ============ (2) Criar combo + adicionar produtos ============ */
  const comboId = await page.evaluate(() => Store.addCombo({ nome:'Coffee break pequeno', pessoas: 10 }).id);
  await page.evaluate((id) => {
    Store.addItemCombo(id, { fichaId:'ficha-quiche', quantidade: 10 });
    Store.addItemCombo(id, { fichaId:'ficha-suco', quantidade: 10 });
  }, comboId);
  await page.evaluate((id) => { location.hash = `#/combos/${id}`; }, comboId);
  await page.waitForTimeout(150);

  const totais1 = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    const combo = state.combos[0];
    return Calc.calcularTotaisCombo(combo, state.fichas, insumosPorId);
  });
  // quiche: custo unit = 0,1kg × R$5/kg = 0,5; ×10 = 5. suco (revenda): custo unit = precoCompra 2; ×10 = 20. custo total = 25.
  check('Custo total do combo correto (quiche 5 + suco 20 = 25)', Math.abs(totais1.custoTotal - 25) < 0.001);
  // preço sugerido: quiche 8×10=80, suco 5×10=50 => 130
  check('Preço de venda sugerido (soma dos itens) correto (80+50=130)', Math.abs(totais1.precoVendaSugerido - 130) < 0.001);
  check('Preço de venda efetivo = sugerido quando não há valor manual (130)', Math.abs(totais1.precoVendaEfetivo - 130) < 0.001);
  check('Lucro = 130 - 25 = 105', Math.abs(totais1.lucro - 105) < 0.001);

  const texto1 = await page.evaluate(() => document.getElementById('viewRoot').innerText);
  check('Tela de detalhe mostra o nome do combo', texto1.includes('Coffee break pequeno'));
  check('Tela de detalhe mostra os dois produtos', texto1.includes('Mini quiche') && texto1.includes('Suco natural'));
  check('Tela de detalhe mostra o custo total (25,00)', texto1.includes('25,00'));
  check('Tela de detalhe mostra o lucro (105,00)', texto1.includes('105,00'));

  /* ============ (3) Editar quantidade recalcula ============ */
  const itemQuicheId = await page.evaluate(() => Store.get().combos[0].itens.find(it=>it.fichaId==='ficha-quiche').id);
  await page.fill(`input[onchange*="'${itemQuicheId}'"]`, '5');
  await page.locator(`input[onchange*="'${itemQuicheId}'"]`).dispatchEvent('change');
  await page.waitForTimeout(150);
  const totais2 = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    return Calc.calcularTotaisCombo(state.combos[0], state.fichas, insumosPorId);
  });
  // quiche agora qty=5: custo 0,5×5=2,5, preço 8×5=40. suco continua custo 20, preço 50.
  check('Reduzir quantidade da quiche para 5 recalcula o custo total (2,5+20=22,5)', Math.abs(totais2.custoTotal - 22.5) < 0.001);
  check('Reduzir quantidade da quiche para 5 recalcula o preço sugerido (40+50=90)', Math.abs(totais2.precoVendaSugerido - 90) < 0.001);

  /* ============ (4) Preço de venda manual sobrescreve o sugerido ============ */
  await page.fill('#cmb_precovenda', '80');
  await page.locator('#cmb_precovenda').dispatchEvent('change');
  await page.waitForTimeout(150);
  const totais3 = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    return Calc.calcularTotaisCombo(state.combos[0], state.fichas, insumosPorId);
  });
  check('Preço de venda manual (80) sobrescreve o sugerido (90)', Math.abs(totais3.precoVendaEfetivo - 80) < 0.001);
  check('Lucro reflete o preço manual (80 - 22,5 = 57,5)', Math.abs(totais3.lucro - 57.5) < 0.001);

  /* ============ (5) Remover item recalcula ============ */
  const itemSucoId = await page.evaluate(() => Store.get().combos[0].itens.find(it=>it.fichaId==='ficha-suco').id);
  await page.click(`button[onclick="removerItemCombo('${comboId}','${itemSucoId}')"]`);
  await page.waitForTimeout(150);
  const totais4 = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    return Calc.calcularTotaisCombo(state.combos[0], state.fichas, insumosPorId);
  });
  check('Remover o suco deixa só o custo da quiche (2,5)', Math.abs(totais4.custoTotal - 2.5) < 0.001);
  check('Remover o suco deixa 1 item no combo', totais4.itens.length === 1);

  /* ============ (6) Produto em uso num combo não pode ser excluído ============ */
  const bloqueado = await page.evaluate(() => Store.removeFicha('ficha-quiche'));
  check('Excluir produto usado num combo é bloqueado', !!bloqueado.erro);
  check('Mensagem de bloqueio cita o nome do combo', /Coffee break pequeno/.test(bloqueado.erro));
  // Remove o item do combo e confirma que a exclusão do produto passa a funcionar.
  await page.evaluate((id) => Store.removeItemCombo(id, Store.get().combos[0].itens[0].id), comboId);
  const liberado = await page.evaluate(() => Store.removeFicha('ficha-quiche'));
  check('Depois de remover do combo, a exclusão do produto funciona', !!liberado.ok);
  // Recria a quiche no combo para os passos seguintes (PDF) não dependerem da ordem.
  await page.evaluate(() => {
    Store.addFicha({ nome:'Mini quiche', tipoProduto:'fabricado', precoAtual: 8 });
  });

  /* ============ (7) PDF de proposta — só dados de venda, nunca custo/lucro ============ */
  await page.evaluate((id) => {
    const novaQuiche = Store.get().fichas.find(f=>f.nome==='Mini quiche' && f.id!=='ficha-quiche');
    Store.addItemCombo(id, { fichaId: novaQuiche.id, quantidade: 4 });
  }, comboId);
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
  await page.evaluate((id) => { gerarPDFCombo(id); }, comboId);
  await page.waitForTimeout(150);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  check('PDF foi gerado (save foi chamado)', !!pdf);
  const todoTextoPdf = pdf ? pdf.textos.join(' | ') : '';
  check('PDF mostra o nome do combo', /Coffee break pequeno/.test(todoTextoPdf));
  check('PDF mostra o nome do produto (Mini quiche)', /Mini quiche/.test(todoTextoPdf));
  check('PDF mostra "para quantas pessoas" (10)', /10/.test(todoTextoPdf));
  check('PDF mostra o preço de venda do combo (80,00, o valor manual)', /80,00/.test(todoTextoPdf));
  check('PDF NÃO menciona "custo" (dado interno)', !/custo/i.test(todoTextoPdf));
  check('PDF NÃO menciona "lucro" (dado interno)', !/lucro/i.test(todoTextoPdf));
  check('Nome do arquivo do PDF é uma proposta de combo', pdf && /^proposta-combo-flynow-/.test(pdf.filename));

  /* ============ (8) Excluir o combo ============ */
  await page.evaluate((id) => { location.hash = `#/combos/${id}`; }, comboId);
  await page.waitForTimeout(150);
  await page.click(`button[onclick="excluirCombo('${comboId}')"]`);
  await page.waitForTimeout(150);
  check('Combo excluído some do Store', await page.evaluate((id) => !Store.getCombo(id), comboId));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste "Montar combos" — Produtos, render/UI) ===');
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
