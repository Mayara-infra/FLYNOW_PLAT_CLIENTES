/* =====================================================================
   Smoke test das telas novas da Etapa 3 (Clientes, Vendas) num navegador
   real — inclui uma interação de verdade com o formulário de registrar
   uma venda, não só leitura de estado injetado.

   ATUALIZAÇÃO (Parte 45.2): o formulário original desta etapa
   (abrirFormVenda/salvarVenda/_venda_addLinha, "Nova venda" com várias
   linhas de item) foi removido do código nesta parte — era código morto
   havia tempos, sem nenhum botão/link chamando-o desde o Ajuste pós-7.2,
   que criou o formulário único "Nova entrada" (abrirFormLancamento/
   salvarLancamento, em js/render-vendas.js) — é esse formulário atual
   que este teste passou a exercitar, mantendo a mesma cobertura de fundo
   (registrar como fiado, depois confirmar recebimento).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  // O Playwright cancela window.confirm() por padrão (retorna false) se ninguém
  // responder — aqui sempre aceitamos, já que o teste está validando o fluxo
  // "positivo" (usuário confirmando a ação), não a confirmação em si.
  page.on('dialog', dialog => dialog.accept());
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    // "_sb" é uma FUNÇÃO declarada no topo de store.js — diferente de "const"/"let"
    // (como App/Store/Auth), funções e "var" no topo do script viram propriedade de
    // "window", então dá pra sobrescrever aqui e simular o Supabase sem precisar de
    // credenciais reais, só para testar o fluxo de salvar/gravar de ponta a ponta.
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

    const ficha1 = { id:'ficha-1', nome:'Salgado de frango', categoria:'Salgados', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:8, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, estoqueReporEm:null, criadoEm:new Date().toISOString() };
    const cliente1 = { id:'cliente-1', nome:'Maria Cliente', telefone:'11988887777', observacoes:'', criadoEm:new Date().toISOString() };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[ficha1], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[cliente1],
      vendas:[{ id:'venda-1', data:'2026-08-05', clienteId:cliente1.id, formaPagamento:'PIX', status:'pago', itens:[{id:'it-1',tipo:'produto',fichaId:ficha1.id,servicoId:null,quantidade:3,precoUnitario:8}], valorTotal:24, criadoEm:new Date().toISOString() }],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    // Nota: a tela de Vendas foi fundida em Entradas (Ajuste 7) — o filtro de
    // mês/ano usado por ela hoje é "_filtroEntradas", não "_filtroVendas".
    window._filtroEntradas = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  for(const rota of ['clientes','vendas']){
    await page.evaluate((r) => { location.hash = '#/' + r; }, rota);
    await page.waitForTimeout(150);
    const texto = await page.locator('#viewRoot').innerText();
    check(`Rota #/${rota} renderiza sem ficar vazia`, texto && texto.trim().length > 0);
  }

  await page.evaluate(() => { location.hash = '#/clientes'; });
  await page.waitForTimeout(150);
  check('Tela Clientes mostra o cliente de teste', (await page.locator('#viewRoot').innerText()).includes('Maria Cliente'));

  await page.evaluate(() => { location.hash = '#/vendas'; });
  await page.waitForTimeout(150);
  const vendasTexto = await page.locator('#viewRoot').innerText();
  check('Tela Vendas mostra a venda de teste (R$ 24,00)', vendasTexto.includes('24,00'));
  check('Tela Vendas mostra o ticket médio', vendasTexto.toUpperCase().includes('TICKET MÉDIO'));
  check('Tela Vendas mostra "Produtos mais vendidos"', vendasTexto.includes('Produtos mais vendidos'));

  // Interação real: abrir "Nova entrada", escolher o produto de teste,
  // conferir que o valor é calculado automaticamente, e salvar como fiado.
  await page.evaluate(() => { abrirFormLancamento(); });
  await page.waitForTimeout(150);
  await page.selectOption('#lc_item', 'ficha-1');
  await page.waitForTimeout(100);
  check('Escolher um produto mostra o campo de quantidade', await page.evaluate(() => document.getElementById('lc_qtdWrap').style.display !== 'none'));

  await page.fill('#lc_quantidade', '2');
  await page.waitForTimeout(80);
  const valorSugerido = await page.evaluate(() => document.getElementById('lc_valor').value);
  check('Valor é calculado automaticamente (2 x R$ 8,00 = 16,00)', parseFloat(valorSugerido) === 16);

  const vendasAntes = await page.evaluate(() => Store.get().vendas.length);
  await page.evaluate(() => { document.getElementById('lc_status').value = 'fiado'; salvarLancamento(); });
  await page.waitForTimeout(150);
  const vendasDepois = await page.evaluate(() => Store.get().vendas.length);
  check('salvarLancamento() registra uma nova venda no Store', vendasDepois === vendasAntes + 1);
  check('venda registrada como fiado não gera Entrada', await page.evaluate(() => {
    const v = Store.get().vendas[0];
    return v.status==='fiado' && !Store.get().entradas.some(e=>e.vendaId===v.id);
  }));

  // Marcar a venda recém-criada (fiado) como recebida, pela UI.
  await page.evaluate(() => { location.hash = '#/vendas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const v = Store.get().vendas.find(v=>v.status==='fiado');
    confirmarRecebimentoVenda(v.id);
  });
  await page.waitForTimeout(150);
  check('Marcar como recebido muda o status e gera Entrada', await page.evaluate(() => {
    const v = Store.get().vendas.find(v=>v.id===Store.get().vendas[0].id);
    return v.status==='pago' && Store.get().entradas.some(e=>e.vendaId===v.id);
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-etapa3.png' });

  console.log('=== RESULTADO (smoke test das telas da Etapa 3) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
