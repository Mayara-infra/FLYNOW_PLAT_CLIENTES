/* =====================================================================
   Pedido da Mayara (lista de ajustes do catálogo, item 3): "incluir
   análises entre semana (no dashboard eu quero também uma análise
   semanal, compare produtos, preços, entradas, saídas, número de
   vendas...)".

   Testa o novo card "Comparativo semanal" do Dashboard: compara a semana
   escolhida no filtro (2026-W34, 17 a 23/08) com a semana imediatamente
   anterior (2026-W33, 10 a 16/08) — entradas, saídas, número de vendas,
   ticket médio ("preços") e o ranking de produtos vendidos em cada uma,
   com a variação % entre as duas.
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
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const catVendas = { id:'cat-vendas', nome:'Vendas balcão', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString() };
    const catDespesa = { id:'cat-despesa', nome:'Despesas gerais', tipo:'saida', grupo:'variavel', criadoEm:new Date().toISOString() };

    const fichaBolo = { id:'ficha-bolo', nome:'Bolo de cenoura', categoria:'Bolos', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:30, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, estoqueReporEm:null, criadoEm:new Date().toISOString() };
    const fichaBrigadeiro = { id:'ficha-brigadeiro', nome:'Brigadeiro', categoria:'Doces', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:5, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, estoqueReporEm:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[fichaBolo, fichaBrigadeiro], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[catVendas, catDespesa],
      // Semana anterior (2026-W33, 10 a 16/08): entradas 500, saídas 100, 2 vendas (85 de faturamento).
      entradas:[
        { id:'e-ant', data:'2026-08-11', valor:500, categoriaId:catVendas.id, descricao:'Semana anterior', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() },
        // Semana atual (2026-W34, 17 a 23/08): entradas 800, saídas 150, 2 vendas (160 de faturamento).
        { id:'e-atual', data:'2026-08-18', valor:800, categoriaId:catVendas.id, descricao:'Semana atual', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() }
      ],
      saidas:[
        { id:'s-ant', data:'2026-08-12', valor:100, categoriaId:catDespesa.id, descricao:'Semana anterior', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() },
        { id:'s-atual', data:'2026-08-19', valor:150, categoriaId:catDespesa.id, descricao:'Semana atual', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() }
      ],
      planejado:[], clientes:[],
      vendas:[
        // Semana anterior: Bolo x2 (60) + Brigadeiro x5 (25) = 85.
        { id:'v-ant-1', data:'2026-08-13', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[{id:'i1',tipo:'produto',fichaId:fichaBolo.id,servicoId:null,quantidade:2,precoUnitario:30}], valorTotal:60, criadoEm:new Date().toISOString() },
        { id:'v-ant-2', data:'2026-08-14', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[{id:'i2',tipo:'produto',fichaId:fichaBrigadeiro.id,servicoId:null,quantidade:5,precoUnitario:5}], valorTotal:25, criadoEm:new Date().toISOString() },
        // Semana atual: Bolo x5 (150) + Brigadeiro x2 (10) = 160.
        { id:'v-atual-1', data:'2026-08-20', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[{id:'i3',tipo:'produto',fichaId:fichaBolo.id,servicoId:null,quantidade:5,precoUnitario:30}], valorTotal:150, criadoEm:new Date().toISOString() },
        { id:'v-atual-2', data:'2026-08-21', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[{id:'i4',tipo:'produto',fichaId:fichaBrigadeiro.id,servicoId:null,quantidade:2,precoUnitario:5}], valorTotal:10, criadoEm:new Date().toISOString() }
      ],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroDashboard = { mes:8, ano:2026 };
    window._semanaDashboard = '2026-W34';
    location.hash = '#/dashboard';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(300);
  let texto = (await page.locator('#viewRoot').innerText());
  let textoUpper = texto.toUpperCase();

  check('Card "Comparativo semanal" aparece no Dashboard', textoUpper.includes('COMPARATIVO SEMANAL'));
  check('Mostra o período da semana anterior (10/08 a 16/08) na descrição do card', texto.includes('10/08/2026') && texto.includes('16/08/2026'));

  check('Entradas da semana atual (800) aparecem', texto.includes('800,00'));
  check('Entradas mostram "era" a da semana anterior (500)', texto.includes('500,00'));
  check('Variação de entradas mostra alta de 60,0%', texto.includes('60,0%'));

  check('Saídas da semana atual (150) aparecem', texto.includes('150,00'));
  check('Variação de saídas mostra alta de 50,0%', texto.includes('50,0%'));

  check('Número de vendas mostra 2 (igual nas duas semanas)', await page.evaluate(() => document.getElementById('cardComparativoSemanal').innerText.includes('2')));
  check('Vendas sem variação (2 nas duas semanas) mostra "sem variação"', textoUpper.includes('SEM VARIAÇÃO'));

  check('Ticket médio da semana atual (R$ 80,00) aparece', texto.includes('80,00'));
  check('Ticket médio da semana anterior (R$ 42,50) aparece como "era"', texto.includes('42,50'));

  check('Tabela de produtos lista "Bolo de cenoura"', textoUpper.includes('BOLO DE CENOURA'));
  check('Tabela de produtos lista "Brigadeiro"', textoUpper.includes('BRIGADEIRO'));
  check('Bolo de cenoura: 5 nesta semana x 2 na anterior (subiu)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardComparativoSemanal table tbody tr')];
    const linha = linhas.find(l => l.innerText.includes('Bolo de cenoura'));
    return !!linha && /\b5\b/.test(linha.children[1].innerText) && /\b2\b/.test(linha.children[2].innerText);
  }));
  check('Brigadeiro: 2 nesta semana x 5 na anterior (caiu)', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardComparativoSemanal table tbody tr')];
    const linha = linhas.find(l => l.innerText.includes('Brigadeiro'));
    return !!linha && /\b2\b/.test(linha.children[1].innerText) && /\b5\b/.test(linha.children[2].innerText);
  }));

  // Trocar pra uma semana sem nenhum lançamento nas duas pontas — o card
  // deve mostrar zero/— normalmente, nunca inventar ou travar.
  await page.evaluate(() => { window._semanaDashboard = '2026-W10'; App.rerender(); });
  await page.waitForTimeout(200);
  check('Semana totalmente vazia: card não trava, mostra "Nenhuma venda registrada..."', (await page.locator('#cardComparativoSemanal').innerText()).includes('Nenhuma venda registrada'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Comparativo semanal no Dashboard) ===');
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
