/* =====================================================================
   Pedido da Mayara, sobre a tela "Cadastros → Catálogo" (lista de
   produtos): "acho que as 3 opções de: Visivel no catalago, pronta
   entrega e sob encomenda, deve ficar 3 opções de marcar e desmarcar
   aqui fora, para ficar mais pratico, de sair selecionando por produto e
   não precisar entrar dentro do produto, quero que cada opção fique de
   uma cor, e fique a legenda la em cima visivel mesmo se eu rolar a
   pagina."

   Antes, a lista só mostrava um selo único ("Visível"/"Fora do
   catálogo") e era preciso abrir cada produto pra mexer em
   "Aceita encomenda". Agora cada linha da lista tem 3 pílulas
   clicáveis — Visível (verde), Pronta entrega (azul) e Sob encomenda
   (lilás/acento) — que marcam/desmarcam na hora, sem navegar pra
   dentro do produto. Acima da lista, uma legenda das 3 cores fica
   "grudada" (sticky) no topo da área rolável, sempre visível.

   Cobre:
   (1) A legenda aparece com as 3 cores antes da lista.
   (2) As 3 pílulas de um produto simples (sem tamanho/cor) reflitam o
       estado real (visivelCatalogo/estoqueQtd/aceitaEncomenda) e cada
       clique marca/desmarca de verdade no Store, SEM abrir o produto
       (clicar não navega).
   (3) "Pronta entrega" liga/desliga o estoque (é só um controle rápido
       de sim/não pra produto sem tamanho/cor — pedido original da nova
       cliente de doces/salgados, "sem numeração").
   (4) Um produto COM tamanho/cor (grade) mostra a pílula "Pronta
       entrega" desabilitada (a disponibilidade dele é por linha da
       grade, não um valor único) — e não quebra ao tentar clicar.
   (5) A legenda continua visível mesmo rolando a lista (sticky).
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

    const mk = (i, over) => Object.assign({ id:'f'+i, nome:'Produto '+i, categoria:'Doces', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', precoCompra:10, precoAtual:20, estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, temVariacao:false, temCor:false, visivelCatalogo:true, destaqueCatalogo:false, descricaoCatalogo:'', variacoes:[], cores:[], fotos:[], aceitaEncomenda:false, prazoEncomenda:null, criadoPor:null, criadoEm:new Date().toISOString() }, over);

    const fichas = [
      mk(1, { nome:'Bolo de Chocolate', estoqueQtd:5 }),
      mk(2, { nome:'Sapato Social', temVariacao:true, variacoes:[{id:'v1',tamanho:'38',ordem:1,estoqueQtd:2}] })
    ];
    // Mais produtos só pra dar altura suficiente e forçar rolagem de verdade.
    for(let i=3;i<=14;i++) fichas.push(mk(i, { nome:'Produto extra '+i, estoqueQtd: i%2 }));

    Store._state = {
      meta:{ empresa:'Doce & Cia', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'docecia', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1,
        catalogoPermiteRetirada:false, abasOcultas:[] },
      insumos:[], fichas, custosFixos:[], taxas:[], notificacoes:[],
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
    App.navigate('catalogo');
  });
  await page.waitForTimeout(150);

  /* ---------------- (1) Legenda ---------------- */
  check('A legenda aparece acima da lista, com os 3 rótulos', (await page.locator('.catalogo-lista-legenda').innerText()).match(/Visível no catálogo/) && true);
  const legendaTexto = await page.locator('.catalogo-lista-legenda').innerText();
  check('...com "Visível no catálogo"', /Visível no catálogo/.test(legendaTexto));
  check('...com "Pronta entrega"', /Pronta entrega/.test(legendaTexto));
  check('...com "Sob encomenda"', /Sob encomenda/.test(legendaTexto));
  check('As 3 bolinhas da legenda usam 3 cores diferentes', await page.evaluate(() => {
    const dots = Array.from(document.querySelectorAll('.catalogo-legenda-dot')).map(d => getComputedStyle(d).backgroundColor);
    return dots.length === 3 && new Set(dots).size === 3;
  }));

  /* ---------------- (2) + (3) Pílulas de um produto simples ---------------- */
  const linhaBolo = page.locator('.catalogo-lista-linha', { hasText: 'Bolo de Chocolate' });
  check('Bolo (visível, com estoque, sem encomenda) começa com "Visível" e "Pronta entrega" ligadas, "Sob encomenda" desligada', await page.evaluate(() => {
    const linha = Array.from(document.querySelectorAll('.catalogo-lista-linha')).find(l => l.textContent.includes('Bolo de Chocolate'));
    const visivel = linha.querySelector('.catalogo-chip-visivel');
    const pronta = linha.querySelector('.catalogo-chip-prontaentrega');
    const encomenda = linha.querySelector('.catalogo-chip-encomenda');
    return visivel.classList.contains('ligado') && pronta.classList.contains('ligado') && !encomenda.classList.contains('ligado');
  }));

  await linhaBolo.locator('.catalogo-chip-visivel').click();
  await page.waitForTimeout(100);
  check('Clicar em "Visível" desmarca no Store (sem precisar abrir o produto)', await page.evaluate(() => Store.getFicha('f1').visivelCatalogo === false));
  check('...e a tela continua na LISTA (não navegou pra dentro do produto)', await page.evaluate(() => !!document.querySelector('.catalogo-lista')));

  await linhaBolo.locator('.catalogo-chip-visivel').click();
  await page.waitForTimeout(100);
  check('Clicar de novo religa "Visível"', await page.evaluate(() => Store.getFicha('f1').visivelCatalogo === true));

  await linhaBolo.locator('.catalogo-chip-prontaentrega').click();
  await page.waitForTimeout(100);
  check('Clicar em "Pronta entrega" (ligada) zera o estoque do produto', await page.evaluate(() => Store.getFicha('f1').estoqueQtd === 0));
  check('...e a pílula deixa de aparecer como "ligada"', !(await linhaBolo.locator('.catalogo-chip-prontaentrega').evaluate(el=>el.classList.contains('ligado'))));

  await linhaBolo.locator('.catalogo-chip-prontaentrega').click();
  await page.waitForTimeout(100);
  check('Clicar de novo marca o produto como disponível (estoqueQtd=1)', await page.evaluate(() => Store.getFicha('f1').estoqueQtd === 1));

  await linhaBolo.locator('.catalogo-chip-encomenda').click();
  await page.waitForTimeout(100);
  check('Clicar em "Sob encomenda" liga aceitaEncomenda no Store', await page.evaluate(() => Store.getFicha('f1').aceitaEncomenda === true));
  await linhaBolo.locator('.catalogo-chip-encomenda').click();
  await page.waitForTimeout(100);
  check('Clicar de novo desliga aceitaEncomenda', await page.evaluate(() => Store.getFicha('f1').aceitaEncomenda === false));

  check('Nenhum clique nas pílulas disparou navegação pra dentro de nenhum produto', await page.evaluate(() => !!document.querySelector('.catalogo-lista')));

  /* ---------------- (4) Produto com tamanho/cor — "Pronta entrega" desabilitada ---------------- */
  const linhaSapato = page.locator('.catalogo-lista-linha', { hasText: 'Sapato Social' });
  check('Produto com tamanho (grade) mostra "Pronta entrega" desabilitada', await linhaSapato.locator('.catalogo-chip-prontaentrega').evaluate(el => el.classList.contains('desabilitado')));
  // Clica via JS (dispatchEvent), não via mouse de verdade: o CSS já trava
  // esta pílula com pointer-events:none — um clique de mouse de verdade
  // "vazaria" pro elemento por baixo (a linha inteira, que navegaria pra
  // dentro do produto), o que não é o que queremos testar aqui.
  await page.evaluate(() => {
    const linha = Array.from(document.querySelectorAll('.catalogo-lista-linha')).find(l => l.textContent.includes('Sapato Social'));
    linha.querySelector('.catalogo-chip-prontaentrega').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(100);
  check('Clicar (via JS) na pílula desabilitada não mexe no estoque por tamanho do produto', await page.evaluate(() => Store.getFicha('f2').variacoes[0].estoqueQtd === 2));
  check('...e continuamos na lista (a pílula desabilitada não navegou pra dentro do produto)', await page.evaluate(() => !!document.querySelector('.catalogo-lista')));
  check('...e "Visível"/"Sob encomenda" continuam clicáveis normalmente nesse mesmo produto', !(await linhaSapato.locator('.catalogo-chip-visivel').evaluate(el=>el.classList.contains('desabilitado'))));

  /* ---------------- (5) Legenda continua visível rolando a lista ---------------- */
  const legendaTopoAntes = await page.locator('.catalogo-lista-legenda').boundingBox();
  await page.evaluate(() => { document.querySelector('.catalogo-lista-scroll').scrollTop = 400; });
  await page.waitForTimeout(150);
  const legendaTopoDepois = await page.locator('.catalogo-lista-legenda').boundingBox();
  check('A legenda continua visível (mesma posição na tela) depois de rolar a lista', await page.locator('.catalogo-lista-legenda').isVisible() && Math.abs(legendaTopoAntes.y - legendaTopoDepois.y) < 2);
  check('...a lista realmente rolou por baixo dela (não ficou tudo parado)', await page.evaluate(() => document.querySelector('.catalogo-lista-scroll').scrollTop > 0));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo — pílulas de visível/pronta entrega/encomenda direto na lista) ===');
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
