/* =====================================================================
   Pedido da Mayara, com print da lista de Produtos (848 produtos
   importados de planilha, todos com o badge "Fabricado", código de
   barras e "Preço de custo" zerado): "ele vem automatico como fabricado,
   eu quero que fiq revenda".

   Investigação: a planilha dela não tinha coluna de "Tipo" — nesse caso
   o import já tinha um padrão FIXO ('fabricado', ver js/import-produtos.js)
   usado só na criação de produto novo. Isso tem dois efeitos:
   (a) o produto fica com o badge errado, e
   (b) como produto "Fabricado" sem receita cadastrada (itens:[]) calcula
       o custo pelos insumos (zero, nesse caso) em vez do Preço de compra,
       o "Preço de custo" mostrado na lista fica R$ 0,00 mesmo tendo vindo
       um Preço de Compra da planilha — exatamente o que aparece no print.

   Esta entrega cobre dois ajustes, cada um resolvendo uma parte:
   (1) NOVO: na tela de Produtos, selecionar vários produtos e marcar
       todos como "Revenda" (ou "Fabricado") de uma vez — resolve os 848
       produtos que JÁ foram importados errado, sem precisar abrir um
       por um no formulário de edição. Mesmo padrão já existente de
       "Arquivar selecionados"/"Excluir selecionados".
   (2) NOVO: na tela de Mapeamento da importação, quando a planilha não
       tem coluna de Tipo, aparece um seletor "Sem coluna de Tipo: usar
       como padrão" (Fabricado/Revenda) — pra próxima vez que ela (ou
       qualquer empresa) importar uma planilha sem essa coluna, dá pra
       escolher Revenda em vez de ficar fixo em Fabricado. Mesmo padrão
       já usado em "Sem coluna de Unidade: usar como padrão" na
       importação de Insumos.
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', estoqueMinimo:null, estoqueMaximo:null, arquivado:false };
    Store._state = {
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[], vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[],
      fichas:[
        { ...baseFicha, id:'f1', nome:'INTER (CANOA)', categoria:'Tênis', tipoProduto:'fabricado', codigo:'7896521311402', precoCompra:0, precoAtual:7, estoqueQtd:4 },
        { ...baseFicha, id:'f2', nome:'MIZUNO (CANOA)', categoria:'Tênis', tipoProduto:'fabricado', codigo:'7896521311419', precoCompra:0, precoAtual:7, estoqueQtd:6 },
        { ...baseFicha, id:'f3', nome:'Bolo de Chocolate (receita própria)', categoria:'Doces', tipoProduto:'fabricado', codigo:'', precoCompra:null, precoAtual:25, estoqueQtd:2 }
      ]
    };
    Store._companyId = 'comp-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Mayara', email:'m@m.com', papel:'company_admin', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    App.navigate('fichas');
  });
  await page.waitForTimeout(150);

  /* ================ (1) Marcar como Revenda em massa ================ */
  check('As 3 fichas começam como "Fabricado"', await page.evaluate(() =>
    Store.get().fichas.every(f => f.tipoProduto === 'fabricado')
  ));

  // Seleciona só os dois produtos com código de barras (f1 e f2) — o
  // Bolo (f3, receita própria) fica de fora de propósito.
  await page.evaluate(() => {
    document.querySelector('.fi-check-item[value="f1"]').checked = true;
    _fi_toggleSelecaoFicha('f1', true);
    document.querySelector('.fi-check-item[value="f2"]').checked = true;
    _fi_toggleSelecaoFicha('f2', true);
  });
  await page.waitForTimeout(80);

  check('A barra de seleção mostra "2 selecionado(s)"', await page.evaluate(() =>
    document.getElementById('fi_contagemSelecao').textContent.includes('2 selecionado')
  ));
  check('O botão "Marcar como Revenda" aparece na barra de seleção', await page.evaluate(() =>
    !!document.querySelector('#fi_barraSelecao button[onclick*="marcarTipoFichasSelecionadas(\'revenda\')"]')
  ));

  await page.evaluate(() => { marcarTipoFichasSelecionadas('revenda'); });
  await page.waitForTimeout(100);

  check('INTER (CANOA) virou "revenda"', await page.evaluate(() => Store.getFicha('f1').tipoProduto === 'revenda'));
  check('MIZUNO (CANOA) virou "revenda"', await page.evaluate(() => Store.getFicha('f2').tipoProduto === 'revenda'));
  check('O Bolo de Chocolate (não selecionado) continua "fabricado" — a troca em massa não afetou quem não foi marcado', await page.evaluate(() =>
    Store.getFicha('f3').tipoProduto === 'fabricado'
  ));
  check('Nenhum outro campo do produto foi alterado pela troca de tipo (preço de venda do INTER continua 7)', await page.evaluate(() =>
    Store.getFicha('f1').precoAtual === 7 && Store.getFicha('f1').estoqueQtd === 4
  ));
  check('A seleção foi limpa depois da troca em massa', await page.evaluate(() =>
    window._fichasSelecionadas.size === 0
  ));
  check('A lista mostra o badge "Revenda" para o INTER depois de rerenderizar', await page.evaluate(() => {
    const linha = [...document.querySelectorAll('#cardListaFichas tbody tr')].find(tr => tr.textContent.includes('INTER (CANOA)'));
    return !!linha && linha.textContent.includes('Revenda');
  }));

  /* ======== (2) "Marcar como Fabricado" também funciona (via seleção) ======== */
  await page.evaluate(() => {
    document.querySelector('.fi-check-item[value="f1"]').checked = true;
    _fi_toggleSelecaoFicha('f1', true);
  });
  await page.evaluate(() => { marcarTipoFichasSelecionadas('fabricado'); });
  await page.waitForTimeout(80);
  check('O botão simétrico "Marcar como Fabricado" também funciona', await page.evaluate(() => Store.getFicha('f1').tipoProduto === 'fabricado'));

  /* ======== (3) Seletor de "Tipo padrão" na importação sem coluna de Tipo ======== */
  await page.evaluate(() => { abrirImportarProdutos(); });
  await page.waitForTimeout(80);

  // CSV sem coluna de Tipo — igual ao arquivo real da Mayara.
  const csv = 'Nome,Preço de Venda\nTênis Novo Sem Tipo,99,90\n';
  await page.evaluate((conteudo) => {
    const blob = new Blob([conteudo], {type:'text/csv'});
    const file = new File([blob], 'sem-tipo.csv', {type:'text/csv'});
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById('imp_arquivo');
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  }, csv);
  await page.waitForTimeout(200);

  check('A tela de mapeamento abriu normalmente (CSV sem coluna de Tipo)', await page.evaluate(() =>
    window._importarProdutos.etapa === 'mapeamento'
  ));
  check('Sem coluna de Tipo mapeada, o seletor "Tipo padrão" aparece visível', await page.evaluate(() => {
    const div = document.getElementById('imp_prod_campoTipoPadrao');
    return !!div && div.style.display !== 'none';
  }));
  check('O seletor "Tipo padrão" tem as opções Fabricado e Revenda, começando em Fabricado (mesmo padrão já usado em qualquer outro cadastro novo de produto)', await page.evaluate(() => {
    const sel = document.getElementById('imp_prod_tipoPadrao');
    return sel.value === 'fabricado' && [...sel.options].some(o=>o.value==='revenda');
  }));

  // Escolhe "Revenda" como padrão desta importação e confirma.
  await page.evaluate(() => {
    document.getElementById('imp_prod_tipoPadrao').value = 'revenda';
    _importarProdutos_confirmar();
  });
  await page.waitForTimeout(150);

  check('O produto importado (sem coluna de Tipo) veio como "revenda", seguindo o padrão escolhido', await page.evaluate(() => {
    const f = Store.get().fichas.find(f => f.nome === 'Tênis Novo Sem Tipo');
    return !!f && f.tipoProduto === 'revenda';
  }));

  // Se o usuário MAPEAR a coluna de Tipo, o seletor de padrão some e some
  // deixa de ser usado — o valor da própria coluna manda, igual já era.
  await page.evaluate(() => { abrirImportarProdutos(); });
  await page.waitForTimeout(80);
  const csv2 = 'Nome,Tipo,Preço de Venda\nCopo Descartável,Revenda,2,00\n';
  await page.evaluate((conteudo) => {
    const blob = new Blob([conteudo], {type:'text/csv'});
    const file = new File([blob], 'com-tipo.csv', {type:'text/csv'});
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById('imp_arquivo');
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  }, csv2);
  await page.waitForTimeout(200);
  check('Com a coluna de Tipo mapeada automaticamente, o seletor "Tipo padrão" fica escondido', await page.evaluate(() => {
    const div = document.getElementById('imp_prod_campoTipoPadrao');
    return !!div && div.style.display === 'none';
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Marcar tipo de produto em massa + Tipo padrão na importação) ===');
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
