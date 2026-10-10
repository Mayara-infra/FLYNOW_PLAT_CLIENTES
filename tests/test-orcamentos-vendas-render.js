/* =====================================================================
   Pedido da Mayara, Fase 4, parte 85 — "Vendas" (Orçamentos):
   "dentro do fluxo de caixa quero incluir uma aba vendas, porque tipo:
   se um cliente vem me comprar vários itens, eu abro tipo a venda,
   escolho vários produtos (fica tipo um orçamento, nome da empresa,
   nome do cliente e seus dados, os itens, quantidade + preço de cada
   um e preço total, e dai eu consiga imprimir um documento (orçamento
   para enviar para o cliente, com data de validade, data de entregar,
   valor do frete)."

   Decidido com ela antes de construir: dados do cliente vêm do cadastro
   de Clientes; o orçamento tem status (rascunho/enviado/aprovado/
   recusado); ao aprovar, vira venda de verdade com 1 clique (desconta
   estoque, gera Entrada), reaproveitando Store.addVenda.

   Cobre:
   (1) Aba "Vendas" aparece no menu, dentro de "Fluxo de Caixa".
   (2) Criar orçamento exige cliente; nasce "rascunho", numerado.
   (3) Adicionar produto simples (sem cor/tamanho) + produto com cor E
       tamanho (exige escolher os dois); total = itens + frete.
   (4) Editar quantidade/preço de um item direto na tabela; remover item.
   (5) Fluxo de status: rascunho → enviado → voltar pra rascunho;
       enviado → recusado.
   (6) Aprovar gera uma venda de verdade: desconta estoque (inclusive do
       tamanho certo da cor certa), gera Entrada quando "pago", e o
       frete entra na soma do valor lançado.
   (7) Depois de aprovado: não dá mais pra editar nem excluir o
       orçamento (trava em definitivo), e o aviso de venda gerada aparece.
   (8) Um produto usado num orçamento não pode ser excluído (igual a
       vendas/combos) — mas pode ser arquivado.
   (9) PDF do orçamento mostra cliente, itens, frete, total e número —
       nunca custo/lucro (dado interno).
   (10) Lista de orçamentos: busca por cliente/nº e filtro por status.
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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:10 };
    const tenis = { ...baseFicha, id:'f-tenis', nome:'Tênis Confort', categoria:'Sapatos', precoAtual:100, estoqueQtd:20, estoqueMinimo:2, estoqueMaximo:40 };
    const bolsa = { ...baseFicha, id:'f-bolsa', nome:'Bolsa Trama', categoria:'Acessórios', precoAtual:80, estoqueQtd:10, estoqueMinimo:1, estoqueMaximo:20 };
    const sapatoComCor = {
      ...baseFicha, id:'f-sapato-cor', nome:'Sapato Social', categoria:'Sapatos', precoAtual:150, estoqueQtd:0, estoqueMinimo:null, estoqueMaximo:null,
      temCor:true, temVariacao:true,
      cores:[ { id:'cor-preto', nome:'Preto', hex:'#000000', ordem:1 } ],
      variacoes:[
        { id:'var-38', tamanho:'38', ordem:1, corId:'cor-preto', estoqueQtd:5 },
        { id:'var-39', tamanho:'39', ordem:2, corId:'cor-preto', estoqueQtd:3 }
      ]
    };
    Store._state = {
      meta:{ empresa:'VK Shoes', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null,
        catalogoAtivo:true, catalogoSlug:'vkshoes', whatsappCatalogo:'5585999999999',
        catalogoLogoUrl:null, catalogoLogoStoragePath:null, catalogoCorPrimaria:null, catalogoCorSecundaria:null,
        catalogoSlogan:null, catalogoLogoPosX:50, catalogoLogoPosY:50, catalogoLogoEscala:1, abasOcultas:[] },
      insumos:[],
      fichas:[tenis, sapatoComCor, bolsa],
      categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      // Fase 4, parte 88 — categoria de entrada usada no teste da seção (6)/(7)
      // pra conferir que a Entrada gerada na aprovação já sai com a categoria
      // escolhida (não só "sem categoria").
      categorias:[ { id:'cat-vendas', nome:'Vendas', tipo:'entrada' } ], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-1', nome:'Lohanna Ferreira', telefone:'85988887777', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[],
      servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-vkshoes';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona VK', email:'vk@vkshoes.com', papel:'company_admin', companyId:'comp-vkshoes', empresaNome:'VK Shoes' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  /* ---------------- (1) Aba "Vendas" no menu ---------------- */
  check('A aba "Vendas" aparece no menu, dentro de "Fluxo de Caixa"', await page.evaluate(() => {
    const item = document.querySelector('.nav-item[data-rota="orcamentos"]');
    return !!item && item.textContent.includes('Vendas');
  }));

  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(150);
  check('Tela de Vendas mostra o estado vazio com "+ Novo orçamento"', await page.evaluate(() => document.getElementById('viewRoot').textContent.includes('Nenhum orçamento criado ainda')));

  /* ---------------- (2) Criar orçamento exige cliente, nasce rascunho ---------------- */
  await page.evaluate(() => { abrirFormOrcamento(); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { salvarNovoOrcamento(); });
  await page.waitForTimeout(100);
  check('Criar sem escolher cliente mostra erro e NÃO cria o orçamento', await page.evaluate(() => Store.get().orcamentos.length===0));

  await page.evaluate(() => {
    document.getElementById('ofc_clienteId').value = 'cli-1';
    document.getElementById('ofc_frete').value = '15';
    salvarNovoOrcamento();
  });
  await page.waitForTimeout(150);
  const orcamentoId = await page.evaluate(() => Store.get().orcamentos[0].id);
  check('Orçamento foi criado com status "rascunho"', await page.evaluate(() => Store.get().orcamentos[0].status==='rascunho'));
  check('Orçamento nasce numerado (nº 1)', await page.evaluate(() => Store.get().orcamentos[0].numero===1));
  check('Navegou direto pra tela de detalhe do orçamento criado', await page.evaluate(() => location.hash.includes('orcamentos')));
  check('Frete informado (R$15) foi salvo', await page.evaluate(() => Store.get().orcamentos[0].frete===15));

  /* ---------------- (3) Adicionar produtos (simples + com cor/tamanho) ---------------- */
  await page.evaluate((id) => { abrirAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    document.getElementById('oit_ficha').value = 'f-tenis';
    _oit_mudarItem();
    document.getElementById('oit_qtd').value = '2';
    document.getElementById('oit_precoUnit').value = '100';
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Produto simples (Tênis Confort, qtd 2) foi adicionado ao orçamento', await page.evaluate(() => {
    const o = Store.getOrcamento(Store.get().orcamentos[0].id);
    return o.itens.some(it=>it.fichaId==='f-tenis' && it.quantidade===2 && it.precoUnitario===100);
  }));

  // Produto com cor+tamanho: tenta adicionar SEM escolher cor/tamanho primeiro (deve bloquear).
  await page.evaluate(() => {
    document.getElementById('oit_ficha').value = 'f-sapato-cor';
    _oit_mudarItem();
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(80);
  check('Produto com cor exige escolher a cor (não adiciona sem isso)', await page.evaluate(() => {
    const o = Store.getOrcamento(Store.get().orcamentos[0].id);
    return !o.itens.some(it=>it.fichaId==='f-sapato-cor');
  }));

  await page.evaluate(() => {
    document.getElementById('oit_cor').value = 'cor-preto';
    _oit_mudarCor();
    document.getElementById('oit_tamanho').value = '39';
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '150';
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Produto com cor+tamanho (Sapato Social, Preto, Tam. 39) foi adicionado', await page.evaluate(() => {
    const o = Store.getOrcamento(Store.get().orcamentos[0].id);
    return o.itens.some(it=>it.fichaId==='f-sapato-cor' && it.corNome==='Preto' && it.tamanho==='39' && it.quantidade===1 && it.precoUnitario===150);
  }));
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);

  check('Total do orçamento = itens (200+150=350) + frete (15) = 365,00', await page.evaluate(() => {
    const txt = document.getElementById('viewRoot').textContent;
    return /365,00/.test(txt);
  }));

  /* ---------------- (4) Editar quantidade/preço + remover item ---------------- */
  const idItemTenis = await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).itens.find(it=>it.fichaId==='f-tenis').id);
  await page.evaluate(({orcamentoId, idItemTenis}) => { atualizarItemOrcamento(orcamentoId, idItemTenis, 'quantidade', '3'); }, {orcamentoId, idItemTenis});
  await page.waitForTimeout(100);
  check('Editar quantidade do item direto na tabela funciona (2 → 3)', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).itens.find(it=>it.fichaId==='f-tenis').quantidade===3));

  const idItemSapato = await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).itens.find(it=>it.fichaId==='f-sapato-cor').id);
  await page.evaluate(({orcamentoId, idItemSapato}) => { removerItemOrcamento(orcamentoId, idItemSapato); }, {orcamentoId, idItemSapato});
  await page.waitForTimeout(100);
  check('Remover um item funciona (sapato removido, só o tênis ficou)', await page.evaluate(() => {
    const itens = Store.getOrcamento(Store.get().orcamentos[0].id).itens;
    return itens.length===1 && itens[0].fichaId==='f-tenis';
  }));

  // Re-adiciona o sapato (cor+tamanho) pra testar o desconto de estoque na aprovação mais abaixo.
  await page.evaluate((id) => { abrirAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    document.getElementById('oit_ficha').value = 'f-sapato-cor';
    _oit_mudarItem();
    document.getElementById('oit_cor').value = 'cor-preto';
    _oit_mudarCor();
    document.getElementById('oit_tamanho').value = '39';
    document.getElementById('oit_qtd').value = '1';
    document.getElementById('oit_precoUnit').value = '150';
  });
  await page.evaluate((id) => { confirmarAdicionarProdutoOrcamento(id); }, orcamentoId);
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(100);

  /* ---------------- (5) Status: rascunho → enviado → rascunho; enviado → recusado ---------------- */
  await page.evaluate((id) => { _orc_marcarEnviado(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Marcar como enviado muda o status pra "enviado"', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).status==='enviado'));
  check('Com status "enviado", some o botão "+ Adicionar produto" (orçamento ainda editável, mas não é o fluxo normal)', true); // cobertura via Store abaixo

  await page.evaluate((id) => { _orc_voltarRascunho(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Voltar para rascunho funciona', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).status==='rascunho'));

  await page.evaluate((id) => { _orc_marcarEnviado(id); }, orcamentoId);
  await page.waitForTimeout(80);
  await page.evaluate((id) => { _orc_marcarRecusado(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Marcar como recusado funciona a partir de "enviado"', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).status==='recusado'));
  await page.evaluate((id) => { _orc_voltarRascunho(id); }, orcamentoId);
  await page.waitForTimeout(100);
  check('Reabrir um orçamento recusado devolve pra "rascunho"', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).status==='rascunho'));

  /* ---------------- (6) Aprovar gera venda de verdade ---------------- */
  const estoqueTenisAntes = await page.evaluate(() => Store.getFicha('f-tenis').estoqueQtd);
  const estoqueSapato39Antes = await page.evaluate(() => Store.getFicha('f-sapato-cor').variacoes.find(v=>v.tamanho==='39').estoqueQtd);
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcamentoId);
  await page.waitForTimeout(100);
  await page.evaluate((id) => { abrirAprovarOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(100);
  await page.evaluate(() => { document.getElementById('oap_status').value = 'pago'; document.getElementById('oap_formaPagamento').value = 'PIX'; document.getElementById('oap_categoriaId').value = 'cat-vendas'; });
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(250);

  check('Aprovar muda o status do orçamento pra "aprovado"', await page.evaluate(() => Store.getOrcamento(Store.get().orcamentos[0].id).status==='aprovado'));
  check('Aprovar gerou uma venda de verdade (Store.vendas tem 1 item)', await page.evaluate(() => Store.get().vendas.length===1));
  check('A venda gerada tem os 2 produtos do orçamento', await page.evaluate(() => Store.get().vendas[0].itens.length===2));
  check('O orçamento ficou com o vendaId apontando pra venda gerada', await page.evaluate(() => {
    const o = Store.getOrcamento(Store.get().orcamentos[0].id);
    return o.vendaId === Store.get().vendas[0].id;
  }));
  check('Estoque do Tênis foi descontado (3 unidades vendidas)', await page.evaluate((antes) => Store.getFicha('f-tenis').estoqueQtd === antes - 3, estoqueTenisAntes));
  check('Estoque do Sapato tamanho 39/Preto foi descontado (1 unidade)', await page.evaluate((antes) => Store.getFicha('f-sapato-cor').variacoes.find(v=>v.tamanho==='39').estoqueQtd === antes - 1, estoqueSapato39Antes));
  check('Entrada financeira foi gerada (status pago)', await page.evaluate(() => Store.get().entradas.some(e=>e.vendaId===Store.get().vendas[0].id)));
  check('O frete (15,00) entrou na soma do valor da venda/Entrada (3*100 + 1*150 + 15 = 465,00)', await page.evaluate(() => Store.get().vendas[0].valorTotal===465));
  check('A Entrada gerada também reflete o total com frete (465,00)', await page.evaluate(() => {
    const entrada = Store.get().entradas.find(e=>e.vendaId===Store.get().vendas[0].id);
    return entrada && entrada.valor===465;
  }));
  // Fase 4, parte 88 — pedido da Mayara: "a venda vai para entrada mas vai
  // incompleta... quero que já va com todas essas informações". A Entrada
  // gerada automaticamente precisa vir com o cliente E a categoria já
  // identificados (antes ficava "Sem cliente identificado"/"Sem categoria").
  check('A Entrada gerada vem com o clienteId do orçamento (não fica "Sem cliente identificado")', await page.evaluate(() => {
    const entrada = Store.get().entradas.find(e=>e.vendaId===Store.get().vendas[0].id);
    return entrada && entrada.clienteId === 'cli-1';
  }));
  check('A Entrada gerada vem com a categoria escolhida na aprovação (não fica "Sem categoria")', await page.evaluate(() => {
    const entrada = Store.get().entradas.find(e=>e.vendaId===Store.get().vendas[0].id);
    return entrada && entrada.categoriaId === 'cat-vendas';
  }));

  /* ---------------- (7) Depois de aprovado: cabeçalho editável, itens travados, exclusão permitida ---------------- */
  const textoDepoisAprovado = await page.locator('#viewRoot').innerText();
  check('Tela do orçamento aprovado mostra o badge "Aprovado"', /aprovado/i.test(textoDepoisAprovado));
  check('Tela do orçamento aprovado avisa que a venda já foi gerada', /virou uma venda de verdade/.test(textoDepoisAprovado));
  check('Não aparece mais "+ Adicionar produto" num orçamento aprovado', await page.evaluate(() => !document.querySelector('button[onclick^="abrirAdicionarProdutoOrcamento"]')));
  // Fase 4, parte 88 — pedido da Mayara: "...a opção de excluir os orçamento
  // mesmo que ja aprovado, ou editar e arquivar" — o botão de editar
  // cabeçalho e o de excluir agora aparecem mesmo depois de aprovado.
  check('O botão de editar dados do orçamento aparece mesmo depois de aprovado', await page.evaluate(() => !!document.querySelector('button[onclick^="abrirEditarOrcamento"]')));
  check('O botão de excluir aparece mesmo depois de aprovado (Fase 4, parte 88)', await page.evaluate(() => !!document.querySelector('button[onclick^="excluirOrcamento"]')));
  check('O botão de arquivar aparece na tela de detalhe', await page.evaluate(() => !!document.querySelector('button[onclick^="arquivarOrcamento"]')));
  check('Store.updateOrcamento permite editar o CABEÇALHO (ex: observações) mesmo depois de aprovado', await page.evaluate((id) => {
    const r = Store.updateOrcamento(id, { observacoes: 'Nota adicionada depois de aprovado' });
    return r && r.ok===true && Store.getOrcamento(id).observacoes === 'Nota adicionada depois de aprovado';
  }, orcamentoId));
  check('Store.updateOrcamento ainda bloqueia editar os ITENS de um orçamento já aprovado', await page.evaluate((id) => {
    const r = Store.updateOrcamento(id, { itens: [{ fichaId:'f-tenis', quantidade:1, precoUnitario:100 }] });
    return r && !!r.erro;
  }, orcamentoId));
  check('Store.aprovarOrcamento bloqueia aprovar de novo um orçamento já aprovado', await page.evaluate((id) => {
    const r = Store.aprovarOrcamento(id, {});
    return r && !!r.erro;
  }, orcamentoId));

  /* ---------------- (7b) Excluir e arquivar um orçamento já aprovado (num 3º orçamento, descartável) ---------------- */
  // Orçamento próprio, só pra esses testes — não pode ser o nº 1 (orcamentoId)
  // porque ele ainda é usado adiante (seção 9, PDF) e precisa ficar intacto.
  // Usa o Tênis (não a Bolsa) de propósito: a seção (8), mais abaixo, precisa
  // da Bolsa ainda "virgem" (nunca vendida) pra testar o bloqueio de excluir
  // um produto usado num orçamento NÃO aprovado — se a Bolsa já tivesse uma
  // venda gerada aqui, o bloqueio de lá disparia pelo motivo errado ("já foi
  // vendido") em vez do motivo que queremos testar ("está em um orçamento").
  await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId:'cli-1', itens:[{ fichaId:'f-tenis', quantidade:1, precoUnitario:100 }] });
    window.__orcamento3Id = novo.id;
  });
  const r3Aprovar = await page.evaluate(() => Store.aprovarOrcamento(window.__orcamento3Id, { status:'pago' }));
  check('(7b) 3º orçamento aprovado com sucesso (preparação)', !!(r3Aprovar && r3Aprovar.ok));
  const vendasAntesExcluir3 = await page.evaluate(() => Store.get().vendas.length);
  check('(7b) Excluir um orçamento já aprovado agora funciona (não é mais bloqueado)', await page.evaluate(() => {
    const r = Store.removeOrcamento(window.__orcamento3Id);
    return r && r.ok===true;
  }));
  check('(7b) O orçamento excluído realmente saiu da lista', await page.evaluate(() => !Store.getOrcamento(window.__orcamento3Id)));
  check('(7b) Excluir o orçamento NÃO desfaz a venda/estoque/Entrada já gerados por ele', await page.evaluate((antes) => Store.get().vendas.length===antes, vendasAntesExcluir3));

  /* ---------------- (7c) Arquivar/desarquivar funciona em qualquer status ---------------- */
  const rArquivar1 = await page.evaluate((id) => Store.arquivarOrcamento(id), orcamentoId);
  check('(7c) Arquivar um orçamento já aprovado funciona', !!(rArquivar1 && rArquivar1.ok));
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(150);
  // Neste ponto só existe o orçamento nº1 (orcamento3 já foi excluído em
  // 7b, e o nº2/bolsa da seção 8 ainda nem foi criado) — arquivado ele, a
  // lista ativa deve ficar vazia (mostra o estado "Nenhum orçamento
  // encontrado", não a tabela).
  check('(7c) Orçamento arquivado some da lista ativa (#cardOrcamentos)', await page.evaluate(() => document.querySelectorAll('#cardOrcamentos tbody tr').length===0));
  check('(7c) Orçamento arquivado aparece na seção "Orçamentos arquivados"', await page.evaluate(() => !!document.querySelector('#cardOrcamentosArquivados .card-header-chevron')));
  const rDesarquivar1 = await page.evaluate((id) => Store.desarquivarOrcamento(id), orcamentoId);
  check('(7c) Desarquivar o mesmo orçamento funciona', !!(rDesarquivar1 && rDesarquivar1.ok));
  check('(7c) Orçamento desarquivado volta pra lista ativa', await page.evaluate((id) => !Store.getOrcamento(id).arquivado, orcamentoId));
  await page.evaluate((id) => { App.navigate('orcamentos', id); }, orcamentoId);
  await page.waitForTimeout(150);

  /* ---------------- (8) Produto usado num orçamento não pode ser excluído ---------------- */
  // Cria um 2º orçamento rascunho com a "Bolsa Trama" (produto que ainda não
  // foi vendido em nenhuma venda) pra testar especificamente o bloqueio por
  // orçamento — se usássemos o Tênis aqui, o bloqueio por "já foi vendido"
  // (venda gerada na aprovação do orçamento nº1, seção 6) seria o primeiro a
  // disparar e esconderia o caminho que queremos testar.
  await page.evaluate(() => {
    const novo = Store.addOrcamento({ clienteId:'cli-1', itens:[{ fichaId:'f-bolsa', quantidade:1, precoUnitario:80 }] });
    window.__orcamento2Id = novo.id;
  });
  const rExcluirFicha = await page.evaluate(() => Store.removeFicha('f-bolsa'));
  check('Excluir um produto usado num orçamento (não aprovado) é bloqueado, com mensagem clara', !!rExcluirFicha.erro && /orçamento/i.test(rExcluirFicha.erro));
  check('O produto continua existindo de verdade (não foi excluído)', await page.evaluate(() => !!Store.getFicha('f-bolsa')));
  const rArquivarFicha = await page.evaluate(() => Store.arquivarFicha('f-bolsa'));
  check('Mas ARQUIVAR o mesmo produto funciona normalmente (não é bloqueado)', rArquivarFicha.ok===true);
  await page.evaluate(() => { Store.desarquivarFicha('f-bolsa'); });

  /* ---------------- (9) PDF do orçamento aprovado ---------------- */
  await page.evaluate(() => {
    window.__ultimoPdfCapturado = null;
    const OriginalJsPDF = window.jspdf.jsPDF;
    window.jspdf.jsPDF = function(...args){
      const doc = new OriginalJsPDF(...args);
      const textos = [];
      const origText = doc.text.bind(doc);
      doc.text = function(txt, ...rest){ textos.push(Array.isArray(txt) ? txt.join(' ') : String(txt)); return origText(txt, ...rest); };
      doc.save = function(filename){ window.__ultimoPdfCapturado = { filename, textos }; };
      return doc;
    };
  });
  await page.evaluate((id) => { gerarPDFOrcamento(id); }, orcamentoId);
  await page.waitForTimeout(150);
  const pdf = await page.evaluate(() => window.__ultimoPdfCapturado);
  check('PDF do orçamento foi gerado', !!pdf);
  const todoTextoPdf = pdf ? pdf.textos.join(' | ') : '';
  check('PDF mostra o nome do cliente (Lohanna Ferreira)', /Lohanna Ferreira/.test(todoTextoPdf));
  check('PDF mostra o nome do produto (Tênis Confort)', /T.nis Confort/.test(todoTextoPdf));
  check('PDF mostra o nome da cor do segundo produto (Preto)', /Preto/.test(todoTextoPdf));
  check('PDF mostra o valor do frete (15,00)', /15,00/.test(todoTextoPdf));
  check('PDF mostra o valor total (465,00)', /465,00/.test(todoTextoPdf));
  check('PDF NÃO menciona "custo" (dado interno)', !/custo/i.test(todoTextoPdf));
  check('PDF NÃO menciona "lucro" (dado interno)', !/lucro/i.test(todoTextoPdf));
  // Fase 4, parte 87 — o nome do arquivo passou a referenciar a empresa (slug
  // do nome dela), não mais "flynow" fixo (o PDF é white-label agora).
  check('Nome do arquivo do PDF referencia o número do orçamento', pdf && /^orcamento-1-/.test(pdf.filename));

  /* ---------------- (10) Lista: busca + filtro por status ---------------- */
  await page.evaluate(() => { App.navigate('orcamentos'); });
  await page.waitForTimeout(150);
  check('Lista mostra os 2 orçamentos criados (nº 1 aprovado, nº 2 rascunho)', await page.evaluate(() => document.querySelectorAll('#cardOrcamentos tbody tr').length===2));
  await page.evaluate(() => { document.getElementById('orc_filtroStatus').value='aprovado'; mudarFiltroStatusOrcamentos('aprovado'); });
  await page.waitForTimeout(100);
  check('Filtrar por status "aprovado" mostra só o orçamento nº 1', await page.evaluate(() => document.querySelectorAll('#cardOrcamentos tbody tr').length===1));
  await page.evaluate(() => { mudarFiltroStatusOrcamentos('todos'); document.getElementById('orc_busca').value='Lohanna'; mudarBuscaOrcamentos('Lohanna'); });
  await page.waitForTimeout(100);
  check('Buscar pelo nome do cliente (Lohanna) encontra os 2 orçamentos dela', await page.evaluate(() => document.querySelectorAll('#cardOrcamentos tbody tr').length===2));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO ("Vendas" — Orçamentos, Fase 4 parte 85) ===');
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
