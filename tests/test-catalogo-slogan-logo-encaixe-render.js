/* =====================================================================
   Pedido da Mayara, com print do cabeçalho da vitrine (fundo rosa da VK
   Shoes): "incluir frase no catalago (quero uma opção de colocar tipo um
   slogan em baixo do nome da marca)" e "incluir logo marca maior na rosa
   (quero que a logo fique do tamanho desse retângulo rosa, mas que fique
   encaixada, possa movimentar para encaixar)".

   Cobre as DUAS pontas:
   (1) Configurações da vitrine (tela admin, dentro do app): campo de
       frase (slogan) e, só quando já existe uma logo, os 3 controles de
       encaixe (posição X/Y + zoom) com prévia ao vivo e botão de
       restaurar padrão.
   (2) Vitrine pública (catalogo.html): a frase aparece abaixo do nome da
       empresa (some quando não cadastrada) e a logo recebe a posição/zoom
       configurados via CSS (object-position + transform:scale).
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

  /* ===================================================================
     (1) Tela admin — Cadastros → Catálogo → Configurações da vitrine
     =================================================================== */
  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window.__updatesRegistrados = [];
    window._sb = () => ({
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ return { eq(field, value){ window.__updatesRegistrados.push({ table, field, value, patch }); return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'vkshoes', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1, abasOcultas:[] },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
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
  });

  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  // Card "Configurações da vitrine" começa recolhido por padrão.
  await page.evaluate(() => { if(_catalogoVitrineColapsada()) toggleCatalogoVitrineColapsada(); });
  await page.waitForTimeout(150);

  check('Sem logo cadastrada ainda, o campo de frase (slogan) aparece', await page.evaluate(() => !!document.getElementById('cfg_catalogoSlogan')));
  check('Sem logo cadastrada, os controles de encaixe (posição/zoom) NÃO aparecem', await page.evaluate(() => !document.querySelector('.catalogo-logo-encaixe-preview')));

  await page.fill('#cfg_catalogoSlogan', 'Os melhores tênis, direto de fábrica');
  await page.evaluate(() => document.getElementById('cfg_catalogoSlogan').dispatchEvent(new Event('change')));
  await page.waitForTimeout(100);
  check('Salvar a frase grava Store.updateMeta(catalogoSlogan)', await page.evaluate(() => Store.get().meta.catalogoSlogan === 'Os melhores tênis, direto de fábrica'));
  check('A gravação no banco (mock) foi disparada pra tabela companies', await page.evaluate(() => window.__updatesRegistrados.some(u=>u.table==='companies' && u.patch.catalogo_slogan==='Os melhores tênis, direto de fábrica')));

  // Agora simula uma logo já cadastrada — os controles de encaixe devem aparecer.
  await page.evaluate(() => { Store._state.meta.catalogoLogoUrl = 'https://fake.supabase.co/storage/v1/object/public/produtos-fotos/logo.png'; App.rerender(); });
  await page.waitForTimeout(150);

  check('Com logo cadastrada, a prévia de encaixe aparece', await page.evaluate(() => !!document.querySelector('.catalogo-logo-encaixe-preview')));
  check('Os 3 sliders (posição X, Y, zoom) aparecem, começando em 50/50/1 (padrão)', await page.evaluate(() => {
    const ranges = [...document.querySelectorAll('.card input[type=range]')];
    return ranges.length===3 && ranges[0].value==='50' && ranges[1].value==='50' && ranges[2].value==='1';
  }));

  await page.evaluate(() => {
    const ranges = [...document.querySelectorAll('.card input[type=range]')];
    ranges[0].value = '20'; ranges[0].dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(100);
  check('Mover o slider de posição horizontal grava Store.updateMeta(catalogoLogoPosX)', await page.evaluate(() => Store.get().meta.catalogoLogoPosX === 20));
  check('E atualiza a prévia visual na hora (object-position)', await page.evaluate(() => document.querySelector('.catalogo-logo-encaixe-preview').style.objectPosition.includes('20%')));

  await page.evaluate(() => { _catalogo_resetarLogoEncaixe(); });
  await page.waitForTimeout(150);
  check('Botão "Restaurar padrão" volta posição/zoom pra 50/50/1', await page.evaluate(() => Store.get().meta.catalogoLogoPosX===50 && Store.get().meta.catalogoLogoPosY===50 && Store.get().meta.catalogoLogoEscala===1));

  /* ===================================================================
     (2) Vitrine pública (catalogo.html) — frase + encaixe da logo
     =================================================================== */
  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vkshoes');
  await page.waitForTimeout(250);

  await page.evaluate(async () => {
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(){
        return {
          select(){ return this; },
          eq(_campo, valor){
            return Promise.resolve({ data: [{
              slug: 'vkshoes', empresa_nome: 'VK Shoes', slogan: 'Os melhores tênis, direto de fábrica',
              whatsapp: '5585999999999', produto_id: 'prod-tenis', produto_nome: 'Tênis Casual',
              categoria: 'Calçados', descricao: '', preco: 150, tem_variacao: false, disponivel: true,
              tamanhos: null, fotos: [], destaque: false,
              logo_url: 'https://fake.supabase.co/storage/v1/object/public/produtos-fotos/logo.png',
              logo_pos_x: 30, logo_pos_y: 70, logo_escala: 1.4,
              cor_primaria: null, cor_secundaria: null
            }], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  });
  await page.waitForTimeout(150);

  check('A frase (slogan) aparece abaixo do nome da empresa na vitrine pública', await page.evaluate(() => document.getElementById('catSlogan').style.display !== 'none' && document.getElementById('catSlogan').textContent === 'Os melhores tênis, direto de fábrica'));
  check('A logo recebe a posição configurada (30% 70%) via object-position', await page.evaluate(() => document.getElementById('catLogo').style.objectPosition === '30% 70%'));
  check('A logo recebe o zoom configurado (escala 1.4) via transform:scale', await page.evaluate(() => document.getElementById('catLogo').style.transform.includes('1.4')));

  // Catálogo SEM slogan cadastrado (null) — o elemento deve sumir (não aparecer vazio).
  await page.evaluate(async () => {
    window._catSb = () => ({
      from(){
        return {
          select(){ return this; },
          eq(_campo, valor){
            return Promise.resolve({ data: [{
              slug: 'vkshoes', empresa_nome: 'VK Shoes', slogan: null,
              whatsapp: '5585999999999', produto_id: 'prod-tenis', produto_nome: 'Tênis Casual',
              categoria: 'Calçados', descricao: '', preco: 150, tem_variacao: false, disponivel: true,
              tamanhos: null, fotos: [], destaque: false,
              logo_url: null, logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1,
              cor_primaria: null, cor_secundaria: null
            }], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  });
  await page.waitForTimeout(150);
  check('Sem slogan cadastrado, o elemento fica escondido (nunca aparece vazio)', await page.evaluate(() => document.getElementById('catSlogan').style.display === 'none'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Slogan + encaixe da logo no cabeçalho da vitrine) ===');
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
