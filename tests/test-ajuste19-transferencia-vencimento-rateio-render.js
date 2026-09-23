/* =====================================================================
   Smoke test (navegador real) dos pontos 2, 3 e 5 da lista de melhorias
   que a usuária trouxe depois de usar o sistema com uma cliente real
   (pontos 1 e 4 já cobertos em
   test-ajuste19-cor-diferenca-busca-ordenacao-render.js; a lógica de
   Store/Cálculo destes 3 pontos já está coberta em
   test-ajuste19-transferencia-vencimento-rateio-store.js — aqui é só a
   parte de tela):

   2. "adicionar uma categoria na entrada e saida 'Transferencia entre
      contas' e o sistema entender que essa categoria é só registro e
      não der baixa no faturamento" — categorias de sistema aparecem em
      Categorias (marcadas, sem botão de excluir), aparecem no seletor
      de categoria de Entradas/Saídas, e o total das telas de
      Entradas/Saídas passa a ignorar esses lançamentos.

   3. "Adicionar um campo de vencimento dos produtos e insumos, e alerta
      quando tiver com 15 dias próximo do vencimento" — coluna de
      vencimento + banner de alerta em Produtos e Insumos, campo no
      formulário de edição, e campo opcional em "Novo movimento de
      estoque" (só numa Entrada) que atualiza o cadastro do produto.

   5. "quero que os custos fixos cadastrados seja usado automaticamente
      dentro das fichas técnicas, que o valor já venha como indicação
      pra ser usado por produto" — card de indicação (provisória) na
      Precificação, calculado por rateio proporcional ao volume vendido
      mensal.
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

  const hojeIso = await page.evaluate(() => new Date().toISOString().substring(0,10));
  const dataMaisDias = async (dias) => page.evaluate((dias) => {
    const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()+dias);
    return d.toISOString().substring(0,10);
  }, dias);
  const dVenc10 = await dataMaisDias(10);
  const dVenc60 = await dataMaisDias(60);
  const dVenc5 = await dataMaisDias(5);
  const dVenc90 = await dataMaisDias(90);

  await page.evaluate(({ hojeIso, dVenc10, dVenc60, dVenc5, dVenc90 }) => {
    // Mesmo truque já usado nos outros testes de tela deste projeto: como
    // todos os arquivos js/*.js são carregados como scripts clássicos (não
    // módulos), uma função de nível superior como "function _sb(){...}" no
    // store.js vira uma propriedade do próprio "window" — reatribuir
    // "window._sb" aqui sobrepõe de verdade a função usada por Store para
    // falar com o Supabase, sem precisar mexer no store.js.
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
    // "outros:1" garante custoVariavelUnitario > 0 em todas as fichas do
    // teste (produto de revenda não tem insumos, então sem isso o cálculo
    // de precificação erraria por falta de custo — não é o que este teste
    // quer verificar).
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:1}, margemDesejadaPct:50, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', tipoProduto:'revenda', estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null, dataVencimento:null, volumeVendidoMensal:null };
    const baseInsumo = { categoria:'Outros', tipoOrigem:'comprado', unidadeCompra:'un', qtdComprada:1, valorPago:1, fornecedor:'Fornecedor X', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, fatorConversaoUso:1, itensPreparo:[], historico:[], dataVencimento:null };
    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[
        { ...baseInsumo, id:'ins-perto', nome:'Leite integral', dataVencimento: dVenc5 },
        { ...baseInsumo, id:'ins-longe', nome:'Açúcar', dataVencimento: dVenc90 }
      ],
      fichas:[
        { ...baseFicha, id:'ficha-perto', nome:'Iogurte natural', categoria:'Laticínios', precoCompra:3, precoAtual:6, dataVencimento: dVenc10, volumeVendidoMensal: 100 },
        { ...baseFicha, id:'ficha-longe', nome:'Refrigerante lata', categoria:'Bebidas', precoCompra:2, precoAtual:5, dataVencimento: dVenc60, volumeVendidoMensal: 400 },
        { ...baseFicha, id:'ficha-sem-volume', nome:'Água mineral', categoria:'Bebidas', precoCompra:1, precoAtual:3, dataVencimento: null, volumeVendidoMensal: null }
      ],
      categoriasProduto: [],
      custosFixos: [ { id:'cf-aluguel', categoria:'Aluguel', descricao:'Loja', valorMensal:800, dataVencimento:null }, { id:'cf-internet', categoria:'Internet', descricao:'', valorMensal:200, dataVencimento:null } ],
      taxas:[], notificacoes:[],
      categorias:[
        { id:'cat-transf-entrada', nome:'Transferência entre contas', tipo:'entrada', grupo:null, transferencia:true, criadoEm:new Date().toISOString() },
        { id:'cat-transf-saida', nome:'Transferência entre contas', tipo:'saida', grupo:null, transferencia:true, criadoEm:new Date().toISOString() },
        { id:'cat-vendas', nome:'Vendas balcão', tipo:'entrada', grupo:null, transferencia:false, criadoEm:new Date().toISOString() },
        { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:'fixo', transferencia:false, criadoEm:new Date().toISOString() }
      ],
      entradas:[
        { id:'ent-vendas', data:hojeIso, valor:300, categoriaId:'cat-vendas', descricao:'', formaPagamento:'Dinheiro', clienteNome:'Cliente balcão', vendaId:null, contratoId:null, taxas:null, desconto:null, referenciaExterna:null, criadoEm:new Date().toISOString() },
        { id:'ent-transf', data:hojeIso, valor:500, categoriaId:'cat-transf-entrada', descricao:'', formaPagamento:'Transferência', clienteNome:'Da conta poupança', vendaId:null, contratoId:null, taxas:null, desconto:null, referenciaExterna:null, criadoEm:new Date().toISOString() }
      ],
      saidas:[
        { id:'sai-aluguel', data:hojeIso, valor:100, categoriaId:'cat-aluguel', descricao:'Aluguel do mês', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null },
        { id:'sai-transf', data:hojeIso, valor:200, categoriaId:'cat-transf-saida', descricao:'Para a poupança', formaPagamento:'Transferência', fornecedor:'', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null }
      ],
      planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[], lojas:[], movimentosEstoque:[]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  }, { hojeIso, dVenc10, dVenc60, dVenc5, dVenc90 });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============================================================
     PONTO 2 — Transferência entre contas
     ============================================================ */
  await page.evaluate(() => { location.hash = '#/categorias'; });
  await page.waitForTimeout(150);
  const textoCategorias = await page.locator('#viewRoot').innerText();
  const linhasTransferenciaNaTabela = await page.evaluate(() => Array.from(document.querySelectorAll('table.data-table tbody tr')).filter(tr=>tr.textContent.includes('Transferência entre contas')).length);
  check('Tela de Categorias mostra as duas categorias de sistema "Transferência entre contas" (uma de entrada, uma de saída)', linhasTransferenciaNaTabela===2);
  check('Categorias de sistema aparecem com o selo "especial do sistema"', (textoCategorias.match(/especial do sistema/gi)||[]).length===2);
  const semBotaoExcluirTransferencia = await page.evaluate(() => {
    const linhas = Array.from(document.querySelectorAll('table.data-table tbody tr'));
    const linhaTransf = linhas.find(tr=>tr.textContent.includes('Transferência entre contas'));
    return linhaTransf ? !linhaTransf.querySelector('button.btn-icon[onclick*="excluirCategoria"]') : false;
  });
  check('Categoria de sistema não tem botão de excluir na tela', semBotaoExcluirTransferencia);

  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  const totalEntradasTexto = await page.evaluate(() => document.querySelector('.kpi-tile.highlight .val').textContent);
  check('Total de Entradas exclui a transferência (mostra só R$ 300, não R$ 800)', totalEntradasTexto.includes('300') && !totalEntradasTexto.includes('800'));
  const avisoEntradas = await page.evaluate(() => document.querySelector('.kpi-tile.highlight').textContent);
  check('Aviso "não inclui transferência" aparece embaixo do total de Entradas', /não inclui transferência/i.test(avisoEntradas));
  const badgeTransfEntrada = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('table.data-table tbody tr')).find(tr=>tr.textContent.includes('Da conta poupança'));
    return tr ? tr.querySelector('td[data-label="Categoria"]').innerHTML : '';
  });
  check('Linha da entrada de transferência mostra o badge 🔄', badgeTransfEntrada.includes('🔄'));

  // "+ Nova entrada" (venda) usa outro fluxo (render-vendas.js); testamos o
  // seletor de categoria do form de EDIÇÃO de uma entrada manual, que é o
  // mesmo select usado pra escolher "Transferência entre contas".
  await page.evaluate(() => { abrirFormEntrada('ent-vendas'); });
  await page.waitForTimeout(80);
  const opcoesCategoriaEntrada = await page.evaluate(() => Array.from(document.querySelectorAll('#ent_categoria option')).map(o=>o.textContent.trim()));
  check('Seletor de categoria de Entradas inclui "Transferência entre contas"', opcoesCategoriaEntrada.includes('Transferência entre contas'));
  await page.evaluate(() => Modal.closeCustom());

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  const totalSaidasTexto = await page.evaluate(() => document.querySelector('.kpi-tile').textContent);
  check('Total de Saídas exclui a transferência (mostra só R$ 100, não R$ 200 nem R$ 300)', /100/.test(totalSaidasTexto) && !/300/.test(totalSaidasTexto));
  check('Aviso "não inclui transferência" aparece embaixo do total de Saídas', /não inclui transferência/i.test(totalSaidasTexto));
  const badgeTransfSaida = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('table.data-table tbody tr')).find(tr=>tr.textContent.includes('Para a poupança'));
    return tr ? tr.querySelector('td[data-label="Categoria"]').innerHTML : '';
  });
  check('Linha da saída de transferência mostra o badge 🔄', badgeTransfSaida.includes('🔄'));
  await page.evaluate(() => { abrirFormSaida('sai-aluguel'); });
  await page.waitForTimeout(80);
  const opcoesCategoriaSaida = await page.evaluate(() => Array.from(document.querySelectorAll('#sai_categoria option')).map(o=>o.textContent.trim()));
  check('Seletor de categoria de Saídas inclui "Transferência entre contas"', opcoesCategoriaSaida.includes('Transferência entre contas'));
  await page.evaluate(() => Modal.closeCustom());

  /* ============================================================
     PONTO 3 — Vencimento de produtos e insumos
     ============================================================ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  const textoListaFichas = await page.locator('#cardListaFichas').innerText();
  check('Banner de produtos perto do vencimento aparece, citando "Iogurte natural"', /perto do vencimento/i.test(textoListaFichas) && textoListaFichas.includes('Iogurte natural'));
  const celulaVencIogurte = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes('Iogurte natural'));
    return tr.querySelector('td[data-label="Vencimento"]').innerHTML;
  });
  check('Linha do Iogurte (vence em 10 dias) mostra badge de alerta na coluna Vencimento', celulaVencIogurte.includes('badge') && celulaVencIogurte.includes('perto'));
  const celulaVencRefri = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('#cardListaFichas table tbody tr')).find(tr=>tr.textContent.includes('Refrigerante lata'));
    return tr.querySelector('td[data-label="Vencimento"]').innerHTML;
  });
  check('Linha do Refrigerante (vence em 60 dias) NÃO mostra badge de alerta', !celulaVencRefri.includes('badge'));

  await page.evaluate(() => { abrirEditarFicha('ficha-perto'); });
  await page.waitForTimeout(80);
  const valorCampoVencFicha = await page.evaluate(() => document.getElementById('ef_dataVencimento').value);
  check('Form de editar produto mostra o campo de vencimento já preenchido', valorCampoVencFicha === dVenc10);
  await page.evaluate(() => Modal.closeCustom());

  await page.evaluate(() => { location.hash = '#/insumos'; });
  await page.waitForTimeout(150);
  const textoListaInsumos = await page.locator('#cardListaInsumos').innerText();
  check('Banner de insumos perto do vencimento aparece, citando "Leite integral"', /perto do vencimento/i.test(textoListaInsumos) && textoListaInsumos.includes('Leite integral'));
  await page.evaluate(() => { abrirFormInsumo('ins-perto'); });
  await page.waitForTimeout(80);
  const valorCampoVencInsumo = await page.evaluate(() => document.getElementById('fi_dataVencimento').value);
  check('Form de editar insumo mostra o campo de vencimento já preenchido', valorCampoVencInsumo === dVenc5);
  await page.evaluate(() => Modal.closeCustom());

  await page.evaluate(() => { location.hash = '#/movimentacoes'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { abrirFormMovimento(); });
  await page.waitForTimeout(80);
  const vencVisivelEntrada = await page.evaluate(() => document.getElementById('mv_dataVencimentoWrap').style.display);
  check('Campo de vencimento aparece no form de movimento quando o tipo é "Entrada" (padrão)', vencVisivelEntrada !== 'none');
  await page.selectOption('#mv_tipo', 'saida');
  await page.waitForTimeout(50);
  const vencEscondidoSaida = await page.evaluate(() => document.getElementById('mv_dataVencimentoWrap').style.display);
  check('Campo de vencimento SOME do form quando o tipo é "Saída"', vencEscondidoSaida === 'none');
  await page.selectOption('#mv_tipo', 'entrada');
  await page.waitForTimeout(50);

  const novaValidade = dVenc60;
  await page.selectOption('#mv_item', 'ficha:ficha-perto');
  await page.fill('#mv_quantidade', '5');
  await page.fill('#mv_dataVencimento', novaValidade);
  await page.click('button:has-text("Salvar")');
  await page.waitForTimeout(150);
  const fichaAtualizada = await page.evaluate(() => Store.getFicha('ficha-perto'));
  check('Registrar uma ENTRADA de estoque com nova data de vencimento atualiza o cadastro do produto', fichaAtualizada.dataVencimento === novaValidade);
  check('A mesma entrada também soma a quantidade no estoque, como sempre', fichaAtualizada.estoqueQtd === 5);

  /* ============================================================
     PONTO 5 — Rateio de custo fixo, agora embutido automaticamente no
     cálculo (ajuste de metodologia, ver sql/020) e, desde o ajuste de
     metodologia 2 (rateio por FATURAMENTO ESPERADO — preço × volume —
     em vez de por volume de unidades), cada produto tem sua PRÓPRIA
     taxa. Um produto sem preço de venda ou sem volume vendido mensal
     cadastrado não entra na conta e NÃO recebe rateio automático (teria
     que informar um valor manual).
     ============================================================ */
  await page.evaluate(() => { location.hash = '#/precificacao/ficha-sem-volume'; });
  await page.waitForTimeout(150);
  // Parte 45.1: esse texto de ajuda virou um ícone "?" com tooltip escondido
  // por padrão — textContent enxerga texto escondido por CSS (diferente de
  // innerText), então usamos ele aqui pra continuar checando o conteúdo.
  const textoSemVolume = await page.evaluate(() => document.querySelector('.card').textContent);
  check('Produto SEM volume vendido mensal NÃO recebe rateio automático (falta dado próprio)', !/Autom[aá]tico:/i.test(textoSemVolume) && /volume vendido mensal/i.test(textoSemVolume));

  await page.evaluate(() => { location.hash = '#/precificacao/ficha-perto'; });
  await page.waitForTimeout(150);
  const textoComVolume = await page.locator('.card').first().innerText();
  check('Produto COM volume mostra o campo "Custo fixo rateado" com o valor automático', /Custo fixo rateado/i.test(textoComVolume));
  // Custo fixo total = 800+200=1000. Faturamento esperado: ficha-perto = 6×100=600,
  // ficha-longe = 5×400=2000 (ficha-sem-volume fica de fora, sem volume). Soma = 2600.
  // Fatia da ficha-perto = 1000×(600/2600) = 230,77; taxa = 230,77/100 = R$ 2,31/unidade.
  check('Card mostra a taxa de custo fixo por unidade calculada certa (R$ 2,31, proporcional ao faturamento)', /2,31/.test(textoComVolume));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste 19, pontos 2/3/5 — Transferência, Vencimento, Rateio de custo fixo) ===');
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
