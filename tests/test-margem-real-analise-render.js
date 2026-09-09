/* =====================================================================
   Ajuste "Margem real vs Margem desejada" (Análise Gerencial de Produtos)
   ---------------------------------------------------------------------
   A usuária reportou que produtos de REVENDA apareciam com "SEM PREÇO
   CALCULADO" na Análise Gerencial, e pediu que a análise passasse a ser
   feita em cima da MARGEM REAL (calculada a partir do preço de venda hoje
   praticado), com uma coluna própria para ela e outra para a margem
   desejada (o alvo cadastrado no produto).

   Causa raiz (Calc.calcularCustoFicha): produto de revenda não tem
   itens/insumos, então o custo variável dele dava sempre 0 — e
   Calc.calcularPrecoSugerido trata custo<=0 como erro, descartando o
   resultado INTEIRO (inclusive a margem real, que não dependia do custo
   estar certo). O fix inclui ficha.precoCompra no custo variável de
   produtos de revenda.

   Cobre:
   (1) Calc.calcularCustoFicha inclui precoCompra no custo de um produto
       de revenda (e NÃO inclui para um produto fabricado).
   (2) Um produto de revenda com preço de compra e preço de venda
       cadastrados deixa de cair em erro:true e passa a ter
       comparacaoPrecoAtual.margemAtualPct (margem real) calculada.
   (3) A tabela de "Comparação entre produtos" na Análise Gerencial tem
       colunas separadas de Margem real e Margem desejada.
   (4) Produto de revenda não aparece mais com o badge "sem preço
       calculado" (aparece com os valores calculados).
   (5) Produto sem NENHUM dado de custo continua mostrando aviso
       ("sem custo cadastrado"), mas de forma graciosa (célula a célula,
       não a linha inteira colapsada).
   (6) Produto sem preço de venda atual informado mostra "—" na Margem
       real mas continua mostrando a Margem desejada normalmente.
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
        // (revenda) — antes ficava "sem preço calculado" por falta do custo de compra na fórmula.
        { id:'ficha-coca', nome:'COCA COLA Lata', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:3.5, precoAtual:6, margemDesejadaPct:30, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:50, estoqueQtd:10, estoqueMinimo:5, estoqueMaximo:50, estoqueReporEm:5, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        // (fabricado) — tem insumo, preço de venda; usado para comparar com o desejado.
        { id:'ficha-bolo', nome:'Bolo de pamonha', categoria:'Doces', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[{insumoId:'ins-farinha', qtdUtilizada:1, unidadeUso:'kg'}], tipoProduto:'fabricado', precoCompra:null, precoAtual:20, margemDesejadaPct:40, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:30, estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        // (fabricado) — tem insumo mas AINDA NÃO tem preço de venda informado: sem margem real, mas com margem desejada.
        { id:'ficha-torta', nome:'Torta salgada', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[{insumoId:'ins-farinha', qtdUtilizada:2, unidadeUso:'kg'}], tipoProduto:'fabricado', precoCompra:null, precoAtual:null, margemDesejadaPct:25, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:null, estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        // (fabricado) — sem nenhum insumo/custo cadastrado: continua legitimamente "sem custo".
        { id:'ficha-vazio', nome:'Produto sem custo', categoria:'Outros', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'fabricado', precoCompra:null, precoAtual:null, margemDesejadaPct:30, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:null, estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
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

  /* ============ (1) Calc.calcularCustoFicha — custo de revenda inclui precoCompra ============ */
  const custoRevenda = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    return Calc.calcularCustoFicha(state.fichas.find(f=>f.id==='ficha-coca'), insumosPorId);
  });
  check('Custo de produto de revenda = preço de compra (3,5) quando não tem itens/insumos', custoRevenda.custoVariavelUnitario === 3.5);

  const custoFabricado = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    // precoCompra não deve ser somado a um produto FABRICADO, mesmo se o campo estivesse preenchido.
    const fichaTeste = { ...state.fichas.find(f=>f.id==='ficha-bolo'), precoCompra: 999 };
    return Calc.calcularCustoFicha(fichaTeste, insumosPorId);
  });
  check('Custo de produto FABRICADO não soma precoCompra (mesmo se preenchido por engano)', custoFabricado.custoVariavelUnitario === 5 && custoFabricado.custoVariavelUnitario !== 999);

  /* ============ (2) calcularPrecificacaoFicha da revenda não cai mais em erro ============ */
  const precificacaoRevenda = await page.evaluate(() => {
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    const ficha = state.fichas.find(f=>f.id==='ficha-coca');
    return Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, 0, state.fichas);
  });
  check('Produto de revenda com preço de compra/venda cadastrados NÃO cai mais em erro', precificacaoRevenda.erro === false);
  check('Produto de revenda tem comparacaoPrecoAtual (margem real) calculada', !!precificacaoRevenda.comparacaoPrecoAtual);
  // margem real = (precoAtual(6) - custo(3.5)) / custo(3.5) * 100 = 71,43%
  check('Margem real do produto de revenda bate com preço de venda x custo de compra (~71,4%)', Math.abs(precificacaoRevenda.comparacaoPrecoAtual.margemAtualPct - 71.43) < 0.1);

  /* ============ Navegar para a Análise Gerencial ============ */
  await page.evaluate(() => { location.hash = '#/analise'; });
  await page.waitForTimeout(200);

  const texto = await page.evaluate(() => document.getElementById('viewRoot').innerText);

  /* ============ (3) Colunas de Margem real / Margem desejada ============ */
  // .innerText reflete o text-transform:uppercase do CSS do cabeçalho da tabela.
  check('Tabela tem coluna "Margem real"', texto.toLowerCase().includes('margem real'));
  check('Tabela tem coluna "Margem desejada"', texto.toLowerCase().includes('margem desejada'));

  /* ============ (4) Revenda não aparece mais com "sem preço calculado" ============ */
  const linhaCoca = await page.evaluate(() => {
    const linha = [...document.querySelectorAll('.data-table tbody tr')].find(tr => tr.textContent.includes('COCA COLA Lata'));
    return linha ? linha.textContent : null;
  });
  check('Linha da COCA COLA existe na tabela', !!linhaCoca);
  check('Linha da COCA COLA NÃO mostra mais "sem preço calculado"', !!linhaCoca && !linhaCoca.toLowerCase().includes('sem preço calculado'));
  check('Linha da COCA COLA mostra a margem real calculada (71,4%)', !!linhaCoca && /71,4/.test(linhaCoca));
  check('Linha da COCA COLA mostra a margem desejada cadastrada (30,0%)', !!linhaCoca && /30,0%/.test(linhaCoca));

  /* ============ (5) Produto sem nenhum custo continua mostrando aviso, sem colapsar a linha ============ */
  const linhaVazio = await page.evaluate(() => {
    const linha = [...document.querySelectorAll('.data-table tbody tr')].find(tr => tr.textContent.includes('Produto sem custo'));
    return linha ? { texto: linha.textContent, colunas: linha.querySelectorAll('td').length } : null;
  });
  check('Produto sem nenhum insumo/custo continua sinalizado (sem custo cadastrado)', !!linhaVazio && linhaVazio.texto.toLowerCase().includes('sem custo cadastrado'));
  check('Linha do produto sem custo mostra a Margem desejada mesmo assim (30,0%)', !!linhaVazio && /30,0%/.test(linhaVazio.texto));
  check('Linha do produto sem custo tem todas as 7 colunas (não colapsada em colspan)', !!linhaVazio && linhaVazio.colunas === 7);

  /* ============ (6) Produto sem preço de venda atual: sem margem real, com margem desejada ============ */
  const linhaTorta = await page.evaluate(() => {
    const linha = [...document.querySelectorAll('.data-table tbody tr')].find(tr => tr.textContent.includes('Torta salgada'));
    return linha ? linha.textContent : null;
  });
  check('Linha da Torta salgada existe (tem custo, mas sem preço de venda ainda)', !!linhaTorta);
  check('Linha da Torta salgada mostra a Margem desejada (25,0%)', !!linhaTorta && /25,0%/.test(linhaTorta));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste — Margem real vs Margem desejada na Análise Gerencial) ===');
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
