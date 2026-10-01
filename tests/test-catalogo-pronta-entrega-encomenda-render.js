/* =====================================================================
   Pedido da Mayara: "tenho outra cliente minha que vai usar o catalago,
   mas ela vende doces e salgados, então não tem numeração, ela vai
   disponibilizar os itens que estão disponivel para pronta entrega e
   outros para encomenda." Decisões já tomadas com a Mayara:
   (1) um produto pode estar em pronta entrega E aceitar encomenda ao
       mesmo tempo (não é um ou-outro);
   (2) prazo de encomenda é um texto livre opcional por produto;
   (3) encomenda nunca "esgota" — quando o estoque zera, o produto só
       passa a mostrar "Sob encomenda" em vez de travar;
   (4) a mensagem do pedido pelo WhatsApp avisa quais itens são sob
       encomenda.

   Cobre TRÊS pontas:
   (1) Tela admin (Cadastros → Catálogo → produto): toggle "Aceita
       encomenda" e campo de prazo (só aparece quando ligado), ambos
       persistindo no Store.
   (2) Vitrine pública — produto SEM numeração/cor (o caso principal: doce/
       salgado), com estoque (pronta entrega) e sem estoque (encomenda):
       selo certo, botão nunca trava, item entra no carrinho mesmo sem
       estoque, carrinho mostra a tag "sob encomenda" e a mensagem do
       WhatsApp avisa o prazo + o aviso final.
   (3) Garantir que nada muda para quem NÃO usa o recurso: produto comum
       (aceitaEncomenda=false) sem estoque continua "Esgotado" de verdade,
       botão trava, nada entra no carrinho.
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
     (1) Tela admin — Cadastros → Catálogo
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

    const bolo = { id:'ficha-bolo', nome:'Bolo de Chocolate', categoria:'Doces', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:15, precoAtual:45, estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], aceitaEncomenda:false, prazoEncomenda:null, criadoPor:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Doce & Cia', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'docecia', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:false, abasOcultas:[] },
      insumos:[], fichas:[bolo], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], fretes:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Dona Doce', email:'doce@docecia.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'company-docecia';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Doce', email:'doce@docecia.com', papel:'company_admin', companyId:'company-docecia', empresaNome:'Doce & Cia' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('catalogo', 'ficha-bolo');
  });
  await page.waitForTimeout(150);

  check('Produto começa como "Só pronta entrega" (aceitaEncomenda=false)', (await page.locator('.catalogo-toggle-visivel').allInnerTexts()).some(t=>t.includes('Só pronta entrega')));
  check('Sem "Aceita encomenda" ligado, o campo de prazo não aparece', await page.evaluate(() => !document.getElementById('fi_prazoEncomenda_ficha-bolo')));

  await page.evaluate(() => document.getElementById('fi_aceitaEncomenda_ficha-bolo').click());
  await page.waitForTimeout(100);
  check('Ligar "Aceita encomenda" grava aceitaEncomenda=true no Store', await page.evaluate(() => Store.getFicha('ficha-bolo').aceitaEncomenda === true));
  check('O campo de prazo aparece assim que liga', await page.evaluate(() => !!document.getElementById('fi_prazoEncomenda_ficha-bolo')));

  await page.fill('#fi_prazoEncomenda_ficha-bolo', 'Com 2 dias de antecedência');
  await page.evaluate(() => document.getElementById('fi_prazoEncomenda_ficha-bolo').dispatchEvent(new Event('change')));
  await page.waitForTimeout(100);
  check('O prazo digitado é salvo no Store', await page.evaluate(() => Store.getFicha('ficha-bolo').prazoEncomenda === 'Com 2 dias de antecedência'));

  await page.evaluate(() => document.getElementById('fi_aceitaEncomenda_ficha-bolo').click());
  await page.waitForTimeout(100);
  check('Desligar "Aceita encomenda" volta aceitaEncomenda=false', await page.evaluate(() => Store.getFicha('ficha-bolo').aceitaEncomenda === false));
  check('...mas o prazo já digitado continua guardado (só some de vista, não é apagado)', await page.evaluate(() => Store.getFicha('ficha-bolo').prazoEncomenda === 'Com 2 dias de antecedência'));
  check('O campo de prazo some da tela de novo (toggle desligado)', await page.evaluate(() => !document.getElementById('fi_prazoEncomenda_ficha-bolo')));

  /* ===================================================================
     (2) + (3) Vitrine pública (catalogo.html)
     =================================================================== */
  const MOCK_DATA = [
    {
      slug: 'docecia', empresa_nome: 'Doce & Cia', whatsapp: '5585999999999', logo_url: null,
      cor_primaria: null, cor_secundaria: null, slogan: null,
      logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1, permite_retirada: false,
      produto_id: 'prod-bolo', produto_nome: 'Bolo de Chocolate', categoria: 'Doces',
      descricao: 'Bolo de chocolate com cobertura', preco: 45, tem_variacao: false, tem_cor: false,
      disponivel: true, tamanhos: null, cores: null, fotos: [],
      destaque: false, aceita_encomenda: true, prazo_encomenda: 'Com 2 dias de antecedência'
    },
    {
      slug: 'docecia', empresa_nome: 'Doce & Cia', whatsapp: '5585999999999', logo_url: null,
      cor_primaria: null, cor_secundaria: null, slogan: null,
      logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1, permite_retirada: false,
      produto_id: 'prod-coxinha', produto_nome: 'Coxinha de Frango', categoria: 'Salgados',
      descricao: 'Caixa com 10 unidades', preco: 30, tem_variacao: false, tem_cor: false,
      disponivel: false, tamanhos: null, cores: null, fotos: [],
      destaque: false, aceita_encomenda: true, prazo_encomenda: null
    },
    {
      slug: 'docecia', empresa_nome: 'Doce & Cia', whatsapp: '5585999999999', logo_url: null,
      cor_primaria: null, cor_secundaria: null, slogan: null,
      logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1, permite_retirada: false,
      produto_id: 'prod-brigadeiro', produto_nome: 'Brigadeiro Gourmet', categoria: 'Doces',
      descricao: 'Unidade', preco: 5, tem_variacao: false, tem_cor: false,
      disponivel: false, tamanhos: null, cores: null, fotos: [],
      destaque: false, aceita_encomenda: false, prazo_encomenda: null
    }
  ];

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
      window.__toasts = [];
      const catToastOriginal = window.catToast;
      window.catToast = (msg) => { window.__toasts.push(msg); return catToastOriginal(msg); };
      await iniciarCatalogo();
    }, mockData);
    await page.waitForTimeout(150);
  }

  await carregarCatalogo('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=docecia', MOCK_DATA);

  // --- Bolo: pronta entrega (estoque > 0) + aceita encomenda ---
  const textoCardBolo = await page.locator('#cat-produto-prod-bolo').innerText();
  check('Bolo (disponível + aceita encomenda) mostra o selo "Pronta entrega"', /pronta entrega/i.test(textoCardBolo));
  check('Botão do bolo diz "Adicionar ao carrinho" (produto disponível agora)', await page.evaluate(() => document.getElementById('cat-add-prod-bolo').textContent.trim() === 'Adicionar ao carrinho'));
  check('Botão do bolo NÃO está desabilitado', await page.evaluate(() => !document.getElementById('cat-add-prod-bolo').disabled));

  // --- Coxinha: sem estoque + aceita encomenda + sem prazo cadastrado ---
  const textoCardCoxinha = await page.locator('#cat-produto-prod-coxinha').innerText();
  check('Coxinha (sem estoque, aceita encomenda) mostra "Sob encomenda" em vez de "Esgotado"', /sob encomenda/i.test(textoCardCoxinha) && !/esgotado/i.test(textoCardCoxinha));
  check('Sem prazo cadastrado, não mostra um "—" vazio pendurado', !/—\s*$/.test(textoCardCoxinha.split('\n').find(l=>/sob encomenda/i.test(l)) || ''));
  check('Botão da coxinha diz "Encomendar" (não "Esgotado")', await page.evaluate(() => document.getElementById('cat-add-prod-coxinha').textContent.trim() === 'Encomendar'));
  check('Botão da coxinha NÃO está desabilitado (encomenda nunca trava)', await page.evaluate(() => !document.getElementById('cat-add-prod-coxinha').disabled));

  await page.click('#cat-add-prod-coxinha');
  await page.waitForTimeout(100);
  check('Coxinha FOI adicionada ao carrinho mesmo sem estoque', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '1'));
  check('Toast avisa que foi "sob encomenda"', await page.evaluate(() => window.__toasts.some(t=>/sob encomenda/i.test(t))));

  // --- Brigadeiro: sem estoque, NÃO aceita encomenda (comportamento antigo intacto) ---
  const textoCardBrigadeiro = await page.locator('#cat-produto-prod-brigadeiro').innerText();
  check('Brigadeiro (sem estoque, sem encomenda) continua mostrando "Esgotado" de verdade', /esgotado/i.test(textoCardBrigadeiro) && !/sob encomenda/i.test(textoCardBrigadeiro));
  check('Botão do brigadeiro diz "Esgotado"', await page.evaluate(() => document.getElementById('cat-add-prod-brigadeiro').textContent.trim() === 'Esgotado'));
  check('Botão do brigadeiro ESTÁ desabilitado (comportamento de sempre, sem mudança)', await page.evaluate(() => document.getElementById('cat-add-prod-brigadeiro').disabled));

  // Botão desabilitado não é clicável de verdade no navegador — confere
  // direto que chamar a função de adicionar não muda o carrinho (mesma
  // trava de sempre, continuando a bloquear produto sem estoque e sem
  // aceitar encomenda).
  await page.evaluate(() => adicionarAoCarrinho('prod-brigadeiro'));
  await page.waitForTimeout(100);
  check('Adicionar um produto esgotado (sem encomenda) não muda o carrinho (continua só com 1 item)', await page.evaluate(() => document.getElementById('catCarrinhoQtd').textContent === '1'));

  // --- Carrinho + mensagem do WhatsApp ---
  await page.click('#catCarrinhoBtn');
  await page.waitForTimeout(100);
  const textoCarrinho = await page.locator('#catCarrinhoItens').innerText();
  check('O carrinho mostra a tag "sob encomenda" junto do item', /coxinha/i.test(textoCarrinho) && /sob encomenda/i.test(textoCarrinho));

  const mensagem = await page.evaluate(() => Carrinho.montarMensagem());
  check('A mensagem do WhatsApp marca o item como "[SOB ENCOMENDA]"', /\[SOB ENCOMENDA/i.test(mensagem));
  check('A mensagem do WhatsApp avisa que itens sob encomenda precisam de confirmação de prazo', /confirmação de prazo/i.test(mensagem));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — pronta entrega + sob encomenda) ===');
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
