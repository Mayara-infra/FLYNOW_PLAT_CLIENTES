/* =====================================================================
   Fase 4, parte 94 — Cabeçalho do Catálogo: nome do negócio quase em
   cima da logo.
   ---------------------------------------------------------------------
   Pedido da Mayara, com print da vitrine pública (logo redonda grande à
   esquerda, "CATÁLOGO ONLINE" / nome da loja bem coladinho do lado
   direito): "outra coisa, o catalago o nome do negocio ta quase em cima
   da imagem, regula isso pra mim".

   Causa: `.cat-header-topo` (ver css/catalogo-publico.css) é um flex row
   com só 14px de espaço entre a logo redonda (168px no desktop, 120px
   no celular) e o bloco de texto — e, em telas estreitas (≤600px), com
   ☰ + logo + nome + 🛒 tentando caber todos numa linha só, sobrava
   menos de 80px de largura pro nome do negócio, cortando o texto bem
   em cima da logo (ex: "SURR…").

   Corrigido: o espaço entre logo e texto aumentou (14px → 22px) em
   todas as larguras; e, em telas ≤600px, o nome do negócio (com
   "CATÁLOGO ONLINE" e o slogan) agora QUEBRA pra uma linha de baixo,
   centralizado e em largura cheia — ☰, logo e 🛒 ficam numa primeira
   linha só, sem disputar espaço com o nome.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

const LOGO_TESTE_DATAURL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function carregarCatalogo(page, { nomeEmpresa, viewport }){
  const browser = page.context().browser();
  await page.setViewportSize(viewport);
  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=teste');
  await page.waitForTimeout(200);
  await page.evaluate(async ({ nomeEmpresa, logoDataUrl }) => {
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(){
        return {
          select(){ return this; },
          eq(){
            return Promise.resolve({ data: [{
              slug: 'teste', empresa_nome: nomeEmpresa, slogan: 'Feito com amor, sabor único',
              whatsapp: '5585999999999', produto_id: 'prod-1', produto_nome: 'Produto Teste',
              categoria: 'Geral', descricao: '', preco: 10, tem_variacao: false, disponivel: true,
              tamanhos: null, fotos: [], destaque: false,
              logo_url: logoDataUrl, logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1,
              cor_primaria: null, cor_secundaria: null
            }], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
    // Fecha o aviso flutuante de localidade/frete — não faz parte do que
    // este teste está verificando, e cobriria o cabeçalho na tela.
    const widget = document.getElementById('catFreteWidget');
    if(widget) widget.style.display = 'none';
  }, { nomeEmpresa, logoDataUrl: LOGO_TESTE_DATAURL });
  await page.waitForTimeout(150);
}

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

  /* ---------------- (1) Desktop — espaço entre a logo e o texto aumentou ---------------- */
  await carregarCatalogo(page, { nomeEmpresa:'Surreal Doces e Salgados', viewport:{ width:1280, height:500 } });
  const medidaDesktop = await page.evaluate(() => {
    const logo = document.getElementById('catLogo').getBoundingClientRect();
    const txt = document.querySelector('.cat-header-txt').getBoundingClientRect();
    return { gap: txt.x - logo.right, lado_a_lado: Math.abs(txt.y - logo.y) < logo.height };
  });
  check('No desktop, a logo e o texto continuam lado a lado (não empilharam à toa)', medidaDesktop.lado_a_lado);
  check('No desktop, o espaço entre a logo e o nome do negócio aumentou (20px ou mais, antes eram só 14px)', medidaDesktop.gap >= 20);

  /* ---------------- (2) Celular (≤600px) — nome do negócio empilha embaixo, em largura cheia ---------------- */
  await carregarCatalogo(page, { nomeEmpresa:'Surreal Doces e Salgados', viewport:{ width:390, height:400 } });
  const medidaMobile = await page.evaluate(() => {
    const logo = document.getElementById('catLogo').getBoundingClientRect();
    const txt = document.querySelector('.cat-header-txt').getBoundingClientRect();
    const h1 = document.getElementById('catEmpresaNome');
    const estiloH1 = getComputedStyle(h1);
    return {
      textoAbaixoDaLogo: txt.y >= (logo.y + logo.height - 2),
      larguraTexto: txt.width,
      larguraJanela: document.documentElement.clientWidth,
      nomeCompleto: h1.textContent.trim(),
      naoTemReticencias: estiloH1.textOverflow !== 'ellipsis',
      podeQuebrarLinha: estiloH1.whiteSpace === 'normal'
    };
  });
  check('No celular, o nome do negócio fica numa linha abaixo da logo (empilhado, não espremido do lado)', medidaMobile.textoAbaixoDaLogo);
  check('No celular, o bloco do nome usa quase toda a largura da tela (bem mais que os ~70px de antes)', medidaMobile.larguraTexto >= medidaMobile.larguraJanela * 0.7);
  check('No celular, o nome completo aparece no texto (nada cortado por "...")', medidaMobile.nomeCompleto === 'Surreal Doces e Salgados');
  check('No celular, o título não usa mais reticências (pode quebrar linha em vez de cortar)', medidaMobile.naoTemReticencias && medidaMobile.podeQuebrarLinha);

  /* ---------------- (3) Celular — nome BEM comprido continua legível, sem estourar a tela ---------------- */
  await carregarCatalogo(page, { nomeEmpresa:'Confeitaria e Doceria Jardim das Flores Ltda', viewport:{ width:390, height:400 } });
  const medidaNomeComprido = await page.evaluate(() => {
    const h1 = document.getElementById('catEmpresaNome').getBoundingClientRect();
    return { estourouLargura: h1.width > document.documentElement.clientWidth + 1, texto: document.getElementById('catEmpresaNome').textContent.trim() };
  });
  check('Nome de negócio bem comprido não estoura a largura da tela no celular', !medidaNomeComprido.estourouLargura);
  check('Nome de negócio bem comprido aparece completo (nada cortado)', medidaNomeComprido.texto === 'Confeitaria e Doceria Jardim das Flores Ltda');

  /* ---------------- (4) ☰ e 🛒 continuam na primeira linha, junto da logo, no celular ---------------- */
  const primeiraLinha = await page.evaluate(() => {
    const menu = document.getElementById('catMenuBtn').getBoundingClientRect();
    const logo = document.getElementById('catLogo').getBoundingClientRect();
    const carrinho = document.getElementById('catCarrinhoBtn').getBoundingClientRect();
    const centroY = r => r.y + r.height/2;
    const mesmaLinha = (a,b) => Math.abs(centroY(a) - centroY(b)) < 10;
    return { menuComLogo: mesmaLinha(menu, logo), carrinhoComLogo: mesmaLinha(carrinho, logo) };
  });
  check('O botão de menu (☰) continua na mesma linha da logo, no celular', primeiraLinha.menuComLogo);
  check('O botão do carrinho (🛒) continua na mesma linha da logo, no celular', primeiraLinha.carrinhoComLogo);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo — espaçamento do cabeçalho logo/nome do negócio, Fase 4 parte 94) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
