/* =====================================================================
   Fase 4, parte 46 — redesenho da vitrine pública do Catálogo Online.

   Pedido da usuária: layout no estilo de um e-commerce comum — sidebar de
   categorias (menu hambúrguer no celular), logo mais destacada, barra de
   busca e ícone de carrinho no cabeçalho, faixa de "Destaques" no topo e
   "Ordenar por". Filtro de cor ficou de fora por não existir esse dado no
   sistema ainda; a faixa de Destaques é escolhida manualmente pela
   empresa (ver tests/test-catalogo-online-render.js, toggle
   "fi_destaqueCatalogo_").

   Este teste cobre só o que é NOVO nesta parte — a vitrine "clássica"
   (filtro por categoria/tamanho, carrinho, modal de detalhes, branding)
   já está coberta a fundo em tests/test-catalogo-online-vitrine-render.js
   e continua passando sem nenhuma mudança (mesmos ids/classes/funções).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

const MOCK_DATA = [
  {
    slug: 'loja-teste', empresa_nome: 'Loja Teste', whatsapp: '5585999999999',
    produto_id: 'prod-bolsa', produto_nome: 'Bolsa de couro', categoria: 'Acessórios',
    descricao: 'Bolsa artesanal', preco: 89.9, tem_variacao: false,
    disponivel: true, tamanhos: null, fotos: [], destaque: false
  },
  {
    slug: 'loja-teste', empresa_nome: 'Loja Teste', whatsapp: '5585999999999',
    produto_id: 'prod-tenis', produto_nome: 'Tênis Casual', categoria: 'Calçados',
    descricao: 'Tênis confortável', preco: 150, tem_variacao: true, disponivel: null,
    tamanhos: [{ tamanho: '38', ordem: 1, disponivel: true }, { tamanho: '39', ordem: 2, disponivel: true }],
    fotos: [], destaque: true
  },
  {
    slug: 'loja-teste', empresa_nome: 'Loja Teste', whatsapp: '5585999999999',
    produto_id: 'prod-sandalia', produto_nome: 'Sandália Verão', categoria: 'Calçados',
    descricao: '', preco: 60, tem_variacao: false,
    disponivel: true, tamanhos: null, fotos: [], destaque: true
  },
  {
    slug: 'loja-teste', empresa_nome: 'Loja Teste', whatsapp: '5585999999999',
    produto_id: 'prod-meia', produto_nome: 'Meia social', categoria: 'Acessórios',
    descricao: '', preco: 15, tem_variacao: false,
    disponivel: false, tamanhos: null, fotos: [], destaque: false
  }
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  // Viewport entre 601px e 880px: largo o bastante pra manter a logo no
  // tamanho "destacado" padrão (só encolhe abaixo de 600px) e estreito o
  // bastante pra mostrar o menu hambúrguer da sidebar (só aparece até
  // 880px) — precisa dos dois ao mesmo tempo neste teste.
  const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', dialog => dialog.accept());
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=loja-teste');
  await page.waitForTimeout(250);
  await page.evaluate(async (dados) => {
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(){
        return {
          select(){ return this; },
          eq(_campo, valor){ return Promise.resolve({ data: dados.filter(r => r.slug === valor), error: null }); }
        };
      }
    });
    await iniciarCatalogo();
  }, MOCK_DATA);
  await page.waitForTimeout(150);

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ Faixa de Destaques ============ */
  check('A faixa de Destaques aparece com o título "Destaques"', /destaques/i.test(await page.locator('#catDestaques').innerText()));
  check('Mostra exatamente os 2 produtos marcados como destaque (tênis + sandália)', await page.evaluate(() => document.querySelectorAll('#catDestaques .cat-card').length === 2));
  check('O card de destaque do tênis tem um id próprio (não colide com o da grade)', await page.evaluate(() => !!document.getElementById('cat-destaque-produto-prod-tenis') && !!document.getElementById('cat-produto-prod-tenis')));
  check('A bolsa (sem destaque) NÃO aparece na faixa de Destaques', await page.evaluate(() => !document.getElementById('cat-destaque-produto-prod-bolsa')));
  check('A bolsa continua aparecendo normalmente na grade principal', await page.evaluate(() => !!document.getElementById('cat-produto-prod-bolsa')));
  check('A grade principal mostra os 4 produtos (Destaques não "some" ninguém da grade)', await page.evaluate(() => document.querySelectorAll('#catGrid .cat-card').length === 4));

  /* ============ Card de Destaques (Fase 4, parte 49) — só foto/nome/descrição/preço ============ */
  check('O card de destaque do tênis NÃO mostra seletor de tamanho (removido a pedido da usuária)', await page.evaluate(() => !document.getElementById('cat-destaque-tamanho-prod-tenis-38')));
  check('O card de destaque do tênis NÃO mostra o botão "Adicionar ao carrinho"', await page.evaluate(() => !document.getElementById('cat-destaque-add-prod-tenis')));
  check('O card de destaque mostra a foto/nome/descrição/preço normalmente', await page.evaluate(() => {
    const el = document.getElementById('cat-destaque-produto-prod-tenis');
    return !!el.querySelector('.cat-card-foto') && el.querySelector('.cat-card-nome').textContent.includes('Tênis Casual') &&
      el.querySelector('.cat-card-desc').textContent.includes('Tênis confortável') && el.querySelector('.cat-card-preco').textContent.includes('150');
  }));
  check('O card da grade principal (fora dos Destaques) continua com seletor de tamanho e botão normalmente', await page.evaluate(() => !!document.getElementById('cat-tamanho-prod-tenis-38') && !!document.getElementById('cat-add-prod-tenis')));

  /* ============ Clicar no card de Destaques abre o modal de detalhes, onde dá pra comprar ============ */
  await page.click('#cat-destaque-produto-prod-tenis');
  await page.waitForTimeout(100);
  check('Clicar no card de Destaques abre o modal de detalhes do produto certo', await page.evaluate(() => document.getElementById('catDetalheOverlay').style.display !== 'none' && document.getElementById('catDetalheConteudo').textContent.includes('Tênis Casual')));
  await page.click('#cat-modal-tamanho-prod-tenis-38');
  await page.waitForTimeout(100);
  check('Dá pra escolher o tamanho dentro do modal aberto pelo card de Destaques', await page.evaluate(() => document.getElementById('cat-modal-tamanho-prod-tenis-38').classList.contains('selecionado')));
  await page.click('#cat-modal-add-prod-tenis');
  await page.waitForTimeout(100);
  check('E adicionar ao carrinho normalmente pelo modal (carrinho com 1 item)', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '1'));
  await page.click('.cat-detalhe-fechar');
  await page.waitForTimeout(100);

  /* ============ Ordenar por ============ */
  await page.selectOption('#catOrdenar', 'menor-preco');
  await page.waitForTimeout(100);
  check('"Menor preço" ordena a grade (Meia 15, Sandália 60, Bolsa 89,90, Tênis 150)', await page.evaluate(() => {
    const ids = [...document.querySelectorAll('#catGrid .cat-card')].map(c=>c.id);
    return JSON.stringify(ids) === JSON.stringify(['cat-produto-prod-meia','cat-produto-prod-sandalia','cat-produto-prod-bolsa','cat-produto-prod-tenis']);
  }));

  await page.selectOption('#catOrdenar', 'maior-preco');
  await page.waitForTimeout(100);
  check('"Maior preço" inverte a ordem (Tênis primeiro, Meia por último)', await page.evaluate(() => {
    const ids = [...document.querySelectorAll('#catGrid .cat-card')].map(c=>c.id);
    return ids[0] === 'cat-produto-prod-tenis' && ids[ids.length-1] === 'cat-produto-prod-meia';
  }));

  await page.selectOption('#catOrdenar', 'nome-az');
  await page.waitForTimeout(100);
  check('"Nome A-Z" ordena alfabeticamente (Bolsa, Meia, Sandália, Tênis)', await page.evaluate(() => {
    const ids = [...document.querySelectorAll('#catGrid .cat-card')].map(c=>c.id);
    return JSON.stringify(ids) === JSON.stringify(['cat-produto-prod-bolsa','cat-produto-prod-meia','cat-produto-prod-sandalia','cat-produto-prod-tenis']);
  }));

  /* ============ Busca ============ */
  await page.fill('#catBusca', 'tenis');
  await page.waitForTimeout(150);
  check('Buscar "tenis" (sem acento) encontra "Tênis Casual" (com acento) na grade', await page.evaluate(() => document.querySelectorAll('#catGrid .cat-card').length === 1 && !!document.getElementById('cat-produto-prod-tenis')));
  check('A contagem de produtos é atualizada durante a busca', /1 produto/i.test(await page.locator('#catContagem').innerText()));
  check('A faixa de Destaques NÃO é afetada pela busca (continua com os 2 mesmos produtos)', await page.evaluate(() => document.querySelectorAll('#catDestaques .cat-card').length === 2));

  await page.fill('#catBusca', 'ção que não existe');
  await page.waitForTimeout(150);
  check('Busca sem resultado mostra a mensagem de "nenhum produto encontrado"', /nenhum produto encontrado/i.test(await page.locator('#catGrid').innerText()));

  await page.fill('#catBusca', '');
  await page.waitForTimeout(150);
  check('Limpar a busca volta a mostrar os 4 produtos', await page.evaluate(() => document.querySelectorAll('#catGrid .cat-card').length === 4));

  /* ============ Sidebar de categorias — menu hambúrguer ============ */
  check('A sidebar começa fechada (sem a classe "aberta")', await page.evaluate(() => !document.getElementById('catSidebar').classList.contains('aberta')));
  await page.click('#catMenuBtn');
  await page.waitForTimeout(100);
  check('Clicar no menu (☰) abre a sidebar', await page.evaluate(() => document.getElementById('catSidebar').classList.contains('aberta')));
  check('...e mostra o fundo escurecido por trás dela', await page.evaluate(() => document.getElementById('catSidebarOverlay').classList.contains('mostrar')));

  await page.click('#catSidebarOverlay');
  await page.waitForTimeout(100);
  check('Clicar no fundo escurecido fecha a sidebar de novo', await page.evaluate(() => !document.getElementById('catSidebar').classList.contains('aberta')));

  await page.click('#catMenuBtn');
  await page.waitForTimeout(100);
  await page.click('.cat-sidebar-fechar');
  await page.waitForTimeout(100);
  check('O botão "✕" da sidebar também fecha', await page.evaluate(() => !document.getElementById('catSidebar').classList.contains('aberta')));

  await page.click('#catMenuBtn');
  await page.waitForTimeout(100);
  await page.click('#catFiltrosCategoria .cat-filtro-pill:has-text("Calçados")');
  await page.waitForTimeout(100);
  check('Escolher uma categoria também fecha a sidebar sozinha (não precisa fechar na mão)', await page.evaluate(() => !document.getElementById('catSidebar').classList.contains('aberta')));
  check('...e o filtro realmente aplicou (só produtos de Calçados)', await page.evaluate(() => document.querySelectorAll('#catGrid .cat-card').length === 2));
  await page.evaluate(() => { _catFiltrarCategoria(null); });
  await page.waitForTimeout(100);

  /* ============ Cabeçalho: logo mais destacada e carrinho no topo ============ */
  check('O botão do carrinho agora mora dentro do cabeçalho (não é mais flutuante no body)', await page.evaluate(() => {
    const btn = document.getElementById('catCarrinhoBtn');
    return btn.closest('header') === document.getElementById('catHeader');
  }));
  check('A logo (mesmo escondida sem branding) tem um tamanho maior que o antigo padrão de 56px', await page.evaluate(() => {
    const logo = document.getElementById('catLogo');
    logo.style.display = ''; // força medir mesmo sem src, só pra ler o CSS
    const largura = parseInt(getComputedStyle(logo).width, 10);
    logo.style.display = 'none';
    return largura >= 64;
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — redesenho da vitrine: Destaques, busca, ordenar, sidebar) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
