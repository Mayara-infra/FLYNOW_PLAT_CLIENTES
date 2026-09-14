/* =====================================================================
   Smoke test da Etapa 7 Ajustes, parte 2 — "Nova entrada" única, num
   navegador real.

   Cobre:
   (1) A tela de Entradas tem um único botão "+ Nova entrada" (não mais
       "Nova venda" / "Nova entrada simples" separados);
   (2) O form mostra Data (hoje), Semana calculada automaticamente (e
       recalculada quando a data muda), Categoria, um seletor de item
       (produtos cadastrados, com busca) opcional, Cliente, Descrição,
       Valor, Forma de pagamento, Taxas e Desconto;
   (3) Selecionar um item mostra Quantidade e Status (escondidos por
       padrão) e calcula o Valor sugerido (preço de venda x quantidade);
   (4) Informar um desconto reduz o valor sugerido; o valor continua
       livremente editável depois;
   (5) Salvar COM item: cria uma venda de um item, desconta estoque, e
       a entrada aparece na listagem com Semana/Categoria/Item/Qtd/
       Cliente corretos;
   (6) Salvar SEM item: cria uma entrada simples, sem mexer no estoque;
   (7) Aviso de estoque baixo aparece no form quando o produto escolhido
       está com estoque baixo (mesmo padrão já usado em Vendas).

   Este teste NÃO recobre o antigo form multi-item de venda (abrirFormVenda)
   nem a listagem antiga — esses continuam existindo internamente (usados
   por Store.addVenda) mas não são mais alcançados por nenhum botão da
   tela de Entradas.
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
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        { id:'ficha-pate', nome:'Patê de frango - 1kg', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:30, precoAtual:60, estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:50, estoqueReporEm:5, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        { id:'ficha-coca', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:3.5, precoAtual:6, estoqueQtd:2, estoqueMinimo:10, estoqueMaximo:50, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ {id:'cat-vendas', nome:'Vendas de produtos', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      entradas:[], saidas:[], planejado:[],
      clientes:[
        {id:'cliente-josy', nome:'Josy', telefone:'', observacoes:'', criadoEm:new Date().toISOString()},
        {id:'cliente-mae', nome:'Mãe', telefone:'', observacoes:'', criadoEm:new Date().toISOString()}
      ],
      vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes: 8, ano: 2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);

  /* ============ (1) Um único botão "+ Nova entrada" ============ */
  check('Existe um único botão "+ Nova entrada" na tela', await page.evaluate(() => !!document.querySelector('button[onclick="abrirFormLancamento()"]')));
  check('Os antigos botões "Nova venda"/"Nova entrada simples" não existem mais', await page.evaluate(() => !document.querySelector('button[onclick="abrirFormVenda()"]') && !document.querySelector('button[onclick="abrirFormEntrada()"]')));

  /* ============ (2)+(3) Abrir o form, campos e toggle ao escolher item ============ */
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  check('Form tem Data preenchida com hoje', await page.evaluate(() => !!document.getElementById('lc_data').value));
  check('Form tem Semana calculada automaticamente a partir da data (não vazia)', await page.evaluate(() => document.getElementById('lc_semana').value !== ''));
  check('Form tem seletor de Categoria com "Vendas de produtos"', await page.evaluate(() => [...document.getElementById('lc_categoria').options].some(o=>o.textContent==='Vendas de produtos')));
  check('Quantidade e Status ficam ESCONDIDOS antes de escolher um item', await page.evaluate(() => document.getElementById('lc_qtdWrap').style.display==='none' && document.getElementById('lc_statusWrap').style.display==='none'));

  await page.selectOption('#lc_item', 'ficha-pate');
  await page.waitForTimeout(120);
  check('Escolher um item MOSTRA Quantidade e Status', await page.evaluate(() => document.getElementById('lc_qtdWrap').style.display!=='none' && document.getElementById('lc_statusWrap').style.display!=='none'));
  check('Valor é calculado automaticamente (preço de venda 60 x quantidade 1 = 60,00)', await page.evaluate(() => document.getElementById('lc_valor').value === '60.00'));

  /* ============ (4) Alterar quantidade e desconto recalcula o valor sugerido ============ */
  await page.fill('#lc_quantidade', '3');
  await page.waitForTimeout(100);
  check('Mudar a quantidade para 3 recalcula o valor (60 x 3 = 180,00)', await page.evaluate(() => document.getElementById('lc_valor').value === '180.00'));

  await page.fill('#lc_desconto', '20');
  await page.waitForTimeout(100);
  check('Informar desconto de 20 reduz o valor sugerido (180 - 20 = 160,00)', await page.evaluate(() => document.getElementById('lc_valor').value === '160.00'));

  await page.fill('#lc_valor', '150');
  await page.waitForTimeout(80);
  check('O valor continua livremente editável depois do cálculo automático', await page.evaluate(() => document.getElementById('lc_valor').value === '150'));

  /* ============ (7) Aviso de estoque baixo ============ */
  await page.selectOption('#lc_item', 'ficha-coca');
  await page.waitForTimeout(120);
  const textoAvisoCoca = await page.locator('#lc_avisoEstoque').innerText();
  check('Escolher um item com estoque baixo mostra o aviso no form', /estoque atual/i.test(textoAvisoCoca) && /mínimo ou abaixo/i.test(textoAvisoCoca));
  await page.click('button.modal-close');

  /* ============ (5) Salvar COM item: vira venda, desconta estoque, aparece na listagem ============ */
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  await page.fill('#lc_data', '2026-08-03');
  await page.waitForTimeout(80);
  check('Trocar a data recalcula a Semana (03/08/2026 = semana 32)', await page.evaluate(() => document.getElementById('lc_semana').value === '32'));
  await page.selectOption('#lc_categoria', 'cat-vendas');
  await page.selectOption('#lc_item', 'ficha-pate');
  await page.waitForTimeout(100);
  await page.fill('#lc_quantidade', '2');
  await page.selectOption('#lc_clienteId', 'cliente-josy');
  await page.waitForTimeout(80);
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);

  const fichaPateAposVenda = await page.evaluate(() => Store.getFicha('ficha-pate'));
  check('Salvar com item baixa o estoque (20 - 2 = 18)', fichaPateAposVenda.estoqueQtd === 18);
  const vendaCriada = await page.evaluate(() => Store.get().vendas.find(v=>v.clienteId==='cliente-josy'));
  check('Salvar com item cria uma Venda (não uma Entrada solta), vinculada ao cliente escolhido no dropdown', !!vendaCriada && vendaCriada.itens.length===1 && vendaCriada.itens[0].quantidade===2 && vendaCriada.clienteNome==='Josy');

  let textoEntradas = await page.locator('#viewRoot').innerText();
  check('Entrada aparece na listagem com a Semana (32)', /\b32\b/.test(textoEntradas));
  check('Entrada aparece na listagem com o Item (Patê de frango)', /Patê de frango/i.test(textoEntradas));
  check('Entrada aparece na listagem com a Quantidade (2)', /\b2\b/.test(textoEntradas));
  check('Entrada aparece na listagem com o Cliente (Josy)', /Josy/.test(textoEntradas));
  check('Entrada aparece na listagem com a Categoria (Vendas de produtos)', /vendas de produtos/i.test(textoEntradas));

  /* ============ (6) Salvar SEM item: entrada simples, sem mexer em estoque ============ */
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  await page.fill('#lc_valor', '90');
  await page.selectOption('#lc_clienteId', 'cliente-mae');
  await page.fill('#lc_descricao', 'Aporte extra');
  await page.waitForTimeout(80);
  await page.click('button[onclick="salvarLancamento()"]');
  await page.waitForTimeout(150);

  const fichaPateAposEntradaSimples = await page.evaluate(() => Store.getFicha('ficha-pate'));
  check('Entrada sem item NÃO mexe no estoque (continua 18)', fichaPateAposEntradaSimples.estoqueQtd === 18);
  const entradaSimplesCriada = await page.evaluate(() => Store.get().entradas.find(e=>e.clienteNome==='Mãe'));
  check('Entrada sem item é uma Entrada direta (sem vendaId), vinculada ao cliente escolhido no dropdown', !!entradaSimplesCriada && entradaSimplesCriada.vendaId===null && entradaSimplesCriada.valor===90 && entradaSimplesCriada.clienteId==='cliente-mae');

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste pós-7.2 — Nova entrada única, render/UI) ===');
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
