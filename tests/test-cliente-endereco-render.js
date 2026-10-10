/* =====================================================================
   Fase 4, parte 86 — Endereço completo no cadastro de Clientes
   ---------------------------------------------------------------------
   Pedido direto da usuária: "quero que no cadastro do cliente eu
   cadastre o endereço completo, para que possa aparecer no orçamento
   quando fizer". Cobre: novos campos no form de Clientes (Rua, Número,
   Complemento, Bairro, Cidade, Estado, CEP — todos opcionais),
   persistência (insert/update), formatação (Utils.formatarEnderecoCliente)
   e o endereço aparecendo tanto na tela de detalhe do orçamento quanto
   no PDF gerado — além de nunca quebrar um cliente antigo sem endereço.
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
    window.__patches = [];
    window.__inserts = [];
    window._sb = () => ({
      from(tabela){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ window.__inserts.push({ tabela, row: Array.isArray(row)?row[0]:row }); return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ window.__patches.push({ tabela, patch }); return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:10 };
    const tenis = { ...baseFicha, id:'f-tenis', nome:'Tênis Confort', categoria:'Sapatos', precoAtual:100, estoqueQtd:20, estoqueMinimo:2, estoqueMaximo:40 };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[] },
      insumos:[], fichas:[tenis], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      // "cliente-sem-endereco" simula um cliente cadastrado ANTES desta entrega
      // (sem nenhum dos campos novos) — não pode quebrar nada.
      clientes:[ { id:'cliente-sem-endereco', nome:'Cliente Antigo', telefone:'85988880000', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ---------------- (1) Formulário de cliente ganhou os campos de endereço ---------------- */
  await page.evaluate(() => { App.navigate('clientes'); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { abrirFormCliente(); });
  await page.waitForTimeout(100);
  check('Modal de novo cliente mostra o título "Endereço (opcional...)"', await page.evaluate(() => document.querySelector('.modal-box, #modalGeralBox').textContent.includes('Endereço')));
  check('Campo Rua/Logradouro existe', await page.evaluate(() => !!document.getElementById('cli_enderecoRua')));
  check('Campo Número existe', await page.evaluate(() => !!document.getElementById('cli_enderecoNumero')));
  check('Campo Complemento existe', await page.evaluate(() => !!document.getElementById('cli_enderecoComplemento')));
  check('Campo Bairro existe', await page.evaluate(() => !!document.getElementById('cli_enderecoBairro')));
  check('Campo Cidade existe', await page.evaluate(() => !!document.getElementById('cli_enderecoCidade')));
  check('Campo Estado (UF) existe', await page.evaluate(() => !!document.getElementById('cli_enderecoEstado')));
  check('Campo CEP existe', await page.evaluate(() => !!document.getElementById('cli_enderecoCep')));

  /* ---------------- (2) Criar cliente novo com endereço completo ---------------- */
  await page.evaluate(() => {
    document.getElementById('cli_nome').value = 'Lohanna Ferreira';
    document.getElementById('cli_telefone').value = '85988887777';
    document.getElementById('cli_enderecoRua').value = 'Rua das Flores';
    document.getElementById('cli_enderecoNumero').value = '123';
    document.getElementById('cli_enderecoComplemento').value = 'Apto 4B';
    document.getElementById('cli_enderecoBairro').value = 'Aldeota';
    document.getElementById('cli_enderecoCidade').value = 'Fortaleza';
    document.getElementById('cli_enderecoEstado').value = 'ce'; // minúsculo de propósito — deve virar CE
    document.getElementById('cli_enderecoCep').value = '60150-160';
    salvarCliente(null);
  });
  await page.waitForTimeout(150);
  const lohanna = await page.evaluate(() => Store.get().clientes.find(c=>c.nome==='Lohanna Ferreira'));
  check('Cliente novo foi criado', !!lohanna);
  check('enderecoRua foi salvo no Store', lohanna && lohanna.enderecoRua === 'Rua das Flores');
  check('enderecoNumero foi salvo no Store', lohanna && lohanna.enderecoNumero === '123');
  check('enderecoEstado foi salvo em MAIÚSCULA (ce → CE)', lohanna && lohanna.enderecoEstado === 'CE');
  check('enderecoCep foi salvo no Store', lohanna && lohanna.enderecoCep === '60150-160');
  const insertCliente = await page.evaluate(() => window.__inserts.find(i=>i.tabela==='clientes' && i.row.nome==='Lohanna Ferreira'));
  check('O insert no banco grava os campos em snake_case (endereco_rua, endereco_numero, endereco_estado, endereco_cep)', !!insertCliente &&
    insertCliente.row.endereco_rua==='Rua das Flores' && insertCliente.row.endereco_numero==='123' &&
    insertCliente.row.endereco_estado==='CE' && insertCliente.row.endereco_cep==='60150-160');

  /* ---------------- (3) Editar cliente antigo (sem endereço) e adicionar endereço ---------------- */
  await page.evaluate(() => { abrirFormCliente('cliente-sem-endereco'); });
  await page.waitForTimeout(100);
  check('Editar um cliente antigo (sem endereço) não quebra — campos de endereço abrem vazios', await page.evaluate(() => document.getElementById('cli_enderecoRua').value === ''));
  await page.evaluate(() => {
    document.getElementById('cli_enderecoCidade').value = 'Fortaleza';
    document.getElementById('cli_enderecoEstado').value = 'CE';
    salvarCliente('cliente-sem-endereco');
  });
  await page.waitForTimeout(150);
  check('Editar e salvar endereço parcial (só cidade/estado) funciona', await page.evaluate(() => {
    const c = Store.getCliente('cliente-sem-endereco');
    return c.enderecoCidade==='Fortaleza' && c.enderecoEstado==='CE' && !c.enderecoRua;
  }));

  /* ---------------- (4) Endereço aparece no orçamento (tela de detalhe) ---------------- */
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(100);
  const orcamentoId = await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId: Store.get().clientes.find(c=>c.nome==='Lohanna Ferreira').id, itens:[{ fichaId:'f-tenis', quantidade:1, precoUnitario:100 }] });
    return novo.id;
  });
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcamentoId);
  await page.waitForTimeout(150);
  const textoDetalhe = await page.locator('#viewRoot').innerText();
  check('Tela de detalhe do orçamento mostra o endereço completo do cliente', /Rua das Flores.*123/.test(textoDetalhe) || /Rua das Flores, 123/.test(textoDetalhe));
  check('Endereço mostra bairro/cidade/estado', /Aldeota/.test(textoDetalhe) && /Fortaleza/.test(textoDetalhe) && /CE/.test(textoDetalhe));
  check('Endereço mostra o CEP', /60150-160/.test(textoDetalhe));

  /* ---------------- (5) Cliente SEM endereço não mostra nenhuma linha de endereço ---------------- */
  const orcamentoId2 = await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId:'cliente-sem-endereco', itens:[{ fichaId:'f-tenis', quantidade:1, precoUnitario:100 }] });
    return novo.id;
  });
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcamentoId2);
  await page.waitForTimeout(150);
  const textoDetalhe2 = await page.locator('#viewRoot').innerText();
  check('Cliente com endereço parcial (só cidade/estado, sem rua) mostra só o que tem, sem vírgulas sobrando no início', /Fortaleza - CE/.test(textoDetalhe2));

  /* ---------------- (6) PDF do orçamento mostra o endereço ---------------- */
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcamentoId);
  await page.waitForTimeout(100);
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
  await page.evaluate((id) => { gerarPDFOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(150);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  const todoTextoPdf = pdf ? pdf.textos.join(' | ') : '';
  check('PDF do orçamento foi gerado', !!pdf);
  // Fase 4, parte 87 — redesign do PDF: o rótulo da célula agora vai em
  // maiúsculas ("ENDEREÇO DO CLIENTE"), por isso o teste ficou case-insensitive.
  check('PDF mostra a linha "Endereço"', /Endere.o/i.test(todoTextoPdf));
  check('PDF mostra a rua/número do cliente', /Rua das Flores/.test(todoTextoPdf) && /123/.test(todoTextoPdf));
  check('PDF mostra bairro/cidade/estado/CEP', /Aldeota/.test(todoTextoPdf) && /Fortaleza/.test(todoTextoPdf) && /60150-160/.test(todoTextoPdf));

  /* ---------------- (7) formatarEnderecoCliente — casos de borda direto na função ---------------- */
  check('formatarEnderecoCliente(null) devolve string vazia (nunca quebra)', await page.evaluate(() => formatarEnderecoCliente(null) === ''));
  check('formatarEnderecoCliente de cliente sem NENHUM campo de endereço devolve string vazia', await page.evaluate(() => formatarEnderecoCliente({ nome:'X' }) === ''));
  check('formatarEnderecoCliente com só CEP ainda mostra algo (não quebra com campos faltando)', await page.evaluate(() => formatarEnderecoCliente({ enderecoCep:'60000-000' }).includes('60000-000')));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Endereço completo no cadastro de Clientes, Fase 4 parte 86) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
