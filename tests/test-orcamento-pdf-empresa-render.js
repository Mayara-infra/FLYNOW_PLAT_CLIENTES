/* =====================================================================
   Fase 4, parte 87 — Redesign do PDF de orçamento: logo da empresa (não
   mais a da FLYNOW), campos "em células" com os dados da empresa
   (nome, CNPJ, endereço, vendedor) e código do produto na tabela.
   ---------------------------------------------------------------------
   Pedidos da Mayara, com 2 prints (o PDF atual + um modelo de inspiração):
   1) "não quero a logo da flynow, tem que vim a logo da empresa (no caso
      ai do demetrio)"
   2) "quero mais limpo, quero que os campos fiquem mais destacados, em
      celulas, que venha com os dados da empresa (nome, CNPJ, endereço,
      vendedor (usuario)). esses dados podem ficar nas configurações nos
      dados da empresa."
   3) "coloquei um modelo para se inspirar, não precisa ter foto(ou pode
      ser opcional)"

   Cobre: novos campos de CNPJ/endereço em Configurações → Dados da
   empresa (persistência); a logo da barra lateral (logoSistemaUrl) sendo
   reaproveitada no cabeçalho do PDF; texto "FLYNOW" nunca aparecendo no
   PDF; vendedor (usuário que criou o orçamento) aparecendo; código do
   produto na tabela; e que nada quebra quando algum desses dados não
   está preenchido.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

// 1x1 PNG vermelho — pequeno o bastante pra embutir aqui, e um data: URL
// funciona com fetch() mesmo sem internet (não depende de rede no teste).
const LOGO_TESTE_DATAURL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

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

  await page.evaluate((logoDataUrl) => {
    window.__patches = [];
    window._sb = () => ({
      from(tabela){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ window.__patches.push({ tabela, patch }); return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:10 };
    const tijolo = { ...baseFicha, id:'f-tijolo', codigo:'TJ-001', nome:'Tijolo Padrão', categoria:'Materiais', precoAtual:1.20, estoqueQtd:1000, estoqueMinimo:100, estoqueMaximo:5000 };

    Store._state = {
      meta:{
        empresa:'Demétrio Construções', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[],
        whatsappCatalogo:'', logoSistemaUrl:null, logoSistemaStoragePath:null,
        cnpj:'', enderecoCep:'', enderecoRua:'', enderecoNumero:'', enderecoComplemento:'', enderecoBairro:'', enderecoCidade:'', enderecoEstado:''
      },
      insumos:[], fichas:[tijolo], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-1', nome:'João Pereira', telefone:'4832756890', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-vendedor-1', nome:'Elis Regina', email:'elis@demetrio.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-demetrio';
    Auth.state = { session:{}, userId:'user-vendedor-1', nome:'Elis Regina', email:'elis@demetrio.com', papel:'company_admin', companyId:'comp-demetrio', empresaNome:'Demétrio Construções' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window.__LOGO_TESTE_DATAURL = logoDataUrl;
  }, LOGO_TESTE_DATAURL);

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  async function gerarEcapturarPdf(orcamentoId){
    await page.evaluate(() => {
      window.__ultimoPdfCapturado = null;
      const OriginalJsPDF = window.jspdf.jsPDF;
      window.jspdf.jsPDF = function(...args){
        const doc = new OriginalJsPDF(...args);
        const textos = [];
        const imagens = [];
        const origText = doc.text.bind(doc);
        const origAddImage = doc.addImage.bind(doc);
        doc.text = function(txt, ...rest){ textos.push(Array.isArray(txt) ? txt.join(' ') : String(txt)); return origText(txt, ...rest); };
        doc.addImage = function(imageData, ...rest){ imagens.push({ formato: rest[0] }); return origAddImage(imageData, ...rest); };
        doc.save = function(filename){ window.__ultimoPdfCapturado = { filename, textos, imagens }; };
        return doc;
      };
    });
    await page.evaluate((id) => gerarPDFOrcamento(id), orcamentoId);
    await page.waitForTimeout(250);
    return page.evaluate(() => window.__ultimoPdfCapturado);
  }

  /* ---------------- (1) Configurações → Dados da empresa: novos campos ---------------- */
  await page.evaluate(() => { App.navigate('config'); });
  await page.waitForTimeout(150);
  check('Campo CNPJ existe em Configurações', await page.evaluate(() => !!document.getElementById('cfg_cnpj')));
  check('Campos de endereço da empresa existem em Configurações', await page.evaluate(() =>
    !!document.getElementById('cfg_enderecoRua') && !!document.getElementById('cfg_enderecoNumero') &&
    !!document.getElementById('cfg_enderecoBairro') && !!document.getElementById('cfg_enderecoCidade') &&
    !!document.getElementById('cfg_enderecoEstado') && !!document.getElementById('cfg_enderecoCep')
  ));
  await page.evaluate(() => {
    document.getElementById('cfg_cnpj').value = '00.423.523/0001-40';
    document.getElementById('cfg_cnpj').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoRua').value = 'Avenida Governador Adolfo Konder';
    document.getElementById('cfg_enderecoRua').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoNumero').value = '865';
    document.getElementById('cfg_enderecoNumero').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoBairro').value = 'Campinas';
    document.getElementById('cfg_enderecoBairro').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoCidade').value = 'São José';
    document.getElementById('cfg_enderecoCidade').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoEstado').value = 'sc';
    document.getElementById('cfg_enderecoEstado').dispatchEvent(new Event('change'));
    document.getElementById('cfg_enderecoCep').value = '88101-400';
    document.getElementById('cfg_enderecoCep').dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  check('CNPJ foi salvo no Store', await page.evaluate(() => Store.get().meta.cnpj === '00.423.523/0001-40'));
  check('Endereço da empresa foi salvo no Store (rua)', await page.evaluate(() => Store.get().meta.enderecoRua === 'Avenida Governador Adolfo Konder'));
  check('Estado da empresa foi salvo em MAIÚSCULA (sc → SC)', await page.evaluate(() => Store.get().meta.enderecoEstado === 'SC'));
  check('Patch no banco grava cnpj/endereco_* em snake_case', await page.evaluate(() =>
    window.__patches.some(p=>p.tabela==='companies' && p.patch.cnpj==='00.423.523/0001-40') &&
    window.__patches.some(p=>p.tabela==='companies' && p.patch.endereco_rua==='Avenida Governador Adolfo Konder') &&
    window.__patches.some(p=>p.tabela==='companies' && p.patch.endereco_estado==='SC')
  ));

  /* ---------------- (2) Criar orçamento (vendedor = usuário logado) ---------------- */
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(100);
  const orcamentoId = await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId:'cli-1', dataValidade:'2026-12-31', observacoes:'Será entregue na casa do cliente.', itens:[{ fichaId:'f-tijolo', quantidade:90, precoUnitario:1.20 }] });
    return novo.id;
  });
  check('Orçamento criado guarda quem criou (vendedor)', await page.evaluate((id) => Store.getOrcamento(id).criadoPor==='user-vendedor-1', orcamentoId));

  /* ---------------- (3) PDF SEM logo/CNPJ/endereço configurados ainda (estado inicial) ---------------- */
  // Zera CNPJ/endereço de novo pra testar o caminho "nada preenchido" isoladamente.
  await page.evaluate(() => { Store._state.meta.cnpj=''; Store._state.meta.enderecoRua=''; Store._state.meta.enderecoCidade=''; Store._state.meta.enderecoEstado=''; });
  let pdf = await gerarEcapturarPdf(orcamentoId);
  let todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('PDF foi gerado mesmo sem logo/CNPJ/endereço', !!pdf);
  check('Sem logo configurada, PDF não tenta desenhar nenhuma imagem', pdf && pdf.imagens.length===0);
  check('PDF mostra o nome da empresa (Demétrio Construções)', /Dem.trio Constru.{1,3}es/.test(todoTexto));
  check('PDF NUNCA menciona "FLYNOW" (é documento white-label pro cliente final)', !/FLYNOW/i.test(todoTexto));
  check('Sem CNPJ cadastrado, PDF não mostra a palavra CNPJ', !/CNPJ/.test(todoTexto));

  /* ---------------- (4) PDF COM logo + CNPJ + endereço da empresa cadastrados ---------------- */
  await page.evaluate((logoDataUrl) => {
    Store.updateMeta({
      logoSistemaUrl: logoDataUrl,
      cnpj: '00.423.523/0001-40',
      enderecoRua: 'Avenida Governador Adolfo Konder', enderecoNumero:'865', enderecoBairro:'Campinas',
      enderecoCidade:'São José', enderecoEstado:'SC', enderecoCep:'88101-400'
    });
  }, LOGO_TESTE_DATAURL);
  pdf = await gerarEcapturarPdf(orcamentoId);
  todoTexto = pdf ? pdf.textos.join(' | ') : '';
  check('Com logo cadastrada, o PDF desenha a imagem (addImage foi chamado)', pdf && pdf.imagens.length>=1);
  check('PDF mostra o CNPJ da empresa', /00\.423\.523\/0001-40/.test(todoTexto));
  check('PDF mostra o endereço da empresa (rua/número)', /Avenida Governador Adolfo Konder/.test(todoTexto) && /865/.test(todoTexto));
  check('PDF mostra cidade/estado da empresa', /São José/.test(todoTexto) && /SC/.test(todoTexto));
  check('PDF mostra o nome do vendedor (usuário que criou o orçamento)', /Elis Regina/.test(todoTexto));
  check('PDF mostra o nome do cliente', /João Pereira/.test(todoTexto));
  check('PDF mostra o código do produto (TJ-001)', /TJ-001/.test(todoTexto));
  check('PDF mostra o nome do produto', /Tijolo Padr.o/.test(todoTexto));
  check('PDF mostra a quantidade (90)', /90/.test(todoTexto));
  check('PDF mostra o total (90 × 1,20 = 108,00)', /108,00/.test(todoTexto));
  check('PDF mostra as observações', /entregue na casa do cliente/.test(todoTexto));
  check('PDF ainda NUNCA menciona "FLYNOW", mesmo com tudo preenchido', !/FLYNOW/i.test(todoTexto));
  check('Nome do arquivo referencia a empresa (slug), não mais "flynow" fixo', pdf && /^orcamento-\d+-dem.trio/.test(pdf.filename));

  /* ---------------- (5) Vendedor sem usuário correspondente (não quebra) ---------------- */
  const orcamentoSemVendedor = await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId:'cli-1', itens:[{ fichaId:'f-tijolo', quantidade:1, precoUnitario:1.20 }] });
    // Simula um orçamento antigo criado por um usuário que não existe mais.
    novo.criadoPor = 'user-que-nao-existe-mais';
    return novo.id;
  });
  const pdfSemVendedor = await gerarEcapturarPdf(orcamentoSemVendedor);
  check('Orçamento com criadoPor de usuário inexistente não quebra o PDF', !!pdfSemVendedor);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Redesign do PDF de orçamento — logo/CNPJ/endereço da empresa + vendedor, Fase 4 parte 87) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
