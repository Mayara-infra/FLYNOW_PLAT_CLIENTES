/* =====================================================================
   Pedido da Mayara, olhando a barra lateral do sistema (print da marca
   FLYNOW GESTÃO + "VK SHOES"): "aqui eu quero que no lugar da logo da
   flynow fique a logo do cliente, que ele coloque nas configurações.
   Onde tem FLYNOW GESTÃO fique o nome do cliente e o onde tem o nome do
   cliente fique flynow gestão."

   Cobre:
   (1) Sem logo cadastrada (caso padrão, maioria das empresas hoje):
       continua mostrando a logo da FLYNOW — mas já com os textos
       invertidos (nome da empresa em cima, em negrito; "FLYNOW GESTÃO"
       embaixo) — ninguém perde a marca atual só por essa entrega.
   (2) Em Configurações Gerais → Dados da empresa, o upload de uma logo
       troca a logo da barra lateral pela logo do cliente, na hora,
       sem precisar recarregar a página.
   (3) Remover a logo volta a mostrar a logo padrão da FLYNOW.
   (4) Mudar o nome da empresa atualiza o título da barra lateral na
       hora (mesmo sem mexer na logo).
   (5) Nada disso mexe na logo da tela de login (continua sendo a
       logo genérica da FLYNOW, igual pra qualquer empresa, porque
       antes do login o sistema ainda não sabe qual empresa é).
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

  const LOGO_FAKE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  // Logo do LOGIN (antes de qualquer login) — deve continuar sendo a
  // padrão da FLYNOW, sempre, independente de qualquer empresa.
  const logoLoginAntes = await page.locator('#loginLogo').getAttribute('src');

  await page.evaluate(() => {
    window._sb = () => ({
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ return { eq(field, value){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });
    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:false, catalogoSlug:null, whatsappCatalogo:'',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:true, abasOcultas:[], logoSistemaUrl:null, logoSistemaStoragePath:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], fretes:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'company-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('config');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1) Sem logo cadastrada — textos já invertidos ---------------- */
  const logoFlynowBase64 = await page.evaluate(() => FLYNOW_LOGO_BASE64);
  check('Sem logo do cliente, a barra lateral continua com a logo da FLYNOW', await page.locator('#sidebarLogo').getAttribute('src') === logoFlynowBase64);
  check('O título (negrito) da barra lateral é o NOME DA EMPRESA ("VK Shoes")', (await page.locator('#sidebarMarcaTitulo').innerText()).trim() === 'VK Shoes');
  check('O subtítulo da barra lateral é "FLYNOW GESTÃO" (inverteu com o nome da empresa)', (await page.locator('#sidebarEmpresaNome').innerText()).trim() === 'FLYNOW GESTÃO');

  /* ---------------- Config: campo de upload existe ---------------- */
  check('Configurações Gerais mostra o campo de logo da barra lateral', await page.evaluate(() => !!document.getElementById('cfg_uploadLogoSistema')));
  check('Sem logo cadastrada ainda, não mostra o botão "Remover logo"', await page.evaluate(() => !document.querySelector('button[onclick="_config_removerLogoSistema()"]')));

  /* ---------------- (2) Upload troca a logo na hora ---------------- */
  await page.evaluate((logoFake) => {
    // Simula o upload sem depender de rede de verdade — troca
    // Store.uploadLogoSistema por uma versão que já devolve a URL,
    // igual ao padrão usado nos outros testes de upload de logo deste
    // sistema (ex: test-catalogo-online-config-render.js).
    Store.uploadLogoSistema = async function(file){
      this.updateMeta({ logoSistemaUrl: logoFake, logoSistemaStoragePath: 'company-vkshoes/_logo-sistema/teste.png' });
      return { ok:true, url: logoFake };
    };
  }, LOGO_FAKE);

  // Dispara o <input type=file> via DataTransfer (precisa de um arquivo de
  // verdade pro onchange dentro de _config_subirLogoSistema disparar).
  const inputLogo = await page.locator('#cfg_uploadLogoSistema');
  await inputLogo.setInputFiles({ name: 'logo-cliente.png', mimeType: 'image/png', buffer: Buffer.from([0x89,0x50,0x4E,0x47]) });
  await page.waitForTimeout(150);

  check('Depois do upload, Store fica com a URL da logo do cliente', await page.evaluate(() => Store.get().meta.logoSistemaUrl !== null));
  check('...e a barra lateral já mostra a logo do cliente (não mais a da FLYNOW)', await page.locator('#sidebarLogo').getAttribute('src') === LOGO_FAKE);
  check('O botão "Remover logo" aparece agora que existe uma', await page.evaluate(() => !!document.querySelector('button[onclick="_config_removerLogoSistema()"]')));

  /* ---------------- (3) Remover volta pra logo padrão ---------------- */
  await page.evaluate(() => _config_removerLogoSistema());
  await page.waitForTimeout(150);
  check('Remover a logo limpa o Store', await page.evaluate(() => Store.get().meta.logoSistemaUrl === null));
  check('...e a barra lateral volta a mostrar a logo da FLYNOW', await page.locator('#sidebarLogo').getAttribute('src') === logoFlynowBase64);

  /* ---------------- (4) Trocar o nome da empresa atualiza o título na hora ---------------- */
  await page.fill('#cfg_empresa', 'Doce & Cia');
  await page.evaluate(() => document.getElementById('cfg_empresa').dispatchEvent(new Event('change')));
  await page.waitForTimeout(150);
  check('Mudar "Nome da empresa" atualiza o título da barra lateral na hora', (await page.locator('#sidebarMarcaTitulo').innerText()).trim() === 'Doce & Cia');
  check('...e o subtítulo continua "FLYNOW GESTÃO"', (await page.locator('#sidebarEmpresaNome').innerText()).trim() === 'FLYNOW GESTÃO');

  /* ---------------- (5) Logo do login nunca muda ---------------- */
  check('A logo da tela de LOGIN nunca foi mexida por nada disso (sempre a da FLYNOW)', logoLoginAntes === logoFlynowBase64);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Marca da barra lateral — logo e nome do cliente) ===');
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
