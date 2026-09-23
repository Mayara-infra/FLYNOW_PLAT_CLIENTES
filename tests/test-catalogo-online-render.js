/* =====================================================================
   Smoke test das telas do Catálogo Online num navegador
   real. A lógica de Store já é coberta a fundo em tests/test-store-mock.js;
   aqui o foco é a tela.

   Fase 4, parte 37: a usuária pediu pra tela de editar o catálogo de um
   produto (fotos, tamanhos, visibilidade, descrição) deixar de morar
   dentro de "Fichas Técnicas" e passar a ser uma opção própria dentro de
   Cadastros ("Catálogo"), que já lista os produtos cadastrados. Este
   teste foi reescrito para cobrir a tela nova (rota #/catalogo e
   #/catalogo/<id>) e confirmar que a tela de Fichas Técnicas passou a só
   mostrar um link pra lá, sem duplicar o bloco antigo.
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

    const tenis = { id:'ficha-tenis', nome:'Tênis Casual', categoria:'Calçados', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:150, precoCompra:80, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', tipoProduto:'revenda', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, temVariacao:false, visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, variacoes:[], fotos:[], criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, atualizadoEm:null, catalogoAtivo:false, catalogoSlug:null, whatsappCatalogo:'', catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null },
      insumos:[], fichas:[tenis], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  // ---------- Fichas Técnicas: não mostra mais o bloco de catálogo, só o link ----------
  await page.evaluate(() => { App.navigate('fichas', 'ficha-tenis'); });
  await page.waitForTimeout(150);

  let detalheTexto = await page.locator('#viewRoot').innerText();
  check('Produto sem variação NÃO mostra a seção "Estoque por tamanho" em Fichas Técnicas', !detalheTexto.includes('Estoque por tamanho'));
  check('Fichas Técnicas NÃO mostra mais a seção "Fotos do produto" (isso mudou pra Catálogo)', !detalheTexto.includes('Fotos do produto'));
  check('Fichas Técnicas mostra o aviso "abrir no Catálogo" em vez do bloco antigo', /abrir no cat[aá]logo/i.test(detalheTexto));
  const linkAbrirCatalogo = await page.evaluate(() => !!document.querySelector('#viewRoot a[onclick*="App.navigate(\'catalogo\'"]'));
  check('O link do aviso navega para a nova rota #/catalogo/<id>', linkAbrirCatalogo);

  // ---------- Cadastros → Catálogo: lista os produtos cadastrados ----------
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  let listaTexto = await page.locator('#viewRoot').innerText();
  check('A tela de lista do Catálogo mostra o produto cadastrado', listaTexto.includes('Tênis Casual'));
  check('A tela de lista mostra o contador de produtos visíveis', listaTexto.includes('0 de 1 produto'));
  const linhaClicavel = await page.evaluate(() => !!document.querySelector('.catalogo-lista-linha[onclick*="ficha-tenis"]'));
  check('Existe uma linha clicável para o produto, levando ao catálogo dele', linhaClicavel);

  await page.evaluate(() => { document.querySelector('.catalogo-lista-linha').click(); });
  await page.waitForTimeout(150);
  check('Clicar na linha navega para #/catalogo/ficha-tenis', await page.evaluate(() => location.hash === '#/catalogo/ficha-tenis'));

  // ---------- Cadastros → Catálogo → produto: mesmo conteúdo de antes, na tela nova ----------
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('A tela do produto no Catálogo mostra o nome do produto', detalheTexto.includes('Tênis Casual'));
  check('Seção "Fotos do produto" aparece na tela do Catálogo (mesmo sem nenhuma foto ainda)', detalheTexto.includes('Fotos do produto') && detalheTexto.includes('Nenhuma foto adicionada ainda'));
  const linkVoltarCatalogo = await page.evaluate(() => !!document.querySelector('.link-back[onclick*="App.navigate(\'catalogo\')"]'));
  check('Existe o link "Voltar para o Catálogo"', linkVoltarCatalogo);

  // ---------- Ligar "Tem variação de tamanho" pelo formulário de edição (ainda em Fichas Técnicas) ----------
  await page.evaluate(() => { App.navigate('fichas', 'ficha-tenis'); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { abrirEditarFicha('ficha-tenis'); });
  await page.waitForTimeout(100);
  const temCampoVariacao = await page.evaluate(() => !!document.getElementById('ef_temVariacao'));
  check('Formulário "Editar produto" tem o toggle "Tem variação de tamanho"', temCampoVariacao);
  await page.evaluate(() => { document.getElementById('ef_temVariacao').checked = true; });
  await page.evaluate(() => { salvarEdicaoFicha('ficha-tenis'); });
  await page.waitForTimeout(150);

  // Fase 4/parte 42 — pedido da usuária ("cadastrei um novo produto e não
  // tá aparecendo os tamanhos"): investigação mostrou que, entre ligar "Tem
  // variação de tamanho" e criar a grade em Catálogo, a tela de Fichas
  // Técnicas mostrava "Estoque não controlado... ative em Editar dados do
  // produto" — uma mensagem enganosa, já que a usuária tinha acabado de
  // ativar. Corrigido pra apontar direto pro passo que falta (Catálogo).
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('Com "Tem variação" ligado mas grade ainda não criada, a ficha NÃO mostra mais a mensagem antiga e confusa de "ative em Editar dados do produto"', !detalheTexto.includes('Você pode ativar em "Editar dados do produto"'));
  check('Em vez disso, avisa que falta criar a grade de tamanhos e linka direto pro Catálogo', detalheTexto.includes('a grade de tamanhos deste produto ainda não foi criada') && await page.evaluate(() => !!document.querySelector('[onclick*="App.navigate(\'catalogo\',\'ficha-tenis\')"]')));

  // O mesmo produto, visto da listagem de Cadastros → Catálogo, ganha um
  // selo de alerta pra ficar fácil de achar quem ainda precisa desse passo.
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  listaTexto = await page.locator('#viewRoot').innerText();
  // Nota: o badge tem text-transform:uppercase via CSS, então innerText()
  // (que reflete o texto RENDERIZADO, não o do HTML original) devolve
  // "CRIAR TAMANHOS" — daí o /i (mesmo padrão de outros badges neste arquivo).
  check('Na listagem do Catálogo, o produto pendente mostra "tamanhos pendentes" e o selo "criar tamanhos"', /tamanhos pendentes/.test(listaTexto) && /criar tamanhos/i.test(listaTexto));

  // Depois de ligar a variação, volta pra tela do Catálogo — a grade ainda
  // NÃO existe (Fase 4/parte 39: ligar "Tem variação?" só liga a flag, sem
  // criar nenhuma linha sozinho) — em vez da grade, aparece o seletor de
  // modelo de tamanhos (Calçados/Roupas/Personalizado).
  await page.evaluate(() => { App.navigate('catalogo', 'ficha-tenis'); });
  await page.waitForTimeout(150);
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('Antes de escolher um modelo, a tela mostra "Tamanhos deste produto" (seletor), não a grade ainda', detalheTexto.includes('Tamanhos deste produto') && !detalheTexto.includes('Estoque por tamanho'));
  const temSeletorPreset = await page.evaluate(() => !!document.getElementById('fi_presetTamanho_ficha-tenis'));
  check('Existe o seletor de modelo de tamanhos (Calçados/Roupas/Personalizado)', temSeletorPreset);

  // Escolhe o preset "Calçados" (33 a 44) — é o primeiro <option> da lista —
  // e clica em "Criar grade de tamanhos".
  await page.evaluate(() => { document.getElementById('fi_presetTamanho_ficha-tenis').value = 'calcados'; });
  await page.evaluate(() => { criarGradeTamanhoCatalogo('ficha-tenis'); });
  await page.waitForTimeout(150);
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('Depois de criar a grade, a tela do Catálogo mostra "Estoque por tamanho"', detalheTexto.includes('Estoque por tamanho'));
  const qtdInputsTamanho = await page.evaluate(() => document.querySelectorAll('#viewRoot input[onchange*="salvarEstoqueVariacaoCatalogo"]').length);
  check('A grade do preset "Calçados" tem exatamente 12 campos (33 a 44)', qtdInputsTamanho === 12);
  check('Store já tem as 12 variações criadas, como TEXTO ("33".."44", nunca mais número)', await page.evaluate(() => {
    const vs = Store.getFicha('ficha-tenis').variacoes.map(v=>v.tamanho).sort((a,b)=>Number(a)-Number(b));
    return JSON.stringify(vs) === JSON.stringify(['33','34','35','36','37','38','39','40','41','42','43','44']) && Store.getFicha('ficha-tenis').variacoes.every(v=>typeof v.tamanho==='string');
  }));

  // Fase 4/parte 42 — depois de criada a grade, tanto o aviso na ficha
  // quanto o selo na listagem do Catálogo somem (o produto já tem tamanhos).
  await page.evaluate(() => { App.navigate('fichas', 'ficha-tenis'); });
  await page.waitForTimeout(150);
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('Depois de criar a grade, o aviso de "grade ainda não foi criada" some da ficha', !detalheTexto.includes('a grade de tamanhos deste produto ainda não foi criada'));
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  const listaTextoDepois = await page.locator('#viewRoot').innerText();
  check('Depois de criar a grade, o selo "criar tamanhos" some da listagem do Catálogo', !/criar tamanhos/i.test(listaTextoDepois));
  await page.evaluate(() => { App.navigate('catalogo', 'ficha-tenis'); });
  await page.waitForTimeout(150);

  // ---------- Editar um tamanho pela tela ----------
  await page.evaluate(() => { salvarEstoqueVariacaoCatalogo('ficha-tenis', '38', '7'); });
  await page.waitForTimeout(150);
  check('Store reflete o estoque do tamanho 38 (7) depois de editar pela tela', await page.evaluate(() => Store.getFicha('ficha-tenis').variacoes.find(v=>v.tamanho==='38').estoqueQtd === 7));
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('A tela mostra o estoque atual recalculado (7, soma dos tamanhos)', detalheTexto.includes('7'));

  // ---------- Adicionar e remover uma linha avulsa (Fase 4/parte 39) ----------
  await page.evaluate(() => {
    document.getElementById('fi_novoTamanho_ficha-tenis').value = '45';
    adicionarVariacaoTamanhoCatalogo('ficha-tenis');
  });
  await page.waitForTimeout(150);
  check('Adicionar um tamanho novo (45) cria a linha na grade', await page.evaluate(() => Store.getFicha('ficha-tenis').variacoes.some(v=>v.tamanho==='45')));
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('A tela passa a mostrar 13 campos de tamanho depois de adicionar', await page.evaluate(() => document.querySelectorAll('#viewRoot input[onchange*="salvarEstoqueVariacaoCatalogo"]').length) === 13);
  const idVariacao45 = await page.evaluate(() => Store.getFicha('ficha-tenis').variacoes.find(v=>v.tamanho==='45').id);
  await page.evaluate((id) => { removerVariacaoTamanhoCatalogo('ficha-tenis', id); }, idVariacao45);
  await page.waitForTimeout(150);
  check('Remover a linha do tamanho 45 tira ela da grade', await page.evaluate(() => !Store.getFicha('ficha-tenis').variacoes.some(v=>v.tamanho==='45')));
  check('Volta a ter 12 campos depois de remover', await page.evaluate(() => document.querySelectorAll('#viewRoot input[onchange*="salvarEstoqueVariacaoCatalogo"]').length) === 12);

  // ---------- Catálogo online: checkbox + descrição ----------
  const checkboxCatalogoAntes = await page.evaluate(() => Store.getFicha('ficha-tenis').visivelCatalogo);
  check('Produto nasce fora do catálogo (visivelCatalogo=false)', checkboxCatalogoAntes === false);
  await page.evaluate(() => {
    const checkbox = document.querySelector('#viewRoot input[id^="fi_visivelCatalogo_"]');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  check('Marcar o checkbox liga visivelCatalogo no Store', await page.evaluate(() => Store.getFicha('ficha-tenis').visivelCatalogo === true));

  // ---------- Fase 4, parte 46: toggle "Mostrar em destaque" ----------
  const checkboxDestaqueAntes = await page.evaluate(() => Store.getFicha('ficha-tenis').destaqueCatalogo);
  check('Produto nasce fora dos destaques (destaqueCatalogo=false)', checkboxDestaqueAntes === false);
  check('O toggle de destaque existe ao lado do de "Visível no catálogo"', await page.evaluate(() => !!document.querySelector('#viewRoot input[id^="fi_destaqueCatalogo_"]')));
  await page.evaluate(() => {
    const checkbox = document.querySelector('#viewRoot input[id^="fi_destaqueCatalogo_"]');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  check('Marcar o checkbox liga destaqueCatalogo no Store', await page.evaluate(() => Store.getFicha('ficha-tenis').destaqueCatalogo === true));
  check('Marcar destaque não desliga visivelCatalogo (são independentes)', await page.evaluate(() => Store.getFicha('ficha-tenis').visivelCatalogo === true));
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  check('Na listagem do Catálogo, o produto marcado mostra o selo "⭐ Destaque"', /destaque/i.test(await page.locator('#viewRoot').innerText()));
  await page.evaluate(() => { App.navigate('catalogo', 'ficha-tenis'); });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const checkbox = document.querySelector('#viewRoot input[id^="fi_destaqueCatalogo_"]');
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  check('Desmarcar o checkbox desliga destaqueCatalogo no Store', await page.evaluate(() => Store.getFicha('ficha-tenis').destaqueCatalogo === false));
  await page.evaluate(() => { App.navigate('catalogo'); });
  await page.waitForTimeout(150);
  check('Desmarcado, o selo "⭐ Destaque" some da listagem', !/⭐ destaque/i.test(await page.locator('#viewRoot').innerText()));
  await page.evaluate(() => { App.navigate('catalogo', 'ficha-tenis'); });
  await page.waitForTimeout(150);

  const idTextareaDesc = await page.evaluate(() => {
    const ta = document.querySelector('#viewRoot textarea[id^="fi_descCatalogo_"]');
    return ta ? ta.id : null;
  });
  check('Existe o campo de descrição para o catálogo', !!idTextareaDesc);
  if(idTextareaDesc){
    await page.fill('#'+idTextareaDesc, 'Tênis casual super confortável.');
    await page.evaluate((id) => { document.getElementById(id).dispatchEvent(new Event('change')); }, idTextareaDesc);
    await page.waitForTimeout(150);
    check('Descrição do catálogo é salva no Store', await page.evaluate(() => Store.getFicha('ficha-tenis').descricaoCatalogo.includes('confortável')));
  }

  // ---------- Fotos: adiciona direto no Store (upload real depende de Storage) e confirma que a tela reflete ----------
  await page.evaluate(() => {
    Store.addFotoProduto('ficha-tenis', 'https://exemplo.supabase.co/storage/v1/produtos-fotos/tenis-1.jpg', 'company-teste/ficha-tenis/1.jpg');
    Store.addFotoProduto('ficha-tenis', 'https://exemplo.supabase.co/storage/v1/produtos-fotos/tenis-2.jpg', 'company-teste/ficha-tenis/2.jpg');
    App.rerender();
  });
  await page.waitForTimeout(150);
  let qtdImgs = await page.evaluate(() => document.querySelectorAll('#viewRoot img[alt="Foto do produto"]').length);
  check('As 2 fotos adicionadas aparecem na tela', qtdImgs === 2);
  // O badge usa CSS text-transform:uppercase, então o innerText renderizado
  // sai "CAPA" mesmo o texto-fonte sendo "Capa" — comparação sem distinção
  // de maiúsculas/minúsculas.
  const temBadgeCapa = await page.evaluate(() => /capa/i.test(document.querySelector('#viewRoot').innerText||''));
  check('A foto capa mostra o badge "Capa"', temBadgeCapa);

  // Trocar a capa pela estrela da 2ª foto.
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#viewRoot button[title="Definir como capa"]')][0];
    if(btn) btn.click();
  });
  await page.waitForTimeout(150);
  check('Clicar na estrela troca a capa (só uma capa por produto)', await page.evaluate(() => Store.getFicha('ficha-tenis').fotos.filter(f=>f.capa).length === 1));

  // Remover uma foto.
  const qtdFotosAntes = await page.evaluate(() => Store.getFicha('ficha-tenis').fotos.length);
  await page.evaluate(() => {
    const btn = document.querySelector('#viewRoot button[title="Remover foto"]');
    if(btn) btn.click();
  });
  await page.waitForTimeout(150);
  check('Remover uma foto pela tela tira ela do Store', await page.evaluate((antes) => Store.getFicha('ficha-tenis').fotos.length === antes-1, qtdFotosAntes));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Catálogo Online — render/UI) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
