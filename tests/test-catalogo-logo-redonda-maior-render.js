/* =====================================================================
   Pedido da Mayara, vendo a vitrine de verdade da VK Shoes (print do
   cabeçalho rosa com a logo pequena e uma borda branca em volta):
   "a logo ficou pequena, com essa borda feia branca, quero que fique
   maior, maior resolução, e que fique redonda".

   "Maior resolução" não é algo que a tela sozinha resolva (a imagem é
   enviada do jeito que a empresa manda, sem nenhuma compressão no
   caminho — ver Store.uploadLogoEmpresa) — fica documentado no README,
   não testado aqui (não é um comportamento de tela pra verificar).

   Cobre as duas pontas que SÃO comportamento de tela:
   (1) Vitrine pública (catalogo.html): a logo do cabeçalho (#catLogo)
       ficou maior (mais que os 128px de antes) e redonda
       (border-radius:50%), sem aquele anel branco grosso e opaco de
       antes (3px, 85% opaco) — agora bem mais fina/translúcida.
   (2) Prévia de encaixe no admin (Configurações da vitrine): a prévia
       também passou a ser redonda, pra bater com o formato real que a
       empresa vai ver na vitrine.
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
     (1) Vitrine pública — tamanho e formato da logo do cabeçalho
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
              slug: 'vkshoes', empresa_nome: 'VK Shoes', slogan: 'Seu estilo em movimento',
              whatsapp: '5585999999999', produto_id: 'prod-tenis', produto_nome: 'Tênis Casual',
              categoria: 'Calçados', descricao: '', preco: 150, tem_variacao: false, disponivel: true,
              tamanhos: null, fotos: [], destaque: false,
              logo_url: 'https://fake.supabase.co/storage/v1/object/public/produtos-fotos/logo-vkshoes.png',
              logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1,
              cor_primaria: null, cor_secundaria: null
            }], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  });
  await page.waitForTimeout(150);

  const estiloLogo = await page.evaluate(() => {
    const el = document.getElementById('catLogo');
    const cs = getComputedStyle(el);
    return { width: parseFloat(cs.width), height: parseFloat(cs.height), borderRadius: cs.borderRadius, borderWidth: parseFloat(cs.borderTopWidth) };
  });

  check('A logo do cabeçalho ficou maior que os 128px de antes', estiloLogo.width > 128 && estiloLogo.height > 128);
  check('A logo do cabeçalho agora é redonda (border-radius 50%, não um quadrado arredondado)', estiloLogo.borderRadius.startsWith('50%') || parseFloat(estiloLogo.borderRadius) >= estiloLogo.width/2 - 1);
  check('O anel branco grosso de antes (3px) deu lugar a uma borda bem mais fina', estiloLogo.borderWidth <= 1);

  /* ===================================================================
     (2) Admin — prévia de encaixe da logo também fica redonda
     =================================================================== */
  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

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
        catalogoAtivo:true, catalogoSlug:'vkshoes', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:'https://fake.supabase.co/storage/v1/object/public/produtos-fotos/logo-vkshoes.png',
        catalogoLogoStoragePath:'company-vkshoes/_logo/1.png', catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1, abasOcultas:[] },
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
    App.navigate('catalogo');
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => { if(_catalogoVitrineColapsada()) toggleCatalogoVitrineColapsada(); });
  await page.waitForTimeout(150);

  check('Com logo cadastrada, a prévia de encaixe no admin aparece', await page.evaluate(() => !!document.querySelector('.catalogo-logo-encaixe-preview')));
  check('A prévia de encaixe no admin também é redonda (bate com o formato da vitrine)', await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('.catalogo-logo-encaixe-preview'));
    return cs.borderRadius.startsWith('50%') || parseFloat(cs.borderRadius) >= parseFloat(cs.width)/2 - 1;
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Logo do cabeçalho maior e redonda) ===');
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
