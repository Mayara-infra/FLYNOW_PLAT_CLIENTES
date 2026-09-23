/* =====================================================================
   Fase 4, parte 54 (+ correção, parte 55) — Importar planilha FLYNOW
   (Configurações Gerais).

   Pedido da usuária, com a planilha real de um cliente dela (SANTOS
   CORREIA ARQ. E ENG.): "quero uma forma de imputar essa planilha no
   sistema e puxar todos os dados de uma vez só". Este teste monta um
   .xlsx sintético (mesma biblioteca SheetJS usada pelo app) reproduzindo
   os pontos mais importantes encontrados na planilha real:
     - Aba Cadastros (Serviços com/sem valor; Produtos e Materiais com
       1 linha cada, pra confirmar que são DETECTADOS mas não importados
       nesta versão; e a lista oficial "Gastos Fixos"/"Gastos Variáveis",
       incluindo uma categoria que JÁ EXISTE no cadastro sem grupo
       definido, pra confirmar que ela é classificada em vez de
       duplicada).
     - Aba Meus Clientes (um cliente novo, um sem WhatsApp, e um que já
       existe no cadastro — pra confirmar que não é duplicado).
     - Aba CAIXINHAS com os 4 percentuais somando 100%.
     - Duas abas de mês com LAYOUTS DIFERENTES (igual à planilha real):
       "Janeiro" com uma coluna "Valor" simples, e "Julho" com "Valor
       Previsto" + "Valor Recebido" + "Status" — confirma que a leitura
       por texto de cabeçalho tolera essa variação e usa sempre o Valor
       Recebido quando ele existe, e que uma linha com status diferente
       de "Recebido" vem desmarcada por padrão na conferência.
     - Aba "Con. Recebimentos" (Contratos): um contrato PLANEJADO/REAL
       pareado de um cliente que já existe (2 parcelas, com "valor pago
       segundo a planilha" só informativo), um contrato de um cliente que
       NÃO existe em lugar nenhum (deve vir com selo "sem cliente" e ser
       criado sem vínculo) e um contrato sem nenhuma parcela preenchida
       (deve ser ignorado, nunca criado vazio).

   CORREÇÃO (parte 55): depois de testar a primeira versão ao vivo, a
   usuária reportou que não vieram "Saídas de todos os meses / Categorias
   de saida / Contratos". A investigação achou: (a) Saídas de
   Set-Dez realmente não existem na planilha real dela — não era bug de
   leitura, mas as telas de Entradas/Saídas abrem filtradas no mês ATUAL
   por padrão, escondendo os dados importados de meses passados; (b) a
   lista OFICIAL de categorias de saída (Gastos Fixos/Variáveis) não
   estava sendo importada, só as que apareciam em alguma Saída lançada;
   (c) a aba "Con. Recebimentos" (Contratos) nunca tinha sido lida. Este
   teste cobre as três correções.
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
    linha({ 2:'Instalação' }), // sem valor — deve virar serviço com valor 0
    linha({}),
    linha({ 12:'Gastos Fixos' }),
    linha({ 12:'Aluguel' }),     // também aparece numa Saída de Janeiro mais abaixo — não deve duplicar a categoria
    linha({ 12:'Internet' }),    // já existe no Store SEM grupo — deve ser classificada, não duplicada
    linha({ 12:'Gastos Variáveis' }),
    linha({ 12:'Combustível' }),
    linha({ 12:'Marketing' })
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

  // ---------------- Con. Recebimentos (Contratos) ----------------
  const conRecebimentosAoa = [
    linha({}), linha({}), linha({}),
    linha({
      1:'Contratos de Recebimento', 2:'VALOR DO CONTRATO', 3:'DATA DE ASSINATURA', 4:'DATA DE VIGÊNCIA', 5:'ENTRADA',
      6:'Janeiro', 7:'Fevereiro', 8:'Março', 9:'Abril', 10:'Maio', 11:'Junho',
      12:'Julho', 13:'Agosto', 14:'Setembro', 15:'Outubro', 16:'Novembro', 17:'Dezembro',
      18:'VALOR PAGO', 19:'VALOR RESTANTE'
    }),
    // Cliente Um (já vem nesta mesma importação, via Meus Clientes) — 2 parcelas (Julho e Agosto)
    linha({ 0:'PLANEJADO', 1:'Cliente Um', 2:1000, 3:'15/03/2026', 4:'15/10/2026', 12:500, 13:500 }),
    linha({ 0:'REAL', 1:'Cliente Um', 18:500 }),
    // Cliente sem cadastro em lugar nenhum — deve entrar sem clienteId, com aviso
    linha({ 0:'PLANEJADO', 1:'Cliente Fantasma', 2:600, 3:'10/01/2026', 4:'10/06/2026', 6:600 }),
    linha({ 0:'REAL', 1:'Cliente Fantasma' }),
    // Contrato sem nenhuma parcela mensal preenchida — deve ser ignorado
    linha({ 0:'PLANEJADO', 1:'Cliente Sem Parcela', 2:0, 3:'01/02/2026', 4:'01/03/2026' }),
    linha({ 0:'REAL', 1:'Cliente Sem Parcela' })
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(conRecebimentosAoa), 'Con. Recebimentos');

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
      categorias:[
        { id:'cat-internet', nome:'Internet', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() }
      ],
      categoriasProduto:[], entradas:[], saidas:[], planejado:[],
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
  check('Mostra as 4 categorias de saída encontradas (Gastos Fixos + Gastos Variáveis)', /Categorias de saída \(4\)/.test(textoConferencia));
  check('Mostra as 3 entradas encontradas (Janeiro + 2 de Julho)', /Entradas \(3/.test(textoConferencia));
  check('Mostra as 2 saídas encontradas', /Saídas \(2\)/.test(textoConferencia));
  check('Mostra os 2 contratos encontrados (o terceiro, sem nenhuma parcela preenchida, foi ignorado)', /Contratos \(2\)/.test(textoConferencia));

  check('O cliente "Cliente Já Existe" vem com o selo de duplicado', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const c = st.secoes.clientes.find(c => c.nome === 'Cliente Já Existe');
    return !!c && c.jaExiste === true && c.incluir === false;
  }));

  check('A categoria "Internet" (já existe sem grupo) vem com o selo de "já existe"', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const c = st.secoes.categoriasSaida.find(c => c.nome === 'Internet');
    return !!c && c.jaExiste === true && c.grupo === 'fixo';
  }));
  check('As categorias novas (Aluguel, Combustível, Marketing) vêm sem selo de "já existe"', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    return ['Aluguel','Combustível','Marketing'].every(nome => {
      const c = st.secoes.categoriasSaida.find(c => c.nome === nome);
      return !!c && c.jaExiste === false;
    });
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

  check('O contrato de "Cliente Um" tem 2 parcelas (Julho+Agosto) somando 1000, e mostra 500 já pago segundo a planilha (informativo)', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const c = st.secoes.contratos.find(c => c.clienteNome === 'Cliente Um');
    return !!c && c.parcelas.length === 2 && c.valorTotal === 1000 && c.valorPagoSegundoPlanilha === 500 && c.clienteEncontrado === true;
  }));
  check('O contrato de "Cliente Fantasma" vem com o selo "sem cliente" (não existe nem no cadastro nem nesta importação)', await page.evaluate(() => {
    const st = window._importarPlanilhaFlynow;
    const c = st.secoes.contratos.find(c => c.clienteNome === 'Cliente Fantasma');
    return !!c && c.clienteEncontrado === false && c.parcelas.length === 1;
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
  check('Tela de resultado mostra os números da importação', /Serviços/.test(textoResultado) && /Clientes/.test(textoResultado) && /Entradas/.test(textoResultado) && /Saídas/.test(textoResultado) && /Categorias de saída/.test(textoResultado) && /Contratos/.test(textoResultado));
  check('Tela de resultado avisa que os dados cobrem mais de um mês e diz quais meses trocar no filtro (Janeiro, Julho)', /cobrem mais de um mês/.test(textoResultado) && /Janeiro, Julho/.test(textoResultado));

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
  check('A categoria "Aluguel" foi criada UMA VEZ SÓ (lista oficial + linha de Saída de Janeiro), já classificada como "fixo"', await page.evaluate(() => {
    const cats = Store.get().categorias.filter(c => c.nome === 'Aluguel' && c.tipo === 'saida');
    return cats.length === 1 && cats[0].grupo === 'fixo';
  }));
  check('A categoria "Internet" (já existia sem grupo) foi classificada como "fixo", sem duplicar', await page.evaluate(() => {
    const cats = Store.get().categorias.filter(c => c.nome === 'Internet' && c.tipo === 'saida');
    return cats.length === 1 && cats[0].grupo === 'fixo';
  }));
  check('As categorias "Combustível" e "Marketing" foram criadas como "variável"', await page.evaluate(() => {
    return ['Combustível','Marketing'].every(nome => {
      const c = Store.get().categorias.find(c => c.nome === nome && c.tipo === 'saida');
      return !!c && c.grupo === 'variavel';
    });
  }));
  check('A entrada de Janeiro ficou linkada ao Cliente Um pelo clienteId (cliente importado na mesma leva)', await page.evaluate(() => {
    const cliUm = Store.get().clientes.find(c => c.nome === 'Cliente Um');
    const entradaJan = Store.get().entradas.find(e => e.data === '2026-01-10');
    return !!cliUm && !!entradaJan && entradaJan.clienteId === cliUm.id;
  }));

  check('Foram criados 2 contratos (o "Cliente Sem Parcela" foi ignorado por não ter nenhuma parcela preenchida)', await page.evaluate(() => Store.get().contratos.length === 2));
  check('O contrato de "Cliente Um" ficou vinculado ao clienteId certo, com 2 parcelas', await page.evaluate(() => {
    const cliUm = Store.get().clientes.find(c => c.nome === 'Cliente Um');
    const contrato = Store.get().contratos.find(c => c.clienteId === cliUm.id);
    return !!contrato && contrato.parcelas.length === 2 && contrato.valor === 1000;
  }));
  check('O contrato de "Cliente Fantasma" foi criado SEM clienteId (não encontrado), com observação explicando', await page.evaluate(() => {
    const contrato = Store.get().contratos.find(c => c.observacoes && c.observacoes.includes('Cliente Fantasma'));
    return !!contrato && contrato.clienteId == null;
  }));
  check('Nenhuma parcela de contrato foi marcada como recebida automaticamente (o dinheiro já entrou pelas Entradas — evita duplicar receita)', await page.evaluate(() => {
    const parcelas = Store.get().contratos.flatMap(c => c.parcelas || []);
    return parcelas.length === 3 && parcelas.every(p => p.status === 'pendente');
  }));

  check('window._filtroEntradas foi ajustado pro mês mais antigo importado (Janeiro/2026)', await page.evaluate(() => {
    return window._filtroEntradas && window._filtroEntradas.mes === 1 && window._filtroEntradas.ano === 2026;
  }));
  check('window._filtroSaidas foi ajustado pro mês mais antigo importado (Janeiro/2026)', await page.evaluate(() => {
    return window._filtroSaidas && window._filtroSaidas.mes === 1 && window._filtroSaidas.ano === 2026;
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importar planilha FLYNOW, Fase 4 parte 54 + correção parte 55) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c => { console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk = false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
