/* =====================================================================
   Bug real reportado pela usuária, com prints mostrando o número de
   "vendas sem entrada" crescendo (2 → 7) com datas recentes: "Meus
   clientes estão reclamando que registram uma entrada e depois aparece
   isso, e some das entradas. acredito que tenha algum bug. preciso que
   veja isso e retorne esses erros para as entradas."

   Investigação: Store.addVenda dispara DUAS gravações em segundo plano
   (a Venda, depois a Entrada vinculada) sem esperar nenhuma delas
   terminar antes de fechar o formulário e avisar "sucesso" — se a aba for
   trocada/fechada (ex: WhatsApp) bem nesse intervalo, a gravação da
   Entrada (que dispara depois) é a mais provável de se perder,
   sobrando uma "venda sem entrada".

   Este teste cobre as duas partes da correção:

   (1) RECUPERAÇÃO: a tela de Entradas ganha um botão "💾 Registrar a
       entrada que faltou" ao lado de "🗑️ Excluir venda", em toda venda
       órfã — clicar nele recria a Entrada com os dados da própria venda
       (data, valor, forma de pagamento, cliente, categoria) e a venda
       sai da lista de "sem entrada vinculada".
   (2) PROTEÇÃO CONTRA DUPLICIDADE: se a venda já tiver ganho uma entrada
       entre a tela carregar e o clique (outro dispositivo, clique
       duplo), Store.recuperarEntradaDeVenda não cria uma segunda.
   (3) RESILIÊNCIA NA ORIGEM: salvarLancamento() agora espera a gravação
       de verdade (venda + entrada) terminar no banco antes de fechar o
       formulário — simulado aqui com uma gravação "lenta" de propósito,
       provando que o botão Salvar fica desabilitado e o formulário
       continua aberto até a gravação terminar (nunca fecha “na hora”,
       deixando a pessoa livre pra trocar de aba antes da Entrada
       terminar de salvar).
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
    // Mock com um atraso CONTROLÁVEL na gravação de 'entradas' — de
    // propósito, pra dar tempo do teste observar o estado "ainda
    // salvando" (botão desabilitado, modal ainda aberto) antes da
    // gravação terminar, provando que salvarLancamento() de verdade
    // espera _prontoEscrita em vez de fechar na hora.
    window.__atrasoEntradaMs = 0;
    window._sb = () => ({
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){
            if(table === 'entradas' && window.__atrasoEntradaMs > 0){
              return new Promise(resolve => setTimeout(() => resolve({ data: Array.isArray(row)?row:[row], error: null }), window.__atrasoEntradaMs));
            }
            return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null });
          },
          update(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const catVendas = { id:'cat-vendas', nome:'Vendas de produtos', tipo:'entrada', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        { id:'ficha-tenis', nome:'Tênis Air', categoria:'Calçados', unidadeVenda:'1 par', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:100, precoAtual:200, estoqueQtd:10, estoqueMinimo:2, estoqueMaximo:30, estoqueReporEm:2, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ catVendas ],
      entradas:[], saidas:[], planejado:[],
      clientes:[ {id:'cliente-ju', nome:'Julia', telefone:'', observacoes:'', criadoEm:new Date().toISOString()} ],
      // Duas vendas ÓRFÃS já existentes (o cenário real reportado pela
      // usuária: vendas pagas, sem nenhuma Entrada com vendaId apontando
      // pra elas) — uma será recuperada pelo botão, a outra usada pra
      // provar a proteção contra duplicidade.
      vendas:[
        { id:'venda-orfa-1', data:'2026-09-25', clienteId:'cliente-ju', clienteNome:'Julia', formaPagamento:'Pix', status:'pago', valorTotal:200, itens:[{id:'it-1', tipo:'produto', fichaId:'ficha-tenis', servicoId:null, quantidade:1, precoUnitario:200, tamanho:null}], criadoEm:new Date().toISOString(), categoriaId:'cat-vendas', descricao:'', taxas:null, desconto:null },
        { id:'venda-orfa-2', data:'2026-09-26', clienteId:null, clienteNome:'', formaPagamento:'Dinheiro', status:'pago', valorTotal:80, itens:[{id:'it-2', tipo:'produto', fichaId:'ficha-tenis', servicoId:null, quantidade:1, precoUnitario:80, tamanho:null}], criadoEm:new Date().toISOString(), categoriaId:'cat-vendas', descricao:'', taxas:null, desconto:null }
      ],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'company-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes: 9, ano: 2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(200);

  /* ============ Aviso mostra as 2 vendas órfãs, com os dois botões ============ */
  let texto = await page.locator('#viewRoot').innerText();
  check('Aviso mostra "2 venda(s) sem nenhuma entrada vinculada"', /2 venda\(s\) sem nenhuma entrada vinculada/.test(texto));
  check('Aviso explica que pode ser o dinheiro recebido com o registro perdido (não só "sujeira antiga")', /gravação|se perdeu|recebido/i.test(texto));
  check('Botão "💾 Registrar a entrada que faltou" aparece em cada venda órfã', await page.evaluate(() => document.querySelectorAll('#ent_listaVendasOrfas button[onclick^="recuperarEntradaDeVendaOrfa"]').length === 2));
  check('Botão "🗑️ Excluir venda" continua existindo ao lado', await page.evaluate(() => document.querySelectorAll('#ent_listaVendasOrfas button[onclick^="excluirVendaOrfa"]').length === 2));

  /* ============ (1) Recuperar a entrada da venda-orfa-1 ============ */
  await page.click(`button[onclick="recuperarEntradaDeVendaOrfa('venda-orfa-1')"]`);
  await page.waitForTimeout(150);

  const entradaRecuperada = await page.evaluate(() => Store.get().entradas.find(e=>e.vendaId==='venda-orfa-1'));
  check('Uma Entrada foi criada, vinculada à venda-orfa-1 (vendaId)', !!entradaRecuperada);
  check('A entrada recuperada tem o MESMO valor da venda (200,00)', !!entradaRecuperada && entradaRecuperada.valor === 200);
  check('A entrada recuperada tem a MESMA data da venda (2026-09-25)', !!entradaRecuperada && entradaRecuperada.data === '2026-09-25');
  check('A entrada recuperada tem a mesma forma de pagamento (Pix)', !!entradaRecuperada && entradaRecuperada.formaPagamento === 'Pix');
  check('A entrada recuperada herda o cliente da venda (Julia)', !!entradaRecuperada && entradaRecuperada.clienteNome === 'Julia' && entradaRecuperada.clienteId === 'cliente-ju');

  texto = await page.locator('#viewRoot').innerText();
  check('Depois de recuperar, só sobra 1 venda órfã no aviso (a venda-orfa-1 saiu da lista)', /1 venda\(s\) sem nenhuma entrada vinculada/.test(texto));

  /* ============ (2) Proteção contra duplicidade ============ */
  const resultadoDuplicado = await page.evaluate(() => Store.recuperarEntradaDeVenda('venda-orfa-1'));
  check('Chamar recuperarEntradaDeVenda de novo pra uma venda que JÁ tem entrada não cria uma segunda (retorna null)', resultadoDuplicado === null);
  const totalEntradasVenda1 = await page.evaluate(() => Store.get().entradas.filter(e=>e.vendaId==='venda-orfa-1').length);
  check('Continua existindo exatamente 1 entrada vinculada à venda-orfa-1 (nunca duplicou)', totalEntradasVenda1 === 1);

  /* ============ (3) Resiliência: salvarLancamento espera a gravação terminar ============ */
  await page.evaluate(() => { window.__atrasoEntradaMs = 400; });
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  await page.fill('#lc_data', '2026-09-28');
  await page.selectOption('#lc_categoria', 'cat-vendas');
  await page.selectOption('#lc_item', 'ficha-tenis');
  await page.waitForTimeout(100);
  await page.click('button[onclick="salvarLancamento()"]');

  // Logo depois do clique (bem antes dos 400ms do mock terminarem): o
  // formulário deve continuar ABERTO e o botão Salvar DESABILITADO — é
  // exatamente essa janela de tempo que antes ficava livre pra trocar de
  // aba sem nenhum aviso, e que agora trava o formulário até terminar.
  await page.waitForTimeout(100);
  check('Bem depois de clicar em Salvar, mas ANTES da gravação (lenta) terminar, o modal continua aberto', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  check('E o botão Salvar fica desabilitado nesse meio tempo (evita clique duplo)', await page.evaluate(() => document.getElementById('lc_btnSalvar') && document.getElementById('lc_btnSalvar').disabled === true));

  // Espera o suficiente pra gravação (400ms) realmente terminar.
  await page.waitForTimeout(500);
  check('Depois que a gravação termina de verdade, o modal fecha', await page.evaluate(() => !document.getElementById('modalGeral').classList.contains('open')));
  const vendaNova = await page.evaluate(() => Store.get().vendas.find(v=>v.data==='2026-09-28'));
  check('E a venda nova JÁ tem sua Entrada vinculada (não é mais uma venda órfã)', !!vendaNova && await page.evaluate((vid) => Store.get().entradas.some(e=>e.vendaId===vid), vendaNova.id));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Recuperar entrada de venda órfã + salvarLancamento resiliente) ===');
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
