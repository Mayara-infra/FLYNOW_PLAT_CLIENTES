/* =====================================================================
   A Mayara mandou um .xls de verdade (produtos.xls, exportado de outro
   sistema — formato binário Excel 97-2003/CFB) e a importação de
   Produtos deu erro: "Não consegui ler esse arquivo. Confira se é um
   .xlsx, .xls ou .csv válido."

   Investigando: o arquivo é um .xls genuíno (confirmado via `file` —
   "CDFV2 Microsoft Excel"), mas a biblioteca então usada pelo sistema
   (vendor/xlsx.mini.min.js, build "mini" do SheetJS) não tem o parser
   desse formato binário antigo (CFB/BIFF) — só lê .xlsx/.xlsb/.csv, que
   são baseados em zip. Reproduzido isoladamente com o arquivo real da
   Mayara: `XLSX.read` lançava "parse_xlscfb is not defined".

   Ajuste pós-101: trocado vendor/xlsx.mini.min.js pelo build "full" do
   SheetJS (mesma versão, 0.18.5), que inclui esse parser e as tabelas de
   codepage pra acentuação — testado e confirmado com este MESMO arquivo
   real antes da troca entrar no código do sistema (ver README 104).

   Este teste usa o arquivo real da Mayara (tests/fixtures/produtos-
   mayara-real.xls, 858 produtos, exportado de outro sistema de gestão)
   pra garantir que a importação de Produtos continua funcionando com
   arquivos .xls binários de verdade — não só com .xlsx/.csv gerados
   pela própria biblioteca (que é o que o teste "feliz" já existente,
   test-importar-produtos-render.js, cobre).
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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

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
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[], vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Loja', email:'d@d.com', papel:'company_admin', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('fichas');
  });
  await page.waitForTimeout(150);

  await page.evaluate(() => { abrirImportarProdutos(); });
  await page.waitForTimeout(80);

  const xlsReal = path.resolve(__dirname, 'fixtures', 'produtos-mayara-real.xls');
  await page.setInputFiles('#imp_arquivo', xlsReal);
  await page.waitForTimeout(400);

  /* ---------------- (1) O arquivo .xls real foi lido sem erro ---------------- */
  check('O .xls real da Mayara foi lido (NÃO apareceu o erro "Não consegui ler esse arquivo")', await page.evaluate(() =>
    window._importarProdutos && window._importarProdutos.etapa === 'mapeamento'
  ));
  check('As 858 linhas de produto do arquivo real foram todas encontradas', await page.evaluate(() =>
    window._importarProdutos.linhas.length === 858
  ));
  check('O cabeçalho real da planilha ("Código", "Descrição", "Preço de Venda"...) foi lido com acentuação correta', await page.evaluate(() => {
    const h = window._importarProdutos.headers;
    return h.includes('Código') && h.includes('Descrição') && h.includes('Preço de Venda');
  }));

  /* ---------------- (2) Auto-mapeamento pegou as colunas certas ---------------- */
  check('Campo "Nome do produto" foi auto-mapeado para a coluna "Descrição"', await page.evaluate(() =>
    document.getElementById('imp_map_nome').selectedOptions[0].textContent === 'Descrição'
  ));
  check('Campo "Código (SKU)" foi auto-mapeado para a coluna "Código"', await page.evaluate(() =>
    document.getElementById('imp_map_codigo').selectedOptions[0].textContent === 'Código'
  ));
  check('Campo "Preço de venda" foi auto-mapeado para a coluna "Preço de Venda"', await page.evaluate(() =>
    document.getElementById('imp_map_precoAtual').selectedOptions[0].textContent === 'Preço de Venda'
  ));
  check('Campo "Preço de custo/compra" foi auto-mapeado para a coluna "Preço Compra"', await page.evaluate(() =>
    document.getElementById('imp_map_precoCompra').selectedOptions[0].textContent === 'Preço Compra'
  ));
  check('Campo "Estoque atual" foi auto-mapeado para a coluna "Estoque"', await page.evaluate(() =>
    document.getElementById('imp_map_estoqueQtd').selectedOptions[0].textContent === 'Estoque'
  ));

  /* ---------------- (3) Confirmar a importação ---------------- */
  await page.evaluate(() => { _importarProdutos_confirmar(); });
  await page.waitForTimeout(400);

  check('Resultado: 848 produtos novos importados (858 linhas, 10 nomes repetidos dentro do próprio arquivo)', await page.evaluate(() =>
    window._importarProdutos.resultado.importados === 848
  ));
  check('Resultado: 10 linhas tratadas como atualização (nome repetido dentro do próprio arquivo — a última linha prevalece)', await page.evaluate(() =>
    window._importarProdutos.resultado.atualizados === 10
  ));
  check('Resultado: nenhuma linha ignorada (todas as 858 linhas têm nome preenchido)', await page.evaluate(() =>
    window._importarProdutos.resultado.ignorados === 0
  ));
  check('848 fichas técnicas foram realmente criadas no cadastro', await page.evaluate(() =>
    Store.get().fichas.length === 848
  ));

  /* ---------------- (4) Um produto real específico foi importado com os dados certos ---------------- */
  const bota = await page.evaluate(() => Store.get().fichas.find(f => f.nome === 'BOTA PRETA N°42 (IMBISEG)'));
  check('Produto real "BOTA PRETA N°42 (IMBISEG)" foi importado', !!bota);
  check('Código (SKU) do produto real veio certo (24318577)', !!bota && bota.codigo === '24318577');
  check('Preço de venda do produto real veio certo (R$ 60)', !!bota && bota.precoAtual === 60);
  check('Preço de compra do produto real veio certo (R$ 30)', !!bota && bota.precoCompra === 30);
  check('Estoque atual do produto real veio certo (3)', !!bota && bota.estoqueQtd === 3);
  check('Fornecedor do produto real veio certo ("Fornecedor Padrão")', !!bota && bota.fornecedor === 'Fornecedor Padrão');

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Importar Produtos — arquivo .xls real/binário da Mayara) ===');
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
