/* =====================================================================
   Smoke test (navegador real) da importação de Produtos por planilha
   (Excel/CSV) — pedido da usuária: "preciso que tenha um botão de
   upload onde eu possa puxar os produtos de um excel ou PDF" (ela
   confirmou que o formato real é Excel/CSV com colunas; PDF ficou de
   fora desta versão, ver comentário no topo de js/import-produtos.js).

   Cobre:
   1. Botão "Importar produtos" existe na tela de Produtos.
   2. Upload de um .xlsx real gera a tela de mapeamento com o
      auto-mapeamento correto (Nome/Categoria/Tipo/Preços/Estoque).
   3. Confirmar a importação cria as fichas técnicas certas (inclusive
      convertendo "Revenda"/"Fabricado" e valores em formato BR "12,50").
   4. Linha sem nome é ignorada (contada no resultado).
   5. Produto com nome já existente no cadastro gera aviso de duplicado
      (mas é importado normalmente, nunca bloqueado/mesclado).
   6. Upload de um .csv também funciona (mesmo motor).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.mini.min.js'));

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flynow-import-'));

  // ---- Gera um .xlsx de teste (mesma biblioteca usada pelo app) ----
  const dadosXlsx = [
    ['Nome do produto','Categoria','Tipo','Preço de venda','Preço de compra','Estoque atual','Estoque mínimo'],
    ['Espetinho de frango','Espetinhos','Fabricado','12,50','','30','5'],
    ['Coca-Cola 350ml','Bebidas','Revenda',6,3.5,50,10],
    ['','Categoria sem nome','Fabricado',10,'',5,1], // linha sem nome — deve ser ignorada
    ['Coca-Cola 350ml','Bebidas','Revenda',6.5,3.5,20,5] // nome duplicado (repetido no próprio arquivo)
  ];
  const ws = XLSX.utils.aoa_to_sheet(dadosXlsx);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Produtos');
  const xlsxPath = path.join(tmpDir, 'produtos-teste.xlsx');
  fs.writeFileSync(xlsxPath, XLSX.write(wb, {type:'buffer', bookType:'xlsx'}));

  // ---- Gera um .csv de teste ----
  const csvPath = path.join(tmpDir, 'produtos-teste.csv');
  fs.writeFileSync(csvPath, 'Nome,Categoria,Tipo,Preco de venda\nSalgado assado,Salgados,Fabricado,7.5\nRefrigerante Lata,Bebidas,Revenda,5\n', 'utf8');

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
      insumos:[],
      fichas:[
        { id:'ficha-existente', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade',
          custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
          precoCompra:3, precoAtual:6, margemDesejadaPct:30, volumeVendidoMensal:null,
          estoqueQtd:5, estoqueMinimo:2, estoqueMaximo:20, estoqueReporEm:2,
          codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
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

  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);

  /* ============ (1) Botão existe ============ */
  check('Botão "Importar produtos" existe na tela de Produtos', await page.evaluate(() => !!document.querySelector('button[onclick="abrirImportarProdutos()"]')));

  /* ============ (2)+(3)+(4)+(5) Upload do .xlsx ============ */
  await page.evaluate(() => abrirImportarProdutos());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_arquivo', xlsxPath);
  await page.waitForTimeout(200);

  const mapeamento = await page.evaluate(() => {
    const valorSelecionado = (campo) => {
      const sel = document.getElementById('imp_map_'+campo);
      return sel ? sel.options[sel.selectedIndex].textContent : null;
    };
    return {
      nome: valorSelecionado('nome'),
      categoria: valorSelecionado('categoria'),
      tipoProduto: valorSelecionado('tipoProduto'),
      precoAtual: valorSelecionado('precoAtual'),
      precoCompra: valorSelecionado('precoCompra'),
      estoqueQtd: valorSelecionado('estoqueQtd'),
      estoqueMinimo: valorSelecionado('estoqueMinimo')
    };
  });
  check('Auto-mapeamento identificou a coluna de Nome', mapeamento.nome==='Nome do produto');
  check('Auto-mapeamento identificou a coluna de Categoria', mapeamento.categoria==='Categoria');
  check('Auto-mapeamento identificou a coluna de Tipo', mapeamento.tipoProduto==='Tipo');
  check('Auto-mapeamento identificou a coluna de Preço de venda (não confundiu com custo)', mapeamento.precoAtual==='Preço de venda');
  check('Auto-mapeamento identificou a coluna de Preço de compra', mapeamento.precoCompra==='Preço de compra');
  check('Auto-mapeamento identificou a coluna de Estoque atual', mapeamento.estoqueQtd==='Estoque atual');
  check('Auto-mapeamento identificou a coluna de Estoque mínimo', mapeamento.estoqueMinimo==='Estoque mínimo');

  const textoPreview = await page.locator('#modalGeralBox').innerText();
  check('Tela de mapeamento mostra a prévia com o nome do arquivo', /produtos-teste\.xlsx/.test(textoPreview));
  check('Tela de mapeamento oferece importar as 4 linhas de dados (incluindo a sem nome)', /Importar 4 produto/.test(textoPreview));
  check('Tela de mapeamento avisa que nome repetido vai sobrepor o cadastro existente', /atualizado/i.test(textoPreview));

  await page.click('button:has-text("Importar 4 produto")');
  await page.waitForTimeout(150);

  const textoResultado = await page.locator('#modalGeralBox').innerText();
  check('Resultado informa 1 produto novo importado (Espetinho)', /1\s*produto\(s\) novo/i.test(textoResultado));
  check('Resultado informa 2 produtos já cadastrados atualizados (as 2 linhas de Coca-Cola sobrepuseram o cadastro)', /2\s*produto\(s\) já cadastrado\(s\) foram atualizados/i.test(textoResultado));
  check('Resultado informa 1 linha ignorada (sem nome)', /1\s*linha\(s\) foram ignoradas/i.test(textoResultado));

  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(200);

  const dadosImportados = await page.evaluate(() => {
    const fichas = Store.get().fichas;
    const espetinho = fichas.find(f=>f.nome==='Espetinho de frango');
    const cocas = fichas.filter(f=>f.nome==='Coca-Cola 350ml');
    return {
      totalFichas: fichas.length,
      espetinho: espetinho ? { categoria: espetinho.categoria, tipoProduto: espetinho.tipoProduto, precoAtual: espetinho.precoAtual, estoqueQtd: espetinho.estoqueQtd, estoqueMinimo: espetinho.estoqueMinimo } : null,
      qtdCocas: cocas.length,
      coca: cocas[0] ? { id: cocas[0].id, precoAtual: cocas[0].precoAtual, precoCompra: cocas[0].precoCompra, estoqueQtd: cocas[0].estoqueQtd, estoqueMinimo: cocas[0].estoqueMinimo, estoqueMaximo: cocas[0].estoqueMaximo } : null
    };
  });
  check('Total de fichas bate (1 pré-existente sobreposta + 1 nova)', dadosImportados.totalFichas===2);
  check('Espetinho importado com a categoria certa', dadosImportados.espetinho && dadosImportados.espetinho.categoria==='Espetinhos');
  check('Espetinho importado como Fabricado', dadosImportados.espetinho && dadosImportados.espetinho.tipoProduto==='fabricado');
  check('Preço "12,50" (formato BR) foi convertido corretamente para 12.5', dadosImportados.espetinho && Math.abs(dadosImportados.espetinho.precoAtual-12.5)<0.001);
  check('Estoque atual/mínimo do Espetinho importados corretamente (30/5)', dadosImportados.espetinho && dadosImportados.espetinho.estoqueQtd===30 && dadosImportados.espetinho.estoqueMinimo===5);
  check('Continua existindo só 1 "Coca-Cola 350ml" (as 2 linhas do arquivo sobrepuseram o cadastro existente, nunca duplicaram)', dadosImportados.qtdCocas===1 && dadosImportados.coca && dadosImportados.coca.id==='ficha-existente');
  check('Coca-Cola foi sobreposta com os dados da ÚLTIMA linha da planilha (venda 6,50 / estoque 20 / mínimo 5)', dadosImportados.coca && Math.abs(dadosImportados.coca.precoAtual-6.5)<0.001 && dadosImportados.coca.estoqueQtd===20 && dadosImportados.coca.estoqueMinimo===5);
  check('Estoque máximo da Coca-Cola não foi mexido (a planilha não trouxe essa coluna) — continua 20', dadosImportados.coca && dadosImportados.coca.estoqueMaximo===20);

  /* ============ (6) Upload de .csv também funciona ============ */
  await page.evaluate(() => abrirImportarProdutos());
  await page.waitForTimeout(100);
  await page.setInputFiles('#imp_arquivo', csvPath);
  await page.waitForTimeout(200);
  const mapeamentoCsv = await page.evaluate(() => {
    const sel = document.getElementById('imp_map_nome');
    return sel ? sel.options[sel.selectedIndex].textContent : null;
  });
  check('CSV: auto-mapeamento identificou a coluna de Nome', mapeamentoCsv==='Nome');
  await page.click('button:has-text("Importar 2 produto")');
  await page.waitForTimeout(150);
  const textoResultadoCsv = await page.locator('#modalGeralBox').innerText();
  check('CSV: 2 produtos importados', /2.*importado/.test(textoResultadoCsv));
  await page.click('button:has-text("Concluir")');
  await page.waitForTimeout(150);
  check('CSV: produto "Salgado assado" foi criado', await page.evaluate(() => Store.get().fichas.some(f=>f.nome==='Salgado assado')));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importação de Produtos por planilha, render/UI) ===');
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
