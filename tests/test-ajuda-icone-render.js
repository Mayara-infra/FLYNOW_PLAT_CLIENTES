/* =====================================================================
   Parte 45.1 — pedido da usuária: "quero tirar esses textos de todo o
   sistema, deixa ele em forma de icone de interrogação para passar o
   mouse e aparecer a ajuda" (ela mostrou um print da tela de Produtos
   com vários parágrafos de ajuda sempre visíveis embaixo dos campos).

   Este teste cobre:
   1. Na tela de Produtos (a do print), o texto de ajuda de "Unidade de
      venda" não aparece mais sempre visível — só um ícone "?" pequeno.
   2. Passar o mouse no ícone mostra o texto completo (a mesma frase de
      antes, sem nenhuma perda de conteúdo).
   3. Tirar o mouse esconde de novo.
   4. Focar por teclado (Tab, sem mouse) também mostra — acessibilidade.
   5. Nenhum ".field .help" (padrão antigo) sobra em lugar nenhum da tela.
   6. Caso especial "ai_help" (texto atualizado dinamicamente conforme o
      insumo escolhido, em "Adicionar insumo"): o texto novo aparece
      certinho dentro do balão, sem quebrar a estrutura do ícone.
   7. Caso especial "pxr_notaAutomatico" (Planejado x Realizado): quando
      não há nenhum valor automático pra mostrar, o ícone some inteiro
      (não fica um "?" vazio, sem nada pra explicar).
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

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window._sb = () => ({
      from(){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });
    const acucar = { id:'insumo-acucar', nome:'Açúcar refinado', categoria:'Alimentos', tipoOrigem:'comprado', unidadeCompra:'kg', qtdComprada:1, valorPago:4, fornecedor:'', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, itensPreparo:[], criadoEm:new Date().toISOString(), historico:[] };
    const fichaBolo = { id:'ficha-bolo', nome:'Bolo de aniversário', categoria:'Doces', unidadeVenda:'1 unidade', tipoProduto:'fabricado', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:null, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, criadoEm:new Date().toISOString() };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[acucar], fichas:[fichaBolo], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], comprasCartao:[],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ---------- 1-4: modal "Cadastre seu produto" (a tela do print da usuária) ---------- */
  await page.evaluate(() => { App.navigate('fichas'); });
  await page.waitForTimeout(120);
  await page.evaluate(() => { abrirFormNovaFicha(); });
  await page.waitForTimeout(150);

  const modalTexto = await page.locator('#modalGeralBox').innerText();
  check('O texto de ajuda de "Unidade de venda" NÃO aparece sempre visível no texto do modal', !modalTexto.includes('não confundir com a unidade de compra'));

  const icones = page.locator('#modalGeralBox .campo-ajuda-icone');
  check('O modal mostra pelo menos um ícone "?" de ajuda', await icones.count() > 0);

  const primeiroCampoAjuda = page.locator('#modalGeralBox .campo-ajuda').first();
  const balaoTexto = primeiroCampoAjuda.locator('.campo-ajuda-texto');
  check('Antes de passar o mouse, o balão de ajuda está escondido', await balaoTexto.evaluate(el => getComputedStyle(el).display) === 'none');

  await primeiroCampoAjuda.hover();
  await page.waitForTimeout(80);
  check('Ao passar o mouse no ícone, o balão de ajuda aparece', await balaoTexto.evaluate(el => getComputedStyle(el).display) !== 'none');
  const textoBalao = await balaoTexto.innerText();
  check('O balão mostra o texto de ajuda original, sem perda de conteúdo', textoBalao.includes('não confundir com a unidade de compra'));

  await page.mouse.move(5, 5);
  await page.waitForTimeout(80);
  check('Ao tirar o mouse, o balão esconde de novo', await balaoTexto.evaluate(el => getComputedStyle(el).display) === 'none');

  await primeiroCampoAjuda.focus();
  await page.waitForTimeout(80);
  check('Focar por teclado (sem mouse) também mostra o balão — acessibilidade', await balaoTexto.evaluate(el => getComputedStyle(el).display) !== 'none');

  /* ---------- 5: nenhum vestígio do padrão antigo ---------- */
  const sobrouHelpAntigo = await page.evaluate(() => document.querySelectorAll('.field .help').length);
  check('Nenhum elemento do padrão antigo ".field .help" restou na tela', sobrouHelpAntigo === 0);

  /* ---------- 6: ai_help dinâmico (Adicionar insumo) ---------- */
  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(80);
  await page.evaluate(() => { App.navigate('fichas','ficha-bolo'); });
  await page.waitForTimeout(120);
  await page.evaluate(() => { abrirAdicionarInsumoFicha('ficha-bolo'); });
  await page.waitForTimeout(150);
  const aiHelpBalao = page.locator('#ai_help');
  const aiHelpWrap = page.locator('#ai_help_wrap');
  check('O balão dinâmico "ai_help" existe dentro do ícone de ajuda', await aiHelpWrap.locator('.campo-ajuda-icone').count() === 1);
  // abrirAdicionarInsumoFicha já chama atualizarUnidadesUso() na hora de
  // abrir (escolhe o primeiro insumo da lista automaticamente) — então o
  // texto inicial "Selecione um insumo..." nunca chega a ficar visível de
  // verdade; o que importa é que o texto dinâmico troca certinho, sem
  // quebrar a estrutura do ícone (checado abaixo).
  await page.waitForTimeout(80);
  const textoAiHelpDepois = await aiHelpBalao.innerText();
  check('Texto do ai_help foi atualizado dinamicamente (textContent) sem quebrar a estrutura do ícone', textoAiHelpDepois.includes('kg') || textoAiHelpDepois.includes('peso') || textoAiHelpDepois.includes('volume') || textoAiHelpDepois.includes('contagem'));
  await aiHelpWrap.hover();
  await page.waitForTimeout(80);
  check('O balão do ai_help também aparece ao passar o mouse, com o texto atualizado', await aiHelpBalao.evaluate(el => getComputedStyle(el).display) !== 'none');

  /* ---------- 7: pxr_notaAutomatico — ícone some quando não há nada a mostrar ---------- */
  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    window._filtroPlanejado = { mes: new Date().getMonth()+1, ano: new Date().getFullYear() };
  });
  // abrirFormPlanejado não está diretamente acessível pelo nome nesta
  // versão do teste — chamamos a própria função que monta/atualiza a nota,
  // simulando o modal já aberto com os elementos de id fixo.
  await page.evaluate(() => {
    Modal.openCustom(`
      <div class="field">
        <label>Categoria</label>
        <select id="pxr_categoria"><option value="cat-1">Categoria Teste</option></select>
      </div>
      <div class="field">
        <span class="campo-ajuda" id="pxr_notaAutomatico_wrap" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip" id="pxr_notaAutomatico"></span></span>
      </div>
    `);
    _pxrAtualizarNotaAutomatico();
  });
  await page.waitForTimeout(100);
  check('Sem nenhum valor automático de Custo Fixo/cartão, o ícone de ajuda fica escondido (sem "?" vazio)', await page.evaluate(() => document.getElementById('pxr_notaAutomatico_wrap').style.display === 'none'));

  await page.evaluate(() => {
    Store._state.custosFixos = [{ id:'cf-1', nome:'Aluguel', valorMensal:500, categoriaId:'cat-1', diaVencimento:5 }];
    _pxrAtualizarNotaAutomatico();
  });
  await page.waitForTimeout(100);
  check('Com um valor automático de Custo Fixo pra categoria, o ícone de ajuda reaparece', await page.evaluate(() => document.getElementById('pxr_notaAutomatico_wrap').style.display !== 'none'));
  const textoNotaAuto = await page.locator('#pxr_notaAutomatico').innerText();
  check('E o texto do balão mostra o valor automático', textoNotaAuto.includes('Custo Fixo'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Parte 45.1 — ícones de ajuda "?" no lugar de texto fixo) ===');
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
