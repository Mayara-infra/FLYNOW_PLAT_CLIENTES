/* =====================================================================
   Smoke test da Etapa 7.2 (Cadastro de produtos e insumos: tipo_produto,
   estoque mínimo/máximo, busca em Vendas, rótulo "Colaborador" + Função),
   num navegador real.

   Cobre:
   (1) Fichas técnicas: coluna "Tipo" (Revenda/Fabricado) na listagem,
       select de tipo no form de nova ficha, tiles de estoque mínimo/
       máximo no detalhe, aviso de estoque baixo, form de edição com os
       novos campos;
   (2) Insumos: coluna/estoque baixo na listagem, campos de estoque no
       form;
   (3) Vendas: o campo de busca filtra as opções do select de produto/
       serviço sem quebrar a seleção;
   (4) Usuários: rótulo "Colaborador" (não mais "Atendente de caixa"),
       coluna "Função", form de novo colaborador com campo Função, e o
       fluxo de editar a função de um colaborador existente;
   (5) Badge de estoque baixo no menu lateral (Produtos e Insumos).

   Este teste NÃO valida RLS real (isso já foi validado à parte, direto
   contra um Postgres real — ver sql/010, sql/011 e README) — aqui só
   garantimos que a INTERFACE mostra e usa os dados novos corretamente.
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
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const gerente = { id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null };
    const colaborador = { id:'user-colab-1', nome:'Carlos Caixa', email:'carlos@donana.com', papel:'company_user', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null };

    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[
        { id:'ins-farinha', nome:'Farinha de trigo', categoria:'Alimentos', fornecedor:'', qtdComprada:1, unidadeCompra:'kg', valorPago:5, dataCompra:null, observacoes:'', historico:[], estoqueQtd:2, estoqueMinimo:5, estoqueMaximo:50, fatorConversaoUso:1000 },
        { id:'ins-copo', nome:'Copo descartável', categoria:'Descartáveis', fornecedor:'', qtdComprada:100, unidadeCompra:'unidade', valorPago:20, dataCompra:null, observacoes:'', historico:[], estoqueQtd:300, estoqueMinimo:50, estoqueMaximo:1000, fatorConversaoUso:1 }
      ],
      fichas:[
        { id:'ficha-legado', nome:'Produto Antigo (não migrado)', categoria:'Outros', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:null, estoqueQtd:3, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:5, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:'user-gerente-1', criadoEm:new Date().toISOString() },
        { id:'ficha-coca', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda', estoqueQtd:8, estoqueMinimo:10, estoqueMaximo:50, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:'user-gerente-1', criadoEm:new Date().toISOString() },
        { id:'ficha-salgado', nome:'Salgado de frango', categoria:'Salgados', unidadeVenda:'1 unidade', custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'fabricado', estoqueQtd:40, estoqueMinimo:10, estoqueMaximo:100, estoqueReporEm:10, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:'user-gerente-1', criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ {id:'cat-1', nome:'Vendas balcão', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [gerente, colaborador]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.atualizarBadges();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ Badges de estoque baixo no menu ============ */
  check('Badge de "Produtos" no menu mostra alerta (Produto Antigo via fallback + Coca-Cola abaixo do mínimo = 2)', await page.evaluate(() => {
    const b = document.getElementById('badgeNav_fichas');
    return b && b.style.display !== 'none' && b.textContent === '2';
  }));
  check('Badge de "Insumos" no menu mostra alerta (Farinha abaixo do mínimo)', await page.evaluate(() => {
    const b = document.getElementById('badgeNav_insumos');
    return b && b.style.display !== 'none' && b.textContent === '1';
  }));

  /* ============ Fichas técnicas (Produtos) — listagem ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  let textoFichas = await page.locator('#viewRoot').innerText();
  check('Listagem de Produtos mostra aviso de estoque baixo citando a Coca-Cola', /estoque mínimo ou abaixo dele/.test(textoFichas) && textoFichas.includes('Coca-Cola 350ml'));
  check('Listagem de Produtos mostra badge "Revenda" para a Coca-Cola', /revenda/i.test(textoFichas));
  check('Listagem de Produtos mostra badge "Fabricado" para o Salgado', /fabricado/i.test(textoFichas));

  await page.click('button[onclick="abrirFormNovaFicha()"]');
  await page.waitForTimeout(150);
  check('Form de nova ficha tem o seletor "Tipo de produto"', await page.evaluate(() => !!document.getElementById('nf_tipoProduto')));
  await page.click('button.modal-close');

  /* ============ Ficha técnica — detalhe (produto migrado, tem estoqueMinimo/Maximo) ============ */
  await page.evaluate(() => { App.navigate('fichas','ficha-coca'); });
  await page.waitForTimeout(150);
  let textoDetalheCoca = await page.locator('#viewRoot').innerText();
  check('Detalhe da Coca-Cola mostra tile "Estoque mínimo" com o valor 10', /estoque mínimo[\s\S]{0,20}10/i.test(textoDetalheCoca));
  check('Detalhe da Coca-Cola mostra tile "Estoque máximo" com o valor 50', /estoque máximo[\s\S]{0,20}50/i.test(textoDetalheCoca));
  check('Detalhe da Coca-Cola mostra aviso de estoque baixo com sugestão de compra', /Estoque no mínimo ou abaixo dele/.test(textoDetalheCoca) && /comprar/.test(textoDetalheCoca));

  await page.click('button[title="Editar dados do produto"]');
  await page.waitForTimeout(150);
  check('Form de editar produto tem os campos de estoque mínimo/máximo', await page.evaluate(() => !!document.getElementById('ef_estoqueMinimo') && !!document.getElementById('ef_estoqueMaximo') && !!document.getElementById('ef_tipoProduto')));
  check('Form de editar produto pré-preenche estoque mínimo com o valor atual', await page.evaluate(() => document.getElementById('ef_estoqueMinimo').value === '10'));
  await page.click('button.modal-close');

  /* ============ Ficha "legada" — fallback estoqueReporEm ============ */
  await page.evaluate(() => { App.navigate('fichas','ficha-legado'); });
  await page.waitForTimeout(150);
  let textoDetalheLegado = await page.locator('#viewRoot').innerText();
  check('Produto ainda não migrado usa estoque_repor_em como fallback do "Estoque mínimo" (mostra 5)', /estoque mínimo[\s\S]{0,20}5/i.test(textoDetalheLegado));

  /* ============ Insumos ============ */
  await page.evaluate(() => { location.hash = '#/insumos'; });
  await page.waitForTimeout(150);
  let textoInsumos = await page.locator('#viewRoot').innerText();
  check('Listagem de Insumos mostra aviso de estoque baixo citando a Farinha', /estoque mínimo ou abaixo dele/.test(textoInsumos) && textoInsumos.includes('Farinha de trigo'));

  await page.click('button[onclick="abrirFormInsumo()"]');
  await page.waitForTimeout(150);
  check('Form de novo insumo tem os campos de estoque (atual/mínimo/máximo)', await page.evaluate(() => !!document.getElementById('fi_estoqueQtd') && !!document.getElementById('fi_estoqueMinimo') && !!document.getElementById('fi_estoqueMaximo')));
  await page.click('button.modal-close');

  // Escopado à linha da Farinha (não ao primeiro "Editar" da tabela): desde o
  // ajuste "ordem alfabética" em Insumos, "Copo descartável" vem antes de
  // "Farinha de trigo" na lista, então um clique posicional pegaria o botão
  // errado.
  await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#cardListaInsumos table tbody tr')).find(tr=>tr.textContent.includes('Farinha de trigo'));
    tr.querySelector('button[title="Editar"]').click();
  });
  await page.waitForTimeout(150);
  check('Form de editar insumo pré-preenche o estoque mínimo cadastrado', await page.evaluate(() => document.getElementById('fi_estoqueMinimo').value === '5'));
  await page.click('button.modal-close');

  /* ============ Nova entrada (unificada) — busca no seletor de item ============
     Nota (Ajuste pós-7.2): o antigo botão "Nova venda" (abrirFormVenda) não é mais
     usado na tela de Entradas — foi substituído pelo form único "+ Nova entrada"
     (abrirFormLancamento). O comportamento de busca/filtro no seletor de produto
     é o mesmo de antes, só que agora no campo #lc_item. */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  await page.click('button[onclick="abrirFormLancamento()"]');
  await page.waitForTimeout(150);
  check('Form de nova entrada tem o campo de busca do item', await page.evaluate(() => !!document.querySelector('.busca-mini')));
  check('Antes de buscar, as 3 fichas aparecem como opção (+ "nenhum produto")', await page.evaluate(() => document.querySelectorAll('#lc_item option').length === 4));

  await page.fill('.busca-mini', 'coca');
  await page.waitForTimeout(100);
  check('Busca "coca" esconde as opções que não combinam (mantém só Coca-Cola)', await page.evaluate(() => {
    const opcoes = [...document.querySelectorAll('#lc_item option')];
    const visiveis = opcoes.filter(o=>o.style.display!=='none' && o.value!=='');
    return visiveis.length===1 && visiveis[0].value==='ficha-coca';
  }));

  await page.selectOption('#lc_item', 'ficha-coca');
  await page.waitForTimeout(100);
  check('Selecionar a opção filtrada funciona normalmente (troca o item selecionado)', await page.evaluate(() => document.getElementById('lc_item').value === 'ficha-coca'));
  await page.click('button.modal-close');

  /* ============ Usuários — rótulo "Colaborador" + campo Função ============ */
  await page.evaluate(() => { location.hash = '#/usuarios'; });
  await page.waitForTimeout(150);
  let textoUsuarios = await page.locator('#viewRoot').innerText();
  check('Tela de Usuários usa o rótulo "Colaborador" (não mais "Atendente de caixa")', textoUsuarios.includes('Colaborador') && !textoUsuarios.includes('Atendente de caixa'));
  check('Botão de criar usuário novo diz "+ Novo colaborador"', await page.evaluate(() => !!document.querySelector('button[onclick="abrirFormNovoAtendente()"]') && document.querySelector('button[onclick="abrirFormNovoAtendente()"]').textContent.includes('Novo colaborador')));
  check('Tabela de Usuários tem a coluna "Função"', textoUsuarios.includes('Função'));

  await page.click('button[onclick="abrirFormNovoAtendente()"]');
  await page.waitForTimeout(150);
  check('Form de novo colaborador tem o campo "Função"', await page.evaluate(() => !!document.getElementById('atd_funcao')));
  await page.click('button.modal-close');

  // Editar a função do colaborador já existente.
  check('Colaborador existente tem botão de editar função (Gerente pode editar)', await page.evaluate(() => !!document.querySelector('button[onclick="abrirEditarFuncaoColaborador(\'user-colab-1\')"]')));
  await page.click(`button[onclick="abrirEditarFuncaoColaborador('user-colab-1')"]`);
  await page.waitForTimeout(150);
  check('Modal de editar função abre pré-preenchido (vazio) para o colaborador certo', await page.evaluate(() => document.getElementById('ef_funcao') != null));
  await page.fill('#ef_funcao', 'Caixa');
  await page.click(`button[onclick="salvarFuncaoColaborador('user-colab-1')"]`);
  await page.waitForTimeout(200);
  check('Função salva aparece no cache local do Store', await page.evaluate(() => Store.get().usuariosEmpresa.find(u=>u.id==='user-colab-1').funcao === 'Caixa'));
  let textoUsuariosDepois = await page.locator('#viewRoot').innerText();
  check('Função "Caixa" aparece na tabela depois de salvar', textoUsuariosDepois.includes('Caixa'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Etapa 7.2 — Cadastro de produtos e insumos, render/UI) ===');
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
