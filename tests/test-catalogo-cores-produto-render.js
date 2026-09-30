/* =====================================================================
   Pedido da Mayara (lista de ajustes do catálogo, item 1): "Incluir
   cores em um único produto ex: Hoje eu cadastro SAPATO 01 BRANCO,
   SAPATO 1 PRETO... Eu quero cadastrar um único produto e cadastrar as
   cores deles, e no catálogo ficar as bolinhas com as cores
   correspondentes e numerações disponíveis". Decisões já tomadas com a
   Mayara: estoque separado por cor E tamanho (cada cor tem sua própria
   grade de tamanhos, com estoque independente) + uma ferramenta pra
   juntar automaticamente produtos hoje cadastrados em separado.

   Cobre TRÊS pontas:
   (1) Cadastro de cores (tela admin, Cadastros → Catálogo → produto):
       ligar "Com cores", adicionar/remover cor, criar a grade de
       tamanhos de cada cor (independente uma da outra) e editar estoque.
   (2) Ferramenta de juntar automaticamente (Store.mesclarFichasEmCores):
       dois produtos hoje cadastrados em separado (SAPATO BRANCO/PRETO)
       virando duas cores de um produto principal, preservando estoque
       atual e histórico de vendas.
   (3) Vitrine pública (catalogo.html): bolinhas de cor no card, grade de
       tamanho por cor, carrinho e mensagem do WhatsApp levando cor +
       tamanho, e o filtro de tamanho do topo enxergando tamanhos de
       qualquer cor.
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
     (1) + (2) Tela admin — Cadastros → Catálogo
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

    const camisetaSemCor = { id:'ficha-camiseta', nome:'Camiseta básica', categoria:'Roupas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:20, precoAtual:40, estoqueQtd:15, estoqueMinimo:5, estoqueMaximo:50, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], criadoPor:null, criadoEm:new Date().toISOString() };

    // Os dois produtos que a ferramenta de juntar vai transformar em cores
    // do "sapato-principal" — cada um com sua própria grade de tamanhos e
    // estoque, exatamente o cenário descrito pela Mayara ("SAPATO 01
    // BRANCO, SAPATO 1 PRETO").
    const sapatoPrincipal = { id:'sapato-principal', nome:'Sapato Social', categoria:'Calçados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:60, precoAtual:150, estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], criadoPor:null, criadoEm:new Date().toISOString() };
    const sapatoBranco = { id:'sapato-branco', nome:'Sapato Social Branco', categoria:'Calçados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:60, precoAtual:150, estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false,
      temVariacao:true, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', cores:[], fotos:[], criadoPor:null, criadoEm:new Date().toISOString(),
      variacoes:[{id:'var-branco-38', tamanho:'38', ordem:1, estoqueQtd:3},{id:'var-branco-39', tamanho:'39', ordem:2, estoqueQtd:0}] };
    const sapatoPreto = { id:'sapato-preto', nome:'Sapato Social Preto', categoria:'Calçados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:60, precoAtual:150, estoqueQtd:5, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false,
      temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], criadoPor:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'vkshoes', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:true, abasOcultas:[] },
      insumos:[], fichas:[camisetaSemCor, sapatoPrincipal, sapatoBranco, sapatoPreto], custosFixos:[], taxas:[], notificacoes:[],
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
    App.navigate('catalogo', 'ficha-camiseta');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1) Cadastro de cores num produto ---------------- */

  check('Produto sem cor começa mostrando "Sem cores"', (await page.locator('.catalogo-toggle-visivel').allInnerTexts()).some(t=>t.includes('Sem cores')));

  // Liga "Com cores".
  await page.evaluate(() => document.getElementById('fi_temCor_ficha-camiseta').click());
  await page.waitForTimeout(100);
  check('Ligar "Com cores" grava temCor=true e temVariacao=true no Store', await page.evaluate(() => {
    const f = Store.getFicha('ficha-camiseta');
    return f.temCor===true && f.temVariacao===true;
  }));
  check('A seção "🎨 Cores deste produto" aparece na tela', await page.evaluate(() => !!document.querySelector('.catalogo-subsecao-titulo')));

  // Adiciona a primeira cor.
  await page.fill('#fi_novaCorNome_ficha-camiseta', 'Branco');
  await page.evaluate(() => { document.getElementById('fi_novaCorHex_ficha-camiseta').value = '#FFFFFF'; });
  await page.evaluate(() => adicionarCorProdutoCatalogo('ficha-camiseta'));
  await page.waitForTimeout(100);
  check('Cor "Branco" foi cadastrada no Store', await page.evaluate(() => Store.getFicha('ficha-camiseta').cores.some(c=>c.nome==='Branco' && c.hex.toUpperCase()==='#FFFFFF')));

  const corBrancoId = await page.evaluate(() => Store.getFicha('ficha-camiseta').cores.find(c=>c.nome==='Branco').id);

  // Cria a grade de tamanhos personalizada dessa cor.
  await page.evaluate((corId) => {
    document.getElementById(`fi_presetTamanhoCor_ficha-camiseta_${corId}`).value = 'personalizado';
    document.getElementById(`fi_personalizadoWrapCor_ficha-camiseta_${corId}`).style.display = '';
  }, corBrancoId);
  await page.fill(`#fi_personalizadoTextoCor_ficha-camiseta_${corBrancoId}`, 'P, M, G');
  await page.evaluate((corId) => criarGradeTamanhoCorCatalogo('ficha-camiseta', corId), corBrancoId);
  await page.waitForTimeout(100);
  check('Grade de tamanhos (P, M, G) criada só para a cor Branco', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    const daCor = f.variacoes.filter(v=>v.corId===corId);
    return daCor.length===3 && daCor.every(v=>v.estoqueQtd===0) && daCor.map(v=>v.tamanho).join(',')==='P,M,G';
  }, corBrancoId));

  // Ajusta o estoque do tamanho "M" da cor Branco.
  await page.evaluate((corId) => salvarEstoqueVariacaoCatalogo('ficha-camiseta', 'M', '7', corId), corBrancoId);
  await page.waitForTimeout(100);
  check('Estoque do tamanho M (cor Branco) atualizado pra 7', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    return f.variacoes.find(v=>v.corId===corId && v.tamanho==='M').estoqueQtd===7;
  }, corBrancoId));

  // Segunda cor, com sua PRÓPRIA grade — precisa ficar independente da
  // grade da cor Branco (decisão já tomada com a Mayara: estoque separado
  // por cor e tamanho).
  await page.fill('#fi_novaCorNome_ficha-camiseta', 'Preto');
  await page.evaluate(() => { document.getElementById('fi_novaCorHex_ficha-camiseta').value = '#000000'; });
  await page.evaluate(() => adicionarCorProdutoCatalogo('ficha-camiseta'));
  await page.waitForTimeout(100);
  const corPretoId = await page.evaluate(() => Store.getFicha('ficha-camiseta').cores.find(c=>c.nome==='Preto').id);
  await page.evaluate((corId) => {
    document.getElementById(`fi_presetTamanhoCor_ficha-camiseta_${corId}`).value = 'personalizado';
    document.getElementById(`fi_personalizadoWrapCor_ficha-camiseta_${corId}`).style.display = '';
  }, corPretoId);
  await page.fill(`#fi_personalizadoTextoCor_ficha-camiseta_${corPretoId}`, 'P, M');
  await page.evaluate((corId) => criarGradeTamanhoCorCatalogo('ficha-camiseta', corId), corPretoId);
  await page.waitForTimeout(100);
  await page.evaluate((corId) => salvarEstoqueVariacaoCatalogo('ficha-camiseta', 'M', '2', corId), corPretoId);
  await page.waitForTimeout(100);

  check('A cor Preto tem sua própria grade (P, M), sem o G da cor Branco', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    return f.variacoes.filter(v=>v.corId===corId).map(v=>v.tamanho).sort().join(',')==='M,P';
  }, corPretoId));
  check('Estoque do M é independente entre as cores (Branco=7, Preto=2)', await page.evaluate(({corIdBranco, corIdPreto}) => {
    const f = Store.getFicha('ficha-camiseta');
    return f.variacoes.find(v=>v.corId===corIdBranco && v.tamanho==='M').estoqueQtd===7
      && f.variacoes.find(v=>v.corId===corIdPreto && v.tamanho==='M').estoqueQtd===2;
  }, {corIdBranco: corBrancoId, corIdPreto: corPretoId}));

  // Adicionar uma linha de tamanho avulsa na grade da cor Branco.
  await page.evaluate((corId) => {
    document.getElementById(`fi_novoTamanhoCor_ficha-camiseta_${corId}`).value = 'GG';
    adicionarVariacaoTamanhoCorCatalogo('ficha-camiseta', corId);
  }, corBrancoId);
  await page.waitForTimeout(100);
  check('Tamanho avulso "GG" adicionado só na grade da cor Branco', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    return f.variacoes.some(v=>v.corId===corId && v.tamanho==='GG');
  }, corBrancoId));

  // Remover a cor Preto — a grade dela some, a da Branco continua intacta.
  await page.evaluate((corId) => removerCorProdutoCatalogo('ficha-camiseta', corId), corPretoId);
  await page.waitForTimeout(100);
  check('Remover a cor Preto tira ela e toda a grade dela do Store', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    return !f.cores.some(c=>c.id===corId) && !f.variacoes.some(v=>v.corId===corId);
  }, corPretoId));
  check('A cor Branco (e sua grade) continua intacta depois de remover a Preto', await page.evaluate((corId) => {
    const f = Store.getFicha('ficha-camiseta');
    return f.cores.some(c=>c.id===corId) && f.variacoes.filter(v=>v.corId===corId).length===4;
  }, corBrancoId));

  /* ---------------- (2) Ferramenta de juntar automaticamente ---------------- */

  await page.evaluate(() => App.navigate('catalogoMesclarCores', 'sapato-principal'));
  await page.waitForTimeout(100);
  check('Tela da ferramenta de mesclar abre com o produto principal pré-selecionado', await page.evaluate(() => document.getElementById('mc_principal').value==='sapato-principal'));

  await page.selectOption('#mc_principal', 'sapato-principal');
  await page.evaluate(() => {
    const selects = [...document.querySelectorAll('.catalogo-cor-nova select')];
    selects[0].value = 'sapato-branco';
    selects[0].dispatchEvent(new Event('change'));
  });
  await page.fill('.catalogo-cor-nova input[type=text]', 'Branco');
  await page.evaluate(() => { document.querySelector('.catalogo-cor-nova input[type=color]').value = '#FFFFFF'; });
  await page.evaluate(() => _mesclarCoresAtualizarLinha(0, 'hex', '#FFFFFF'));

  await page.evaluate(() => _mesclarCoresAdicionarLinha());
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('.catalogo-cor-nova')];
    const selects = linhas[1].querySelectorAll('select');
    selects[0].value = 'sapato-preto';
    selects[0].dispatchEvent(new Event('change'));
  });
  await page.evaluate(() => {
    _mesclarCoresAtualizarLinha(1, 'nomeCor', 'Preto');
    _mesclarCoresAtualizarLinha(1, 'hex', '#000000');
  });
  await page.waitForTimeout(80);

  await page.evaluate(() => _mesclarCoresConfirmar());
  await page.waitForTimeout(150);

  check('Depois de mesclar, o produto principal passa a ter temCor=true', await page.evaluate(() => Store.getFicha('sapato-principal').temCor===true));
  check('O principal ganhou 2 cores (Branco e Preto)', await page.evaluate(() => {
    const f = Store.getFicha('sapato-principal');
    return f.cores.length===2 && f.cores.some(c=>c.nome==='Branco') && f.cores.some(c=>c.nome==='Preto');
  }));
  check('A grade de tamanhos da cor Branco foi copiada do sapato-branco (38 e 39, com o estoque de cada)', await page.evaluate(() => {
    const f = Store.getFicha('sapato-principal');
    const corBranco = f.cores.find(c=>c.nome==='Branco');
    const variacoes = f.variacoes.filter(v=>v.corId===corBranco.id);
    return variacoes.length===2 && variacoes.find(v=>v.tamanho==='38').estoqueQtd===3 && variacoes.find(v=>v.tamanho==='39').estoqueQtd===0;
  }));
  check('O sapato-preto (sem variação de tamanho) virou uma única linha "Único" com o estoque preservado (5)', await page.evaluate(() => {
    const f = Store.getFicha('sapato-principal');
    const corPreto = f.cores.find(c=>c.nome==='Preto');
    const variacoes = f.variacoes.filter(v=>v.corId===corPreto.id);
    return variacoes.length===1 && variacoes[0].tamanho==='Único' && variacoes[0].estoqueQtd===5;
  }));
  check('Os produtos secundários (sapato-branco e sapato-preto) foram excluídos do Store', await page.evaluate(() => {
    const s = Store.get();
    return !s.fichas.some(f=>f.id==='sapato-branco') && !s.fichas.some(f=>f.id==='sapato-preto');
  }));

  /* ===================================================================
     (3) Vitrine pública — bolinhas de cor + grade de tamanho por cor
     =================================================================== */
  const MOCK_PRODUTO_COM_COR = {
    slug: 'vkshoes', empresa_nome: 'VK Shoes', slogan: null, whatsapp: '5585999999999',
    produto_id: 'prod-sapato', produto_nome: 'Sapato Social', categoria: 'Calçados',
    descricao: '', preco: 150, tem_variacao: true, tem_cor: true, disponivel: null, tamanhos: null,
    cores: [
      { id:'cor-branco', nome:'Branco', hex:'#FFFFFF', tamanhos:[{tamanho:'38',ordem:1,disponivel:true},{tamanho:'39',ordem:2,disponivel:false}] },
      { id:'cor-preto', nome:'Preto', hex:'#000000', tamanhos:[{tamanho:'38',ordem:1,disponivel:true},{tamanho:'39',ordem:2,disponivel:true}] }
    ],
    fotos: [], destaque: false,
    logo_url: null, logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1,
    cor_primaria: null, cor_secundaria: null, permite_retirada: false
  };

  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vkshoes');
  await page.waitForTimeout(250);
  await page.evaluate(async (produto) => {
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(table){
        return {
          select(){ return this; },
          eq(_campo, _valor){
            if(table==='vw_catalogo_fretes_publico') return Promise.resolve({ data: [], error: null });
            return Promise.resolve({ data: [produto], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  }, MOCK_PRODUTO_COM_COR);
  await page.waitForTimeout(200);

  check('O card do produto mostra as duas bolinhas de cor', await page.evaluate(() => document.querySelectorAll('#cat-cor-prod-sapato-cor-branco, #cat-cor-prod-sapato-cor-preto').length===2));
  check('A bolinha da cor Branco usa o hex cadastrado (#FFFFFF)', await page.evaluate(() => document.getElementById('cat-cor-prod-sapato-cor-branco').style.backgroundColor==='rgb(255, 255, 255)'));
  check('Antes de escolher uma cor, nenhum chip de tamanho aparece ainda', await page.evaluate(() => !document.querySelector('#cat-produto-prod-sapato .cat-tamanho-chip')));
  check('"Adicionar ao carrinho" começa desabilitado (falta escolher cor e tamanho)', await page.evaluate(() => document.getElementById('cat-add-prod-sapato').disabled));

  // Escolhe a cor Preto — a grade de tamanho passa a ser a DELA (38 e 39,
  // os dois disponíveis, diferente da Branco onde o 39 está esgotado).
  await page.click('#cat-cor-prod-sapato-cor-preto');
  await page.waitForTimeout(100);
  check('Escolher a cor Preto marca a bolinha como selecionada', await page.evaluate(() => document.getElementById('cat-cor-prod-sapato-cor-preto').classList.contains('selecionada')));
  check('E mostra a grade de tamanho DA COR PRETO (38 e 39, ambos disponíveis)', await page.evaluate(() => {
    const chip39 = document.getElementById('cat-tamanho-prod-sapato-39');
    return !!chip39 && !chip39.disabled;
  }));

  // Escolher o tamanho 39 dentro da cor Preto e adicionar ao carrinho.
  await page.click('#cat-tamanho-prod-sapato-39');
  await page.waitForTimeout(80);
  check('Depois de escolher cor + tamanho, "Adicionar ao carrinho" habilita', await page.evaluate(() => !document.getElementById('cat-add-prod-sapato').disabled));
  await page.click('#cat-add-prod-sapato');
  await page.waitForTimeout(100);

  await page.evaluate(() => Carrinho.abrir());
  await page.waitForTimeout(100);
  const textoCarrinho = await page.locator('#catCarrinhoItens').innerText();
  check('O item no carrinho mostra a cor (Preto) e o tamanho (39) escolhidos', textoCarrinho.includes('Preto') && textoCarrinho.includes('39'));

  const mensagem = await page.evaluate(() => Carrinho.montarMensagem());
  check('A mensagem do WhatsApp menciona a cor Preto e o tamanho 39', mensagem.includes('cor: Preto') && mensagem.includes('tam. 39'));

  await page.evaluate(() => Carrinho.fechar());
  await page.waitForTimeout(80);

  // Trocar de cor no MESMO card reseta o tamanho escolhido (grades
  // independentes — um "39" escolhido na Preto não faz sentido na Branco).
  await page.click('#cat-cor-prod-sapato-cor-branco');
  await page.waitForTimeout(80);
  check('Trocar para a cor Branco limpa o tamanho escolhido antes (botão volta a desabilitar)', await page.evaluate(() => document.getElementById('cat-add-prod-sapato').disabled));
  check('E a grade agora é a da cor Branco (39 aparece esgotado)', await page.evaluate(() => document.getElementById('cat-tamanho-prod-sapato-39').disabled));

  // Filtro de tamanho do topo precisa enxergar tamanhos de QUALQUER cor.
  await page.evaluate(() => _catFiltrarTamanho('38'));
  await page.waitForTimeout(80);
  check('Filtrar pelo tamanho 38 (disponível nas duas cores) continua mostrando o produto', await page.evaluate(() => !!document.getElementById('cat-produto-prod-sapato')));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Cores por produto — bolinhas + numerações + ferramenta de juntar) ===');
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
