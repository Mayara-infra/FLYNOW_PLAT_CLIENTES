/* =====================================================================
   Smoke test (navegador real) da importação de Insumos por planilha
   (Excel/CSV) — pedido da usuária: "na aba insumos eu consiga colocar
   relatório também, PDF e Excel". PDF ficou de fora desta entrega (ela
   confirmou que vai mandar um arquivo real de exemplo antes — ver
   comentário no topo de js/import-insumos.js); esta versão cobre
   Excel/CSV, no mesmo padrão de wizard já usado em
   js/import-produtos.js e js/import-fluxocaixa.js.

   Cobre:
   1. Botão "Importar relatório" existe na tela de Insumos.
   2. Upload de um .xlsx real gera a tela de mapeamento com o
      auto-mapeamento correto (Nome/Categoria/Fornecedor/Quantidade/
      Unidade/Valor/Estoque).
   3. Unidades em texto livre ("Quilograma", "Litro", "Unidade") são
      reconhecidas e convertidas pros códigos que o sistema usa (kg/l/un).
   4. Linha sem nome, sem quantidade válida ou sem valor pago válido vira
      erro reportado — nunca um insumo fantasma com custo zerado.
   5. Insumo com nome já existente é ATUALIZADO (sobreposto) — e o custo
      mudando dispara a "regra de ouro" (histórico de preço cresce, do
      mesmo jeito que uma edição manual dispararia).
   6. Insumo PREPARADO com nome igual ao de uma linha do arquivo NUNCA é
      sobrescrito (o custo dele vem da receita, não de um relatório).
   7. Sem coluna de Unidade, aparece o seletor de "unidade padrão" e ele
      é aplicado a todas as linhas sem unidade própria.
   8. Uma data em dd/mm/aaaa com dia ≤ 12 (ambígua) não troca dia por
      mês — mesmo bug já corrigido em js/import-fluxocaixa.js, testado
      aqui de novo porque esta é uma leitura de planilha independente.
   9. Upload de um .csv também funciona (mesmo motor).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.mini.min.js'));

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flynow-import-insumos-'));

  // Data ambígua (dia <= 12) calculada a partir de "hoje", nunca fixa —
  // pra nunca ficar frágil por causa da data do sistema, e pra sempre
  // continuar sendo uma data "ambígua" (dia <= 12) de propósito.
  const hojeNode = new Date();
  const mesAnteriorNode = new Date(hojeNode.getFullYear(), hojeNode.getMonth()-1, 10);
  const mesAnteriorBr = `${String(mesAnteriorNode.getDate()).padStart(2,'0')}/${String(mesAnteriorNode.getMonth()+1).padStart(2,'0')}/${mesAnteriorNode.getFullYear()}`;
  const mesAnteriorIso = `${mesAnteriorNode.getFullYear()}-${String(mesAnteriorNode.getMonth()+1).padStart(2,'0')}-${String(mesAnteriorNode.getDate()).padStart(2,'0')}`;

  // ---- Gera um .xlsx de teste (mesma biblioteca usada pelo app) ----
  const dadosXlsx = [
    ['Nome do insumo','Categoria','Fornecedor','Data da compra','Quantidade comprada','Unidade de compra','Valor total pago','Estoque atual','Estoque mínimo'],
    ['Farinha de trigo','Alimentos','Distribuidora ABC', mesAnteriorBr, 25, 'Quilograma', '87,50', 40, 10],
    ['Refrigerante lata','Bebidas','Distribuidora ABC', mesAnteriorBr, 12, 'Unidade', 60, 30, 6],
    ['Óleo de soja','Alimentos','Distribuidora ABC', mesAnteriorBr, 20, 'Litro', 150, '', ''],
    ['','Categoria sem nome','', mesAnteriorBr, 5, 'kg', 10, '', ''], // sem nome — erro
    ['Sal', 'Alimentos', '', mesAnteriorBr, '', 'kg', 5, '', ''], // sem quantidade — erro
    ['Açúcar', 'Alimentos', '', mesAnteriorBr, 10, 'kg', '', '', ''], // sem valor — erro
    ['Massa pronta de salgado', 'Alimentos', 'Fornecedor Errado', mesAnteriorBr, 999, 'kg', 999, '', ''] // nome bate com um insumo PREPARADO existente — nunca pode sobrescrever
  ];
  const ws = XLSX.utils.aoa_to_sheet(dadosXlsx);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Insumos');
  const xlsxPath = path.join(tmpDir, 'insumos-teste.xlsx');
  fs.writeFileSync(xlsxPath, XLSX.write(wb, {type:'buffer', bookType:'xlsx'}));

  // ---- Gera um .csv de teste, sem coluna de Unidade (testa o seletor de unidade padrão) ----
  const csvPath = path.join(tmpDir, 'insumos-teste.csv');
  fs.writeFileSync(csvPath, 'Nome,Quantidade,Valor\nEmbalagem descartável,100,45\n', 'utf8');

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
      insumos:[
        { id:'insumo-existente', nome:'Farinha de trigo', categoria:'Alimentos', tipoOrigem:'comprado',
          unidadeCompra:'kg', qtdComprada:10, valorPago:30, fornecedor:'Fornecedor Antigo', dataCompra:null,
          observacoes:'', estoqueQtd:5, estoqueMinimo:2, estoqueMaximo:20, fatorConversaoUso:null, itensPreparo:[],
          criadoEm:new Date().toISOString(),
          historico:[{ data:new Date().toISOString(), qtdComprada:10, valorPago:30, unidadeCompra:'kg', fornecedor:'Fornecedor Antigo', custoPorUnidadeCompra:3, variacaoPct:null, motivo:'Cadastro inicial' }] },
        { id:'insumo-preparado', nome:'Massa pronta de salgado', categoria:'Alimentos', tipoOrigem:'preparado',
          unidadeCompra:'kg', qtdComprada:1, valorPago:0, fornecedor:'', dataCompra:null,
          observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, fatorConversaoUso:null,
          itensPreparo:[{ id:'item1', insumoIngredienteId:'insumo-existente', quantidade:1, unidadeUso:'kg' }],
          criadoEm:new Date().toISOString(),
          historico:[{ data:new Date().toISOString(), qtdComprada:1, valorPago:0, unidadeCompra:'kg', fornecedor:'', custoPorUnidadeCompra:0, variacaoPct:null, motivo:'Cadastro inicial' }] }
      ],
      fichas:[], categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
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

  await page.evaluate(() => { location.hash = '#/insumos'; });
  await page.waitForTimeout(150);

  /* ============ (1) Botão existe ============ */
  check('Botão "Importar relatório" existe na tela de Insumos', await page.evaluate(() => !!document.querySelector('button[onclick="abrirImportarInsumos()"]')));

  /* ============ (2)+(3)+(4)+(5)+(6) Upload do .xlsx ============ */
  await page.evaluate(() => abrirImportarInsumos());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_ins_arquivo', xlsxPath);
  await page.waitForTimeout(200);

  const mapeamento = await page.evaluate(() => {
    const valorSelecionado = (campo) => {
      const sel = document.getElementById('imp_ins_map_'+campo);
      return sel ? sel.options[sel.selectedIndex].textContent : null;
    };
    return {
      nome: valorSelecionado('nome'),
      categoria: valorSelecionado('categoria'),
      fornecedor: valorSelecionado('fornecedor'),
      dataCompra: valorSelecionado('dataCompra'),
      qtdComprada: valorSelecionado('qtdComprada'),
      unidadeCompra: valorSelecionado('unidadeCompra'),
      valorPago: valorSelecionado('valorPago'),
      estoqueQtd: valorSelecionado('estoqueQtd'),
      estoqueMinimo: valorSelecionado('estoqueMinimo')
    };
  });
  check('Auto-mapeamento identificou a coluna de Nome', mapeamento.nome==='Nome do insumo');
  check('Auto-mapeamento identificou a coluna de Categoria', mapeamento.categoria==='Categoria');
  check('Auto-mapeamento identificou a coluna de Fornecedor', mapeamento.fornecedor==='Fornecedor');
  check('Auto-mapeamento identificou a coluna de Data da compra', mapeamento.dataCompra==='Data da compra');
  check('Auto-mapeamento identificou a coluna de Quantidade comprada', mapeamento.qtdComprada==='Quantidade comprada');
  check('Auto-mapeamento identificou a coluna de Unidade de compra', mapeamento.unidadeCompra==='Unidade de compra');
  check('Auto-mapeamento identificou a coluna de Valor total pago', mapeamento.valorPago==='Valor total pago');
  check('Auto-mapeamento identificou a coluna de Estoque atual', mapeamento.estoqueQtd==='Estoque atual');
  check('Auto-mapeamento identificou a coluna de Estoque mínimo', mapeamento.estoqueMinimo==='Estoque mínimo');

  const unidadePadraoVisivel = await page.evaluate(() => {
    const div = document.getElementById('imp_ins_campoUnidadePadrao');
    return div && div.style.display === 'none';
  });
  check('Com coluna de Unidade mapeada, o seletor de unidade padrão fica escondido', unidadePadraoVisivel);

  const textoPreview = await page.locator('#modalGeralBox').innerText();
  check('Tela de mapeamento mostra a prévia com o nome do arquivo', /insumos-teste\.xlsx/.test(textoPreview));
  check('Tela de mapeamento avisa que nome repetido vai sobrepor o cadastro existente', /atualizado/i.test(textoPreview));

  await page.click('button:has-text("Importar 7 insumo")');
  await page.waitForTimeout(150);

  const textoResultado = await page.locator('#modalGeralBox').innerText();
  check('Resultado informa 2 insumos novos importados (Refrigerante e Óleo)', /2\s*insumo\(s\) novo/i.test(textoResultado));
  check('Resultado informa 1 insumo já cadastrado atualizado (Farinha)', /1\s*insumo\(s\) já cadastrado\(s\) foram atualizados/i.test(textoResultado));
  check('Resultado informa 1 linha ignorada por já existir um insumo PREPARADO com esse nome', /1\s*linha\(s\) ficaram de fora porque já existe um insumo PREPARADO/i.test(textoResultado));
  check('Resultado informa 3 linhas com erro (sem nome, sem quantidade, sem valor)', /3\s*linha\(s\) com erro/i.test(textoResultado));

  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(200);

  const dadosImportados = await page.evaluate(() => {
    const insumos = Store.get().insumos;
    const farinha = insumos.find(i=>i.id==='insumo-existente');
    const refrigerante = insumos.find(i=>i.nome==='Refrigerante lata');
    const oleo = insumos.find(i=>i.nome==='Óleo de soja');
    const preparado = insumos.find(i=>i.id==='insumo-preparado');
    return {
      totalInsumos: insumos.length,
      farinha: farinha ? { valorPago:farinha.valorPago, qtdComprada:farinha.qtdComprada, unidadeCompra:farinha.unidadeCompra, fornecedor:farinha.fornecedor, dataCompra:farinha.dataCompra, historicoLen:farinha.historico.length } : null,
      refrigerante: refrigerante ? { unidadeCompra:refrigerante.unidadeCompra, qtdComprada:refrigerante.qtdComprada, valorPago:refrigerante.valorPago } : null,
      oleo: oleo ? { unidadeCompra:oleo.unidadeCompra } : null,
      preparado: preparado ? { valorPago:preparado.valorPago, fornecedor:preparado.fornecedor, qtdComprada:preparado.qtdComprada } : null,
      salExiste: insumos.some(i=>i.nome==='Sal'),
      acucarExiste: insumos.some(i=>i.nome==='Açúcar'),
      semNomeExiste: insumos.some(i=>i.categoria==='Categoria sem nome')
    };
  });
  check('Total de insumos bate (2 pré-existentes + 2 novos; a linha PREPARADA não duplicou nem sobrescreveu)', dadosImportados.totalInsumos===4);
  check('Farinha (já existente) foi ATUALIZADA com os dados da planilha', dadosImportados.farinha && dadosImportados.farinha.valorPago===87.5 && dadosImportados.farinha.qtdComprada===25 && dadosImportados.farinha.fornecedor==='Distribuidora ABC');
  check('Data ambígua (dia <= 12) da Farinha foi lida certa, sem trocar dia por mês', dadosImportados.farinha && dadosImportados.farinha.dataCompra === mesAnteriorIso);
  check('Atualizar a Farinha (custo mudou) fez o histórico de preço crescer — a "regra de ouro" disparou', dadosImportados.farinha && dadosImportados.farinha.historicoLen === 2);
  check('"Quilograma" foi reconhecido e virou o código "kg"', dadosImportados.farinha && dadosImportados.farinha.unidadeCompra === 'kg');
  check('"Unidade" foi reconhecido e virou o código "un"', dadosImportados.refrigerante && dadosImportados.refrigerante.unidadeCompra === 'un');
  check('"Litro" foi reconhecido e virou o código "l"', dadosImportados.oleo && dadosImportados.oleo.unidadeCompra === 'l');
  check('O insumo PREPARADO não foi tocado (valor pago continua 0, fornecedor continua vazio, quantidade continua 1)', dadosImportados.preparado && dadosImportados.preparado.valorPago===0 && dadosImportados.preparado.fornecedor==='' && dadosImportados.preparado.qtdComprada===1);
  check('Linha "Sal" (sem quantidade) não virou insumo', !dadosImportados.salExiste);
  check('Linha "Açúcar" (sem valor) não virou insumo', !dadosImportados.acucarExiste);
  check('Linha sem nome não virou insumo', !dadosImportados.semNomeExiste);

  /* ============ (7)+(9) Upload de .csv sem coluna de Unidade — usa o seletor de unidade padrão ============ */
  await page.evaluate(() => abrirImportarInsumos());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_ins_arquivo', csvPath);
  await page.waitForTimeout(200);

  const unidadePadraoVisivelCsv = await page.evaluate(() => {
    const div = document.getElementById('imp_ins_campoUnidadePadrao');
    return div && div.style.display !== 'none';
  });
  check('CSV sem coluna de Unidade: aparece o seletor de "unidade padrão"', unidadePadraoVisivelCsv);
  await page.selectOption('#imp_ins_unidadePadrao', 'un');
  await page.click('button:has-text("Importar 1 insumo")');
  await page.waitForTimeout(150);
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  const embalagem = await page.evaluate(() => Store.get().insumos.find(i=>i.nome==='Embalagem descartável'));
  check('CSV: insumo "Embalagem descartável" foi criado com a unidade padrão escolhida (un)', embalagem && embalagem.unidadeCompra==='un' && embalagem.qtdComprada===100 && embalagem.valorPago===45);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importação de Insumos por planilha, render/UI) ===');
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
