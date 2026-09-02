/* =====================================================================
   Smoke test da Etapa 6.2 (Usuários por empresa: Gerente + Atendente de
   caixa, e criação de empresa/usuário direto da plataforma), num
   navegador real:
   (1) Atendente de caixa (company_user) só vê Entradas/Saídas/Clientes/
       Insumos/Produtos/Estoque no menu (Clientes desde o Ajuste 15), e é
       bloqueado (mensagem, não a tela) mesmo navegando direto pro hash
       de qualquer outra rota;
   (2) Gerente (company_admin) vê o item "Usuários" e consegue criar um
       Atendente de caixa novo pela tela;
   (3) Admin Flynow consegue criar uma empresa nova + primeiro usuário
       (Gerente) pela tela de Empresas;
   (4) Entradas/Saídas mostram "Lançado por" quando o lançamento tem
       criadoPor preenchido.

   Este teste NÃO valida RLS real nem a função de servidor de verdade
   (api/criar-usuario.js é testada à parte, em Node puro, no arquivo
   test-etapa6-2-usuarios-papeis.js) — aqui só garantimos que a
   INTERFACE chama a função certa com os dados certos e reage certo à
   resposta (sucesso e erro).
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

    // Substitui a chamada de rede real por uma fake controlável — o teste
    // decide o que ela devolve em cada chamada (ver window._proximoResultadoApi).
    window._chamadasApi = [];
    window._proximoResultadoApi = null;
    window.chamarApiCriarUsuario = async (payload) => {
      window._chamadasApi.push(payload);
      if(window._proximoResultadoApi && window._proximoResultadoApi.erro){
        throw new Error(window._proximoResultadoApi.erro);
      }
      return window._proximoResultadoApi;
    };

    const gerente = { id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', criadoEm:new Date().toISOString(), ultimoAcesso:null };
    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[
        {id:'cat-1', nome:'Vendas balcão', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()}
      ],
      entradas:[
        {id:'ent-1', data:'2026-08-10', valor:150, categoriaId:'cat-1', descricao:'Venda balcão', formaPagamento:'PIX', clienteNome:'', vendaId:null, contratoId:null, criadoPor:'user-gerente-1', criadoEm:new Date().toISOString()}
      ],
      saidas:[
        {id:'sai-1', data:'2026-08-11', valor:80, categoriaId:null, descricao:'Compra de gás', formaPagamento:'Dinheiro', fornecedor:'', criadoPor:'user-gerente-1', criadoEm:new Date().toISOString()}
      ],
      planejado:[], clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [gerente]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    // As entradas/saídas de teste acima são de agosto/2026 — sem isto, as
    // telas de Entradas/Saídas usam o mês ATUAL de verdade como filtro
    // padrão e, fora de agosto, mostrariam a lista vazia (o teste ficaria
    // dependente da data real do dia em que rodar).
    window._filtroEntradas = { mes:8, ano:2026 };
    window._filtroSaidas = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ "Lançado por" em Entradas/Saídas ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  let textoEntradas = await page.locator('#viewRoot').innerText();
  check('Entradas mostra "Lançado por" com o nome de quem lançou', /Lançado por:\s*Dona Ana \(Gerente\)/.test(textoEntradas));

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  let textoSaidas = await page.locator('#viewRoot').innerText();
  check('Saídas mostra "Lançado por" com o nome de quem lançou', /Lançado por:\s*Dona Ana \(Gerente\)/.test(textoSaidas));

  /* ============ Gerente: menu + tela de Usuários ============ */
  check('Menu lateral do Gerente mostra o item "Usuários"', await page.evaluate(() => [...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota==='usuarios')));

  await page.evaluate(() => { location.hash = '#/usuarios'; });
  await page.waitForTimeout(150);
  let textoUsuarios = await page.locator('#viewRoot').innerText();
  check('Tela de Usuários lista o Gerente já existente', textoUsuarios.includes('Dona Ana (Gerente)'));
  check('Tela de Usuários mostra o papel "Gerente"', /Gerente/.test(textoUsuarios));

  await page.click('button[onclick="abrirFormNovoAtendente()"]');
  await page.waitForTimeout(150);
  check('Botão "+ Novo atendente de caixa" abre o modal', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));

  await page.evaluate(() => { window._proximoResultadoApi = { ok:true, userId:'user-atendente-1', companyId:'comp-donana', papel:'company_user' }; });
  await page.fill('#atd_nome', 'Carlos Caixa');
  await page.fill('#atd_email', 'carlos@donana.com');
  await page.fill('#atd_senha', '123456');
  await page.click('button[onclick="salvarNovoAtendente()"]');
  await page.waitForTimeout(200);
  check('Criar atendente chama a API com a empresa do Gerente logado', await page.evaluate(() => window._chamadasApi.some(p=>p.email==='carlos@donana.com' && p.companyId==='comp-donana' && p.papel==='company_user')));
  check('Atendente criado aparece no Store (cache local) sem precisar recarregar', await page.evaluate(() => Store.get().usuariosEmpresa.some(u=>u.email==='carlos@donana.com')));
  let textoUsuariosDepois = await page.locator('#viewRoot').innerText();
  // Etapa 7.2: o rótulo de "company_user" virou "Colaborador" (era "Atendente de caixa").
  check('Atendente criado aparece na tela de Usuários', textoUsuariosDepois.includes('Carlos Caixa') && /Colaborador/.test(textoUsuariosDepois));

  // Erro da API deve aparecer pro usuário (toast), não travar a tela.
  await page.click('button[onclick="abrirFormNovoAtendente()"]');
  await page.waitForTimeout(100);
  await page.evaluate(() => { window._proximoResultadoApi = { erro: 'Já existe um login cadastrado com este e-mail.' }; });
  await page.fill('#atd_nome', 'Duplicado');
  await page.fill('#atd_email', 'carlos@donana.com');
  await page.fill('#atd_senha', '123456');
  await page.click('button[onclick="salvarNovoAtendente()"]');
  await page.waitForTimeout(200);
  check('Erro da API aparece no toast (mensagem real, não genérica)', await page.evaluate(() => document.getElementById('toast').textContent.includes('Já existe um login cadastrado')));
  check('Modal continua aberto para o usuário tentar de novo depois de um erro', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  await page.click('button[onclick="Modal.closeCustom()"]');

  /* ============ Atendente de caixa: menu restrito + bloqueio de rota ============ */
  await page.evaluate(() => {
    Auth.state.papel = 'company_user';
    Auth.state.userId = 'user-atendente-1';
    App.montarMenu();
  });

  // Ajuste pós-7.2, parte 3 — o grupo "Estoque" ganhou 3 telas novas
  // (Movimentações, Controle de Estoque, Lista de Compras), também
  // liberadas para o Atendente/Colaborador (mesmo nível de acesso
  // operacional que Produtos/Insumos já tinham).
  // Ajuste 15 — pedido explícito: "eu preciso que o perfil de funcionário
  // tenha acesso ao cadastro de clientes também". "Clientes" nunca teve
  // restrição de RLS por papel (só por empresa — sql/003), então bastou
  // liberar no menu (ATENDENTE_NAV_GROUPS) e na guarda de rota
  // (ATENDENTE_ROTAS_PERMITIDAS), ambos em js/app.js.
  const rotasPermitidas = ['entradas','saidas','clientes','insumos','fichas','movimentacoes-estoque','controle-estoque','lista-compras'];
  const rotasBloqueadas = ['dashboard','usuarios','contratos','planejado','caixinhas','custos-fixos','taxas','precificacao','simulador','analise','relatorios','config','admin','admin-empresas','admin-planos'];

  check('Menu do Atendente NÃO mostra "Usuários"', await page.evaluate(() => ![...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota==='usuarios')));
  check('Menu do Atendente NÃO mostra "Dashboard"', await page.evaluate(() => ![...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota==='dashboard')));
  check('Menu do Atendente mostra só as rotas permitidas (Entradas, Saídas, Clientes, Insumos, Produtos, Movimentações, Controle de Estoque, Lista de Compras)', await page.evaluate((permitidas) => {
    const rotasNoMenu = [...document.querySelectorAll('.nav-item')].map(n=>n.dataset.rota);
    return rotasNoMenu.length===permitidas.length && permitidas.every(r=>rotasNoMenu.includes(r));
  }, rotasPermitidas));

  for(const rota of rotasBloqueadas){
    await page.evaluate((r) => { location.hash = '#/'+r; }, rota);
    await page.waitForTimeout(120);
    const texto = await page.locator('#viewRoot').innerText();
    // Etapa 7.2: o rótulo de "company_user" virou "Colaborador" (era "Atendente de caixa").
    check(`Atendente é bloqueado (mensagem, não a tela) em #/${rota}`, /Colaborador|exclusiv/i.test(texto));
  }

  for(const rota of rotasPermitidas){
    await page.evaluate((r) => { location.hash = '#/'+r; }, rota);
    await page.waitForTimeout(120);
    const texto = await page.locator('#viewRoot').innerText();
    check(`Atendente consegue acessar #/${rota} normalmente (não vê mensagem de bloqueio)`, !/esta área não está disponível/i.test(texto));
  }

  /* ============ Admin Flynow: Nova empresa ============ */
  await page.evaluate(() => {
    Auth.state.papel = 'flynow_admin';
    AdminStore._state = { plans:[], planFeatures:[], companies:[
      {id:'comp-existente', nome:'Empresa Já Existente', status:'ativa', planId:null, faturamentoMedioMensal:null, segmentoNegocio:null, criadoEm:new Date().toISOString()}
    ], users:[] };
    App.montarMenu();
    location.hash = '#/admin-empresas';
  });
  await page.waitForTimeout(150);

  await page.click('button[onclick="abrirFormNovaEmpresaAdmin()"]');
  await page.waitForTimeout(150);
  check('Botão "+ Nova empresa" abre o modal', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));

  await page.evaluate(() => { window._proximoResultadoApi = { ok:true, userId:'user-novo-gerente', companyId:'comp-nova-1', papel:'company_admin' }; });
  await page.fill('#nvEmp_nome', 'Espetaria do Zé');
  await page.fill('#nvEmp_gerNome', 'José');
  await page.fill('#nvEmp_gerEmail', 'jose@espetaria.com');
  await page.fill('#nvEmp_gerSenha', '123456');
  await page.click('button[onclick="salvarNovaEmpresaAdmin()"]');
  await page.waitForTimeout(200);
  check('Criar empresa chama a API com novaEmpresa preenchida', await page.evaluate(() => window._chamadasApi.some(p=>p.novaEmpresa && p.novaEmpresa.nome==='Espetaria do Zé')));
  check('Empresa nova aparece no AdminStore (cache local)', await page.evaluate(() => AdminStore.get().companies.some(c=>c.nome==='Espetaria do Zé')));
  let textoEmpresasDepois = await page.locator('#viewRoot').innerText();
  check('Empresa nova aparece na listagem de Empresas', textoEmpresasDepois.includes('Espetaria do Zé'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Etapa 6.2 — Usuários por empresa, render/UI) ===');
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
