/* =====================================================================
   Fase 4, parte 53 — Admin Flynow · Empresas: excluir empresa.

   Pedido direto da usuária, com um print da lista de empresas (Admin
   Flynow) cheia de linhas duplicadas/de teste, várias com "0" usuários:
   "quero conseguir excluir contas inativas".

   Cobre: botão 🗑️ na listagem (desabilitado com tooltip quando a
   empresa ainda tem usuário, habilitado quando não tem nenhum), a mesma
   regra na seção "Zona de risco" da tela de detalhe, a dupla confirmação
   antes de excluir (mesmo padrão de "Apagar todos os dados desta
   empresa" em Configurações), a chamada pra api/excluir-empresa.js (aqui
   mockada via chamarApiExcluirEmpresa, sem depender de rede/fetch de
   verdade) e o erro do servidor (empresa ainda com usuário) chegando até
   a tela em vez de ser escondido.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  const dialogMessages = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', dialog => { dialogMessages.push(dialog.message()); dialog.accept(); });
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
      meta:{ empresa:'FLYNOW Consultoria', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-flynow';
    Auth.state = { session:{}, userId:'user-admin-1', nome:'Admin FLYNOW', email:'admin@flynow.com', papel:'flynow_admin', companyId:'company-flynow', empresaNome:'FLYNOW Consultoria' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();

    // 3 empresas: uma com usuário (nunca pode ser excluída por aqui),
    // e duas "de teste" sem nenhum usuário (o caso real do print da
    // usuária — várias linhas duplicadas com "0" usuários).
    AdminStore._state = {
      plans: [], planFeatures: [],
      companies: [
        { id:'comp-vk', nome:'VK SHOES', status:'teste', plano:'padrao', planId:null, faturamentoMedioMensal:null, segmentoNegocio:null, criadoEm:new Date().toISOString() },
        { id:'comp-donana-dup1', nome:'Donana', status:'ativa', plano:'padrao', planId:null, faturamentoMedioMensal:null, segmentoNegocio:null, criadoEm:new Date().toISOString() },
        { id:'comp-donana-dup2', nome:'Donana', status:'ativa', plano:'padrao', planId:null, faturamentoMedioMensal:null, segmentoNegocio:null, criadoEm:new Date().toISOString() }
      ],
      users: [
        { id:'user-vk-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vk', criadoEm:new Date().toISOString(), ultimoAcesso:null }
      ]
    };

    window.__chamadasExcluirEmpresa = [];
    window.chamarApiExcluirEmpresa = async (payload) => {
      window.__chamadasExcluirEmpresa.push(payload);
      if(payload.companyId==='comp-donana-dup2'){
        // simula o erro que o servidor devolveria se, por qualquer motivo,
        // a checagem do front tivesse deixado passar uma empresa com usuário.
        throw new Error('Esta empresa ainda tem 1 usuário(s) vinculado(s). Exclua os usuários dela primeiro (na tela de detalhe da empresa) antes de excluir a empresa.');
      }
      return { ok:true, companyId: payload.companyId, nome: 'Donana' };
    };

    location.hash = '#/admin-empresas';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(250);

  /* ---------- Listagem: botão desabilitado pra empresa com usuário ---------- */
  const textoLista = await page.locator('#viewRoot').innerText();
  check('Listagem mostra as 3 empresas', textoLista.includes('VK SHOES') && (textoLista.match(/Donana/g)||[]).length===2);
  check('Botão de excluir da VK SHOES (1 usuário) está desabilitado', await page.evaluate(() => {
    const linha = [...document.querySelectorAll('#viewRoot tbody tr')].find(tr=>tr.textContent.includes('VK SHOES'));
    const btn = linha.querySelector('.btn-icon[title]');
    return !!btn && btn.disabled === true;
  }));
  check('O título do botão desabilitado explica que precisa excluir os usuários primeiro', await page.evaluate(() => {
    const linha = [...document.querySelectorAll('#viewRoot tbody tr')].find(tr=>tr.textContent.includes('VK SHOES'));
    const btn = linha.querySelector('.btn-icon[title]');
    return /exclua/i.test(btn.title) && /usu[aá]rio/i.test(btn.title);
  }));
  check('Botões de excluir das 2 "Donana" (0 usuários) estão HABILITADOS', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#viewRoot tbody tr')].filter(tr=>tr.textContent.includes('Donana'));
    return linhas.length===2 && linhas.every(tr=>!tr.querySelector('.btn-icon[title]').disabled);
  }));

  /* ---------- Excluir uma das "Donana" (0 usuários) direto pela listagem ---------- */
  await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#viewRoot tbody tr')].filter(tr=>tr.textContent.includes('Donana'));
    linhas[0].querySelector('.btn-icon[title]').click();
  });
  await page.waitForTimeout(200);
  check('Excluir pede DUAS confirmações (mesmo padrão de "apagar todos os dados")', dialogMessages.length===2);
  check('A primeira confirmação menciona que é permanente', /permanentemente/i.test(dialogMessages[0]));
  check('A segunda é a "última confirmação"', /última confirmação/i.test(dialogMessages[1]));
  check('chamarApiExcluirEmpresa foi chamada com o companyId certo (comp-donana-dup1)', await page.evaluate(() => window.__chamadasExcluirEmpresa.some(c=>c.companyId==='comp-donana-dup1')));
  check('A empresa excluída sai do cache do AdminStore', await page.evaluate(() => !AdminStore.get().companies.some(c=>c.id==='comp-donana-dup1')));
  check('Depois de excluir, a listagem mostra só 2 empresas (VK SHOES + a outra Donana)', await page.evaluate(() => document.querySelectorAll('#viewRoot tbody tr').length===2));
  check('A OUTRA "Donana" (não excluída) continua na lista', await page.evaluate(() => [...document.querySelectorAll('#viewRoot tbody tr')].some(tr=>tr.textContent.includes('Donana'))));

  /* ---------- Tela de detalhe: "Zona de risco" ---------- */
  await page.evaluate(() => { location.hash = '#/admin-empresas/comp-vk'; });
  await page.waitForTimeout(150);
  let textoDetalheVk = await page.locator('#viewRoot').innerText();
  check('Detalhe da VK SHOES mostra "Zona de risco"', textoDetalheVk.includes('Zona de risco'));
  check('Com 1 usuário, o botão "Excluir esta empresa" vem desabilitado no detalhe', await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#viewRoot button')].find(b=>/excluir esta empresa/i.test(b.textContent));
    return !!btn && btn.disabled===true;
  }));
  check('O texto explica que precisa excluir os usuários primeiro', /exclua todos os usu[aá]rios/i.test(textoDetalheVk));

  await page.evaluate(() => { location.hash = '#/admin-empresas/comp-donana-dup2'; });
  await page.waitForTimeout(150);
  let textoDetalheDup2 = await page.locator('#viewRoot').innerText();
  check('Detalhe da segunda "Donana" (0 usuários) mostra o botão HABILITADO', await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#viewRoot button')].find(b=>/excluir esta empresa/i.test(b.textContent));
    return !!btn && btn.disabled!==true;
  }));
  check('O texto avisa que a exclusão é permanente e cita os tipos de dado apagados', /permanentemente/i.test(textoDetalheDup2) && /entradas/i.test(textoDetalheDup2));

  /* ---------- Erro do servidor (empresa "por engano" ainda com usuário) chega até a tela ---------- */
  const dialogAntes = dialogMessages.length;
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#viewRoot button')].find(b=>/excluir esta empresa/i.test(b.textContent));
    btn.click();
  });
  await page.waitForTimeout(200);
  check('Também pediu as duas confirmações antes de tentar', dialogMessages.length===dialogAntes+2);
  check('O erro devolvido pela API mockada aparece como toast (não é escondido)', await page.evaluate(() => document.getElementById('toast').textContent.includes('ainda tem 1 usuário')));
  check('A empresa continua existindo no cache (a exclusão NÃO aconteceu, por causa do erro)', await page.evaluate(() => AdminStore.get().companies.some(c=>c.id==='comp-donana-dup2')));
  check('O hash continua apontando pro detalhe da empresa (não voltou pra lista, porque falhou)', await page.evaluate(() => location.hash.includes('comp-donana-dup2')));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Admin Flynow — excluir empresa, Fase 4 parte 53) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
