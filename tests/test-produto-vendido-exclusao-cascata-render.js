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
  const textoControle = await page.locator('#cardControleEstoqueTabela').innerText();
  check('Controle de Estoque mostra o total do produto com variação (13)', /Sapato Casual/.test(textoControle) && /13/.test(textoControle));
  check('Controle de Estoque mostra uma linha "Tamanho 41" com 13 (único tamanho com estoque)', /Tamanho 41/.test(textoControle));
  check('Controle de Estoque mostra "Tamanho 33" com aviso de esgotado (0)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardControleEstoqueTabela tbody tr')];
    const linha33 = linhas.find(tr=>tr.textContent.includes('Tamanho 33'));
    return !!linha33 && /esgotado/i.test(linha33.textContent);
  }));
  check('Produto SEM variação (Camisa) não ganhou nenhuma linha de tamanho', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardControleEstoqueTabela tbody tr')];
    const idx = linhas.findIndex(tr=>tr.textContent.includes('Camisa lisa'));
    // a linha seguinte (se existir) não deve ser uma sub-linha de tamanho da camisa
    const proxima = linhas[idx+1];
    return idx>=0 && (!proxima || !proxima.className.includes('linha-tamanho-controle-estoque'));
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
