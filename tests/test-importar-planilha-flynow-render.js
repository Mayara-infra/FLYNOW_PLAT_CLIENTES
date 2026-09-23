/* =====================================================================
   Fase 4, parte 54 — Importar planilha FLYNOW (Configurações Gerais).

   Pedido da usuária, com a planilha real de um cliente dela (SANTOS
   CORREIA ARQ. E ENG.): "quero uma forma de imputar essa planilha no
   sistema e puxar todos os dados de uma vez só". Este teste monta um
   .xlsx sintético (mesma biblioteca SheetJS usada pelo app) reproduzindo
   os pontos mais importantes encontrados na planilha real:
     - Aba Cadastros (Serviços com/sem valor; Produtos e Materiais com
       1 linha cada, pra confirmar que são DETECTADOS mas não importados
       nesta versão).
     - Aba Meus Clientes (um cliente novo, um sem WhatsApp, e um que já
       existe no cadastro — pra confirmar que não é duplicado).
     - Aba CAIXINHAS com os 4 percentuais somando 100%.
     - Duas abas de mês com LAYOUTS DIFERENTES (igual à planilha real):
       "Janeiro" com uma coluna "Valor" simples, e "Julho" com "Valor
       Previsto" + "Valor Recebido" + "Status" — confirma que a leitura
       por texto de cabeçalho tolera essa variação e usa sempre o Valor
       Recebido quando ele existe, e que uma linha com status diferente
       de "Recebido" vem desmarcada por padrão na conferência.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.mini.min.js'));

function linha(mapa){
  const maxIdx = Math.max(0, ...Object.keys(mapa).map(Number));
  const arr = new Array(maxIdx + 1).fill('');
  Object.entries(mapa).forEach(([k, v]) => { arr[Number(k)] = v; });
  return arr;
}

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flynow-import-planilha-'));

  const wb = XLSX.utils.book_new();

  // ---------------- Cadastros ----------------
  const cadastrosAoa = [
    linha({ 2:'Cadastro de Serviços', 3:'Valor', 5:'Nome do Produto', 10:'Nome do Material' }),
    linha({ 2:'Consultoria', 3:500, 5:'Cadeira', 10:'Parafuso' }),
    linha({ 2:'Instalação' }) // sem valor — deve virar serviço com valor 0
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cadastrosAoa), 'Cadastros');

  // ---------------- Meus Clientes ----------------
  const clientesAoa = [
    linha({ 0:'Nome', 1:'WhatsApp', 2:'Endereço', 3:'Outra informação', 4:'Nº de vendas', 5:'Receita gerada' }),
    linha({ 0:'Cliente Um', 1:'(11) 99999-0000', 2:'Rua A', 3:'obs X', 4:3, 5:1500 }),
    linha({ 0:'Cliente Dois', 4:1, 5:500 }),
    linha({ 0:'Cliente Já Existe' }) // pré-cadastrado no Store — não deve duplicar
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(clientesAoa), 'Meus Clientes');

  // ---------------- CAIXINHAS ----------------
  const caixinhasAoa = [
    linha({ 0:'SERVIÇOS', 1:'SEMANA:' }),
    linha({ 0:'CAIXINHAS', 1:'VALOR:' }),
    linha({ 0:'OPERACIONAL', 1:0.15 }),
    linha({ 0:'INVESTIMENTO', 1:0.15 }),
    linha({ 0:'PRÓ-LABORE', 1:0.6 }),
    linha({ 0:'RESERVAS', 1:0.1 })
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(caixinhasAoa), 'CAIXINHAS');

  // ---------------- Janeiro (layout "Valor" simples) ----------------
  const janeiroAoa = [
    linha({}),
    linha({ 1:'Controle de Entradas', 14:'Controle de Saídas', 23:'Movimentações do Estoque' }),
    linha({}), linha({}), linha({}), linha({}),
    linha({
      1:'Data (DD/MM)', 2:'Semana', 3:'Categoria', 4:'O que foi vendido', 5:'Cliente', 6:'Descrição (opcional)', 7:'Valor', 8:'Pagamento', 9:'Taxas',
      14:'Data (DD/MM)', 15:'Semana', 16:'Categoria do Gasto', 17:'Descrição (opcional)', 18:'Valor', 19:'Pagamento', 20:'Nº de parcelas', 21:'Próx mês?',
      23:'Data (DD/MM)', 24:'Tipo de Movimentação', 25:'Material / Produto', 26:'Qnt'
    }),
    linha({
      1:'10/01/2026', 3:'Vendas de Serviços', 4:'Consultoria', 5:'Cliente Um', 6:'desc entrada jan', 7:1000, 8:'Pix',
      14:'12/01/2026', 16:'Aluguel', 17:'desc saida jan', 18:300, 19:'Pix'
    })
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(janeiroAoa), 'Janeiro');

  // ---------------- Julho (layout "Valor Previsto/Recebido" + "Status") ----------------
  const julhoAoa = [
    linha({}),
    linha({ 1:'Controle de Entradas', 16:'Controle de Saídas', 25:'Movimentações do Estoque' }),
    linha({}), linha({}), linha({}), linha({}),
    linha({
      1:'Data (DD/MM)', 2:'Semana', 3:'Categoria', 4:'O que foi vendido', 5:'Cliente', 6:'Descrição (opcional)',
      7:'Valor Previsto', 8:'Valor Recebido', 9:'Pagamento', 10:'Taxas', 11:'Status', 13:'SEMANA', 14:'VARIAÇÃO',
      16:'Data (DD/MM)', 17:'Semana', 18:'Categoria', 19:'Descrição (opcional)', 20:'Valor', 21:'Pagamento', 22:'Nº de parcelas', 23:'Próx mês?',
      25:'Data (DD/MM)', 26:'Tipo de Movimentação', 27:'Material / Produto', 28:'Qnt'
    }),
    linha({ // recebida — deve usar Valor Recebido (1800), não o Previsto (2000)
      1:'15/07/2026', 3:'Vendas de Serviços', 4:'Projeto X', 5:'Cliente Dois', 7:2000, 8:1800, 9:'Pix', 11:'Recebido',
      16:'16/07/2026', 18:'Salário', 19:'pagamento salario', 20:500, 21:'Pix'
    }),
    linha({ // pendente — deve vir na lista mas DESMARCADA por padrão
      1:'20/07/2026', 3:'Vendas de Serviços', 4:'Projeto Y', 5:'Cliente Um', 7:900, 8:900, 9:'Pix', 11:'Pendente'
    })
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(julhoAoa), 'Julho');

  const xlsxPath = path.join(tmpDir, 'planilha-flynow-teste.xlsx');
  fs.writeFileSync(xlsxPath, XLSX.write(wb, { type:'buffer', bookType:'xlsx' }));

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
      meta:{ empresa:'SANTOS CORREIA ARQ. E ENG.', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], entradas:[], saidas:[], planejado:[],
      clientes:[{ id:'cli-existente', nome:'Cliente Já Existe', telefone:'', observacoes:'', criadoEm:new Date().toISOString() }],
      vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], cartoes:[], comprasCartao:[]
    };
    Store._companyId = 'company-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Isa', email:'isa@santoscorreia.com', papel:'company_admin', companyId:'company-teste', empresaNome:'SANTOS CORREIA ARQ. E ENG.' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    location.hash = '#/config';
  });

  const checks = [];
  function check(name, cond){ checks.push({ name, ok: !!cond }); }

  await page.waitForTimeout(200);

  check('O botão "Importar planilha" aparece em Configurações Gerais', await page.evaluate(() => {
    return [...document.querySelectorAll('#viewRoot button')].some(b => /importar planilha/i.test(b.textContent));
  }));

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#viewRoot button')].find(b => /importar planilha/i.test(b.textContent));
    btn.click();
  });
  await page.waitForTimeout(150);

  check('Abre a tela de upload dentro do modal', await page.evaluate(() => !!document.getElementById('imp_pf_arquivo')));

  await page.setInputFiles('#imp_pf_arquivo', xlsxPath);
  await page.waitForTimeout(300);

  const textoConferencia = await page.locator('#modalGeralBox').innerText();

  check('Chegou na tela de conferência (mostra o nome do arquivo)', textoConferencia.includes('planilha-flynow-teste.xlsx'));
  check('Mostra os 2 serviços encontrados', /Serviços \(2\)/.test(textoConferencia));
  check('Serviço sem valor aparece como "não informado" (nunca inventa um preço)', /não informado/.test(textoConferencia));
  check('Mostra os 3 clientes encontrados (2 novos + 1 já existente)', /Clientes \(3\)/.test(textoConferencia));
  check('Avisa sobre 1 produto e 1 material encontrados mas não importados nesta versão', /1 produto/.test(textoConferencia) && /1 material/.test(textoConferencia));
  check('Mostra a soma dos percentuais das caixinhas em 100%', /100,00%/.test(textoConferencia));
  check('Mostra as 3 entradas encontradas (Janeiro + 2 de Julho)', /Entradas \(3/.test(textoConferencia));
  check('Mostra as 2 saídas encontradas', /Saídas \(2\)/.test(textoConferencia));

  check('O cliente "Cliente Já Existe" vem com o selo de duplicado', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const c = st.secoes.clientes.find(c => c.nome === 'Cliente Já Existe');
    return !!c && c.jaExiste === true && c.incluir === false;
  }));

  check('A entrada de Julho com status "Recebido" usa o Valor Recebido (1800), não o Previsto (2000)', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const e = st.secoes.entradas.find(e => e.mes === 'Julho' && e.clienteNome === 'Cliente Dois');
    return !!e && e.valor === 1800;
  }));

  check('A entrada de Julho com status "Pendente" vem DESMARCADA por padrão', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const e = st.secoes.entradas.find(e => e.mes === 'Julho' && e.clienteNome === 'Cliente Um');
    return !!e && e.incluir === false;
  }));

  // Marca manualmente a entrada "Pendente" antes de confirmar, pra também
  // testar que uma linha desmarcada por padrão pode ser incluída na mão.
  await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const e = st.secoes.entradas.find(e => e.mes === 'Julho' && e.clienteNome === 'Cliente Um');
    e.incluir = true;
  });

  await page.evaluate(() => { _importarPlanilhaFlynow_confirmar(); });
  await page.waitForTimeout(200);

  const textoResultado = await page.locator('#modalGeralBox').innerText();
  check('Tela de resultado mostra os números da importação', /Serviços/.test(textoResultado) && /Clientes/.test(textoResultado) && /Entradas/.test(textoResultado) && /Saídas/.test(textoResultado));

  check('2 serviços foram criados (Consultoria + Instalação)', await page.evaluate(() => Store.get().servicos.length === 2));
  check('O serviço sem valor na planilha foi criado com valor 0 (nunca inventado)', await page.evaluate(() => {
    const s = Store.get().servicos.find(s => s.nome === 'Instalação');
    return !!s && s.valor === 0;
  }));
  check('2 clientes novos foram criados (o "Já Existe" não duplicou)', await page.evaluate(() => Store.get().clientes.length === 3));
  check('3 entradas foram criadas (Janeiro + 2 de Julho, incluindo a Pendente marcada na mão)', await page.evaluate(() => Store.get().entradas.length === 3));
  check('2 saídas foram criadas', await page.evaluate(() => Store.get().saidas.length === 2));
  check('Os percentuais das caixinhas foram salvos (Pró-labore = 60%)', await page.evaluate(() => {
    const c = Store.getCaixinha('pro_labore');
    return !!c && c.percentual === 60;
  }));
  check('A categoria "Vendas de Serviços" foi criada como categoria de ENTRADA', await page.evaluate(() => {
    const cat = Store.get().categorias.find(c => c.nome === 'Vendas de Serviços' && c.tipo === 'entrada');
    return !!cat;
  }));
  check('A categoria "Aluguel" foi criada como categoria de SAÍDA', await page.evaluate(() => {
    const cat = Store.get().categorias.find(c => c.nome === 'Aluguel' && c.tipo === 'saida');
    return !!cat;
  }));
  check('A entrada de Janeiro ficou linkada ao Cliente Um pelo clienteId (cliente importado na mesma leva)', await page.evaluate(() => {
    const cliUm = Store.get().clientes.find(c => c.nome === 'Cliente Um');
    const entradaJan = Store.get().entradas.find(e => e.data === '2026-01-10');
    return !!cliUm && !!entradaJan && entradaJan.clienteId === cliUm.id;
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importar planilha FLYNOW, Fase 4 parte 54) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c => { console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk = false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
