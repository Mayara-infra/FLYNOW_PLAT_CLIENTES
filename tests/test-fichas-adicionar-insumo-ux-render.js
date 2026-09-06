/* =====================================================================
   Smoke test do ajuste de UX em Produtos > "Adicionar insumo" (análise
   pedida pela usuária: "achando um pouco confuso ou com informações
   duplicadas no input, principalmente na parte de colocar os insumos no
   produto x produto fabricado"). Cobre:
   1. O modal "Adicionar insumo" agora mostra, no topo, os insumos já
      adicionados à ficha (mesmo padrão já usado em Insumos > preparo).
   2. Adicionar um insumo REABRE o modal (não fecha mais) — dá pra
      adicionar vários seguidos sem reabrir manualmente.
   3. Remover um insumo de dentro do modal também reabre (não fecha).
   4. O botão "Concluir" fecha o modal E atualiza a página por trás
      (App.rerender()) — evita a página ficar com dado desatualizado.
   5. Atalho "+ Cadastrar novo insumo" dentro do modal: cria o insumo e
      volta direto para a ficha, com o insumo novo já selecionado.
   6. Cancelar esse atalho (ou fechar no ×) limpa a flag interna, sem
      deixar um cadastro de insumo futuro e sem relação nenhuma "grudado"
      numa ficha antiga.
   7. Texto do botão de criar produto muda para "Criar produto" quando o
      tipo é Revenda (que não usa insumos).
   8. Labels renomeados para reduzir a confusão de nomes duplicados:
      "Taxas específicas deste produto" (Produtos) e "Preço de venda"
      (Precificação, sincronizado com o mesmo campo de Produtos).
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

    const acucar = { id:'insumo-acucar', nome:'Açúcar refinado', categoria:'Alimentos', tipoOrigem:'comprado', unidadeCompra:'kg', qtdComprada:1, valorPago:4, fornecedor:'Fornecedor A', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, itensPreparo:[], criadoEm:new Date().toISOString(), historico:[{data:new Date().toISOString(), qtdComprada:1, valorPago:4, unidadeCompra:'kg', fornecedor:'Fornecedor A', custoPorUnidadeCompra:4, variacaoPct:null, motivo:'Cadastro inicial'}] };
    const manteiga = { id:'insumo-manteiga', nome:'Manteiga', categoria:'Alimentos', tipoOrigem:'comprado', unidadeCompra:'kg', qtdComprada:1, valorPago:20, fornecedor:'Fornecedor B', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, itensPreparo:[], criadoEm:new Date().toISOString(), historico:[{data:new Date().toISOString(), qtdComprada:1, valorPago:20, unidadeCompra:'kg', fornecedor:'Fornecedor B', custoPorUnidadeCompra:20, variacaoPct:null, motivo:'Cadastro inicial'}] };
    const fichaBolo = { id:'ficha-bolo', nome:'Bolo de aniversário', categoria:'Doces', unidadeVenda:'1 unidade', tipoProduto:'fabricado', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:null, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, criadoEm:new Date().toISOString() };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[acucar, manteiga], fichas:[fichaBolo], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[],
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

  await page.evaluate(() => { App.navigate('fichas', 'ficha-bolo'); });
  await page.waitForTimeout(150);

  /* ---------- 1. Modal vazio mostra "nenhum insumo ainda" ---------- */
  await page.evaluate(() => { abrirAdicionarInsumoFicha('ficha-bolo'); });
  await page.waitForTimeout(150);
  let modalTexto = await page.locator('#modalGeralBox').innerText();
  check('Modal "Adicionar insumo" mostra "Nenhum insumo adicionado ainda" quando a ficha está vazia', modalTexto.includes('Nenhum insumo adicionado ainda'));
  check('Modal mostra o nome da ficha no título', modalTexto.includes('Bolo de aniversário'));

  /* ---------- 2. Adicionar um insumo REABRE o modal (não fecha) ---------- */
  await page.selectOption('#ai_insumo', 'insumo-acucar');
  await page.waitForTimeout(80);
  await page.fill('#ai_qtd', '500');
  await page.selectOption('#ai_unidade', 'g');
  await page.waitForTimeout(80);
  await page.evaluate(() => { confirmarAdicionarInsumo('ficha-bolo'); });
  await page.waitForTimeout(150);

  check('Depois de adicionar um insumo, o modal continua aberto', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  check('Store: 1 item foi adicionado à ficha', await page.evaluate(() => Store.getFicha('ficha-bolo').itens.length === 1));
  modalTexto = await page.locator('#modalGeralBox').innerText();
  check('A lista do topo do modal já mostra o Açúcar recém-adicionado', modalTexto.includes('Açúcar refinado'));

  /* ---------- adiciona um segundo insumo, pra testar múltiplas adições seguidas ---------- */
  await page.selectOption('#ai_insumo', 'insumo-manteiga');
  await page.waitForTimeout(80);
  await page.fill('#ai_qtd', '200');
  await page.selectOption('#ai_unidade', 'g');
  await page.waitForTimeout(80);
  await page.evaluate(() => { confirmarAdicionarInsumo('ficha-bolo'); });
  await page.waitForTimeout(150);
  check('Store: 2 itens depois de adicionar o segundo insumo seguido, sem fechar o modal', await page.evaluate(() => Store.getFicha('ficha-bolo').itens.length === 2));
  modalTexto = await page.locator('#modalGeralBox').innerText();
  check('A lista do topo mostra os dois insumos já adicionados', modalTexto.includes('Açúcar refinado') && modalTexto.includes('Manteiga'));

  /* ---------- 3. Remover de dentro do modal também reabre (não fecha) ---------- */
  const itemAcucarId = await page.evaluate(() => Store.getFicha('ficha-bolo').itens.find(it=>it.insumoId==='insumo-acucar').id);
  await page.evaluate((itemId) => { _aiRemoverItemModal('ficha-bolo', itemId); }, itemAcucarId);
  await page.waitForTimeout(150);
  check('_aiRemoverItemModal remove o item da ficha', await page.evaluate(() => Store.getFicha('ficha-bolo').itens.length === 1));
  check('Depois de remover de dentro do modal, o modal continua aberto', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  // A lista de ITENS JÁ ADICIONADOS fica num bloco próprio (#ai_listaAdicionados)
  // — o texto do MODAL inteiro ainda cita "Açúcar refinado" no <select> de
  // escolha de insumo (ele continua existindo na Base de Insumos, só não
  // está mais nesta ficha), então o teste tem que olhar só esse bloco.
  const listaAdicionadosTexto = await page.locator('#ai_listaAdicionados').innerText();
  check('A lista do topo já não mostra mais o Açúcar removido, só a Manteiga', !listaAdicionadosTexto.includes('Açúcar refinado') && listaAdicionadosTexto.includes('Manteiga'));

  /* ---------- 4. "Concluir" fecha o modal E atualiza a página por trás ---------- */
  await page.click('#modalGeralBox button:has-text("Concluir")');
  await page.waitForTimeout(150);
  check('"Concluir" fecha o modal', await page.evaluate(() => !document.getElementById('modalGeral').classList.contains('open')));
  let paginaFicha = await page.locator('#viewRoot').innerText();
  check('A página da ficha (por trás do modal) já mostra a Manteiga sem precisar navegar de novo', paginaFicha.includes('Manteiga'));
  check('A página da ficha não mostra mais o Açúcar removido', !paginaFicha.includes('Açúcar refinado'));

  /* ---------- 5. Atalho "+ Cadastrar novo insumo" ---------- */
  await page.evaluate(() => { abrirAdicionarInsumoFicha('ficha-bolo'); });
  await page.waitForTimeout(150);
  await page.click('#modalGeralBox a:has-text("Cadastrar novo insumo")');
  await page.waitForTimeout(150);
  check('O atalho marca a flag _fichaAguardandoInsumo com o id da ficha', await page.evaluate(() => window._fichaAguardandoInsumo === 'ficha-bolo'));
  modalTexto = await page.locator('#modalGeralBox').innerText();
  check('O atalho abre o modal de Novo Insumo', modalTexto.includes('Novo insumo'));
  check('O modal avisa que vai voltar para o produto de origem', modalTexto.includes('volta direto para o produto'));

  await page.fill('#fi_nome', 'Fermento em pó');
  await page.fill('#fi_qtd', '1');
  await page.fill('#fi_valor', '8');
  await page.evaluate(() => { salvarInsumo(null); });
  await page.waitForTimeout(200);

  const novoInsumoId = await page.evaluate(() => Store.get().insumos.find(i=>i.nome==='Fermento em pó').id);
  check('O insumo novo foi criado', !!novoInsumoId);
  check('Depois de salvar, a flag _fichaAguardandoInsumo foi limpa', await page.evaluate(() => window._fichaAguardandoInsumo == null));
  check('Voltou direto para o modal "Adicionar insumo" da ficha de origem', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  modalTexto = await page.locator('#modalGeralBox').innerText();
  check('O modal reaberto é o de Adicionar insumo (não fechou em outra tela)', modalTexto.includes('Adicionar insumo'));
  check('O insumo recém-criado já vem pré-selecionado no campo Insumo', await page.evaluate((id) => document.getElementById('ai_insumo').value === id, novoInsumoId));

  await page.click('#modalGeralBox button:has-text("Concluir")');
  await page.waitForTimeout(100);

  /* ---------- 6. Cancelar o atalho limpa a flag (sem deixar "grudado") ---------- */
  await page.evaluate(() => { abrirAdicionarInsumoFicha('ficha-bolo'); });
  await page.waitForTimeout(120);
  await page.click('#modalGeralBox a:has-text("Cadastrar novo insumo")');
  await page.waitForTimeout(120);
  check('Flag marcada antes de cancelar', await page.evaluate(() => window._fichaAguardandoInsumo === 'ficha-bolo'));
  await page.click('#modalGeralBox button:has-text("Cancelar")');
  await page.waitForTimeout(120);
  check('Cancelar o cadastro do novo insumo LIMPA a flag (não gruda num cadastro futuro sem relação)', await page.evaluate(() => window._fichaAguardandoInsumo == null));

  /* ---------- 7. Texto do botão de criar produto muda por tipo ---------- */
  await page.evaluate(() => { abrirFormNovaFicha(); });
  await page.waitForTimeout(120);
  check('Botão começa como "Criar e adicionar insumos" (tipo padrão = fabricado)', (await page.locator('#nf_btnCriar').innerText()).includes('Criar e adicionar insumos'));
  await page.selectOption('#nf_tipoProduto', 'revenda');
  await page.waitForTimeout(100);
  check('Ao escolher Revenda, o botão muda para "Criar produto" (revenda não tem insumos)', (await page.locator('#nf_btnCriar').innerText()).trim() === 'Criar produto');
  await page.selectOption('#nf_tipoProduto', 'fabricado');
  await page.waitForTimeout(100);
  check('Voltando para Fabricado, o botão volta a mostrar "Criar e adicionar insumos"', (await page.locator('#nf_btnCriar').innerText()).includes('Criar e adicionar insumos'));
  await page.click('#modalGeralBox button.modal-close');
  await page.waitForTimeout(100);

  /* ---------- 8. Labels renomeados (menos confusão de nomes duplicados) ---------- */
  await page.evaluate(() => { App.navigate('fichas', 'ficha-bolo'); });
  await page.waitForTimeout(150);
  paginaFicha = await page.locator('#viewRoot').innerText();
  check('Campo de custo adicional "Taxas" agora se chama "Taxas específicas deste produto" (evita confundir com Taxas e Despesas, em %)', paginaFicha.includes('Taxas específicas deste produto'));

  await page.evaluate(() => { App.navigate('precificacao', 'ficha-bolo'); });
  await page.waitForTimeout(150);
  const paginaPrecificacao = await page.locator('#viewRoot').innerText();
  check('Precificação agora chama o campo de "Preço de venda" (mesmo nome usado em Produtos)', paginaPrecificacao.includes('Preço de venda'));
  check('Precificação não usa mais o rótulo antigo "Quanto você cobra atualmente?"', !paginaPrecificacao.includes('Quanto você cobra atualmente'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (smoke test — UX do modal "Adicionar insumo" em Produtos) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
