/* =====================================================================
   Pedido da Mayara (lista de ajustes do catálogo, item 2): "incluir no
   catálogo localidades e valores do frete... quero que no catálogo,
   tenha uma cadastro de fretes onde eu coloque a localidade e o valor
   do frete, e assim que o cliente entre no catalogo apareça flutuante
   para ele colocar a localidade e no carrinho já apareça o valor do
   frete de acordo com a localidade, e quando for para wpp ela já vá
   dizendo onde entregar (e tenha também a opção de retirada em loja)".
   Decisão já tomada com a Mayara: o aviso é flutuante mas dá pra
   fechar/ignorar — o cliente pode escolher depois, pelo carrinho.

   Cobre as DUAS pontas:
   (1) Cadastro de fretes (tela admin, Cadastros → Catálogo): adicionar,
       editar, remover localidade/valor e ligar/desligar "retirar na loja".
   (2) Vitrine pública (catalogo.html): aviso flutuante automático
       (dispensável), escolha refletida no carrinho (linha de frete +
       total) e na mensagem do WhatsApp, e o caso de catálogo sem nenhum
       frete/retirada cadastrado (nada aparece).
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
     (1) Tela admin — Cadastros → Catálogo → Frete e retirada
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
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:true, abasOcultas:[] },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], fretes:[],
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
    App.navigate('catalogo');
  });
  await page.waitForTimeout(150);

  check('Card "Frete e retirada" aparece na tela de Catálogo', await page.evaluate(() => !!document.getElementById('cardCatalogoFrete')));

  // Fase 4, parte 80 — o card "Frete e retirada" agora começa recolhido
  // (mesmo padrão retrátil da "Configurações da vitrine", com a setinha
  // pra abrir/fechar) — precisa abrir antes de interagir com o conteúdo.
  check('O card "Frete e retirada" começa recolhido (mesmo padrão da "Configurações da vitrine")', await page.evaluate(() => !document.getElementById('cfg_catalogoPermiteRetirada')));
  await page.evaluate(() => toggleCatalogoFreteColapsada());
  await page.waitForTimeout(100);
  check('Clicar na setinha abre o card', await page.evaluate(() => !!document.getElementById('cfg_catalogoPermiteRetirada')));

  check('Checkbox "Retirar na loja" começa marcado (padrão true)', await page.evaluate(() => document.getElementById('cfg_catalogoPermiteRetirada').checked===true));
  check('Sem frete cadastrado ainda, mostra a mensagem de lista vazia', (await page.locator('#cardCatalogoFrete').innerText()).includes('Nenhuma localidade de frete cadastrada'));

  // Adicionar um frete pelo formulário (modal).
  await page.evaluate(() => _catalogo_abrirFormFrete());
  await page.waitForTimeout(100);
  await page.fill('#frete_localidade', 'Centro');
  await page.fill('#frete_valor', '15');
  await page.evaluate(() => _catalogo_salvarFrete(null));
  await page.waitForTimeout(100);

  check('Frete "Centro" (R$ 15,00) aparece cadastrado no Store', await page.evaluate(() => {
    const f = Store.get().fretes.find(x=>x.localidade==='Centro');
    return !!f && f.valor===15;
  }));
  check('E aparece na tabela da tela', (await page.locator('#cardCatalogoFrete').innerText()).includes('Centro'));

  // Editar o frete recém-criado (mudar o valor pra 20).
  await page.evaluate(() => {
    const id = Store.get().fretes.find(f=>f.localidade==='Centro').id;
    _catalogo_abrirFormFrete(id);
  });
  await page.waitForTimeout(100);
  await page.fill('#frete_valor', '20');
  await page.evaluate(() => {
    const id = Store.get().fretes.find(f=>f.localidade==='Centro').id;
    _catalogo_salvarFrete(id);
  });
  await page.waitForTimeout(100);
  check('Editar o frete atualiza o valor pra R$ 20,00', await page.evaluate(() => Store.get().fretes.find(f=>f.localidade==='Centro').valor===20));

  // Não deixa cadastrar duas localidades com o mesmo nome.
  await page.evaluate(() => _catalogo_abrirFormFrete());
  await page.waitForTimeout(80);
  await page.fill('#frete_localidade', 'centro');
  await page.fill('#frete_valor', '5');
  const antesDaTentativaDuplicada = await page.evaluate(() => Store.get().fretes.length);
  await page.evaluate(() => _catalogo_salvarFrete(null));
  await page.waitForTimeout(100);
  check('Não deixa cadastrar uma localidade duplicada (mesmo com maiúscula/minúscula diferente)', await page.evaluate((antes) => Store.get().fretes.length === antes, antesDaTentativaDuplicada));
  await page.evaluate(() => { if(document.getElementById('modalGeral')) Modal.closeCustom(); });

  // Desligar "retirar na loja".
  await page.evaluate(() => { document.getElementById('cfg_catalogoPermiteRetirada').checked=false; document.getElementById('cfg_catalogoPermiteRetirada').dispatchEvent(new Event('change')); });
  await page.waitForTimeout(80);
  check('Desmarcar "Retirar na loja" grava false no Store', await page.evaluate(() => Store.get().meta.catalogoPermiteRetirada===false));

  // Remover o frete.
  await page.evaluate(() => {
    const id = Store.get().fretes.find(f=>f.localidade==='Centro').id;
    _catalogo_excluirFrete(id);
  });
  await page.waitForTimeout(100);
  check('Remover o frete tira ele da lista', await page.evaluate(() => Store.get().fretes.length===0));

  /* ===================================================================
     (2) Vitrine pública — aviso flutuante + carrinho + WhatsApp
     =================================================================== */
  await page.goto('file://' + path.resolve(__dirname, '..', 'catalogo.html') + '?empresa=vkshoes');
  await page.waitForTimeout(250);

  await page.evaluate(async () => {
    window.__FRETES_MOCK__ = [
      { frete_id:'frete-centro', localidade:'Centro', valor:12 },
      { frete_id:'frete-bairro', localidade:'Bairro Novo', valor:25 }
    ];
    window.__PERMITE_RETIRADA_MOCK__ = true;
    window._catConfigurado = () => true;
    window._catSb = () => ({
      from(table){
        return {
          select(){ return this; },
          eq(_campo, _valor){
            if(table==='vw_catalogo_fretes_publico'){
              return Promise.resolve({ data: window.__FRETES_MOCK__, error: null });
            }
            return Promise.resolve({ data: [{
              slug: 'vkshoes', empresa_nome: 'VK Shoes', slogan: null,
              whatsapp: '5585999999999', produto_id: 'prod-tenis', produto_nome: 'Tênis Casual',
              categoria: 'Calçados', descricao: '', preco: 150, tem_variacao: false, disponivel: true,
              tamanhos: null, fotos: [], destaque: false,
              logo_url: null, logo_pos_x: 50, logo_pos_y: 50, logo_escala: 1,
              cor_primaria: null, cor_secundaria: null,
              permite_retirada: window.__PERMITE_RETIRADA_MOCK__
            }], error: null });
          }
        };
      }
    });
    await iniciarCatalogo();
  });
  await page.waitForTimeout(200);

  check('Catálogo com frete cadastrado: aviso flutuante aparece automaticamente', await page.evaluate(() => document.getElementById('catFreteWidget').style.display==='block'));
  check('O select tem "Retirar na loja" + as 2 localidades cadastradas', await page.evaluate(() => {
    const textos = [...document.getElementById('catFreteSelect').options].map(o=>o.textContent);
    return textos.some(t=>t.includes('Retirar na loja')) && textos.some(t=>t.includes('Centro')) && textos.some(t=>t.includes('Bairro Novo'));
  }));

  // Fecha o aviso sem escolher nada (pedido: "dá pra fechar/ignorar").
  await page.evaluate(() => _catFecharFreteWidget());
  await page.waitForTimeout(80);
  check('Fechar o aviso (✕) esconde ele, sem travar nada', await page.evaluate(() => document.getElementById('catFreteWidget').style.display==='none'));

  // Adiciona um produto e abre o carrinho — sem escolha ainda, deve
  // aparecer o link "Escolher localidade", com o total só do produto.
  await page.evaluate(() => adicionarAoCarrinho('prod-tenis'));
  await page.evaluate(() => Carrinho.abrir());
  await page.waitForTimeout(100);
  check('Sem localidade escolhida, o carrinho mostra o link "Escolher localidade"', (await page.locator('#catCarrinhoFrete').innerText()).includes('Escolher localidade'));
  check('E o total do carrinho é só o do produto (sem frete somado)', await page.evaluate(() => document.getElementById('catCarrinhoTotal').textContent.includes('150,00')));

  // Clica no link do carrinho — reabre o aviso flutuante.
  await page.evaluate(() => document.querySelector('#catCarrinhoFrete a').click());
  await page.waitForTimeout(80);
  check('Clicar em "Escolher localidade" reabre o aviso flutuante', await page.evaluate(() => document.getElementById('catFreteWidget').style.display==='block'));

  // Escolhe "Centro" (R$ 12) e confirma.
  await page.selectOption('#catFreteSelect', 'frete:frete-centro');
  await page.evaluate(() => _catConfirmarFrete());
  await page.waitForTimeout(100);
  check('Escolher "Centro" grava a escolha e some com o aviso', await page.evaluate(() => document.getElementById('catFreteWidget').style.display==='none'));
  check('O carrinho passa a mostrar "Entrega: Centro" com o valor do frete (R$ 12,00)', (await page.locator('#catCarrinhoFrete').innerText()).includes('Centro') && (await page.locator('#catCarrinhoFrete').innerText()).includes('12,00'));
  check('O total do carrinho agora soma produto + frete (150+12=162,00)', await page.evaluate(() => document.getElementById('catCarrinhoTotal').textContent.includes('162,00')));

  const mensagemComEntrega = await page.evaluate(() => Carrinho.montarMensagem());
  check('A mensagem do WhatsApp diz onde entregar ("Entrega: Centro")', mensagemComEntrega.includes('Entrega: Centro'));
  check('A mensagem do WhatsApp já soma o frete no total (162,00)', mensagemComEntrega.includes('162,00'));

  // Troca pra "Retirar na loja" — sem custo de frete.
  await page.evaluate(() => document.querySelector('#catCarrinhoFrete a').click());
  await page.waitForTimeout(80);
  await page.selectOption('#catFreteSelect', 'retirada');
  await page.evaluate(() => _catConfirmarFrete());
  await page.waitForTimeout(100);
  check('Escolher "Retirar na loja" mostra "Sem custo" no carrinho', (await page.locator('#catCarrinhoFrete').innerText()).includes('Retirar na loja') && (await page.locator('#catCarrinhoFrete').innerText()).includes('Sem custo'));
  check('O total volta a ser só o do produto (150,00, sem frete)', await page.evaluate(() => document.getElementById('catCarrinhoTotal').textContent.includes('150,00')));

  const mensagemRetirada = await page.evaluate(() => Carrinho.montarMensagem());
  check('A mensagem do WhatsApp diz "Retirada: na loja"', mensagemRetirada.includes('Retirada: na loja'));

  // Catálogo SEM nenhum frete cadastrado e retirada desligada — não deve
  // aparecer aviso nenhum, nem linha nenhuma no carrinho (nunca inventa
  // uma escolha vazia).
  await page.evaluate(async () => {
    window.__FRETES_MOCK__ = [];
    window.__PERMITE_RETIRADA_MOCK__ = false;
    await iniciarCatalogo();
  });
  await page.waitForTimeout(150);
  check('Catálogo sem frete/retirada cadastrado: o aviso flutuante nunca aparece', await page.evaluate(() => document.getElementById('catFreteWidget').style.display!=='block'));
  await page.evaluate(() => { adicionarAoCarrinho('prod-tenis'); Carrinho.abrir(); });
  await page.waitForTimeout(100);
  check('E o carrinho não mostra nenhuma linha de frete/entrega', await page.evaluate(() => document.getElementById('catCarrinhoFrete').innerHTML.trim()===''));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Frete por localidade + retirada em loja) ===');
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
