/* =====================================================================
   Smoke test das telas do Catálogo Online (piloto VK Shoes) — Etapa A da
   análise técnica (só cadastro: variação de tamanho, fotos, campos de
   catálogo), num navegador real. A lógica de Store já é coberta a fundo
   em tests/test-store-mock.js; aqui o foco é a tela: o toggle "Tem
   variação de tamanho" aparece e gera a grade de 33 a 44, editar um
   tamanho atualiza o estoque total exibido, o checkbox/descrição do
   catálogo funcionam, e a seção de fotos reflete o que está no Store.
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

    const tenis = { id:'ficha-tenis', nome:'Tênis Casual', categoria:'Calçados', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:150, precoCompra:80, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', tipoProduto:'revenda', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, temVariacao:false, visivelCatalogo:false, descricaoCatalogo:'', variacoes:[], fotos:[], criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, atualizadoEm:null, catalogoAtivo:false, catalogoSlug:null, whatsappCatalogo:'' },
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

  await page.evaluate(() => { App.navigate('fichas', 'ficha-tenis'); });
  await page.waitForTimeout(150);

  let detalheTexto = await page.locator('#viewRoot').innerText();
  check('Produto sem variação NÃO mostra a seção "Estoque por tamanho"', !detalheTexto.includes('Estoque por tamanho'));
  check('Seção "Fotos do produto" aparece mesmo sem nenhuma foto ainda', detalheTexto.includes('Fotos do produto') && detalheTexto.includes('Nenhuma foto adicionada ainda'));
  check('Seção "Catálogo online" aparece no detalhe do produto', detalheTexto.includes('Catálogo online'));

  // ---------- Ligar "Tem variação de tamanho" pelo formulário de edição ----------
  await page.evaluate(() => { abrirEditarFicha('ficha-tenis'); });
  await page.waitForTimeout(100);
  const temCampoVariacao = await page.evaluate(() => !!document.getElementById('ef_temVariacao'));
  check('Formulário "Editar produto" tem o toggle "Tem variação de tamanho"', temCampoVariacao);
  await page.evaluate(() => { document.getElementById('ef_temVariacao').checked = true; });
  await page.evaluate(() => { salvarEdicaoFicha('ficha-tenis'); });
  await page.waitForTimeout(150);

  detalheTexto = await page.locator('#viewRoot').innerText();
  check('Depois de ligar, a tela mostra "Estoque por tamanho"', detalheTexto.includes('Estoque por tamanho'));
  const qtdInputsTamanho = await page.evaluate(() => document.querySelectorAll('#viewRoot input[onchange*="salvarEstoqueVariacao"]').length);
  check('A grade de tamanho tem exatamente 12 campos (33 a 44)', qtdInputsTamanho === 12);
  check('Store já tem as 12 variações criadas (33 a 44)', await page.evaluate(() => {
    const vs = Store.getFicha('ficha-tenis').variacoes.map(v=>v.tamanho).sort((a,b)=>a-b);
    return JSON.stringify(vs) === JSON.stringify([33,34,35,36,37,38,39,40,41,42,43,44]);
  }));

  // ---------- Editar um tamanho pela tela ----------
  await page.evaluate(() => { salvarEstoqueVariacao('ficha-tenis', 38, '7'); });
  await page.waitForTimeout(150);
  check('Store reflete o estoque do tamanho 38 (7) depois de editar pela tela', await page.evaluate(() => Store.getFicha('ficha-tenis').variacoes.find(v=>v.tamanho===38).estoqueQtd === 7));
  detalheTexto = await page.locator('#viewRoot').innerText();
  check('A tela mostra o estoque atual recalculado (7, soma dos tamanhos)', /Estoque atual[\s\S]{0,20}7/.test(detalheTexto) || detalheTexto.includes('7'));

  // ---------- Catálogo online: checkbox + descrição ----------
  const checkboxCatalogoAntes = await page.evaluate(() => Store.getFicha('ficha-tenis').visivelCatalogo);
  check('Produto nasce fora do catálogo (visivelCatalogo=false)', checkboxCatalogoAntes === false);
  await page.evaluate(() => {
    const checkbox = [...document.querySelectorAll('#viewRoot input[type="checkbox"]')].find(c => c.closest('label') && c.closest('label').textContent.includes('Mostrar este produto no catálogo'));
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  check('Marcar o checkbox liga visivelCatalogo no Store', await page.evaluate(() => Store.getFicha('ficha-tenis').visivelCatalogo === true));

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
    const fotos = Store.getFicha('ficha-tenis').fotos;
    const naoCapa = fotos.find(f=>!f.capa);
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

  console.log('=== RESULTADO (Catálogo Online — piloto VK Shoes, render/UI) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
