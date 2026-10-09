/* =====================================================================
   Fase 4, parte 48 — "Personalizar menu" (Configurações Gerais)
   ---------------------------------------------------------------------
   Pedido direto da usuária: "gostaria nas configurações gerais eu
   podesse ocutar algumas abas que não usa, ocultar e reexibir sempre
   que quiser". Cobre: card na tela de Configurações, persistência via
   Store.updateMeta (abas_ocultas), reflexo imediato na barra lateral
   (App.montarMenu), "dashboard"/"config" nunca ocultáveis, uma rota
   compartilhada por 2 atalhos (ex: "fichas") some dos dois de uma vez,
   grupo que fica sem nenhum item some da barra, e o botão "Reexibir
   todas".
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
    window._sb = () => ({
      from(tabela){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ window.__patches.push({ tabela, patch }); return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, saldoInicialCaixa:null, saldoInicialData:null, atualizadoEm:null, catalogoAtivo:false, catalogoSlug:null, whatsappCatalogo:'', catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null, abasOcultas:[] },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    location.hash = '#/config';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(250);

  /* ---------- Estado inicial: tudo visível ---------- */
  const textoInicial = await page.locator('#viewRoot').innerText();
  check('Tela de Configurações mostra o card "Personalizar menu"', textoInicial.includes('Personalizar menu'));
  check('Sem nada oculto ainda, não aparece o botão "Reexibir todas"', !/reexibir todas/i.test(textoInicial));
  check('Checkbox de "Contratos" nasce marcado (visível)', await page.evaluate(() => document.getElementById('cfg_aba_contratos').checked));
  check('Não existe checkbox para "dashboard" (nunca ocultável)', await page.evaluate(() => !document.getElementById('cfg_aba_dashboard')));
  check('Não existe checkbox para "config" (nunca ocultável)', await page.evaluate(() => !document.getElementById('cfg_aba_config')));
  check('A rota "fichas" aparece só UMA vez na lista de personalização (evita 2 checkboxes pra mesma tela)', await page.evaluate(() => document.querySelectorAll('[id="cfg_aba_fichas"]').length === 1));
  check('Sidebar mostra "Contratos" no menu completo', await page.evaluate(() => !!document.querySelector('.nav-item[data-rota="contratos"]')));
  check('Sidebar mostra "Cartões" no menu completo', await page.evaluate(() => !!document.querySelector('.nav-item[data-rota="cartoes"]')));

  /* ---------- Ocultar "Contratos" ---------- */
  await page.uncheck('#cfg_aba_contratos');
  await page.waitForTimeout(150);
  check('Desmarcar grava "contratos" em meta.abasOcultas', await page.evaluate(() => Store.get().meta.abasOcultas.includes('contratos')));
  check('A mudança é persistida no Supabase (update em "companies" com abas_ocultas)', await page.evaluate(() => window.__patches.some(p => p.tabela==='companies' && Array.isArray(p.patch.abas_ocultas) && p.patch.abas_ocultas.includes('contratos'))));
  check('"Contratos" some da barra lateral na hora', await page.evaluate(() => !document.querySelector('.nav-item[data-rota="contratos"]')));
  check('O resto do menu continua normal ("Cartões" ainda aparece)', await page.evaluate(() => !!document.querySelector('.nav-item[data-rota="cartoes"]')));
  check('Agora aparece o botão "Reexibir todas (1)"', /reexibir todas \(1\)/i.test(await page.locator('#viewRoot').innerText()));

  /* ---------- Ocultar "Produtos" (rota "fichas", com 2 atalhos no menu) ---------- */
  check('Antes de ocultar, "fichas" aparece 2x na sidebar (Estoque > Produtos e Precificação > Fichas Técnicas)', await page.evaluate(() => document.querySelectorAll('.nav-item[data-rota="fichas"]').length === 2));
  await page.uncheck('#cfg_aba_fichas');
  await page.waitForTimeout(150);
  check('Ocultar "fichas" faz os 2 atalhos sumirem juntos da sidebar', await page.evaluate(() => document.querySelectorAll('.nav-item[data-rota="fichas"]').length === 0));

  /* ---------- Ocultar TODOS os itens de um grupo inteiro (Fluxo de Caixa: entradas + saidas + orçamentos/Vendas) ---------- */
  check('Grupo "Fluxo de Caixa" aparece na sidebar antes de ocultar os 3 itens dele', await page.evaluate(() => [...document.querySelectorAll('.nav-group-label')].some(el=>el.textContent.includes('Fluxo de Caixa'))));
  await page.uncheck('#cfg_aba_entradas');
  await page.waitForTimeout(120);
  await page.uncheck('#cfg_aba_saidas');
  await page.waitForTimeout(120);
  await page.uncheck('#cfg_aba_orcamentos');
  await page.waitForTimeout(150);
  check('Com os 3 itens ocultos, o cabeçalho do grupo "Fluxo de Caixa" some da sidebar (grupo vazio não aparece)', await page.evaluate(() => ![...document.querySelectorAll('.nav-group-label')].some(el=>el.textContent.includes('Fluxo de Caixa'))));
  check('Grupos vizinhos continuam normais ("Estoque" ainda aparece)', await page.evaluate(() => [...document.querySelectorAll('.nav-group-label')].some(el=>el.textContent.includes('Estoque'))));

  /* ---------- Reexibir uma aba individualmente ---------- */
  await page.check('#cfg_aba_contratos');
  await page.waitForTimeout(150);
  check('Marcar de novo remove "contratos" de meta.abasOcultas', await page.evaluate(() => !Store.get().meta.abasOcultas.includes('contratos')));
  check('"Contratos" volta a aparecer na sidebar', await page.evaluate(() => !!document.querySelector('.nav-item[data-rota="contratos"]')));

  /* ---------- Reexibir todas de uma vez ---------- */
  const antesDeReexibir = await page.evaluate(() => Store.get().meta.abasOcultas.length);
  check('Ainda há abas ocultas antes de clicar em "Reexibir todas" (fichas, entradas, saidas, orçamentos)', antesDeReexibir === 4);
  await page.click('button:has-text("Reexibir todas")');
  await page.waitForTimeout(150);
  check('"Reexibir todas" zera meta.abasOcultas', await page.evaluate(() => Store.get().meta.abasOcultas.length === 0));
  check('O botão "Reexibir todas" some da tela (nada mais oculto)', !/reexibir todas/i.test(await page.locator('#viewRoot').innerText()));
  check('Todos os itens voltam a aparecer na sidebar (fichas de volta a 2x, Fluxo de Caixa de volta)', await page.evaluate(() =>
    document.querySelectorAll('.nav-item[data-rota="fichas"]').length === 2 &&
    [...document.querySelectorAll('.nav-group-label')].some(el=>el.textContent.includes('Fluxo de Caixa'))
  ));

  /* ---------- Menu do Atendente de caixa nunca é afetado por abasOcultas ---------- */
  await page.evaluate(() => {
    Store._state.meta.abasOcultas = ['entradas','fichas'];
    Auth.state.papel = 'company_user';
    App.montarMenu();
  });
  await page.waitForTimeout(150);
  check('Mesmo com "entradas"/"fichas" ocultas nas preferências da empresa, o Atendente de caixa continua vendo essas rotas (menu dele é fixo por papel, não por preferência)', await page.evaluate(() =>
    !!document.querySelector('.nav-item[data-rota="entradas"]') && !!document.querySelector('.nav-item[data-rota="fichas"]')
  ));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Personalizar menu — ocultar/reexibir abas, Fase 4 parte 48) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
