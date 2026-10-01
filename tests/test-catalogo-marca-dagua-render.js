/* =====================================================================
   Pedido da Mayara, com print do cabeçalho da vitrine (fundo rosa da VK
   Shoes): "quero colocar uma marca dagua nessa parte rosa".

   Esclarecido via perguntas (AskUserQuestion) antes de implementar:
   (1) O que a marca d'água deve mostrar? → "A própria logo do cliente"
       (não um texto "FLYNOW GESTÃO").
   (2) Como ela deve aparecer? → "Padrão repetido (mosaico)" — a logo
       pequena e translúcida repetida cobrindo todo o fundo rosa (não uma
       logo grande só num canto).

   Cobre:
   (1) Com logo cadastrada (CATALOGO.logoUrl), a camada de marca d'água
       (#catHeaderMarcaDagua) aparece, com a MESMA logo da empresa como
       background-image repetido (background-repeat:repeat), translúcida.
   (2) Sem logo cadastrada, a camada fica escondida (display:none) — o
       cabeçalho rosa continua exatamente como antes, sem nenhum "buraco"
       ou imagem quebrada.
   (3) Nenhuma regressão na camada decorativa já existente (.cat-header-bg,
       os círculos) nem na logo normal (#catLogo).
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

  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vkshoes');
  await page.waitForTimeout(250);

  /* ---------------- (1) Com logo cadastrada ---------------- */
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

  check('Com logo cadastrada, a camada de marca d\'água aparece (não fica display:none)', await page.evaluate(() => document.getElementById('catHeaderMarcaDagua').style.display !== 'none'));
  check('A marca d\'água usa a MESMA logo da empresa como imagem de fundo', await page.evaluate(() => document.getElementById('catHeaderMarcaDagua').style.backgroundImage.includes('logo-vkshoes.png')));
  check('O padrão é repetido (mosaico) via CSS (.cat-header-marca-dagua tem background-repeat:repeat)', await page.evaluate(() => getComputedStyle(document.getElementById('catHeaderMarcaDagua')).backgroundRepeat === 'repeat'));
  check('A camada é translúcida (opacity < 1), não uma logo sólida em cima do conteúdo', await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('catHeaderMarcaDagua')).opacity) < 1));
  check('A camada não intercepta cliques (pointer-events:none)', await page.evaluate(() => getComputedStyle(document.getElementById('catHeaderMarcaDagua')).pointerEvents === 'none'));
  check('A logo normal do cabeçalho (#catLogo) continua funcionando normalmente, sem regressão', await page.evaluate(() => document.getElementById('catLogo').src.includes('logo-vkshoes.png') && document.getElementById('catLogo').style.display !== 'none'));
  check('A camada decorativa de círculos já existente (.cat-header-bg) continua intacta', await page.evaluate(() => !!document.querySelector('.cat-header-bg')));

  /* ---------------- (2) Sem logo cadastrada ---------------- */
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

  check('Sem logo cadastrada, a camada de marca d\'água fica escondida (display:none)', await page.evaluate(() => document.getElementById('catHeaderMarcaDagua').style.display === 'none'));
  check('Sem logo, nenhuma imagem quebrada é deixada no background (backgroundImage vazio)', await page.evaluate(() => {
    const bg = document.getElementById('catHeaderMarcaDagua').style.backgroundImage;
    return bg === '' || bg === 'none';
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Marca d\'água no cabeçalho da vitrine) ===');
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
