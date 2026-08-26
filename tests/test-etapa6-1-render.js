/* =====================================================================
   Smoke test da Etapa 6.1 (Admin Flynow + Empresas + Planos), num
   navegador real:
   (1) Usuário comum (company_admin/company_user) NÃO vê o grupo "Admin
       Flynow" no menu, e é bloqueado (mensagem, não a tela) mesmo
       navegando direto pro hash #/admin, #/admin-empresas, #/admin-planos;
   (2) flynow_admin vê o grupo no menu e acessa as 3 telas;
   (3) Admin Flynow enxerga empresas de tenants DIFERENTES (cross-tenant)
       na listagem e no detalhe — cada empresa só com os usuários dela;
   (4) Tela de Planos mostra os planos com preço e badges de feature.

   Este teste NÃO valida RLS real (isso só um projeto Supabase de
   verdade permite) — ver README para o roteiro manual de teste de
   isolamento cross-tenant contra o banco real.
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
    // Substitui o acesso real ao Supabase por um banco falso permissivo —
    // sem isso, qualquer addX/updateX do Admin (ex: criar um plano pelo
    // formulário) tentaria chamar _sb().from(...) contra o supabaseClient
    // real (null, credenciais placeholder neste repositório) e quebraria
    // com TypeError. _sb é uma function declaration de topo em store.js,
    // então também vira propriedade de window — dá pra sobrescrever aqui.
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

    // Store da empresa logada (mínimo, só pra App/Auth funcionarem) —
    // igual ao padrão já usado nos outros testes de render.
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    Auth.state = { session:{}, userId:'user-comum-1', nome:'Usuário Comum', email:'comum@teste.com', papel:'company_admin', companyId:'company-teste', empresaNome:'Empresa Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Usuário comum: sem acesso ao Admin Flynow ============ */
  check('Menu lateral NÃO mostra o grupo "Admin Flynow" para company_admin', await page.evaluate(() => !document.getElementById('sidebarNav').innerHTML.includes('Admin Flynow')));
  check('Menu lateral NÃO tem nenhum item admin/admin-empresas/admin-planos', await page.evaluate(() => !['admin','admin-empresas','admin-planos'].some(r=>[...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota===r))));

  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForTimeout(150);
  let textoBloqueado = await page.locator('#viewRoot').innerText();
  check('Navegar direto pro hash #/admin é bloqueado para usuário comum (mensagem de área exclusiva)', /exclusiva da equipe FLYNOW/i.test(textoBloqueado));
  check('AdminStore NÃO foi carregado para o usuário comum (guarda impede antes do AdminStore.init())', await page.evaluate(() => AdminStore._state === null));

  await page.evaluate(() => { location.hash = '#/admin-empresas'; });
  await page.waitForTimeout(150);
  check('#/admin-empresas também é bloqueado para usuário comum', /exclusiva da equipe FLYNOW/i.test(await page.locator('#viewRoot').innerText()));

  await page.evaluate(() => { location.hash = '#/admin-planos'; });
  await page.waitForTimeout(150);
  check('#/admin-planos também é bloqueado para usuário comum', /exclusiva da equipe FLYNOW/i.test(await page.locator('#viewRoot').innerText()));

  /* ============ (2)-(4) flynow_admin: acesso liberado, cross-tenant ============ */
  await page.evaluate(() => {
    Auth.state.papel = 'flynow_admin';

    const planoStart = { id:'plan-start', chave:'start', nome:'FLYNOW START', valorMensal:59, descricao:'Plano de entrada', limiteUsuarios:null, ordem:1, ativo:true, criadoEm:new Date().toISOString() };
    const planoGestao = { id:'plan-gestao', chave:'gestao', nome:'FLYNOW GESTÃO', valorMensal:99, descricao:'Tudo do START + precificação', limiteUsuarios:null, ordem:2, ativo:true, criadoEm:new Date().toISOString() };

    // Duas empresas de tenants DIFERENTES — o ponto central a provar:
    // o Admin Flynow enxerga as duas (cross-tenant), cada uma só com
    // os próprios usuários.
    const empresaA = { id:'comp-a', nome:'DONANA ESPETARIA', status:'ativa', plano:'padrao', planId:'plan-start', faturamentoMedioMensal:12000, segmentoNegocio:'Alimentação', criadoEm:new Date().toISOString() };
    const empresaB = { id:'comp-b', nome:'Padaria Vitória', status:'teste', plano:'padrao', planId:null, faturamentoMedioMensal:null, segmentoNegocio:null, criadoEm:new Date().toISOString() };

    AdminStore._state = {
      plans: [planoStart, planoGestao],
      planFeatures: [
        {id:'pf1', planId:'plan-start', featureKey:'dashboard', enabled:true},
        {id:'pf2', planId:'plan-start', featureKey:'entradas', enabled:true},
        {id:'pf3', planId:'plan-gestao', featureKey:'precificacao', enabled:true}
      ],
      companies: [empresaA, empresaB],
      users: [
        {id:'user-a1', nome:'Ana (Empresa A)', email:'ana@donana.com', papel:'company_admin', companyId:'comp-a', criadoEm:new Date().toISOString(), ultimoAcesso:null},
        {id:'user-b1', nome:'Bruno (Empresa B)', email:'bruno@vitoria.com', papel:'company_user', companyId:'comp-b', criadoEm:new Date().toISOString(), ultimoAcesso:null}
      ]
    };

    App.montarMenu();
  });

  check('Menu lateral PASSA a mostrar "Admin Flynow" depois que o papel vira flynow_admin', await page.evaluate(() => document.getElementById('sidebarNav').innerHTML.includes('Admin Flynow')));
  check('Menu lateral tem os 3 itens do Admin Flynow', await page.evaluate(() => ['admin','admin-empresas','admin-planos'].every(r=>[...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota===r))));

  // ---- Painel (KPIs básicos) ----
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForTimeout(150);
  let textoPainel = await page.locator('#viewRoot').innerText();
  check('Painel Admin mostra o total de empresas (2)', /empresas cadastradas/i.test(textoPainel) && /(^|\D)2(\D|$)/.test(textoPainel));
  check('Painel Admin avisa que MRR/churn/trial ainda não existem nesta etapa', /MRR|churn/i.test(textoPainel));
  check('Painel Admin lista os planos com o valor mensal correto', textoPainel.includes('59,00') && textoPainel.includes('99,00'));

  // ---- Empresas (cross-tenant) ----
  await page.evaluate(() => { location.hash = '#/admin-empresas'; });
  await page.waitForTimeout(150);
  let textoEmpresas = await page.locator('#viewRoot').innerText();
  check('Listagem de empresas mostra a Empresa A (tenant 1)', textoEmpresas.includes('DONANA ESPETARIA'));
  check('Listagem de empresas mostra a Empresa B (tenant 2) — prova o acesso cross-tenant', textoEmpresas.includes('Padaria Vitória'));
  check('Listagem mostra o plano atribuído à Empresa A', textoEmpresas.includes('FLYNOW START'));
  check('Listagem mostra "Sem plano" pra Empresa B', /sem plano/i.test(textoEmpresas));

  await page.evaluate(() => { location.hash = '#/admin-empresas/comp-a'; });
  await page.waitForTimeout(150);
  let textoDetalheA = await page.locator('#viewRoot').innerText();
  check('Detalhe da Empresa A mostra o nome dela', textoDetalheA.includes('DONANA ESPETARIA'));
  check('Detalhe da Empresa A lista o usuário Ana (da própria empresa)', textoDetalheA.includes('Ana (Empresa A)'));
  check('Detalhe da Empresa A NÃO lista o usuário Bruno (é de outra empresa)', !textoDetalheA.includes('Bruno (Empresa B)'));

  await page.evaluate(() => { location.hash = '#/admin-empresas/comp-b'; });
  await page.waitForTimeout(150);
  let textoDetalheB = await page.locator('#viewRoot').innerText();
  check('Detalhe da Empresa B lista só o usuário Bruno (isolamento inverso também vale)', textoDetalheB.includes('Bruno (Empresa B)') && !textoDetalheB.includes('Ana (Empresa A)'));

  // Troca de plano pelo Admin, via <select> + botão "Salvar plano"
  await page.selectOption('#admEmpPlano', 'plan-gestao');
  await page.click(`button[onclick="salvarPlanoEmpresaAdmin('comp-b')"]`);
  await page.waitForTimeout(150);
  check('Trocar o plano da Empresa B pelo Admin persiste no AdminStore (cache local)', await page.evaluate(() => AdminStore.getEmpresa('comp-b').planId === 'plan-gestao'));

  // ---- Planos (CRUD) ----
  await page.evaluate(() => { location.hash = '#/admin-planos'; });
  await page.waitForTimeout(150);
  let textoPlanos = await page.locator('#viewRoot').innerText();
  check('Tela de Planos mostra os 2 planos cadastrados', textoPlanos.includes('FLYNOW START') && textoPlanos.includes('FLYNOW GESTÃO'));
  check('Tela de Planos mostra os valores mensais', textoPlanos.includes('59,00') && textoPlanos.includes('99,00'));
  check('Tela de Planos mostra badges de feature (ex: Dashboard)', /dashboard/i.test(textoPlanos));

  await page.click('button[onclick="abrirFormPlanoAdmin()"]');
  await page.waitForTimeout(150);
  check('Botão "+ Novo plano" abre o modal de cadastro', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  await page.fill('#pl_chave', 'pro');
  await page.fill('#pl_nome', 'FLYNOW PRO');
  await page.fill('#pl_valor', '149');
  await page.click('button[onclick="salvarPlanoAdmin(null)"]');
  await page.waitForTimeout(150);
  check('Novo plano criado pelo formulário aparece no AdminStore', await page.evaluate(() => AdminStore.get().plans.some(p=>p.chave==='pro' && p.nome==='FLYNOW PRO' && Math.abs(p.valorMensal-149)<0.001)));
  check('Novo plano criado pelo formulário aparece na tela', (await page.locator('#viewRoot').innerText()).includes('FLYNOW PRO'));

  check('Nenhum erro de JS disparado durante o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Etapa 6.1 — Admin Flynow, render/UI) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  if(pageErrors.length){
    console.log('\\n--- Erros de página capturados ---');
    pageErrors.forEach(e=>console.log(e));
  }
  console.log(allOk ? '\\nTODOS OS TESTES PASSARAM' : '\\nALGUM TESTE FALHOU');
  await browser.close();
  process.exitCode = allOk ? 0 : 1;
})().catch(async e=>{
  console.error('ERRO NO TESTE:', e);
  process.exitCode = 1;
});
