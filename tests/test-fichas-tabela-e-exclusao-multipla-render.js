/* =====================================================================
   Smoke test (navegador real) do pedido da usuária logo depois da
   entrega da importação por planilha:
   1. "quero que nessa planilha eu consiga ver o preço de custo, preço
      de venda, lucro, estoque atual, estoque mínimo e estoque máximo
      de cada item" — a tabela de Produtos ganhou essas colunas.
   2. "a coluna de estoque mínimo fique em um corzinha vermelho claro,
      e o máximo verde claro" — cor de fundo fixa por coluna.
   3. "cada categoria fique em uma cor diferente (tons claros)" — a
      badge de Categoria ganhou uma cor determinística por nome.
   4. "quero... a opção de excluir vários de uma vez só" — checkboxes +
      botão de exclusão em massa, respeitando a mesma regra de segurança
      do excluir individual (produto já vendido não pode ser excluído).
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade' };
    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        { ...baseFicha, id:'f1', nome:'Produto A (Bebida)', categoria:'Bebidas', tipoProduto:'revenda',
          precoCompra:3, precoAtual:6, estoqueQtd:10, estoqueMinimo:2, estoqueMaximo:20, estoqueReporEm:2 },
        { ...baseFicha, id:'f2', nome:'Produto B (Espetinho)', categoria:'Espetinhos', tipoProduto:'fabricado',
          precoCompra:null, precoAtual:8, estoqueQtd:5, estoqueMinimo:1, estoqueMaximo:15, estoqueReporEm:1 },
        { ...baseFicha, id:'f3', nome:'Produto C (Bebida, já vendido)', categoria:'Bebidas', tipoProduto:'revenda',
          precoCompra:2, precoAtual:5, estoqueQtd:3, estoqueMinimo:5, estoqueMaximo:10, estoqueReporEm:5 }
      ],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[],
      vendas:[ { id:'v1', itens:[{ fichaId:'f3', quantidade:1 }] } ],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[], lojas:[], movimentosEstoque:[]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);

  /* ============ (1) Colunas novas na tabela ============ */
  const cabecalhos = await page.evaluate(() => Array.from(document.querySelectorAll('#cardListaFichas table thead th')).map(th=>th.textContent.trim()));
  check('Coluna "Preço de custo" existe', cabecalhos.includes('Preço de custo'));
  check('Coluna "Preço de venda" existe', cabecalhos.includes('Preço de venda'));
  check('Coluna "Lucro" existe', cabecalhos.includes('Lucro'));
  check('Coluna "Estoque atual" existe', cabecalhos.includes('Estoque atual'));
  check('Coluna "Estoque mínimo" existe', cabecalhos.includes('Estoque mínimo'));
  check('Coluna "Estoque máximo" existe', cabecalhos.includes('Estoque máximo'));

  /* ============ (2) Valores calculados de custo/venda/lucro ============ */
  const linhaProdutoA = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes('Produto A'));
    const cell = (label) => { const td = tr.querySelector(`td[data-label="${label}"]`); return td ? td.textContent.trim() : null; };
    return { custo: cell('Preço de custo'), venda: cell('Preço de venda'), lucro: cell('Lucro') };
  });
  check('Produto A (revenda): Preço de custo é o preço de compra (R$ 3,00)', /3,00/.test(linhaProdutoA.custo||''));
  check('Produto A (revenda): Preço de venda certo (R$ 6,00)', /6,00/.test(linhaProdutoA.venda||''));
  check('Produto A (revenda): Lucro calculado (R$ 3,00)', /3,00/.test(linhaProdutoA.lucro||''));

  const linhaProdutoB = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes('Produto B'));
    const cell = (label) => { const td = tr.querySelector(`td[data-label="${label}"]`); return td ? td.textContent.trim() : null; };
    return { custo: cell('Preço de custo'), venda: cell('Preço de venda'), lucro: cell('Lucro') };
  });
  check('Produto B (fabricado, sem insumos): Preço de custo aparece como R$ 0,00 (nenhum insumo cadastrado)', /0,00/.test(linhaProdutoB.custo||''));
  check('Produto B (fabricado): Lucro = preço de venda inteiro (R$ 8,00), já que o custo é zero', /8,00/.test(linhaProdutoB.lucro||''));

  /* ============ (3) Cores fixas das colunas de estoque mínimo/máximo ============ */
  const coresEstoque = await page.evaluate(() => {
    const tr = document.querySelector('#cardListaFichas table tbody tr');
    const min = tr.querySelector('td[data-label="Estoque mínimo"]');
    const max = tr.querySelector('td[data-label="Estoque máximo"]');
    return { min: getComputedStyle(min).backgroundColor, max: getComputedStyle(max).backgroundColor };
  });
  check('Coluna "Estoque mínimo" tem fundo vermelho clarinho', coresEstoque.min === 'rgb(253, 237, 237)');
  check('Coluna "Estoque máximo" tem fundo verde clarinho', coresEstoque.max === 'rgb(233, 249, 239)');

  /* ============ (4) Cor por categoria (mesma categoria = mesma cor, categoria diferente = cor diferente) ============ */
  const coresCategoria = await page.evaluate(() => {
    const badgeDaLinha = (nomeParcial) => {
      const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes(nomeParcial));
      return getComputedStyle(tr.querySelector('td[data-label="Categoria"] .badge')).backgroundColor;
    };
    return { a: badgeDaLinha('Produto A'), b: badgeDaLinha('Produto B'), c: badgeDaLinha('Produto C') };
  });
  check('Produto A e Produto C (mesma categoria "Bebidas") têm a MESMA cor de badge', coresCategoria.a === coresCategoria.c);
  check('Produto B (categoria "Espetinhos", diferente) tem uma cor de badge DIFERENTE', coresCategoria.a !== coresCategoria.b);

  /* ============ (5) Exclusão em massa: seleciona 2 e exclui ============ */
  await page.evaluate(() => {
    const marcar = (nomeParcial) => {
      const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes(nomeParcial));
      const chk = tr.querySelector('.fi-check-item');
      chk.checked = true;
      chk.dispatchEvent(new Event('change'));
    };
    marcar('Produto A');
    marcar('Produto B');
  });
  await page.waitForTimeout(80);
  const contagemSelecao = await page.evaluate(() => document.getElementById('fi_contagemSelecao').textContent);
  check('Barra de seleção mostra "2 selecionado(s)"', /2\s*selecionado/i.test(contagemSelecao));
  const barraVisivel = await page.evaluate(() => document.getElementById('fi_barraSelecao').style.display !== 'none');
  check('Barra de exclusão em massa fica visível ao selecionar', barraVisivel);

  await page.click('button:has-text("Excluir selecionados")');
  await page.waitForTimeout(150);

  const estadoFinal = await page.evaluate(() => Store.get().fichas.map(f=>f.id));
  check('Produto A foi excluído (não estava vendido)', !estadoFinal.includes('f1'));
  check('Produto B foi excluído (não estava vendido)', !estadoFinal.includes('f2'));
  check('Produto C continua existindo (já foi vendido, exclusão em massa não pode ignorar essa trava)', estadoFinal.includes('f3'));

  /* ============ (6) Selecionar todos ============ */
  await page.evaluate(() => { location.hash=''; });
  await page.waitForTimeout(50);
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const checkTodas = document.getElementById('fi_checkTodas');
    checkTodas.checked = true;
    checkTodas.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(80);
  const contagemTodas = await page.evaluate(() => document.getElementById('fi_contagemSelecao').textContent);
  check('"Selecionar todos" marca todas as fichas visíveis (1 restante)', /1\s*selecionado/i.test(contagemTodas));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Tabela de Produtos: novas colunas, cores e exclusão em massa) ===');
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
  process.exit(allOk ? 0 : 1);
})();
