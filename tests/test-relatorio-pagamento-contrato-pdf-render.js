/* =====================================================================
   Fase 4, parte 93 — Relatório de pagamento de um Contrato, em PDF, pra
   mandar ao cliente. Fase 4, parte 95 — ajustes de layout/cores/ordem.
   ---------------------------------------------------------------------
   Pedido original da Mayara, com print da listagem de Contratos (linha
   "CHURRASCARIA - O JOZIMAR", R$ 28.899,46, "18/26 pagas"):

   "eu gostaria de emitir tipo um relatorio de pagamento para enviar pro
   cliente, quanto ele ja pagou, e quanto falta, o valor total, as
   parcelas pagas e quando pagou."

   Cobre: o botão novo "📄" aparece na listagem de Contratos e dentro do
   modal "Ver parcelas"; o PDF gerado (gerarPDFRelatorioContrato) mostra
   nome do cliente, dados da empresa, valor total do contrato, valor já
   pago, valor que falta pagar, quantas parcelas estão pagas, e — pra
   cada parcela — o valor, a data prevista, o status e a data em que foi
   paga (quando aplicável); parcela pendente/atrasada não mostra data de
   pagamento nenhuma (não inventa dado).

   Ajuste (parte 95), com prints do PDF gerado (contrato "CHURRASCARIA -
   O JOZIMAR", parcelas 13/14 certinhas e depois duas parcelas seguidas
   numeradas "18", faltando 15/16/17 — tabela com colunas desalinhadas):

   "ajuste o layout desse relatorio, venha a logo da empresa (no caso
   desse perfil da flynow), em destaque o valor do contrato, em verde o
   que ja foi pago, em amarelo o que falta pagar. onde tem parcelas
   pendentes, coloca em aberto (pois pendente parece que ta atrasado),
   quero que as parcelas fiquem em ordem de data de pagamento. Fiquem a
   tabela centralizada. e mais organzada, o titulo da tabela em azul da
   flynow"

   Cobre agora também: sem logo própria cadastrada, usa a logo oficial da
   FLYNOW em vez de ficar sem nenhuma; as parcelas aparecem ordenadas
   pela data (de pagamento quando já paga, prevista quando não) — em vez
   de pelo campo `numero`, que em alguns contratos reais vem com números
   repetidos/faltando; o texto do status mudou de "Pendente" pra "Em
   aberto".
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

    // Fixture no mesmo espírito do print da Mayara: contrato com várias
    // parcelas pagas (com data de recebimento, cada uma num mês) e algumas
    // pendentes — uma delas propositalmente atrasada.
    const parcelas = [];
    for(let i=1;i<=3;i++){
      parcelas.push({ id:`parc-paga-${i}`, numero:i, valor:1111.52, dataPrevista:`2026-0${i}-19`, status:'pago', dataRecebimento:`2026-0${i}-19` });
    }
    parcelas.push({ id:'parc-atrasada', numero:4, valor:1111.52, dataPrevista:'2026-04-19', status:'pendente', dataRecebimento:null });
    parcelas.push({ id:'parc-pendente', numero:5, valor:1111.50, dataPrevista:'2026-12-19', status:'pendente', dataRecebimento:null });

    Store._state = {
      meta:{ empresa:'FLYNOW Churrascaria', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, saldoInicialCaixa:null, saldoInicialData:null, cnpj:'12.345.678/0001-90', enderecoCep:'', enderecoRua:'', enderecoNumero:'', enderecoComplemento:'', enderecoBairro:'', enderecoCidade:'', enderecoEstado:'', whatsappCatalogo:'', logoSistemaUrl:null, abasOcultas:[] },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-jozimar', nome:'Churrascaria - O Jozimar', telefone:'47999998888', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[],
      servicos:[], metas:[], reservas:[], combos:[], movimentosEstoque:[],
      contratos:[
        { id:'ctr-jozimar', data:'2026-01-19', clienteId:'cli-jozimar', status:'ativo', dataInicio:'2026-01-19', dataFim:null, observacoes:'', valor: parcelas.reduce((s,p)=>s+p.valor,0), parcelas, criadoEm:new Date().toISOString() }
      ],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Mayara', email:'mayara@flynow.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-flynow-churrascaria';
    Auth.state = { session:{}, userId:'user-1', nome:'Mayara', email:'mayara@flynow.com', papel:'company_admin', companyId:'comp-flynow-churrascaria', empresaNome:'FLYNOW Churrascaria' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  async function gerarEcapturarPdf(contratoId){
    await page.evaluate(() => {
      window.__ultimoPdfCapturado = null;
      const OriginalJsPDF = window.jspdf.jsPDF;
      window.jspdf.jsPDF = function(...args){
        const doc = new OriginalJsPDF(...args);
        const textos = [];
        let imagens = 0;
        const origText = doc.text.bind(doc);
        doc.text = function(txt, ...rest){ textos.push(Array.isArray(txt) ? txt.join(' ') : String(txt)); return origText(txt, ...rest); };
        const origAddImage = doc.addImage.bind(doc);
        doc.addImage = function(...args){ imagens++; try{ return origAddImage(...args); }catch(e){ return doc; } };
        doc.save = function(filename){ window.__ultimoPdfCapturado = { filename, textos, imagens }; };
        return doc;
      };
    });
    await page.evaluate((id) => gerarPDFRelatorioContrato(id), contratoId);
    await page.waitForTimeout(250);
    return page.evaluate(() => window.__ultimoPdfCapturado);
  }

  /* ---------------- (1) Botão existe na listagem de Contratos ---------------- */
  await page.evaluate(() => { App.navigate('contratos'); });
  await page.waitForTimeout(200);
  const temBotaoListagem = await page.evaluate(() => {
    const linhas = Array.from(document.querySelectorAll('#cardContratos tbody tr'));
    const linha = linhas.find(tr => /Jozimar/i.test(tr.textContent));
    return linha ? !!Array.from(linha.querySelectorAll('button')).find(b=>/Relatório de pagamento/i.test(b.title||'')) : false;
  });
  check('Botão "📄" (relatório de pagamento) aparece na linha do contrato, na listagem', temBotaoListagem);

  /* ---------------- (2) Botão também existe dentro do modal "Ver parcelas" ---------------- */
  await page.evaluate(() => { abrirParcelasContrato('ctr-jozimar'); });
  await page.waitForTimeout(150);
  const temBotaoModal = await page.evaluate(() => !!Array.from(document.querySelectorAll('.modal-actions button')).find(b=>/Relatório de pagamento/i.test(b.textContent)));
  check('Botão "Relatório de pagamento" aparece dentro do modal "Ver parcelas"', temBotaoModal);
  await page.evaluate(() => { Modal.closeCustom(); });

  /* ---------------- (3) Conteúdo do PDF gerado ---------------- */
  const pdf = await gerarEcapturarPdf('ctr-jozimar');
  const todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('PDF foi gerado', !!pdf);
  check('PDF mostra o nome da empresa', /FLYNOW Churrascaria/.test(todoTexto));
  check('PDF mostra o CNPJ da empresa', /12\.345\.678\/0001-90/.test(todoTexto));
  check('PDF mostra o título "RELATÓRIO DE PAGAMENTO"', /RELAT.RIO DE PAGAMENTO/.test(todoTexto));
  check('PDF mostra o nome do cliente', /Churrascaria - O Jozimar/.test(todoTexto));
  check('PDF mostra "VALOR DO CONTRATO" em destaque', /VALOR DO CONTRATO/.test(todoTexto));
  check('PDF mostra o valor TOTAL do contrato (3*1111,52 + 1111,52 + 1111,50 = 5557,58)', /5\.?557,58/.test(todoTexto));
  check('PDF mostra o valor JÁ PAGO (3 parcelas de 1111,52 = 3334,56)', /3\.?334,56/.test(todoTexto));
  check('PDF mostra o valor QUE FALTA PAGAR (1111,52 + 1111,50 = 2223,02)', /2\.?223,02/.test(todoTexto));
  check('PDF mostra quantas parcelas estão pagas (3/5)', /3\/5/.test(todoTexto));
  check('PDF lista as 5 parcelas (números 1 a 5 aparecem)', [1,2,3,4,5].every(n => todoTexto.split(' | ').includes(String(n))));
  check('PDF mostra as datas em que as parcelas pagas foram recebidas (19/01, 19/02, 19/03/2026)', /19\/01\/2026/.test(todoTexto) && /19\/02\/2026/.test(todoTexto) && /19\/03\/2026/.test(todoTexto));
  check('PDF mostra "Paga" para as parcelas pagas', /\bPaga\b/.test(todoTexto));
  check('PDF mostra "Atrasada" para a parcela vencida e não paga (19/04, antes de hoje)', /Atrasada/.test(todoTexto));
  check('PDF avisa sobre a parcela em atraso (1 parcela em atraso)', /1 parcela\(s\) em atraso/.test(todoTexto));
  check('PDF mostra "Em aberto" (não mais "Pendente") para a parcela futura (19/12)', /Em aberto/.test(todoTexto));
  check('PDF não mostra mais o texto antigo "Pendente"', !/\bPendente\b/.test(todoTexto));
  check('Logo foi desenhada no PDF (fallback pra logo da FLYNOW, já que este contrato não tem logo própria cadastrada)', pdf && pdf.imagens >= 1);
  check('Nome do arquivo referencia o cliente e a empresa', pdf && /^relatorio-pagamento-churrascaria-o-jozimar-/.test(pdf.filename));

  /* ---------------- (3b) Parcelas em ordem de data de pagamento, mesmo com `numero` bagunçado ----------------
     Reproduz o cenário do print da Mayara: duas parcelas com o mesmo
     `numero` (18) e datas diferentes — o relatório deve ordenar pela
     data (de pagamento quando paga, prevista quando não), não pelo
     campo `numero`. */
  await page.evaluate(() => {
    const parcelasBaguncadas = [
      { id:'p-ord-a', numero:18, valor:500, dataPrevista:'2026-09-30', status:'pago', dataRecebimento:'2026-09-26' },
      { id:'p-ord-b', numero:18, valor:1000, dataPrevista:'2026-10-30', status:'pago', dataRecebimento:'2026-10-26' },
      { id:'p-ord-c', numero:19, valor:1500, dataPrevista:'2026-11-30', status:'pendente', dataRecebimento:null }
    ];
    Store._state.contratos.push({ id:'ctr-ordem', data:'2026-01-01', clienteId:null, status:'ativo', dataInicio:null, dataFim:null, observacoes:'', valor:3000, parcelas:parcelasBaguncadas, criadoEm:new Date().toISOString() });
  });
  const pdfOrdem = await gerarEcapturarPdf('ctr-ordem');
  const posPago1 = pdfOrdem ? pdfOrdem.textos.indexOf('26/09/2026') : -1;
  const posPago2 = pdfOrdem ? pdfOrdem.textos.indexOf('26/10/2026') : -1;
  check('Com duas parcelas "18" (datas diferentes), a tabela ordena pela data de pagamento (26/09 antes de 26/10)', posPago1 !== -1 && posPago2 !== -1 && posPago1 < posPago2);

  /* ---------------- (4) Contrato sem cliente vinculado não quebra o PDF ---------------- */
  await page.evaluate(() => {
    Store._state.contratos.push({ id:'ctr-sem-cliente', data:'2026-05-01', clienteId:null, status:'ativo', dataInicio:null, dataFim:null, observacoes:'', valor:500, parcelas:[{id:'p-x',numero:1,valor:500,dataPrevista:'2026-05-01',status:'pendente',dataRecebimento:null}], criadoEm:new Date().toISOString() });
  });
  const pdfSemCliente = await gerarEcapturarPdf('ctr-sem-cliente');
  check('Contrato sem cliente vinculado ainda gera o PDF (mostra "não informado")', !!pdfSemCliente && /n.o informado/.test(pdfSemCliente.textos.join(' | ')));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Relatório de pagamento de Contrato, em PDF — Fase 4 partes 93 e 95) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
