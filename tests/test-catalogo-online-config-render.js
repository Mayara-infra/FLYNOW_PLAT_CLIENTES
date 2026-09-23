/* =====================================================================
   Smoke test do card "Configurações da vitrine" na tela Catálogo Online
   (rota "#/catalogo") — é aqui que a empresa ativa o catálogo, define o
   identificador (slug) usado no link público e o WhatsApp que recebe os
   pedidos.

   Fase 4, parte 52 — pedido direto da usuária: este card vivia dentro da
   tela de Configurações Gerais (com uma setinha retrátil, desde a Parte
   50), mas ela apontou que "as configurações do catálogo online continua
   nas configurações" — ou seja, o pedido original era essas
   configurações morarem DENTRO da própria tela "Catálogo Online" (rota
   "#/catalogo"), não em Configurações Gerais. Este teste foi movido
   junto — mesmos campos, mesma lógica, só a rota e os seletores de
   card/toggle são novos.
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
    // Além da tabela mockada de sempre, o Storage também é mockado (Fase 4,
    // parte 37: logo da loja usa o mesmo bucket "produtos-fotos" já usado
    // pelas fotos de produto) — guarda os arquivos "enviados"/"removidos"
    // num objeto simples só pra dar pra inspecionar no teste.
    window.__storageMock = { enviados: [], removidos: [] };
    window._sb = () => ({
      from(){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      },
      storage: {
        from(bucket){
          return {
            upload(path, file, opts){
              window.__storageMock.enviados.push({ bucket, path });
              return Promise.resolve({ data:{ path }, error:null });
            },
            getPublicUrl(path){
              return { data:{ publicUrl: `https://exemplo.supabase.co/storage/v1/object/public/${bucket}/${path}` } };
            },
            remove(paths){
              window.__storageMock.removidos.push(...paths);
              return Promise.resolve({ data:[], error:null });
            }
          };
        }
      }
    });

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, saldoInicialCaixa:null, saldoInicialData:null, atualizadoEm:null, catalogoAtivo:false, catalogoSlug:null, whatsappCatalogo:'', catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null },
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
    location.hash = '#/catalogo';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(250);

  const textoInicial = await page.locator('#viewRoot').innerText();
  check('Tela "Catálogo Online" mostra o card "Configurações da vitrine"', textoInicial.includes('Configurações da vitrine'));
  check('A tela também mostra a lista de produtos do catálogo, no mesmo lugar de sempre', textoInicial.includes('Produtos no catálogo'));
  // Ajuste pós-entrega (Fase 4, parte 38): o catálogo deixou de ser piloto
  // restrito a um cliente — o selo "Piloto VK Shoes" foi removido do card,
  // já que o recurso agora é padrão pra qualquer empresa.
  check('Card não mostra mais nenhum selo de "piloto"', !/piloto/i.test(textoInicial));

  /* ---------- Card retrátil (Fase 4, parte 50, movido na parte 52) — começa recolhido ---------- */
  check('O card "Configurações da vitrine" nasce RECOLHIDO (campos ainda não aparecem)', await page.evaluate(() => !document.getElementById('cfg_catalogoAtivo')));
  check('A setinha do cabeçalho mostra fechado ("▸") enquanto recolhido', await page.evaluate(() => document.querySelector('.catalogo-config-card .card-header-chevron').textContent === '▸'));
  await page.click('.catalogo-config-card .card-header-colapsavel');
  await page.waitForTimeout(150);
  check('Clicar no cabeçalho expande o card (campos aparecem)', await page.evaluate(() => !!document.getElementById('cfg_catalogoAtivo')));
  check('A setinha vira "▾" (aberto) depois de expandir', await page.evaluate(() => document.querySelector('.catalogo-config-card .card-header-chevron').textContent === '▾'));
  await page.click('.catalogo-config-card .card-header-colapsavel');
  await page.waitForTimeout(150);
  check('Clicar de novo recolhe o card (campos somem outra vez)', await page.evaluate(() => !document.getElementById('cfg_catalogoAtivo')));
  await page.click('.catalogo-config-card .card-header-colapsavel');
  await page.waitForTimeout(150);
  check('Expandido de novo, o card continua com todos os campos de sempre — segue o resto do teste com ele aberto', await page.evaluate(() => !!document.getElementById('cfg_catalogoAtivo')));

  check('Checkbox de ativar catálogo começa desmarcado', await page.evaluate(() => !document.getElementById('cfg_catalogoAtivo').checked));
  check('Campo de slug começa vazio', await page.inputValue('#cfg_catalogoSlug') === '');
  check('Sem slug/ativo ainda, não mostra o link público', !await page.evaluate(() => !!document.getElementById('cfg_linkCatalogo')));

  /* ---------- Ativar o catálogo ---------- */
  await page.check('#cfg_catalogoAtivo');
  await page.waitForTimeout(150);
  check('Ativar o catálogo grava catalogoAtivo=true no Store', await page.evaluate(() => Store.get().meta.catalogoAtivo === true));
  check('Só ativo, sem slug ainda, continua sem mostrar o link (pede pra definir o slug)', !await page.evaluate(() => !!document.getElementById('cfg_linkCatalogo')));

  /* ---------- Definir o slug, com espaço/acento/maiúscula (deve normalizar) ---------- */
  await page.fill('#cfg_catalogoSlug', 'VK Shoes!');
  await page.locator('#cfg_catalogoSlug').dispatchEvent('change');
  await page.waitForTimeout(150);
  check('O slug digitado com espaço/maiúscula/símbolo é normalizado para "vk-shoes"', await page.evaluate(() => Store.get().meta.catalogoSlug === 'vk-shoes'));
  check('O campo na tela também mostra o slug já normalizado', await page.inputValue('#cfg_catalogoSlug') === 'vk-shoes');

  /* ---------- Com ativo=true e slug definido, o link público aparece ---------- */
  await page.waitForTimeout(150);
  check('Agora aparece o campo do link público do catálogo', await page.evaluate(() => !!document.getElementById('cfg_linkCatalogo')));
  const link = await page.inputValue('#cfg_linkCatalogo');
  check('O link público aponta pra catalogo.html com o slug certo', link.includes('catalogo.html?empresa=vk-shoes'));
  check('O link NUNCA fica dentro da rota "#/..." do app (senão o roteador interno da SPA tenta abrir "catalogo.html" como se fosse uma tela sua, em vez da página pública de verdade)', !link.includes('#'));
  check('Aparece um botão para copiar o link', /copiar link/i.test(await page.locator('#viewRoot').innerText()));
  check('Aparece um link para abrir o catálogo em outra aba', await page.evaluate(() => { const a = [...document.querySelectorAll('#viewRoot a')].find(a=>/abrir catálogo/i.test(a.textContent)); return !!a && a.target === '_blank'; }));

  /* ---------- WhatsApp: só dígitos são guardados ---------- */
  await page.fill('#cfg_whatsappCatalogo', '(85) 99999-9999');
  await page.locator('#cfg_whatsappCatalogo').dispatchEvent('change');
  await page.waitForTimeout(150);
  check('O WhatsApp digitado com formatação é guardado só com os dígitos', await page.evaluate(() => Store.get().meta.whatsappCatalogo === '85999999999'));
  check('O campo na tela mostra só os dígitos', await page.inputValue('#cfg_whatsappCatalogo') === '85999999999');

  /* ---------- Desativar o catálogo esconde o link de novo ---------- */
  await page.uncheck('#cfg_catalogoAtivo');
  await page.waitForTimeout(150);
  check('Desativar o catálogo grava catalogoAtivo=false', await page.evaluate(() => Store.get().meta.catalogoAtivo === false));
  check('Desativado, o link público some da tela (mas o slug continua salvo)', !await page.evaluate(() => !!document.getElementById('cfg_linkCatalogo')));
  check('O slug continua salvo mesmo com o catálogo desativado', await page.evaluate(() => Store.get().meta.catalogoSlug === 'vk-shoes'));

  /* ---------- Logo e cores personalizadas da vitrine (Fase 4, parte 37) ---------- */
  check('Sem logo configurada, mostra o placeholder (🖼️) em vez da <img>', await page.evaluate(() => !document.querySelector('.catalogo-logo-preview[src]')));
  check('Os campos de cor começam no padrão da FLYNOW (mostrando "padrão FLYNOW", não um hex salvo)', /padrão flynow/i.test(await page.locator('#viewRoot').innerText()));

  await page.setInputFiles('#cfg_uploadLogo', { name: 'logo-vkshoes.png', mimeType: 'image/png', buffer: Buffer.from([0x89,0x50,0x4e,0x47]) });
  await page.waitForTimeout(200);
  check('Enviar um arquivo de logo grava o caminho no bucket "produtos-fotos" (mesmo bucket das fotos de produto)', await page.evaluate(() => window.__storageMock.enviados.some(e => e.bucket==='produtos-fotos' && e.path.includes('comp-vkshoes/_logo/'))));
  check('Depois do upload, o Store fica com a URL pública da logo', await page.evaluate(() => !!Store.get().meta.catalogoLogoUrl && Store.get().meta.catalogoLogoUrl.includes('produtos-fotos')));
  check('A tela passa a mostrar a <img> da logo (em vez do placeholder)', await page.evaluate(() => !!document.querySelector('.catalogo-logo-preview[src]')));
  check('Aparece o botão "Remover logo" agora que existe uma', /remover logo/i.test(await page.locator('#viewRoot').innerText()));

  await page.click('button:has-text("Remover logo")');
  await page.waitForTimeout(150);
  check('Remover a logo limpa a URL no Store', await page.evaluate(() => Store.get().meta.catalogoLogoUrl === null));
  check('Remover a logo também apaga o arquivo antigo do Storage', await page.evaluate(() => window.__storageMock.removidos.length === 1 && window.__storageMock.removidos[0].includes('comp-vkshoes/_logo/')));
  check('Sem logo de novo, o botão "Remover logo" some', !/remover logo/i.test(await page.locator('#viewRoot').innerText()));

  /* ---------- Cores personalizadas ---------- */
  await page.evaluate(() => { document.getElementById('cfg_corPrimaria').value = '#123456'; document.getElementById('cfg_corPrimaria').dispatchEvent(new Event('change')); });
  await page.waitForTimeout(150);
  check('Escolher a cor principal grava o hex no Store', await page.evaluate(() => Store.get().meta.catalogoCorPrimaria === '#123456'));
  check('A tela mostra o hex escolhido (não mais "padrão FLYNOW") e o botão de restaurar aparece', await page.evaluate(() => {
    const txt = document.querySelector('#viewRoot').innerText;
    return txt.includes('#123456') && !!document.querySelector('button[title="Usar cor padrão"]');
  }));

  await page.evaluate(() => { document.getElementById('cfg_corSecundaria').value = '#abcdef'; document.getElementById('cfg_corSecundaria').dispatchEvent(new Event('change')); });
  await page.waitForTimeout(150);
  check('Escolher a cor de destaque grava o hex no Store', await page.evaluate(() => Store.get().meta.catalogoCorSecundaria === '#abcdef'));

  await page.evaluate(() => {
    const botoes = [...document.querySelectorAll('button[title="Usar cor padrão"]')];
    botoes[0].click();
  });
  await page.waitForTimeout(150);
  check('Restaurar a cor principal para o padrão grava null no Store (nunca perde a config, só volta ao visual da FLYNOW)', await page.evaluate(() => Store.get().meta.catalogoCorPrimaria === null));
  check('A cor de destaque continua com o hex escolhido (restaurar uma cor não afeta a outra)', await page.evaluate(() => Store.get().meta.catalogoCorSecundaria === '#abcdef'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — Configurações da vitrine, dentro da própria tela) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
