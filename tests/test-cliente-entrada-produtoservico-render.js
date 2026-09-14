/* =====================================================================
   Smoke test — 3 pedidos da usuária num navegador real:

   (1) "Valor em caixa" é sempre "quanto tem em caixa agora" — atualiza
       corretamente mesmo com a data do valor manual dentro do mesmo mês
       que o Dashboard está filtrando, e sem duplicar o que veio antes
       dela (o fix de Calc.valorEmCaixaAtual já é testado a fundo em
       unidade, aqui só confirmamos que o Dashboard usa o valor certo).
   (2) O modal "Sobre o cálculo" não mostra mais o aviso amarelo sobre a
       metodologia provisória.
   (3) "Nova entrada" (abrirFormLancamento) ganhou:
       - lista suspensa de Cliente (clientes já cadastrados, opcional);
       - seletor Produto/Serviço em "O que foi vendido", quando a empresa
         tem os dois cadastrados — e o valor sugerido calcula certo pros
         dois tipos.
   (4) "Nova entrada" simples (abrirFormEntrada, edição/criação direta em
       Entradas) também tem a lista suspensa de Cliente.
   (5) A aba Clientes soma, no "Valor faturado", uma entrada avulsa
       lançada com o cliente selecionado no dropdown (sem produto/serviço
       vinculado, logo sem virar Venda).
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
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, saldoInicialCaixa: 500, saldoInicialData: '2026-09-13' },
      insumos:[],
      fichas:[
        { id:'ficha-pate', nome:'Patê de frango - 1kg', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:30, precoAtual:60, estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:50, estoqueReporEm:5, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ {id:'cat-vendas', nome:'Vendas de produtos', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      // Lançamentos DENTRO DE SETEMBRO propositalmente ANTES e DEPOIS da data do
      // valor em caixa (13/09) — mesmo mês que o Dashboard está filtrando
      // (window._filtroDashboard abaixo). Este é exatamente o caso que a
      // usuária reportou como ainda quebrado: um valor manual cadastrado no
      // MEIO do mês que está sendo visualizado. Prova visual de que o
      // Dashboard nem duplica o que vem antes dele, nem o ignora por estar no
      // mesmo mês do filtro (ver Calc.valorEmCaixaAtual).
      entradas:[
        { id:'ent-antes', data:'2026-09-05', valor:1000, categoriaId:'cat-vendas', formaPagamento:'PIX', clienteNome:'', clienteId:null, vendaId:null, contratoId:null, taxas:null, desconto:null, criadoEm:new Date().toISOString() },
        { id:'ent-depois', data:'2026-09-20', valor:80, categoriaId:'cat-vendas', formaPagamento:'PIX', clienteNome:'', clienteId:null, vendaId:null, contratoId:null, taxas:null, desconto:null, criadoEm:new Date().toISOString() }
      ],
      saidas:[], planejado:[],
      clientes:[
        {id:'cliente-surreal', nome:'Surreal Doces', telefone:'', observacoes:'', criadoEm:new Date().toISOString()}
      ],
      vendas:[],
      servicos:[ { id:'servico-entrega', nome:'Entrega expressa', valor:15, itens:[] } ],
      metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroDashboard = { mes: 9, ano: 2026 };
    window._modoPeriodoDashboard = 'mes';
    window._filtroEntradas = { mes: 8, ano: 2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) "Valor em caixa" no Dashboard, sem duplicidade ============ */
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(200);
  const valorCaixaTexto = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent : null;
  });
  // Esperado: 500 (valor manual) + 80 (entrada de 20/09, depois da data do valor em
  // caixa) = 580,00. NÃO deve incluir os 1000 de 05/09 (antes da data do valor em
  // caixa, mesmo mês) — se incluísse, daria 1.580,00 (bug de duplicidade). E,
  // igualmente importante (o bug que a usuária reportou de volta): o valor manual
  // (500) precisa ENTRAR na conta mesmo com a data dele cadastrada no meio do
  // MESMO mês que o Dashboard está filtrando (13/09, com o filtro em set/2026) —
  // se não entrasse, daria R$0,00 (não há nenhum lançamento antes de 01/09 neste
  // fixture, então a lógica antiga — que só usava o valor manual quando a data
  // dele era igual ou anterior ao início do mês consultado — ignorava o valor
  // manual inteiro nesse caso e mostrava R$0,00).
  check('KPI "Valor em caixa" existe no Dashboard', valorCaixaTexto !== null);
  check('"Valor em caixa" soma o valor manual + só os lançamentos DEPOIS da data (500+80=580,00), mesmo com a data do valor manual dentro do mês filtrado, sem duplicar o que veio antes (1000) nem ignorar o valor manual (R$ 0,00)', /580,00/.test(valorCaixaTexto||'') && !/1\.?580/.test(valorCaixaTexto||'') && !/^R\$\s*0,00$/.test((valorCaixaTexto||'').trim()));

  /* ============ (2) Modal "Sobre o cálculo" sem o aviso amarelo ============ */
  await page.click('#btnSobreFormula');
  await page.waitForTimeout(150);
  const textoModalFormula = await page.locator('#modalFormula').innerText();
  check('Modal "Sobre o cálculo" abre', /Sobre o cálculo/i.test(textoModalFormula));
  check('Modal "Sobre o cálculo" NÃO mostra mais o aviso amarelo de metodologia provisória', !/ainda não foi definida/i.test(textoModalFormula) && !/é provisória/i.test(textoModalFormula));
  await page.click('#modalFormula .modal-close');
  await page.waitForTimeout(100);

  /* ============ (3) "Nova entrada" — dropdown de Cliente + Produto/Serviço ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);

  check('Campo Cliente é uma lista suspensa (não mais texto livre)', await page.evaluate(() => document.getElementById('lc_clienteId') && document.getElementById('lc_clienteId').tagName==='SELECT'));
  check('Lista de clientes inclui "Surreal Doces" e a opção de deixar sem cliente', await page.evaluate(() => {
    const opcoes = [...document.getElementById('lc_clienteId').options].map(o=>o.textContent);
    return opcoes.includes('Surreal Doces') && opcoes.some(t=>/sem cliente/i.test(t));
  }));
  check('Cliente é opcional (nenhum selecionado por padrão)', await page.evaluate(() => document.getElementById('lc_clienteId').value === ''));

  check('Existe o seletor Produto/Serviço em "O que foi vendido" (a empresa tem os dois cadastrados)', await page.evaluate(() => !!document.getElementById('lc_tipoItem')));
  check('Por padrão, lista produtos (ficha cadastrada aparece)', await page.evaluate(() => [...document.getElementById('lc_item').options].some(o=>o.textContent==='Patê de frango - 1kg')));

  await page.selectOption('#lc_tipoItem', 'servico');
  await page.waitForTimeout(120);
  check('Trocar para "Serviço" troca a lista para os serviços cadastrados', await page.evaluate(() => [...document.getElementById('lc_item').options].some(o=>o.textContent==='Entrega expressa') && ![...document.getElementById('lc_item').options].some(o=>o.textContent==='Patê de frango - 1kg')));

  await page.selectOption('#lc_item', 'servico-entrega');
  await page.waitForTimeout(120);
  check('Selecionar um serviço calcula o valor sugerido (15 x 1 = 15,00)', await page.evaluate(() => document.getElementById('lc_valor').value === '15.00'));
  check('Selecionar um serviço mostra Quantidade (mesmo comportamento de produto)', await page.evaluate(() => document.getElementById('lc_qtdWrap').style.display !== 'none'));

  await page.selectOption('#lc_clienteId', 'cliente-surreal');
  await page.fill('#lc_data', '2026-08-25');
  await page.waitForTimeout(80);
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);

  const vendaServicoCriada = await page.evaluate(() => Store.get().vendas.find(v=>v.clienteId==='cliente-surreal'));
  check('Salvar com um SERVIÇO escolhido cria uma Venda com item tipo "servico"', !!vendaServicoCriada && vendaServicoCriada.itens[0].tipo==='servico' && vendaServicoCriada.itens[0].servicoId==='servico-entrega');

  /* ============ (4) "Nova entrada" simples (abrirFormEntrada) também tem dropdown de Cliente ============ */
  await page.evaluate(() => { abrirFormEntrada(); });
  await page.waitForTimeout(120);
  check('Formulário simples de entrada (edição/criação direta) também tem lista suspensa de Cliente', await page.evaluate(() => document.getElementById('ent_clienteId') && document.getElementById('ent_clienteId').tagName==='SELECT'));
  await page.selectOption('#ent_clienteId', 'cliente-surreal');
  await page.fill('#ent_data', '2026-08-26');
  await page.fill('#ent_valor', '40');
  await page.waitForTimeout(80);
  await page.click('button[onclick="salvarEntrada(null)"]');
  await page.waitForTimeout(150);
  const entradaAvulsaCriada = await page.evaluate(() => Store.get().entradas.find(e=>e.clienteId==='cliente-surreal' && e.valor===40));
  check('Entrada avulsa criada pelo form simples fica vinculada ao cliente selecionado', !!entradaAvulsaCriada);

  /* ============ (5) Aba Clientes soma a entrada avulsa no "Valor faturado" ============ */
  await page.evaluate(() => { location.hash = '#/clientes'; });
  await page.waitForTimeout(200);
  const textoClientes = await page.locator('#viewRoot').innerText();
  // Faturado esperado da Surreal Doces = venda do serviço (15) + entrada avulsa (40) = 55,00.
  check('Aba Clientes soma a venda do serviço + a entrada avulsa no "Valor faturado" da Surreal Doces (15+40=55,00)', /55,00/.test(textoClientes));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste "Cliente na Entrada" + Produto/Serviço + Valor em caixa + modal sem aviso) ===');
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
