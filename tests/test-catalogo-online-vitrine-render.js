/* =====================================================================
   Smoke test da vitrine pública do Catálogo Online (piloto VK Shoes) —
   Etapa C (vitrine, só leitura, sem login) + Etapa D (carrinho + pedido
   via WhatsApp), num navegador real, abrindo catalogo.html diretamente
   (a página não passa pelo app autenticado).

   Cobre:
   (1) Link sem "?empresa=" mostra aviso de link inválido.
   (2) Slug que não bate com nenhum catálogo ativo mostra aviso de "não
       encontrado".
   (3) Catálogo válido: nome da empresa, filtro por categoria, produto
       sem variação disponível e esgotado, produto com variação de
       tamanho (tamanhos esgotados desabilitados, exige escolher o
       tamanho antes de habilitar "Adicionar ao carrinho").
   (4) Carrinho: adicionar itens, badge de quantidade, abrir o painel,
       ver os itens (com tamanho), alterar quantidade, remover item,
       total sempre recalculado.
   (5) "Fazer pedido pelo WhatsApp" monta a mensagem certa e abre o
       link wa.me com o número da empresa — nunca grava nada no banco.
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

const MOCK_DATA = [
  {
    slug: 'vk-shoes', empresa_nome: 'VK Shoes', whatsapp: '5585999999999',
    produto_id: 'prod-bolsa', produto_nome: 'Bolsa de couro', categoria: 'Acessórios',
    descricao: 'Bolsa artesanal de couro legítimo', preco: 89.9, tem_variacao: false,
    disponivel: true, tamanhos: null, fotos: [{ url: 'https://exemplo.com/bolsa.jpg', capa: true }]
  },
  {
    slug: 'vk-shoes', empresa_nome: 'VK Shoes', whatsapp: '5585999999999',
    produto_id: 'prod-meia', produto_nome: 'Meia social', categoria: 'Acessórios',
    descricao: '', preco: 15, tem_variacao: false,
    disponivel: false, tamanhos: null, fotos: []
  },
  {
    slug: 'vk-shoes', empresa_nome: 'VK Shoes', whatsapp: '5585999999999',
    produto_id: 'prod-tenis', produto_nome: 'Tênis Casual', categoria: 'Calçados',
    descricao: 'Tênis confortável pro dia a dia', preco: 150, tem_variacao: true,
    disponivel: null,
    tamanhos: [{ tamanho: 38, disponivel: true }, { tamanho: 39, disponivel: true }, { tamanho: 40, disponivel: false }],
    fotos: [{ url: 'https://exemplo.com/tenis.jpg', capa: true }]
  }
];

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

  // catalogo-publico.js dispara iniciarCatalogo() sozinho no "DOMContentLoaded"
  // (é uma página pública de verdade, sem tela de login) — como a config do
  // Supabase deste repositório vem com credenciais de exemplo (SUPABASE_CONFIGURADO
  // = false), essa primeira chamada automática só cai no aviso de "indisponível" e
  // não atrapalha nada. Mesmo padrão dos outros testes deste projeto: depois que a
  // página carrega, sobrescrevemos os pontos de indireção (_catSb/_catConfigurado,
  // mesma ideia do "_sb()" de js/store.js) e chamamos a função de novo, manualmente,
  // já com o mock — dessa vez lendo os dados de teste.
  async function carregarCatalogo(url, mockData){
    await page.goto(url);
    await page.waitForTimeout(250);
    await page.evaluate(async (dados) => {
      window._catConfigurado = () => true;
      window._catSb = () => ({
        from(){
          return {
            select(){ return this; },
            eq(_campo, valor){
              return Promise.resolve({ data: dados.filter(r => r.slug === valor), error: null });
            }
          };
        }
      });
      window.__lastOpenUrl = null;
      window.open = (url2) => { window.__lastOpenUrl = url2; return null; };
      await iniciarCatalogo();
    }, mockData);
    await page.waitForTimeout(150);
  }

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Sem "?empresa=" ============ */
  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html'), MOCK_DATA);
  check('Sem "?empresa=" na URL, mostra aviso de link inválido', /link inválido/i.test(await page.locator('#catRoot').innerText()));

  /* ============ (2) Slug que não existe ============ */
  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=nao-existe', MOCK_DATA);
  check('Slug sem catálogo ativo mostra aviso de "não encontrado"', /não encontrado|não está ativo/i.test(await page.locator('#catRoot').innerText()));

  /* ============ (3) Catálogo válido ============ */
  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vk-shoes', MOCK_DATA);

  check('Mostra o nome da empresa no cabeçalho', (await page.locator('#catEmpresaNome').innerText()) === 'VK Shoes');
  check('Mostra os 3 produtos visíveis', await page.evaluate(() => document.querySelectorAll('.cat-card').length === 3));
  check('Mostra os filtros de categoria (Todos + Acessórios + Calçados)', await page.evaluate(() => document.querySelectorAll('#catFiltrosCategoria .cat-filtro-pill').length === 3));
  // Fase 4, parte 37: além do filtro por categoria, agora também tem um filtro
  // por tamanho (só entram tamanhos com pelo menos 1 produto disponível — no
  // mock, 38 e 39; o 40 está esgotado e por isso não teria utilidade no filtro).
  // Ajuste pós-entrega: o filtro por tamanho virou uma lista suspensa
  // (pedido da usuária) — deixou de ser uma fileira de "pills" que
  // quebrava linha com muitos tamanhos.
  check('Mostra o filtro de tamanho como lista suspensa (Todos os tamanhos + 38 + 39, sem o 40 esgotado)', await page.evaluate(() => {
    const opcoes = [...document.querySelectorAll('#catFiltrosTamanho select option')].map(o=>o.value);
    return JSON.stringify(opcoes) === JSON.stringify(['','38','39']);
  }));

  const textoBolsa = await page.locator('#cat-produto-prod-bolsa').innerText();
  check('Produto sem variação disponível mostra o preço formatado', /R\$\s*89,90/.test(textoBolsa));
  check('Produto sem variação disponível tem o botão "Adicionar ao carrinho" habilitado', await page.evaluate(() => !document.getElementById('cat-add-prod-bolsa').disabled));

  const textoMeia = await page.locator('#cat-produto-prod-meia').innerText();
  check('Produto sem variação esgotado mostra "Esgotado"', /esgotado/i.test(textoMeia));
  check('Produto sem variação esgotado tem o botão desabilitado', await page.evaluate(() => document.getElementById('cat-add-prod-meia').disabled));

  check('Produto com variação mostra os tamanhos 38, 39 e 40', await page.evaluate(() => !!document.getElementById('cat-tamanho-prod-tenis-38') && !!document.getElementById('cat-tamanho-prod-tenis-39') && !!document.getElementById('cat-tamanho-prod-tenis-40')));
  check('O tamanho esgotado (40) vem desabilitado', await page.evaluate(() => document.getElementById('cat-tamanho-prod-tenis-40').disabled));
  check('Sem escolher o tamanho, "Adicionar ao carrinho" do tênis vem desabilitado', await page.evaluate(() => document.getElementById('cat-add-prod-tenis').disabled));

  /* ============ Escolher tamanho 38 e adicionar ao carrinho ============ */
  await page.click('#cat-tamanho-prod-tenis-38');
  await page.waitForTimeout(100);
  check('Escolher o tamanho 38 marca o chip como selecionado', await page.evaluate(() => document.getElementById('cat-tamanho-prod-tenis-38').classList.contains('selecionado')));
  check('Depois de escolher o tamanho, o botão "Adicionar ao carrinho" habilita', await page.evaluate(() => !document.getElementById('cat-add-prod-tenis').disabled));

  await page.click('#cat-add-prod-tenis');
  await page.waitForTimeout(100);
  check('Carrinho mostra 1 item depois de adicionar o tênis tamanho 38', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '1'));

  await page.click('#cat-add-prod-bolsa');
  await page.waitForTimeout(100);
  check('Carrinho mostra 2 itens depois de adicionar a bolsa também', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '2'));

  /* ============ Abrir o carrinho e conferir os itens/total ============ */
  await page.click('#catCarrinhoBtn');
  await page.waitForTimeout(150);
  const textoCarrinho = await page.locator('#catCarrinhoItens').innerText();
  check('Painel do carrinho mostra o tênis com o tamanho escolhido', /tênis casual/i.test(textoCarrinho) && /tam\.\s*38/i.test(textoCarrinho));
  check('Painel do carrinho mostra a bolsa', /bolsa de couro/i.test(textoCarrinho));
  check('Total do carrinho é a soma dos dois itens (150 + 89,90 = 239,90)', (await page.locator('#catCarrinhoTotal').innerText()).includes('239,90'));

  /* ============ Aumentar a quantidade da bolsa (+1) ============ */
  await page.click('#cat-carrinho-item-prod-bolsa\\| button:has-text("+")');
  await page.waitForTimeout(100);
  check('Aumentar a quantidade da bolsa atualiza o total (150 + 2×89,90 = 329,80)', (await page.locator('#catCarrinhoTotal').innerText()).includes('329,80'));
  check('O badge do carrinho soma as quantidades (1 tênis + 2 bolsas = 3)', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '3'));

  /* ============ Remover o tênis do carrinho ============ */
  await page.click('#cat-carrinho-item-prod-tenis\\|38 .cat-carrinho-item-remover');
  await page.waitForTimeout(100);
  check('Remover o tênis tira o item da lista', !(await page.locator('#catCarrinhoItens').innerText()).match(/tênis casual/i));
  check('Total recalculado depois de remover (2×89,90 = 179,80)', (await page.locator('#catCarrinhoTotal').innerText()).includes('179,80'));

  /* ============ Fazer pedido pelo WhatsApp ============ */
  await page.click('#catBtnPedido');
  await page.waitForTimeout(100);
  const urlPedido = await page.evaluate(() => window.__lastOpenUrl);
  check('"Fazer pedido" abre um link wa.me com o número da empresa', !!urlPedido && urlPedido.startsWith('https://wa.me/5585999999999?text='));
  const textoPedidoDecodificado = decodeURIComponent((urlPedido||'').split('?text=')[1] || '');
  check('A mensagem do pedido lista a bolsa com a quantidade certa', textoPedidoDecodificado.includes('2x Bolsa de couro'));
  check('A mensagem do pedido mostra o total certo', textoPedidoDecodificado.includes('Total: R$ 179,80'));
  check('A mensagem do pedido menciona o nome da empresa', textoPedidoDecodificado.includes('VK Shoes'));

  /* ============ Filtro por categoria ============ */
  await page.click('#catCarrinhoOverlay .cat-fechar');
  await page.waitForTimeout(100);
  await page.click('#catFiltrosCategoria .cat-filtro-pill:has-text("Calçados")');
  await page.waitForTimeout(100);
  check('Filtrar por "Calçados" mostra só o tênis', await page.evaluate(() => document.querySelectorAll('.cat-card').length === 1 && !!document.getElementById('cat-produto-prod-tenis')));
  await page.click('#catFiltrosCategoria .cat-filtro-pill:has-text("Todos")');
  await page.waitForTimeout(100);
  check('Voltar pra "Todos" mostra os 3 produtos de novo', await page.evaluate(() => document.querySelectorAll('.cat-card').length === 3));

  /* ============ Filtro por tamanho, agora em lista suspensa (Fase 4, parte 37) ============ */
  await page.selectOption('#catSelectTamanho', '38');
  await page.waitForTimeout(100);
  check('Filtrar por tamanho 38 mostra só o tênis (único produto com esse tamanho)', await page.evaluate(() => document.querySelectorAll('.cat-card').length === 1 && !!document.getElementById('cat-produto-prod-tenis')));
  await page.selectOption('#catSelectTamanho', '');
  await page.waitForTimeout(100);
  check('Voltar pra "Todos os tamanhos" mostra os 3 produtos de novo', await page.evaluate(() => document.querySelectorAll('.cat-card').length === 3));
  check('Categoria e tamanho se combinam (AND): "Calçados" + tamanho 38 ainda mostra o tênis', await page.evaluate(async () => {
    _catFiltrarCategoria('Calçados');
    _catFiltrarTamanho(38);
    return document.querySelectorAll('.cat-card').length === 1 && !!document.getElementById('cat-produto-prod-tenis');
  }));
  check('Categoria "Acessórios" + tamanho 38 não mostra nenhum produto (a bolsa não tem tamanho)', await page.evaluate(() => {
    _catFiltrarCategoria('Acessórios');
    return document.querySelectorAll('.cat-card').length === 0;
  }));
  // Limpa os filtros pra não interferir nas checagens seguintes (logo/cores, modal de detalhes).
  await page.evaluate(() => { _catFiltrarCategoria(null); _catFiltrarTamanho(null); });
  await page.waitForTimeout(100);

  /* ============ Logo e cores personalizadas da vitrine (Fase 4, parte 37) ============ */
  check('Sem logo/cores configuradas, o #catLogo continua escondido', await page.evaluate(() => document.getElementById('catLogo').style.display === 'none'));
  const corPadraoAntes = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cat-azul-900').trim());
  check('Sem cor configurada, usa a cor padrão da FLYNOW no cabeçalho', corPadraoAntes.toLowerCase() === '#211f33');

  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vk-shoes', MOCK_DATA.map(p => ({
    ...p, logo_url: 'https://exemplo.com/logo-vkshoes.png', cor_primaria: '#123456', cor_secundaria: '#abcdef'
  })));
  check('Com logo configurada, o #catLogo aparece com a URL certa', await page.evaluate(() => {
    const logo = document.getElementById('catLogo');
    return logo.style.display !== 'none' && logo.src.includes('logo-vkshoes.png');
  }));
  check('Com cor primária configurada, o cabeçalho usa essa cor', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cat-azul-900').trim())).toLowerCase() === '#123456');
  check('Com cor secundária configurada, os acentos (preço/botões) usam essa cor', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cat-acento-600').trim())).toLowerCase() === '#abcdef');

  /* ============ Modal de detalhes ao clicar no card (Fase 4, parte 37) ============ */
  check('O modal de detalhes começa escondido', await page.evaluate(() => document.getElementById('catDetalheOverlay').style.display === 'none'));
  await page.click('#cat-produto-prod-tenis .cat-card-foto');
  await page.waitForTimeout(100);
  check('Clicar no card do tênis abre o modal de detalhes', await page.evaluate(() => document.getElementById('catDetalheOverlay').style.display !== 'none'));
  const textoModal = await page.locator('#catDetalheConteudo').innerText();
  check('O modal mostra o nome e a descrição completa do produto', /tênis casual/i.test(textoModal) && /confortável/i.test(textoModal));
  check('O modal também mostra os chips de tamanho, com id de prefixo próprio (não colide com o card)', await page.evaluate(() => !!document.getElementById('cat-modal-tamanho-prod-tenis-38')));
  await page.click('#cat-modal-tamanho-prod-tenis-39');
  await page.waitForTimeout(100);
  check('Escolher um tamanho dentro do modal também marca o chip do card (ficam sincronizados)', await page.evaluate(() => document.getElementById('cat-tamanho-prod-tenis-39').classList.contains('selecionado')));
  await page.click('#catDetalheOverlay .cat-fechar');
  await page.waitForTimeout(100);
  check('Fechar o modal pelo "✕" esconde ele de novo', await page.evaluate(() => document.getElementById('catDetalheOverlay').style.display === 'none'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — vitrine pública + carrinho + WhatsApp) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
