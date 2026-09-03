/* =====================================================================
   Smoke test (navegador real) do botão "📄 Emitir relatório" de Fluxo de
   Caixa em PDF (Entradas/Saídas já cadastradas no sistema) — pedido da
   usuária: "quero que inclua tambem um botão para eu puxar o relatorio
   do dia de entradas e saidas, e do mês. e tambem na aba de dashboard",
   e no ajuste seguinte: "quero que ele deixe eu escolher o dia do
   relatorio ou do periodo que eu quero emitir".

   Importante: isto é o CAMINHO INVERSO do botão "⬆️ Importar relatório"
   (js/import-fluxocaixa.js, que traz dados de FORA pra dentro) — aqui o
   sistema gera um PDF com os dados que JÁ estão cadastrados no FLYNOW
   GESTÃO, pra um dia específico ou qualquer período escolhido.

   O botão único "📄 Emitir relatório" abre um modal (abrirEmitirRelatorioFluxoCaixa)
   com dois campos de data (De/Até) — pré-preenchidos com hoje — e dois
   atalhos ("Hoje" e "Este mês") pra preencher rápido, além de aceitar
   qualquer intervalo digitado à mão. O motor de geração continua sendo
   `gerarPDFFluxoCaixa(dataInicio, dataFim, tituloPeriodo)`.

   Para verificar o conteúdo do PDF sem depender de parsear o binário
   gerado (nem disparar um download real no navegador headless), o
   construtor `jsPDF` é interceptado antes de cada geração: toda chamada
   a `doc.text(...)` é capturada num array, e `doc.save(...)` é
   substituído por um "no-op" que só guarda o nome do arquivo — assim dá
   pra conferir os textos/valores reais que iriam pro PDF.

   Cobre:
   1. Botão "📄 Emitir relatório" existe em Entradas, Saídas e Dashboard.
   2. O modal abre com os campos De/Até pré-preenchidos com a data de hoje.
   3. Atalho "Este mês" preenche o período com o primeiro/último dia do
      mês selecionado na tela que abriu o modal.
   4. Gerar com "Este mês": inclui os lançamentos de hoje (mesmo mês) e
      exclui o lançamento de um mês diferente; nome do arquivo cobre o
      mês inteiro.
   5. Reabrir e usar o atalho "Hoje": inclui só os lançamentos de HOJE
      (soma bate) e exclui o lançamento de outro mês/dia; nome do
      arquivo usa a mesma data de início e fim.
   6. Período PERSONALIZADO digitado à mão (nem "hoje" nem "o mês
      inteiro" — o pedido literal dela): escolher exatamente o dia do
      lançamento de um mês diferente inclui só aquele lançamento.
   7. Data final antes da inicial mostra aviso e não gera PDF.
   8. Gerar relatório de um período sem nenhum lançamento mostra aviso
      em vez de gerar um PDF vazio silenciosamente.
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

  // Datas de teste calculadas a partir de "hoje" (não hardcoded), pra nunca ficar frágil por causa da data do sistema.
  const datas = await page.evaluate(() => {
    const hoje = new Date();
    const hojeIso = hoje.toISOString().substring(0,10);
    const mesAnterior = new Date(hoje.getFullYear(), hoje.getMonth()-1, 15); // dia 15 do mês anterior, nunca dá overflow de mês
    const mesAnteriorIso = mesAnterior.toISOString().substring(0,10);
    return { hojeIso, mesAnteriorIso, mes: hoje.getMonth()+1, ano: hoje.getFullYear() };
  });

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
      insumos:[], fichas:[], categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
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

  // Semeia: 1 entrada + 1 saída de HOJE, e 1 entrada de um dia de um mês diferente
  // (não pode aparecer em "hoje" nem em "este mês" — só quando o período
  // personalizado escolhido à mão cobrir exatamente aquele dia).
  await page.evaluate(({ hojeIso, mesAnteriorIso }) => {
    Store.addEntrada({ data: hojeIso, valor: 150, formaPagamento:'PIX', clienteNome:'Cliente Teste' });
    Store.addSaida({ data: hojeIso, valor: 40, formaPagamento:'Dinheiro', fornecedor:'Fornecedor Teste' });
    Store.addEntrada({ data: mesAnteriorIso, valor: 999, formaPagamento:'Dinheiro', clienteNome:'Não deve aparecer' });
  }, datas);

  // Intercepta jsPDF: captura todo texto escrito e o nome do arquivo "salvo", sem disparar download real.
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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Botão "Emitir relatório" existe em Entradas, Saídas e Dashboard ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  check('Entradas: botão "Emitir relatório" existe', await page.evaluate(() => !!document.querySelector('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]')));

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  check('Saídas: botão "Emitir relatório" existe', await page.evaluate(() => !!document.querySelector('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]')));

  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(150);
  check('Dashboard: botão "Emitir relatório" existe', await page.evaluate(() => !!document.querySelector('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]')));

  /* ============ (2) O modal abre com os campos pré-preenchidos com hoje ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  await page.click('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]');
  await page.waitForTimeout(100);
  const datasIniciais = await page.evaluate(() => ({
    inicio: document.getElementById('rel_fc_inicio').value,
    fim: document.getElementById('rel_fc_fim').value
  }));
  check('Modal abre com "De" preenchido com hoje', datasIniciais.inicio === datas.hojeIso);
  check('Modal abre com "Até" preenchido com hoje', datasIniciais.fim === datas.hojeIso);

  /* ============ (3)+(4) Atalho "Este mês" + gerar ============ */
  await page.click('button:has-text("Este mês")');
  await page.waitForTimeout(50);
  const datasEsteMes = await page.evaluate(() => ({
    inicio: document.getElementById('rel_fc_inicio').value,
    fim: document.getElementById('rel_fc_fim').value
  }));
  check('Atalho "Este mês" preenche do 1º dia do mês', datasEsteMes.inicio === `${datas.ano}-${String(datas.mes).padStart(2,'0')}-01`);
  check('Atalho "Este mês" preenche até o último dia do mês', /-\d{2}$/.test(datasEsteMes.fim) && datasEsteMes.fim.startsWith(`${datas.ano}-${String(datas.mes).padStart(2,'0')}-`));

  await page.click('button:has-text("Gerar PDF")');
  await page.waitForTimeout(100);
  const pdfMes = await page.evaluate(() => window.__ultimoPdfCapturado);
  const textoMes = pdfMes ? pdfMes.textos.join(' | ') : '';
  check('Relatório do mês: gerou um PDF (save foi chamado)', !!pdfMes);
  check('Relatório do mês: inclui a entrada de hoje (R$ 150,00 aparece)', /150,00/.test(textoMes));
  check('Relatório do mês: inclui a saída de hoje (R$ 40,00 aparece)', /40,00/.test(textoMes));
  check('Relatório do mês: NÃO inclui o lançamento do mês anterior (999,00 não aparece)', !/999,00/.test(textoMes));
  check('Relatório do mês: nome do arquivo cobre o mês inteiro (primeiro ao último dia)', pdfMes && /_a_\d{4}-\d{2}-\d{2}\.pdf$/.test(pdfMes.filename) && !pdfMes.filename.includes(datas.hojeIso+'_a_'+datas.hojeIso));

  /* ============ (5) Reabrir e usar o atalho "Hoje" ============ */
  await page.evaluate(() => { window.__ultimoPdfCapturado = null; });
  await page.click('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]');
  await page.waitForTimeout(100);
  // simula ter mexido nos campos antes (preenche com uma data qualquer) pra confirmar que "Hoje" sobrescreve
  await page.fill('#rel_fc_inicio', '2000-01-01');
  await page.fill('#rel_fc_fim', '2000-01-31');
  await page.click('button:has-text("Hoje")');
  await page.waitForTimeout(50);
  const datasHoje = await page.evaluate(() => ({
    inicio: document.getElementById('rel_fc_inicio').value,
    fim: document.getElementById('rel_fc_fim').value
  }));
  check('Atalho "Hoje" preenche De e Até com a data de hoje', datasHoje.inicio === datas.hojeIso && datasHoje.fim === datas.hojeIso);

  await page.click('button:has-text("Gerar PDF")');
  await page.waitForTimeout(100);
  const pdfDia = await page.evaluate(() => window.__ultimoPdfCapturado);
  const textoDia = pdfDia ? pdfDia.textos.join(' | ') : '';
  check('Relatório do dia: gerou um PDF (save foi chamado)', !!pdfDia);
  check('Relatório do dia: mostra o total de entradas certo (R$ 150,00)', /150,00/.test(textoDia));
  check('Relatório do dia: mostra o total de saídas certo (R$ 40,00)', /40,00/.test(textoDia));
  check('Relatório do dia: mostra o resultado certo (150 - 40 = R$ 110,00)', /110,00/.test(textoDia));
  check('Relatório do dia: NÃO inclui o lançamento de outro mês (999,00 não aparece)', !/999,00/.test(textoDia));
  check('Relatório do dia: nome do arquivo usa a mesma data de início e fim (é um único dia)', pdfDia && new RegExp(`fluxo-de-caixa-flynow-${datas.hojeIso}_a_${datas.hojeIso}\\.pdf`).test(pdfDia.filename));

  /* ============ (6) Período PERSONALIZADO — o pedido literal dela ("escolher o dia ou o período") ============ */
  await page.evaluate(() => { window.__ultimoPdfCapturado = null; });
  await page.click('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]');
  await page.waitForTimeout(100);
  await page.fill('#rel_fc_inicio', datas.mesAnteriorIso);
  await page.fill('#rel_fc_fim', datas.mesAnteriorIso);
  await page.click('button:has-text("Gerar PDF")');
  await page.waitForTimeout(100);
  const pdfPersonalizado = await page.evaluate(() => window.__ultimoPdfCapturado);
  const textoPersonalizado = pdfPersonalizado ? pdfPersonalizado.textos.join(' | ') : '';
  check('Período personalizado: gerou um PDF pro dia escolhido à mão (não é "hoje" nem "este mês")', !!pdfPersonalizado);
  check('Período personalizado: inclui o lançamento daquele dia específico (R$ 999,00)', /999,00/.test(textoPersonalizado));
  check('Período personalizado: NÃO inclui os lançamentos de hoje (150,00 não aparece)', !/150,00/.test(textoPersonalizado));
  check('Período personalizado: nome do arquivo usa a data escolhida', pdfPersonalizado && new RegExp(`fluxo-de-caixa-flynow-${datas.mesAnteriorIso}_a_${datas.mesAnteriorIso}\\.pdf`).test(pdfPersonalizado.filename));

  /* ============ (7) Data final antes da inicial: avisa e não gera ============ */
  await page.evaluate(() => { window.__ultimoPdfCapturado = null; });
  await page.click('button[onclick^="abrirEmitirRelatorioFluxoCaixa("]');
  await page.waitForTimeout(100);
  await page.fill('#rel_fc_inicio', datas.hojeIso);
  await page.fill('#rel_fc_fim', datas.mesAnteriorIso);
  await page.click('button:has-text("Gerar PDF")');
  await page.waitForTimeout(100);
  const pdfInvalido = await page.evaluate(() => window.__ultimoPdfCapturado);
  const toastInvalido = await page.evaluate(() => document.getElementById('toast').textContent);
  check('Data final antes da inicial: NÃO gera PDF', !pdfInvalido);
  check('Data final antes da inicial: avisa com uma mensagem clara', /data final não pode ser antes/i.test(toastInvalido));
  // Selector escopado a #modalGeralBox (não só "button:has-text('Cancelar')" solto):
  // desde a exclusão em massa de Entradas/Saídas, a tela por trás do modal também
  // tem um botão "Cancelar seleção", que um seletor sem escopo acabaria pegando
  // primeiro (e ele fica invisível enquanto nada está selecionado, travando o clique).
  await page.click('#modalGeralBox .modal-close, #modalGeralBox button:has-text("Cancelar")');
  await page.waitForTimeout(100);

  /* ============ (8) Período sem nenhum lançamento avisa em vez de gerar PDF vazio ============ */
  await page.evaluate(() => { window.__ultimoPdfCapturado = null; });
  await page.evaluate(() => { gerarPDFFluxoCaixa('2000-02-01', '2000-02-28', 'Fevereiro/2000 (sem dados)'); });
  await page.waitForTimeout(100);
  const pdfVazio = await page.evaluate(() => window.__ultimoPdfCapturado);
  const toastVazio = await page.evaluate(() => document.getElementById('toast').textContent);
  check('Período sem lançamento nenhum: NÃO gera PDF', !pdfVazio);
  check('Período sem lançamento nenhum: avisa com uma mensagem clara', /nenhuma entrada ou sa[ií]da/i.test(toastVazio));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Relatório de Fluxo de Caixa em PDF — baixar dados do sistema, render/UI) ===');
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
