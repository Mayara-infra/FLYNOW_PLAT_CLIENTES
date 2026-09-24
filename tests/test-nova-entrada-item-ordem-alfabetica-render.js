/* =====================================================================
   "Nova entrada" (abrirFormLancamento) — o seletor "O que foi vendido"
   passa a listar produtos e serviços em ordem alfabética.

   Pedido da Mayara, junto de um print da lista de tênis fora de ordem
   (ADIZERO, ADIDAS CAMPUS ..., ADIDAS SAMBA, FILA, NIKE, OLIMPIKUS, NEW
   BALANCE, AIR FORCE ... — a ordem de cadastro, não alfabética): "gostaria
   que os produtos ficasse em ordem alfabética".

   Reproduz o mesmo fixture do print (nomes fora de ordem, com acento e
   maiúscula misturados) e confirma que:
   (1) A lista de produtos aparece em ordem alfabética (A→Z, ignorando
       acento/maiúscula).
   (2) A lista de serviços também (mesmo seletor, outro tipo).
   (3) A opção vazia ("— Nenhum produto específico —") continua sempre
       em primeiro, antes de qualquer nome.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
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

    // Mesmos nomes do print da usuária, na mesma ordem "de cadastro" fora
    // de ordem alfabética.
    const nomesProdutos = [
      'ADIZERO BOSTON 12 PRATA', 'ADIDAS CAMPUS TODO PRETO', 'ADIDAS CAMPUS VERDE',
      'ADIDAS CAMPUS CINZA', 'ADIDAS CAMPUS BRANCO', 'ADIDAS SAMBA OFF',
      'FILA RUNNING GEAR', 'NIKE ZOOM', 'OLIMPIKUS CORRE TODO PRETO',
      'NEW BALANCE 9060 PRETO/CINZA', 'NIKE ZOOM BRANCO/VERDE ÁGUA',
      'NEW BALANCE REBEL', 'AIR FORCE', 'ADIZERO ADIOS PRO 3',
      'OLIMPIKUS CORRE TURBO', 'ADIDAS ADIZERO DRIVE RC', 'NEW BALANCE 9060',
      'ADIDAS DURAMA SPEED'
    ];
    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, saldoInicialCaixa:0, saldoInicialData:null },
      insumos:[],
      fichas: nomesProdutos.map((nome,i)=>({
        id:'ficha-'+i, nome, categoria:'Calçados', unidadeVenda:'1 unidade',
        custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
        precoCompra:50, precoAtual:150, estoqueQtd:10, estoqueMinimo:2, estoqueMaximo:20, estoqueReporEm:2,
        codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString()
      })),
      servicos: [
        { id:'servico-1', nome:'Troca de cadarço', tipoServico:'servico', valor:10, criadoEm:new Date().toISOString() },
        { id:'servico-2', nome:'Costura simples', tipoServico:'servico', valor:20, criadoEm:new Date().toISOString() },
        { id:'servico-3', nome:'Higienização premium', tipoServico:'servico', valor:35, criadoEm:new Date().toISOString() }
      ],
      categorias:[ {id:'cat-vendas', nome:'Venda de produtos', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      entradas:[], saidas:[], planejado:[], clientes:[], vendas:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], custosFixos:[], taxas:[], notificacoes:[],
      usuariosEmpresa:[{ id:'user-gerente-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });
  await page.waitForTimeout(200);

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);

  const opcoesProduto = await page.evaluate(() => [...document.getElementById('lc_item').options].map(o=>o.textContent));
  const nomesProdutoOrdenados = opcoesProduto.slice(1); // tira "— Nenhum produto específico —"
  const esperadoProduto = [...nomesProdutoOrdenados].sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'}));

  check('A opção vazia "— Nenhum produto específico —" continua em primeiro', opcoesProduto[0] === '— Nenhum produto específico —');
  check('A lista de produtos aparece em ordem alfabética (A→Z)', JSON.stringify(nomesProdutoOrdenados) === JSON.stringify(esperadoProduto));
  check('"ADIDAS ADIZERO DRIVE RC" vem antes de "ADIDAS CAMPUS BRANCO"', nomesProdutoOrdenados.indexOf('ADIDAS ADIZERO DRIVE RC') < nomesProdutoOrdenados.indexOf('ADIDAS CAMPUS BRANCO'));
  check('"AIR FORCE" vem antes de qualquer "FILA"/"NIKE"/"NEW BALANCE"/"OLIMPIKUS" (ordem alfabética, não de cadastro)', nomesProdutoOrdenados.indexOf('AIR FORCE') < nomesProdutoOrdenados.indexOf('FILA RUNNING GEAR'));

  await page.selectOption('#lc_tipoItem', 'servico');
  await page.waitForTimeout(120);
  const opcoesServico = await page.evaluate(() => [...document.getElementById('lc_item').options].map(o=>o.textContent));
  check('A lista de SERVIÇOS também aparece em ordem alfabética', JSON.stringify(opcoesServico) === JSON.stringify(['— Nenhum serviço específico —', 'Costura simples', 'Higienização premium', 'Troca de cadarço']));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO ("Nova entrada" — lista de produtos/serviços em ordem alfabética) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  for(const c of checks){
    console.log((c.ok ? 'OK  ' : 'FALHOU') + ' - ' + c.name);
    if(!c.ok) allOk = false;
  }
  console.log('');
  console.log(allOk ? 'TODOS OS TESTES PASSARAM' : 'ALGUM TESTE FALHOU');
  await browser.close();
  process.exit(allOk ? 0 : 1);
})();
