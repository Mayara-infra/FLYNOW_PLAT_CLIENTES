/* =====================================================================
   Fase 4, parte 97 — somar totais em dois lugares que só mostravam linha
   por linha. Pedido da Mayara, com 2 prints:

   1) "Parcelas previstas de contratos" (tela Entradas): "na primeira
      imagem eu quero que o sistema some o valor total das parcelas de
      contratos a receber." O valor já existia como KPI lá em cima da
      tela ("Valor previsto de recebimento do mês"), mas o print que ela
      mandou mostrava só o card da tabela, sem esse KPI — então o total
      passa a aparecer também dentro do próprio card: uma linha "Total
      previsto" no cabeçalho do card e uma linha de total no rodapé da
      tabela.

   2) "Planejado x Realizado": "no planjeado x realizado quero um cartão
      em cima com o valor de entrada e saida planejado e realizado." Novo
      card "Resumo do período" no topo da tela, com 4 KPIs: Entradas
      planejadas, Entradas realizadas, Saídas planejadas, Saídas
      realizadas — somando todas as categorias do mês filtrado.

   Smoke test de tela, num navegador real.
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

    const catVendas = { id:'cat-vendas', nome:'Vendas', tipo:'entrada', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };
    const catAluguel = { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };

    const clienteDemetrio = { id:'cliente-demetrio', nome:'Demetrio Construções', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };
    const clienteSurreal = { id:'cliente-surreal', nome:'Surreal Doces', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };

    // 3 parcelas pendentes caindo em Novembro/2026 — mesmo cenário do
    // print da Mayara (parcelas de contratos diferentes, "a receber").
    const contratoDemetrio = {
      id:'ctr-demetrio', data:'2026-01-01', clienteId:'cliente-demetrio', status:'ativo', dataInicio:null, dataFim:null, observacoes:'', valor:2500,
      parcelas:[{ id:'p-demetrio-1', numero:1, valor:2500, dataPrevista:'2026-11-07', status:'pendente', dataRecebimento:null }],
      criadoEm:new Date().toISOString()
    };
    const contratoSurreal = {
      id:'ctr-surreal', data:'2026-01-01', clienteId:'cliente-surreal', status:'ativo', dataInicio:null, dataFim:null, observacoes:'', valor:566.67,
      parcelas:[{ id:'p-surreal-1', numero:1, valor:566.67, dataPrevista:'2026-11-15', status:'pendente', dataRecebimento:null }],
      criadoEm:new Date().toISOString()
    };
    // Uma parcela de Dezembro NÃO deve entrar no total de Novembro.
    const contratoForaDoMes = {
      id:'ctr-fora-mes', data:'2026-01-01', clienteId:null, status:'ativo', dataInicio:null, dataFim:null, observacoes:'', valor:999,
      parcelas:[{ id:'p-fora-mes-1', numero:1, valor:999, dataPrevista:'2026-12-01', status:'pendente', dataRecebimento:null }],
      criadoEm:new Date().toISOString()
    };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ catVendas, catAluguel ],
      // Realizado: 1.000,00 de entrada (Vendas) e 300,00 de saída (Aluguel) em Novembro/2026.
      entradas:[{ id:'ent-1', data:'2026-11-05', valor:1000, categoriaId:'cat-vendas', formaPagamento:'PIX', clienteNome:'', clienteId:null, vendaId:null, contratoId:null, descricao:'', criadoEm:new Date().toISOString() }],
      saidas:[{ id:'sai-1', data:'2026-11-05', valor:300, categoriaId:'cat-aluguel', formaPagamento:'PIX', descricao:'', criadoEm:new Date().toISOString() }],
      // Planejado: 1.500,00 de entrada (Vendas) e 200,00 de saída (Aluguel) em Novembro/2026.
      planejado:[
        { id:'plan-vendas', categoriaId:'cat-vendas', mes:11, ano:2026, valorEstimado:1500 },
        { id:'plan-aluguel', categoriaId:'cat-aluguel', mes:11, ano:2026, valorEstimado:200 }
      ],
      comprasCartao:[], cartoes:[],
      clientes:[clienteDemetrio, clienteSurreal], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[contratoDemetrio, contratoSurreal, contratoForaDoMes],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes:11, ano:2026 };
    window._filtroPlanejado = { mes:11, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Tela Entradas — total das parcelas previstas ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);
  const textoEntradas = await page.locator('#viewRoot').innerText();

  check('As 3 parcelas de contrato aparecem na tela (Demetrio, Surreal)', /Demetrio Constru/.test(textoEntradas) && /Surreal Doces/.test(textoEntradas));
  check('A parcela de Dezembro (fora do mês filtrado) NÃO aparece na lista', !/999,00/.test(textoEntradas));
  check('O card "Parcelas previstas de contratos" mostra o total somado (2.500,00 + 566,67 = 3.066,67) no cabeçalho do card', await page.evaluate(() => {
    const card = document.getElementById('cardParcelasPrevistas');
    return card && /Total previsto/.test(card.innerText) && /3\.066,67/.test(card.innerText);
  }));
  check('A tabela de parcelas previstas tem uma linha de total no rodapé (tfoot) com o mesmo valor', await page.evaluate(() => {
    const card = document.getElementById('cardParcelasPrevistas');
    const tfoot = card ? card.querySelector('tfoot') : null;
    return !!tfoot && /TOTAL PREVISTO/.test(tfoot.textContent) && /3\.066,67/.test(tfoot.textContent);
  }));

  /* ============ (2) Planejado x Realizado — card "Resumo do período" ============ */
  await page.evaluate(() => { location.hash = '#/planejado'; });
  await page.waitForTimeout(200);
  const textoPlanejado = await page.locator('#viewRoot').innerText();

  check('Aparece o título "Resumo do período" no topo da tela', /Resumo do per.odo/i.test(textoPlanejado));
  check('Mostra o total de Entradas planejadas (1.500,00)', /Entradas planejadas[\s\S]{0,20}1\.500,00/i.test(textoPlanejado));
  check('Mostra o total de Entradas realizadas (1.000,00)', /Entradas realizadas[\s\S]{0,20}1\.000,00/i.test(textoPlanejado));
  check('Mostra o total de Saídas planejadas (200,00)', /Saídas planejadas[\s\S]{0,20}200,00/i.test(textoPlanejado));
  check('Mostra o total de Saídas realizadas (300,00)', /Saídas realizadas[\s\S]{0,20}300,00/i.test(textoPlanejado));

  check('O resumo aparece ANTES da tabela categoria-a-categoria (no topo da tela)', await page.evaluate(() => {
    const root = document.getElementById('viewRoot');
    const cards = [...root.querySelectorAll('.card')];
    const resumo = cards.find(c=>/Resumo do per.odo/i.test(c.innerText));
    const tabela = cards.find(c=>c.querySelector('table.data-table') && /Categoria/i.test(c.innerText) && c!==resumo);
    return !!resumo && !!tabela && cards.indexOf(resumo) < cards.indexOf(tabela);
  }));

  check('Como a saída realizada (300) ficou acima da planejada (200), os cartões de Saída ficam com destaque de atenção (classe "warn")', await page.evaluate(() => {
    const root = document.getElementById('viewRoot');
    const tiles = [...root.querySelectorAll('.kpi-tile')].filter(t=>/Sa.da/i.test(t.innerText));
    return tiles.length>0 && tiles.every(t=>t.classList.contains('warn'));
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Totais em Parcelas Previstas + Resumo do período em Planejado x Realizado, Fase 4 parte 97) ===');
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
