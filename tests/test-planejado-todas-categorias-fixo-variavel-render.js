/* =====================================================================
   Planejado x Realizado — TODAS as categorias aparecem sempre, em
   qualquer mês, e ganham uma coluna "Fixo/Variável".

   Pedido da Mayara, junto de um print da tela: "quero que no planejado e
   realizado já venha todos os custos na tabela em todos os meses, e
   fique somente para editar, e que tenha a informação se é fixo ou
   variavel (de acordo com as categorias) e os fixos já fiquem os valores
   de acordo com o cadastrado nos custos fixos, assim eu não preciso todo
   mês ficar adicionando um por um."

   Antes, uma categoria só aparecia na tela se tivesse um valor planejado
   manual, algum lançamento naquele mês, uma parcela de cartão ou um
   Custo Fixo vinculado — sem nenhum desses, ela sumia, obrigando a
   usuária a clicar em "+ Definir valor planejado" pra ela reaparecer.

   Cobre:
   (1) Num mês SEM nenhum lançamento, planejado manual ou parcela de
       cartão, todas as categorias cadastradas ainda aparecem na tabela
       (a lista vira só pra editar, nunca "some").
   (2) A categoria com Custo Fixo vinculado (Aluguel, grupo "Fixo") já
       vem com o valor do Custo Fixo como Planejado, e continua editável
       pelo lápis (✏️).
   (3) A coluna "Fixo/Variável" mostra a classificação certa: "Fixo" pra
       quem tem `grupo:'fixo'`, "Variável" pra quem tem `grupo:'variavel'`,
       "não classificado" pra saída sem grupo definido, e "não se aplica"
       pra categoria de entrada (Fixo/Variável não existe pra entrada).
   (4) Categoria de entrada sem nenhum planejado/lançamento também
       aparece, com "não definido" no Planejado (nunca inventa um valor).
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

    const catAluguel = { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:'fixo', transferencia:false, criadoEm:new Date().toISOString() };
    const catGasolina = { id:'cat-gasolina', nome:'Gasolina', tipo:'saida', grupo:'variavel', transferencia:false, criadoEm:new Date().toISOString() };
    const catContabilidade = { id:'cat-contabilidade', nome:'Contabilidade', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };
    const catVendas = { id:'cat-vendas', nome:'Venda de produtos', tipo:'entrada', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, saldoInicialCaixa:0, saldoInicialData:null },
      insumos:[], fichas:[],
      custosFixos:[
        { id:'cf-aluguel', categoria:'Aluguel', categoriaId:'cat-aluguel', descricao:'', valorMensal:425, dataVencimento:null }
      ],
      taxas:[], notificacoes:[],
      categorias:[ catAluguel, catGasolina, catContabilidade, catVendas ],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], custosFixosPorCategoria:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'company-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    // Um mês qualquer, de propósito SEM nenhum lançamento/planejado/cartão —
    // é exatamente o caso que antes fazia a maioria das categorias sumir.
    window._filtroPlanejado = { mes:3, ano:2027 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/planejado'; });
  await page.waitForTimeout(200);

  const texto = await page.locator('#viewRoot').innerText();

  /* ============ (1) Todas as categorias aparecem, mesmo num mês vazio ============ */
  check('"Aluguel" aparece mesmo num mês sem nenhum lançamento/planejado próprio (só o Custo Fixo)', /Aluguel/.test(texto));
  check('"Gasolina" (variável, sem nada cadastrado ainda) também aparece — nunca mais some da tela', /Gasolina/.test(texto));
  check('"Contabilidade" (sem grupo classificado, sem nada) também aparece', /Contabilidade/.test(texto));
  check('"Venda de produtos" (entrada, sem nada) também aparece', /Venda de produtos/.test(texto));

  const linhas = await page.evaluate(() => {
    const trs = [...document.querySelectorAll('#viewRoot table.data-table tbody tr')];
    return trs.map(tr => {
      const tds = [...tr.querySelectorAll('td')];
      return {
        categoria: tds[0].textContent.trim(),
        tipo: tds[1].textContent.trim(),
        fixoVariavel: tds[2].textContent.trim(),
        planejado: tds[3].textContent.trim()
      };
    });
  });
  const linhaAluguel = linhas.find(l=>l.categoria==='Aluguel');
  const linhaGasolina = linhas.find(l=>l.categoria==='Gasolina');
  const linhaContabilidade = linhas.find(l=>l.categoria==='Contabilidade');
  const linhaVendas = linhas.find(l=>l.categoria==='Venda de produtos');

  check('A tabela tem exatamente as 4 categorias cadastradas (uma linha cada, nenhuma sumiu, nenhuma duplicada)', linhas.length === 4);

  /* ============ (2) Custo Fixo já vem preenchido como Planejado ============ */
  check('"Aluguel" já vem com R$ 425,00 de Planejado, puxado direto do Custo Fixo cadastrado (sem digitar de novo)', !!linhaAluguel && /425,00/.test(linhaAluguel.planejado) && /de custo fixo/.test(linhaAluguel.planejado));

  /* ============ (3) Coluna Fixo/Variável ============ */
  check('"Aluguel" (grupo fixo) mostra "Fixo" na coluna Fixo/Variável', !!linhaAluguel && /Fixo/.test(linhaAluguel.fixoVariavel) && !/não/.test(linhaAluguel.fixoVariavel));
  check('"Gasolina" (grupo variável) mostra "Variável"', !!linhaGasolina && /Variável/.test(linhaGasolina.fixoVariavel));
  check('"Contabilidade" (saída sem grupo definido) mostra "não classificado"', !!linhaContabilidade && /não classificado/.test(linhaContabilidade.fixoVariavel));
  check('"Venda de produtos" (entrada) mostra "não se aplica" (Fixo/Variável é conceito de despesa)', !!linhaVendas && /não se aplica/.test(linhaVendas.fixoVariavel));

  /* ============ (4) Categoria sem nada definido mostra "não definido", nunca inventa valor ============ */
  check('"Gasolina" (sem planejado manual, sem custo fixo) mostra "não definido" no Planejado', !!linhaGasolina && /não definido/.test(linhaGasolina.planejado));
  check('"Venda de produtos" (entrada, sem nada) também mostra "não definido"', !!linhaVendas && /não definido/.test(linhaVendas.planejado));

  /* ============ Continua editável pelo lápis (nunca precisa "adicionar") ============ */
  await page.evaluate(() => {
    const linhaGasolinaTr = [...document.querySelectorAll('#viewRoot table.data-table tbody tr')].find(tr=>tr.textContent.includes('Gasolina'));
    linhaGasolinaTr.querySelector('.btn-icon').click();
  });
  await page.waitForTimeout(150);
  check('Clicar no lápis de "Gasolina" (categoria que antes nem apareceria) já abre o formulário de EDITAR, com ela pré-selecionada', await page.evaluate(() => document.getElementById('pxr_categoria').value === 'cat-gasolina'));
  await page.fill('#pxr_valor', '300');
  await page.evaluate(() => salvarPlanejado());
  await page.waitForTimeout(150);
  const textoDepois = await page.locator('#viewRoot').innerText();
  check('Depois de editar, "Gasolina" passa a mostrar o valor planejado (300,00) — sem nunca ter "desaparecido" antes disso', /Gasolina/.test(textoDepois) && /300,00/.test(textoDepois));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Planejado x Realizado — todas as categorias sempre visíveis + coluna Fixo/Variável) ===');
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
