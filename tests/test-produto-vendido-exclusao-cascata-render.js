/* =====================================================================
   Fase 4 — dois pedidos relacionados a estoque/vendas, num navegador
   real (cobertura de Store em
   tests/test-produto-vendido-exclusao-cascata-store.js):

   1. "eu preciso que o sistema entenda se eu apago uma entrada... ele
      suma de todos os historico, vendas, estoque, produto" — excluir
      uma Entrada gerada por uma Venda avisa explicitamente que a venda
      inteira também some (e o estoque volta), antes de confirmar.
   2. "PRECISO QUE SE O PRODUTO TIVER VARIAÇÃO DE TAMANHO, O CONTROLE DE
      ESTOQUE FIQUE POR TAMANHO TAMBEM" — Controle de Estoque mostra uma
      linha por tamanho, além do total do produto.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  const dialogMessages = [];
  page.on('dialog', dialog => { dialogMessages.push(dialog.message()); dialog.accept(); });
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window._sb = () => ({
      from(table){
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

    const sapato = {
      id:'ficha-sapato', nome:'Sapato Casual', categoria:'Calçados',
      custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
      precoCompra:30, precoAtual:85, margemDesejadaPct:30, volumeVendidoMensal:null,
      estoqueQtd:13, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null,
      codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(),
      temVariacao:true, visivelCatalogo:false, descricaoCatalogo:'', fotos:[],
      variacoes:[
        { id:'var-33', tamanho:'33', ordem:1, estoqueQtd:0 },
        { id:'var-38', tamanho:'38', ordem:6, estoqueQtd:0 },
        { id:'var-41', tamanho:'41', ordem:9, estoqueQtd:13 },
        { id:'var-44', tamanho:'44', ordem:12, estoqueQtd:0 }
      ]
    };
    const camisa = {
      id:'ficha-camisa', nome:'Camisa lisa', categoria:'Roupas',
      custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
      precoCompra:15, precoAtual:40, margemDesejadaPct:30, volumeVendidoMensal:null,
      estoqueQtd:8, estoqueMinimo:2, estoqueMaximo:20, estoqueReporEm:2,
      codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(),
      temVariacao:false, visivelCatalogo:false, descricaoCatalogo:'', fotos:[], variacoes:[]
    };

    const vendaSapato = {
      id:'venda-sapato', data:'2026-09-05', clienteId:null, formaPagamento:'Pix', status:'pago',
      valorTotal:85, itens:[{ id:'item-1', tipo:'produto', fichaId:'ficha-sapato', servicoId:null, quantidade:1, precoUnitario:85, tamanho:'41' }],
      criadoEm:new Date().toISOString(), clienteNome:'', categoriaId:null, descricao:'', taxas:null, desconto:null
    };
    const entradaDaVenda = {
      id:'entrada-venda-sapato', data:'2026-09-05', valor:85, categoriaId:null, descricao:'Venda', formaPagamento:'Pix',
      clienteNome:'', clienteId:null, vendaId:'venda-sapato', contratoId:null, ehTransferencia:false, criadoPor:null, criadoEm:new Date().toISOString(), taxas:null, desconto:null
    };
    const entradaManual = {
      id:'entrada-manual', data:'2026-09-06', valor:200, categoriaId:null, descricao:'Depósito', formaPagamento:'Dinheiro',
      clienteNome:'', clienteId:null, vendaId:null, contratoId:null, ehTransferencia:false, criadoPor:null, criadoEm:new Date().toISOString(), taxas:null, desconto:null
    };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[sapato, camisa], categoriasProduto:[],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[],
      entradas:[entradaDaVenda, entradaManual], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[],
      vendas:[vendaSapato],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], movimentosEstoque:[], lojas:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (2) Controle de Estoque por tamanho ============ */
  await page.evaluate(() => { location.hash = '#/controle-estoque'; });
  await page.waitForTimeout(150);
  const textoControleFechado = await page.locator('#cardControleEstoqueTabela').innerText();
  check('Controle de Estoque mostra o total do produto com variação (13)', /Sapato Casual/.test(textoControleFechado) && /13/.test(textoControleFechado));
  // Fase 4, parte 51 — os tamanhos agora ficam atrás de uma "barra
  // suspensa" (botão "Tamanhos ▸/▾"), fechada por padrão: precisa clicar
  // pra ver as linhas por tamanho.
  check('Fechado por padrão, "Tamanho 41" ainda NÃO aparece na tabela', !/Tamanho 41/.test(textoControleFechado));
  check('O produto com variação mostra o botão "Tamanhos" pra abrir a lista', /Tamanhos/.test(textoControleFechado));
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.ce-tamanhos-toggle')].find(b=>b.closest('tr').textContent.includes('Sapato Casual'));
    btn.click();
  });
  await page.waitForTimeout(150);
  const textoControle = await page.locator('#cardControleEstoqueTabela').innerText();
  check('Depois de clicar em "Tamanhos", aparece a linha "Tamanho 41" com 13 (único tamanho com estoque)', /Tamanho 41/.test(textoControle));
  check('Controle de Estoque mostra "Tamanho 33" com aviso de esgotado (0)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardControleEstoqueTabela tbody tr')];
    const linha33 = linhas.find(tr=>tr.textContent.includes('Tamanho 33'));
    return !!linha33 && /esgotado/i.test(linha33.textContent);
  }));
  check('Produto SEM variação (Camisa) não ganhou nenhum botão "Tamanhos" nem linha de tamanho', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardControleEstoqueTabela tbody tr')];
    const idx = linhas.findIndex(tr=>tr.textContent.includes('Camisa lisa'));
    const linhaCamisa = linhas[idx];
    // a linha seguinte (se existir) não deve ser uma sub-linha de tamanho da camisa
    const proxima = linhas[idx+1];
    return idx>=0 && !linhaCamisa.querySelector('.ce-tamanhos-toggle') && (!proxima || !proxima.className.includes('linha-tamanho-controle-estoque'));
  }));

  /* ============ (1) Excluir Entrada de venda avisa e faz a cascata ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);

  // Entrada manual (sem venda) — aviso continua simples, sem menção a venda.
  await page.evaluate(() => excluirEntrada('entrada-manual'));
  await page.waitForTimeout(150);
  check('Excluir entrada manual mostra o aviso simples de sempre (sem mencionar venda)', dialogMessages.length===1 && dialogMessages[0]==='Excluir esta entrada?');
  check('Entrada manual foi removida', await page.evaluate(() => !Store.get().entradas.some(e=>e.id==='entrada-manual')));

  // Entrada de venda — aviso novo, específico, mencionando a venda e o estoque.
  await page.evaluate(() => excluirEntrada('entrada-venda-sapato'));
  await page.waitForTimeout(150);
  check('Excluir entrada de uma venda mostra um aviso específico, mencionando a venda e o estoque', dialogMessages.length===2 && /venda/i.test(dialogMessages[1]) && /estoque/i.test(dialogMessages[1]));
  check('A Entrada da venda foi removida', await page.evaluate(() => !Store.get().entradas.some(e=>e.id==='entrada-venda-sapato')));
  check('A Venda inteira também foi removida', await page.evaluate(() => !Store.get().vendas.some(v=>v.id==='venda-sapato')));
  check('O estoque do tamanho 41 voltou (13+1=14)', await page.evaluate(() => Store.getFicha('ficha-sapato').variacoes.find(v=>v.tamanho==='41').estoqueQtd===14));
  check('O estoque total do produto também foi recalculado (14)', await page.evaluate(() => Store.getFicha('ficha-sapato').estoqueQtd===14));

  const bloqueio = await page.evaluate(() => Store.removeFicha('ficha-sapato'));
  check('Depois de excluir a entrada da venda, o produto não está mais bloqueado por "já foi vendido"', !bloqueio.erro);

  /* ============ (3) "AInda ta com esse problema" — vendas órfãs de ANTES da correção ============ */
  // Reproduz o cenário real relatado pela usuária: uma venda "pago" cuja
  // Entrada já não existe (dado deixado por trás antes de existir a
  // exclusão em cascata) — nenhuma função de exclusão foi chamada aqui de
  // propósito, só o estado final órfão, direto no Store.
  await page.evaluate(() => {
    const camisa2 = Store.addFicha({ nome:'Camisa listrada', categoria:'Roupas', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:20, precoAtual:50, estoqueQtd:9, estoqueMinimo:null });
    const vendaOrfa = Store.addVenda({ data:'2026-08-20', status:'pago', formaPagamento:'Pix', itens:[{ tipo:'produto', fichaId: camisa2.id, quantidade: 1, precoUnitario: 50 }] });
    // Remove só a Entrada gerada, direto do array — nunca via removeEntrada —
    // pra simular exatamente o dado que já ficou órfão antes desta correção.
    Store._state.entradas = Store._state.entradas.filter(e => e.vendaId !== vendaOrfa.id);
    window.__camisa2Id = camisa2.id;
    window.__vendaOrfaId = vendaOrfa.id;
  });
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(150);

  let textoEntradas = await page.locator('#viewRoot').innerText();
  check('A tela de Entradas mostra o aviso de venda(s) sem entrada vinculada', /sem nenhuma entrada vinculada/i.test(textoEntradas));
  check('O aviso menciona o produto e o valor da venda órfã', /camisa listrada/i.test(textoEntradas) && /50,00/.test(textoEntradas));
  check('removeFicha da camisa 2 continua bloqueado por causa da venda órfã', await page.evaluate(() => !!Store.removeFicha(window.__camisa2Id).erro));

  await page.evaluate(() => { excluirVendaOrfa(window.__vendaOrfaId); });
  await page.waitForTimeout(150);
  check('Excluir a venda órfã pela tela remove ela do Store', await page.evaluate(() => !Store.get().vendas.some(v => v.id === window.__vendaOrfaId)));
  check('...e devolve o estoque ao valor original (9-1 pela venda, +1 devolvido = 9 de novo)', await page.evaluate(() => Store.getFicha(window.__camisa2Id).estoqueQtd === 9));
  textoEntradas = await page.locator('#viewRoot').innerText();
  check('O aviso de vendas órfãs some da tela depois de limpar a única que havia', !/sem nenhuma entrada vinculada/i.test(textoEntradas));
  check('Depois de excluir a venda órfã, a camisa 2 já pode ser excluída', await page.evaluate(() => Store.removeFicha(window.__camisa2Id).ok === true));

  // Confere o botão "Excluir todas" com mais de uma venda órfã ao mesmo tempo.
  await page.evaluate(() => {
    const p1 = Store.addFicha({ nome:'Produto órfão 1', categoria:'Outros', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:5, precoAtual:10, estoqueQtd:5, estoqueMinimo:null });
    const p2 = Store.addFicha({ nome:'Produto órfão 2', categoria:'Outros', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:5, precoAtual:20, estoqueQtd:5, estoqueMinimo:null });
    const v1 = Store.addVenda({ data:'2026-08-21', status:'pago', formaPagamento:'Pix', itens:[{ tipo:'produto', fichaId: p1.id, quantidade: 1, precoUnitario: 10 }] });
    const v2 = Store.addVenda({ data:'2026-08-22', status:'pago', formaPagamento:'Pix', itens:[{ tipo:'produto', fichaId: p2.id, quantidade: 1, precoUnitario: 20 }] });
    Store._state.entradas = Store._state.entradas.filter(e => e.vendaId !== v1.id && e.vendaId !== v2.id);
    App.rerender();
  });
  await page.waitForTimeout(150);
  check('Com 2 vendas órfãs, aparece o botão "Excluir todas (2)"', /excluir todas \(2\)/i.test(await page.locator('#viewRoot').innerText()));
  await page.evaluate(() => { excluirTodasVendasOrfas(); });
  await page.waitForTimeout(150);
  check('"Excluir todas" limpa as 2 vendas órfãs de uma vez', await page.evaluate(() => Store.listarVendasOrfas().length === 0));
  check('O aviso de vendas órfãs some de vez da tela', !/sem nenhuma entrada vinculada/i.test(await page.locator('#viewRoot').innerText()));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Exclusão em cascata de Entrada/Venda + Controle de Estoque por tamanho — Tela) ===');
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
