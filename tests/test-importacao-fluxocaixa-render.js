/* =====================================================================
   Smoke test (navegador real) da importação de relatório de Fluxo de
   Caixa (Entradas/Saídas de outro sistema) — pedido da usuária: "eu
   quero que algum botão no sistema de fluxo de caixa onde eu posso
   colocar o relatorio de entradas e saidas (que pode ser de outro
   sistema) e cadastrar automaticamente no nosso sistema, com todos os
   dados".

   O PDF sintético usado aqui reproduz o MESMO layout ("Relatório de
   Vendas" / linha "ID Data Hora Cliente FormaPagamento Total Itens
   Status") do relatório real que a usuária mandou (validado à parte
   contra o arquivo real dela, ver notas do projeto) — gerado agora com
   jsPDF (já vendorizado em vendor/jspdf.umd.min.js) pra não precisar
   guardar o PDF de um cliente real dentro do repositório de testes.

   Cobre:
   1. Botão "⬆️ Importar relatório" existe em Entradas e em Saídas.
   2. Upload de PDF no layout validado vai direto pra conferência (sem
      passar por mapeamento de colunas).
   3. Conferência: linha "Paga" vem marcada pra importar, linha com
      status diferente (ex: "Cancelada") vem desmarcada; o total lido
      do PDF bate com a soma das linhas.
   4. Confirmar a importação cria só as entradas marcadas, com data,
      valor, forma de pagamento e cliente ("(não informado)" quando o
      relatório não identifica) corretos.
   5. Reimportar um PDF com as MESMAS referências (ID), mas valores
      corrigidos, detecta as linhas já cadastradas, vem marcadas por
      padrão (ajuste: "não duplique, substitua") e ATUALIZA os
      lançamentos existentes com os dados novos, sem duplicar nada.
   6. Upload de CSV com coluna "Tipo" cai na tela de mapeamento, com
      auto-mapeamento correto; a conferência já usa o Tipo de cada
      linha (entrada/saída) em vez de assumir um tipo fixo pro arquivo.
   7. CSV sem coluna "Tipo" oferece um tipo padrão pra todas as linhas.
   8. Dá pra corrigir o Tipo de uma linha e desmarcar "Importar" antes
      de confirmar — nada é importado sem revisão.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { jsPDF } = require(path.join(__dirname, '..', 'vendor', 'jspdf.umd.min.js'));

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flynow-import-fc-'));

  // ---- Gera um PDF sintético no layout "Relatório de Vendas" já validado ----
  // 2 linhas "Paga" (uma com cliente identificado, outra sem — "N.I." vira
  // "(não informado)") + 1 linha "Cancelada" (não deve entrar marcada por
  // padrão). Total declarado = soma exata das 3 linhas, pra testar o
  // selo de conferência (checksum) batendo.
  const doc = new jsPDF();
  doc.text('Relatorio de Vendas', 10, 10);
  doc.text('ID Data Hora Cliente Forma de pagamento Total Itens Status', 10, 20);
  doc.text('81668 30/08/2026 00:03 N.I. Dinheiro R$ 59,90 1 Paga', 10, 30);
  doc.text('81700 31/08/2026 12:00 Maria Souza PIX R$ 120,00 2 Paga', 10, 40);
  doc.text('81750 01/09/2026 09:00 N.I. Cartao de Credito R$ 45,50 3 Cancelada', 10, 50);
  doc.text('Total em Vendas: R$ 225,40', 10, 60);
  const pdfPath = path.join(tmpDir, 'relatorio-vendas-teste.pdf');
  fs.writeFileSync(pdfPath, Buffer.from(doc.output('arraybuffer')));

  // ---- PDF "corrigido" (ajuste "não duplique, substitua"): MESMAS referências
  //      (81668 e 81700) do relatório acima, mas com valor/forma/cliente
  //      DIFERENTES — simula a usuária reimportando uma versão corrigida do
  //      mesmo relatório do dia. A linha 81750 (Cancelada) não aparece de novo
  //      de propósito, pra provar que a atualização não depende de reimportar
  //      o arquivo inteiro linha por linha. ----
  const docCorrigido = new jsPDF();
  docCorrigido.text('Relatorio de Vendas', 10, 10);
  docCorrigido.text('ID Data Hora Cliente Forma de pagamento Total Itens Status', 10, 20);
  docCorrigido.text('81668 30/08/2026 00:03 N.I. Dinheiro R$ 65,00 1 Paga', 10, 30);
  docCorrigido.text('81700 31/08/2026 12:00 Maria Souza Correa PIX R$ 125,00 2 Paga', 10, 40);
  docCorrigido.text('Total em Vendas: R$ 190,00', 10, 50);
  const pdfCorrigidoPath = path.join(tmpDir, 'relatorio-vendas-corrigido-teste.pdf');
  fs.writeFileSync(pdfCorrigidoPath, Buffer.from(docCorrigido.output('arraybuffer')));

  // ---- Gera um PDF sintético no layout "Entradas e Saídas Listagem"
  //      (extrato do dia, entrada e saída juntas, saída com valor NEGATIVO
  //      no arquivo de origem — o sistema precisa guardar como positivo) ----
  const doc2 = new jsPDF();
  doc2.text('Entradas e Saídas Listagem', 10, 10);
  doc2.text('ID Data Referencia Valor Tipo', 10, 20);
  doc2.text('9001 01/09/2026 08:00 Abertura Caixa R$ 0,00 aberturacaixa', 10, 30);
  doc2.text('9002 01/09/2026 09:00 Venda R$ 100,00 venda', 10, 40);
  doc2.text('9003 01/09/2026 09:30 Sangria R$ -30,00 Saida', 10, 50);
  doc2.text('9004 01/09/2026 20:00 Fechamento Caixa R$ 70,00 fechamentocaixa', 10, 60);
  doc2.text('Entradas: R$100,00', 10, 70);
  doc2.text('Saidas: R$-30,00', 10, 80);
  const pdfListagemPath = path.join(tmpDir, 'listagem-diaria-teste.pdf');
  fs.writeFileSync(pdfListagemPath, Buffer.from(doc2.output('arraybuffer')));

  // ---- Gera um CSV com coluna de Tipo (Entrada/Saída), pra testar o
  //      mapeamento de planilha e o roteamento por linha ----
  const csvComTipo = path.join(tmpDir, 'fluxo-com-tipo.csv');
  fs.writeFileSync(csvComTipo,
    'Data,Valor,Tipo,Forma de pagamento,Cliente/Fornecedor,ID\n' +
    '02/09/2026,80,Venda,Dinheiro,Joao Cliente,ext-9001\n' +
    '02/09/2026,35,Saida,PIX,Fornecedor ABC,ext-9002\n',
    'utf8'
  );

  // ---- Gera um CSV SEM coluna de Tipo, pra testar o seletor de "tipo padrão" ----
  const csvSemTipo = path.join(tmpDir, 'fluxo-sem-tipo.csv');
  fs.writeFileSync(csvSemTipo,
    'Data,Valor,Forma de pagamento,Cliente/Fornecedor\n' +
    '03/09/2026,15,Dinheiro,Cliente Y\n',
    'utf8'
  );

  // ---- CSV só de saída, num mês DIFERENTE do mês atual (calculado a partir de
  //      "hoje", nunca fixo) — pra testar o ajuste de navegação/filtro: importar
  //      a partir da tela de Saídas precisa voltar pra Saídas (não Entradas) e
  //      já mostrar o mês do lançamento importado, mesmo que seja diferente do
  //      mês que a tela de Saídas estava mostrando antes de abrir o import.
  const hojeNode = new Date();
  const mesAnteriorNode = new Date(hojeNode.getFullYear(), hojeNode.getMonth()-1, 10);
  const mesAnteriorBr = `${String(mesAnteriorNode.getDate()).padStart(2,'0')}/${String(mesAnteriorNode.getMonth()+1).padStart(2,'0')}/${mesAnteriorNode.getFullYear()}`;
  const mesAnteriorInfo = { mes: mesAnteriorNode.getMonth()+1, ano: mesAnteriorNode.getFullYear() };
  const csvSaidaNav = path.join(tmpDir, 'fluxo-saida-navegacao.csv');
  fs.writeFileSync(csvSaidaNav,
    'Data,Valor,Tipo,Forma de pagamento,Cliente/Fornecedor,ID\n' +
    `${mesAnteriorBr},77,Saida,Dinheiro,Fornecedor Nav,ext-nav-saida\n`,
    'utf8'
  );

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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Botão existe em Entradas e Saídas, cada um avisando a tela de origem ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  check('Botão "Importar relatório" existe na tela de Entradas', await page.evaluate(() => !!document.querySelector('button[onclick="abrirImportarFluxoCaixa(\'entradas\')"]')));

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  check('Botão "Importar relatório" existe na tela de Saídas', await page.evaluate(() => !!document.querySelector('button[onclick="abrirImportarFluxoCaixa(\'saidas\')"]')));

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);

  /* ============ (2)+(3) Upload do PDF sintético — vai direto pra conferência ============ */
  await page.evaluate(() => abrirImportarFluxoCaixa('entradas'));
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_fc_arquivo', pdfPath);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'conferencia', { timeout: 10000 });

  const conferenciaPdf = await page.evaluate(() => {
    const st = window._importarFluxoCaixa;
    return {
      origem: st.origem,
      qtdLinhas: st.linhasNormalizadas.length,
      declaredTotalEntrada: st.declaredTotalEntrada,
      linhas: st.linhasNormalizadas.map(l => ({ ref: l.referenciaExterna, status: l.status, incluir: l.incluir, nome: l.nome, tipo: l.tipo }))
    };
  });
  check('PDF: pulou a tela de mapeamento e foi direto pra conferência', conferenciaPdf.origem === 'pdf');
  check('PDF: as 3 linhas do relatório foram reconhecidas', conferenciaPdf.qtdLinhas === 3);
  check('PDF: total declarado no rodapé foi lido (225,40)', Math.abs(conferenciaPdf.declaredTotalEntrada - 225.40) < 0.001);
  const linhaPaga1 = conferenciaPdf.linhas.find(l=>l.ref==='81668');
  const linhaPaga2 = conferenciaPdf.linhas.find(l=>l.ref==='81700');
  const linhaCancelada = conferenciaPdf.linhas.find(l=>l.ref==='81750');
  check('PDF: linha "Paga" sem cliente identificado vem marcada e como "(não informado)"', linhaPaga1 && linhaPaga1.incluir === true && linhaPaga1.nome === '(não informado)');
  check('PDF: linha "Paga" com cliente identificado vem marcada e com o nome certo', linhaPaga2 && linhaPaga2.incluir === true && linhaPaga2.nome === 'Maria Souza');
  check('PDF: linha "Cancelada" vem DESMARCADA por padrão (não conta como receita automaticamente)', linhaCancelada && linhaCancelada.incluir === false);
  check('PDF: linhas do relatório de Vendas entram como Entrada', conferenciaPdf.linhas.every(l=>l.tipo==='entrada'));

  const textoConferenciaPdf = await page.locator('#modalGeralBox').innerText();
  check('Tela de conferência mostra que os valores batem (checksum)', /os valores batem/i.test(textoConferenciaPdf));
  check('Tela de conferência avisa sobre a linha com status diferente de Paga', /status diferente/i.test(textoConferenciaPdf));

  /* ============ (4) Confirmar importação do PDF (só as 2 linhas "Paga" marcadas) ============ */
  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  const textoResultadoPdf = await page.locator('#modalGeralBox').innerText();
  check('Resultado do PDF: 2 entradas importadas', /2\s*entrada\(s\) importada/i.test(textoResultadoPdf));
  check('Resultado do PDF: 1 linha ficou de fora por não estar marcada', /1\s*linha\(s\) ficaram de fora/i.test(textoResultadoPdf));

  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);

  const entradasAposPdf = await page.evaluate(() => Store.get().entradas.map(e=>({
    ref: e.referenciaExterna, data: e.data, valor: e.valor, formaPagamento: e.formaPagamento, clienteNome: e.clienteNome
  })));
  check('Store: só 2 entradas foram criadas pelo PDF (a Cancelada ficou de fora)', entradasAposPdf.length === 2);
  const entradaSemNome = entradasAposPdf.find(e=>e.ref==='81668');
  check('Store: entrada sem cliente identificado tem data/valor/forma corretos', entradaSemNome && entradaSemNome.data==='2026-08-30' && entradaSemNome.valor===59.9 && entradaSemNome.formaPagamento==='Dinheiro' && entradaSemNome.clienteNome==='(não informado)');
  const entradaComNome = entradasAposPdf.find(e=>e.ref==='81700');
  check('Store: entrada com cliente identificado tem os dados corretos', entradaComNome && entradaComNome.data==='2026-08-31' && entradaComNome.valor===120 && entradaComNome.clienteNome==='Maria Souza');
  check('Store: a linha "Cancelada" não virou entrada', !entradasAposPdf.some(e=>e.ref==='81750'));

  /* ============ (5) Reimportar um PDF CORRIGIDO com as mesmas referências — ajuste "não duplique, substitua" ============ */
  await page.evaluate(() => abrirImportarFluxoCaixa());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_fc_arquivo', pdfCorrigidoPath);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'conferencia', { timeout: 10000 });
  const conferenciaReimport = await page.evaluate(() => window._importarFluxoCaixa.linhasNormalizadas.map(l=>({ ref:l.referenciaExterna, duplicado:l.duplicado, incluir:l.incluir })));
  const dup1 = conferenciaReimport.find(l=>l.ref==='81668');
  const dup2 = conferenciaReimport.find(l=>l.ref==='81700');
  check('Reimportação: linhas já cadastradas vêm marcadas como "duplicado" mas MARCADAS pra importar (serão atualizadas, não puladas)', dup1 && dup1.duplicado===true && dup1.incluir===true && dup2 && dup2.duplicado===true && dup2.incluir===true);
  const textoReimport = await page.locator('#modalGeralBox').innerText();
  check('Tela de conferência avisa que as linhas já existentes serão atualizadas (não duplicadas)', /já existem no sistema/i.test(textoReimport) && /ser[aá] atualizado/i.test(textoReimport));

  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  const textoResultadoReimport = await page.locator('#modalGeralBox').innerText();
  check('Reimportação: nenhuma entrada NOVA foi criada (0 importada)', !/\d+\s*entrada\(s\) importada/i.test(textoResultadoReimport));
  check('Reimportação: o resultado avisa que 2 entradas existentes foram atualizadas', /2\s*entrada\(s\) já existente\(s\) foram ATUALIZADA/i.test(textoResultadoReimport));
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  const entradasAposReimport = await page.evaluate(() => Store.get().entradas.map(e=>({ ref:e.referenciaExterna, valor:e.valor, formaPagamento:e.formaPagamento, clienteNome:e.clienteNome })));
  check('Reimportar com referências repetidas não duplicou nenhum lançamento (continua só 2)', entradasAposReimport.length === 2);
  const entrada81668Corrigida = entradasAposReimport.find(e=>e.ref==='81668');
  const entrada81700Corrigida = entradasAposReimport.find(e=>e.ref==='81700');
  check('A entrada 81668 foi SUBSTITUÍDA pelos dados do relatório corrigido (valor novo)', entrada81668Corrigida && entrada81668Corrigida.valor===65 && entrada81668Corrigida.formaPagamento==='Dinheiro');
  check('A entrada 81700 foi SUBSTITUÍDA pelos dados do relatório corrigido (valor e nome do cliente novos)', entrada81700Corrigida && entrada81700Corrigida.valor===125 && entrada81700Corrigida.clienteNome==='Maria Souza Correa');

  /* ============ (6) Upload de CSV com coluna Tipo — mapeamento + roteamento por linha ============ */
  await page.evaluate(() => abrirImportarFluxoCaixa());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_fc_arquivo', csvComTipo);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'mapeamento', { timeout: 10000 });

  const mapeamentoCsv = await page.evaluate(() => {
    const valorSelecionado = (campo) => {
      const sel = document.getElementById('imp_fc_map_'+campo);
      return sel ? sel.options[sel.selectedIndex].textContent : null;
    };
    return {
      data: valorSelecionado('data'), valor: valorSelecionado('valor'), tipo: valorSelecionado('tipo'),
      formaPagamento: valorSelecionado('formaPagamento'), nome: valorSelecionado('nome'), referenciaExterna: valorSelecionado('referenciaExterna')
    };
  });
  check('CSV com Tipo: auto-mapeamento identificou a coluna Data', mapeamentoCsv.data==='Data');
  check('CSV com Tipo: auto-mapeamento identificou a coluna Valor', mapeamentoCsv.valor==='Valor');
  check('CSV com Tipo: auto-mapeamento identificou a coluna Tipo', mapeamentoCsv.tipo==='Tipo');
  check('CSV com Tipo: auto-mapeamento identificou Forma de pagamento', mapeamentoCsv.formaPagamento==='Forma de pagamento');
  check('CSV com Tipo: auto-mapeamento identificou Cliente/Fornecedor', mapeamentoCsv.nome==='Cliente/Fornecedor');
  check('CSV com Tipo: auto-mapeamento identificou a coluna de ID/Referência', mapeamentoCsv.referenciaExterna==='ID');

  await page.click('button:has-text("Continuar")');
  await page.waitForTimeout(150);
  const conferenciaCsv = await page.evaluate(() => window._importarFluxoCaixa.linhasNormalizadas.map(l=>({ ref:l.referenciaExterna, tipo:l.tipo, valor:l.valor, nome:l.nome })));
  const linhaVenda = conferenciaCsv.find(l=>l.ref==='ext-9001');
  const linhaSaida = conferenciaCsv.find(l=>l.ref==='ext-9002');
  check('CSV com Tipo: linha "Venda" foi classificada como Entrada', linhaVenda && linhaVenda.tipo==='entrada');
  check('CSV com Tipo: linha "Saida" foi classificada como Saída', linhaSaida && linhaSaida.tipo==='saida');

  /* ============ (8) Corrigir o Tipo de uma linha manualmente antes de importar ============ */
  await page.evaluate(() => {
    const idxVenda = window._importarFluxoCaixa.linhasNormalizadas.findIndex(l=>l.referenciaExterna==='ext-9001');
    _importarFluxoCaixa_mudarTipoLinha(idxVenda, 'saida'); // corrige manualmente pra Saída
  });
  const tipoCorrigido = await page.evaluate(() => window._importarFluxoCaixa.linhasNormalizadas.find(l=>l.referenciaExterna==='ext-9001').tipo);
  check('Dá pra corrigir manualmente o Tipo de uma linha na conferência', tipoCorrigido==='saida');
  // devolve pro estado original (Entrada) pra não afetar a checagem de roteamento abaixo
  await page.evaluate(() => {
    const idxVenda = window._importarFluxoCaixa.linhasNormalizadas.findIndex(l=>l.referenciaExterna==='ext-9001');
    _importarFluxoCaixa_mudarTipoLinha(idxVenda, 'entrada');
  });

  /* ============ (9) Confirmar importação do CSV — cria 1 entrada e 1 saída ============ */
  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  const dadosCsv = await page.evaluate(() => ({
    entrada: Store.get().entradas.find(e=>e.referenciaExterna==='ext-9001'),
    saida: Store.get().saidas.find(s=>s.referenciaExterna==='ext-9002')
  }));
  check('CSV: entrada "Venda" foi criada com valor e nome corretos', dadosCsv.entrada && dadosCsv.entrada.valor===80 && dadosCsv.entrada.clienteNome==='Joao Cliente');
  check('CSV: saída foi criada com valor e fornecedor corretos', dadosCsv.saida && dadosCsv.saida.valor===35 && dadosCsv.saida.fornecedor==='Fornecedor ABC');

  /* ============ (7) CSV sem coluna Tipo — usa o tipo padrão escolhido ============ */
  await page.evaluate(() => abrirImportarFluxoCaixa());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_fc_arquivo', csvSemTipo);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'mapeamento', { timeout: 10000 });
  const campoTipoPadraoVisivel = await page.evaluate(() => {
    const div = document.getElementById('imp_fc_campoTipoPadrao');
    return div && div.style.display !== 'none';
  });
  check('CSV sem coluna Tipo: aparece o seletor de "tipo padrão"', campoTipoPadraoVisivel);
  await page.selectOption('#imp_fc_tipoPadrao', 'saida');
  await page.click('button:has-text("Continuar")');
  await page.waitForTimeout(150);
  const linhaSemTipo = await page.evaluate(() => window._importarFluxoCaixa.linhasNormalizadas[0]);
  check('CSV sem coluna Tipo: linha usou o tipo padrão escolhido (Saída)', linhaSemTipo && linhaSemTipo.tipo==='saida');

  /* ============ (12) Desmarcar "Importar" de uma linha impede que ela entre ============ */
  await page.evaluate(() => _importarFluxoCaixa_mudarIncluir(0, false));
  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  const textoResultadoSemTipo = await page.locator('#modalGeralBox').innerText();
  check('Desmarcar "Importar" faz a linha não ser importada', /1\s*linha\(s\) ficaram de fora/i.test(textoResultadoSemTipo));
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  const saidaClienteY = await page.evaluate(() => Store.get().saidas.find(s=>s.fornecedor==='Cliente Y'));
  check('Linha desmarcada realmente não virou lançamento nenhum', !saidaClienteY);

  /* ============ (13) PDF no layout "Entradas e Saídas Listagem" (extrato do dia) ============ */
  await page.evaluate(() => abrirImportarFluxoCaixa());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_fc_arquivo', pdfListagemPath);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'conferencia', { timeout: 10000 });

  const conferenciaListagem = await page.evaluate(() => {
    const st = window._importarFluxoCaixa;
    return {
      origem: st.origem,
      qtdLinhas: st.linhasNormalizadas.length,
      linhasIgnoradasControle: st.linhasIgnoradasControle,
      declaredTotalEntrada: st.declaredTotalEntrada,
      declaredTotalSaida: st.declaredTotalSaida,
      linhas: st.linhasNormalizadas.map(l => ({ ref: l.referenciaExterna, valor: l.valor, tipo: l.tipo, descricao: l.descricao, nome: l.nome }))
    };
  });
  check('Listagem diária: reconheceu o layout e pulou o mapeamento', conferenciaListagem.origem === 'pdf');
  check('Listagem diária: só as 2 linhas de verdade entraram (abertura/fechamento de caixa ficaram de fora)', conferenciaListagem.qtdLinhas === 2);
  check('Listagem diária: contou 2 linhas de controle de caixa ignoradas', conferenciaListagem.linhasIgnoradasControle === 2);
  check('Listagem diária: leu o total de entradas declarado (R$100,00)', Math.abs(conferenciaListagem.declaredTotalEntrada - 100) < 0.001);
  check('Listagem diária: leu o total de saídas declarado (R$30,00, sem o sinal negativo)', Math.abs(conferenciaListagem.declaredTotalSaida - 30) < 0.001);
  const linhaVendaListagem = conferenciaListagem.linhas.find(l=>l.ref==='9002');
  const linhaSangria = conferenciaListagem.linhas.find(l=>l.ref==='9003');
  check('Listagem diária: linha "Venda" (valor positivo) virou Entrada', linhaVendaListagem && linhaVendaListagem.tipo==='entrada' && linhaVendaListagem.valor===100 && linhaVendaListagem.descricao==='Venda');
  check('Listagem diária: linha "Sangria" (valor negativo no arquivo) virou Saída com valor POSITIVO', linhaSangria && linhaSangria.tipo==='saida' && linhaSangria.valor===30 && linhaSangria.descricao==='Sangria');
  check('Listagem diária: sem coluna de cliente, o nome cai pra "(não informado)"', linhaVendaListagem.nome==='(não informado)' && linhaSangria.nome==='(não informado)');

  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  const dadosListagem = await page.evaluate(() => ({
    entrada: Store.get().entradas.find(e=>e.referenciaExterna==='9002'),
    saida: Store.get().saidas.find(s=>s.referenciaExterna==='9003')
  }));
  check('Listagem diária: entrada "Venda" foi criada com o valor certo', dadosListagem.entrada && dadosListagem.entrada.valor===100 && dadosListagem.entrada.descricao==='Venda');
  check('Listagem diária: saída "Sangria" foi criada com valor POSITIVO e fornecedor "(não informado)"', dadosListagem.saida && dadosListagem.saida.valor===30 && dadosListagem.saida.fornecedor==='(não informado)' && dadosListagem.saida.descricao==='Sangria');

  /* ============ (14) Ajuste: importar a partir de Saídas volta pra Saídas e mostra o mês certo ============
     Reproduz o relato da usuária ("ele leu, mas não importou as saidas"): o que
     realmente acontecia era a tela sempre voltar pra Entradas ao concluir, e o
     filtro de mês da tela de Saídas não acompanhar a data do relatório importado
     — os lançamentos existiam, só ficavam fora de vista. */
  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => abrirImportarFluxoCaixa('saidas'));
  await page.waitForTimeout(100);
  const telaOrigemGuardada = await page.evaluate(() => window._importarFluxoCaixa.telaOrigem);
  check('Import aberto a partir de Saídas guarda "saidas" como tela de origem', telaOrigemGuardada === 'saidas');

  await page.setInputFiles('#imp_fc_arquivo', csvSaidaNav);
  await page.waitForFunction(() => window._importarFluxoCaixa && window._importarFluxoCaixa.etapa === 'mapeamento', { timeout: 10000 });
  await page.click('button:has-text("Continuar")');
  await page.waitForTimeout(150);
  await page.click('button:has-text("Importar linhas marcadas")');
  await page.waitForTimeout(150);
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);

  const hashAposConcluir = await page.evaluate(() => location.hash);
  check('"Concluir" volta pra Saídas (não pra Entradas) quando abriu a partir de lá', hashAposConcluir === '#/saidas');
  const filtroSaidasAtualizado = await page.evaluate(() => window._filtroSaidas);
  check('Filtro de mês/ano de Saídas foi atualizado pro mês do lançamento importado', filtroSaidasAtualizado.mes === mesAnteriorInfo.mes && filtroSaidasAtualizado.ano === mesAnteriorInfo.ano);
  const textoTelaSaidas = await page.locator('#viewRoot').innerText();
  const saidaNavCriada = await page.evaluate(() => Store.get().saidas.find(s=>s.referenciaExterna==='ext-nav-saida'));
  check('A saída importada a partir de Saídas foi criada de verdade', saidaNavCriada && saidaNavCriada.valor===77 && saidaNavCriada.fornecedor==='Fornecedor Nav');
  check('A tela de Saídas, já no mês certo, mostra a saída recém-importada (não fica "escondida")', /Fornecedor Nav/.test(textoTelaSaidas));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importação de relatório de Fluxo de Caixa, render/UI) ===');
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
  fs.rmSync(tmpDir, { recursive:true, force:true });
  process.exitCode = allOk ? 0 : 1;
})().catch(async e=>{
  console.error('ERRO NO TESTE:', e);
  process.exitCode = 1;
});
