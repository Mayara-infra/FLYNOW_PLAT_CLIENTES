/* =====================================================================
   Ajuste de metodologia FLYNOW — testes de TELA (render). Cobre:

   PRODUTOS (render-precificacao.js)
   1. Tela de detalhe de Precificação mostra os novos campos editáveis:
      "Custo fixo rateado", "Posicionamento" e "Análise de mercado"
      (preço mínimo/máximo).
   2. Editar o custo fixo rateado atualiza o Store e o preço sugerido.
   3. Limpar o campo (voltar pro automático) funciona.
   4. Editar o posicionamento muda o preço sugerido.
   5. Preencher a análise de mercado mostra a frase de comparação.

   SERVIÇOS (render-servicos.js) — módulo novo
   6. Form de cadastro/edição tem os novos campos (tempo, valor hora,
      deslocamento, volume).
   7. Página de detalhe do serviço mostra "Insumos deste serviço" e
      reaproveita o modal "Adicionar insumo" de Produtos (mesmo padrão).
   8. Tela de Precificação lista produtos E serviços, cada um com seu
      link (o de serviço usa o prefixo "srv-").
   9. Detalhe de Precificação do serviço calcula e mostra o preço
      sugerido certo.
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

    const material = { id:'insumo-material', nome:'Material de limpeza', categoria:'Materiais', tipoOrigem:'comprado', unidadeCompra:'un', qtdComprada:1, valorPago:10, fornecedor:'', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, itensPreparo:[], criadoEm:new Date().toISOString(), historico:[] };
    const fichaBolo = {
      id:'ficha-bolo', nome:'Bolo de aniversário', categoria:'Doces', unidadeVenda:'1 unidade', tipoProduto:'fabricado',
      itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:8}, precoAtual:20, precoCompra:null,
      margemDesejadaPct:50, volumeVendidoMensal:100, custoFixoRateado:null, posicionamentoPct:0, precoMercadoMin:null, precoMercadoMax:null,
      avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, criadoEm:new Date().toISOString()
    };
    const servicoLimpeza = {
      id:'servico-limpeza', nome:'Limpeza pós-obra', valor:150, criadoEm:new Date().toISOString(),
      itens:[], tempoEstimadoHoras:2, valorHora:25, custoDeslocamento:15, volumeVendidoMensal:null,
      custoFixoRateado:8, margemDesejadaPct:40, posicionamentoPct:20, precoMercadoMin:null, precoMercadoMax:null
    };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[material], fichas:[fichaBolo],
      custosFixos:[ { id:'cf1', categoria:'Aluguel', descricao:'', valorMensal:1000, dataVencimento:null } ],
      taxas:[], notificacoes:[],
      categorias:[], categoriasProduto:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[],
      servicos:[servicoLimpeza], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ==================================================================
     PRODUTOS — Precificação
     ================================================================== */
  await page.evaluate(() => { App.navigate('precificacao', 'ficha-bolo'); });
  await page.waitForTimeout(150);

  let texto = await page.locator('.card').first().innerText();
  check('Tela de Precificação do produto mostra o campo "Custo fixo rateado"', /Custo fixo rateado/i.test(texto));
  check('Tela de Precificação do produto mostra o campo "Posicionamento"', /Posicionamento/i.test(texto));
  check('Tela de Precificação do produto mostra a seção "Análise de mercado"', /Análise de mercado/i.test(texto));
  // Rateio por faturamento esperado (ajuste de metodologia 2): custo fixo total
  // 1000, fichaBolo é a ÚNICA ficha com preço+volume preenchidos, então sua
  // fatia do faturamento é 100% => rateio automático = 1000/100 = 10 (mesmo
  // resultado do método antigo neste caso de uma única ficha).
  check('Rateio automático mostrado é 1000/100 = 10,00 (única ficha com preço e volume)', /10,00/.test(texto));
  // custoBaseParaMargem = 8 (custosAdicionais.outros) + 10 (fixo automático) = 18; margem 50% => 27.
  check('Preço sugerido inicial (custo 8 + fixo automático 10, margem 50%) = R$ 27,00', /27,00/.test(texto));

  /* ---------- editar custo fixo rateado (override manual) ---------- */
  await page.fill('#pf_custofixo', '20');
  await page.dispatchEvent('#pf_custofixo', 'change');
  await page.waitForTimeout(150);
  check('Store: custoFixoRateado manual (20) foi salvo na ficha', await page.evaluate(() => Store.getFicha('ficha-bolo').custoFixoRateado === 20));
  texto = await page.locator('.card').first().innerText();
  // custoBaseParaMargem = 8+20=28; margem 50% => 42.
  check('Preço sugerido reflete o custo fixo manual (28 * 1,5 = R$ 42,00)', /42,00/.test(texto));

  /* ---------- voltar ao automático (limpar o campo) ---------- */
  await page.fill('#pf_custofixo', '');
  await page.dispatchEvent('#pf_custofixo', 'change');
  await page.waitForTimeout(150);
  check('Store: custoFixoRateado voltou a null (automático) ao limpar o campo', await page.evaluate(() => Store.getFicha('ficha-bolo').custoFixoRateado === null));

  /* ---------- posicionamento ---------- */
  await page.fill('#pf_posicionamento', '10');
  await page.dispatchEvent('#pf_posicionamento', 'change');
  await page.waitForTimeout(150);
  check('Store: posicionamentoPct (10) foi salvo na ficha', await page.evaluate(() => Store.getFicha('ficha-bolo').posicionamentoPct === 10));
  texto = await page.locator('.card').first().innerText();
  // custoBase = 8+10=18; margem 50% => 27; posicionamento +10% => 29,70.
  check('Preço sugerido reflete o posicionamento (27 * 1,1 = R$ 29,70)', /29,70/.test(texto));

  /* ---------- análise de mercado ---------- */
  await page.fill('#pf_precomercadomin', '25');
  await page.dispatchEvent('#pf_precomercadomin', 'change');
  await page.fill('#pf_precomercadomax', '35');
  await page.dispatchEvent('#pf_precomercadomax', 'change');
  await page.waitForTimeout(150);
  check('Store: precoMercadoMin/Max foram salvos na ficha', await page.evaluate(() => { const f=Store.getFicha('ficha-bolo'); return f.precoMercadoMin===25 && f.precoMercadoMax===35; }));
  texto = await page.locator('.card').first().innerText();
  check('Frase de comparação com a faixa de mercado aparece (preço 29,70 dentro de 25-35)', /dentro da faixa de mercado/i.test(texto));

  /* ---------- lista de Precificação (Produtos) segue funcionando ---------- */
  await page.evaluate(() => { App.navigate('precificacao'); });
  await page.waitForTimeout(150);
  texto = await page.locator('.card').first().innerText();
  check('Lista de Precificação mostra o produto', /Bolo de aniversário/i.test(texto));

  /* ==================================================================
     SERVIÇOS — cadastro com os novos campos
     ================================================================== */
  await page.evaluate(() => { App.navigate('servicos'); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { abrirFormServico(); });
  await page.waitForTimeout(150);
  let modalTexto = await page.locator('#modalGeralBox').innerText();
  check('Form de novo serviço tem o campo "Tempo estimado de execução"', /Tempo estimado de execução/i.test(modalTexto));
  check('Form de novo serviço tem o campo "Valor da hora"', /Valor da hora/i.test(modalTexto));
  check('Form de novo serviço tem o campo "Deslocamento"', /Deslocamento/i.test(modalTexto));
  check('Form de novo serviço tem o campo "Volume vendido por mês"', /Volume vendido por mês/i.test(modalTexto));

  await page.fill('#srv_nome', 'Instalação de ar-condicionado');
  await page.fill('#srv_valor', '300');
  await page.fill('#srv_tempo', '3');
  await page.fill('#srv_valorhora', '30');
  await page.fill('#srv_deslocamento', '20');
  await page.evaluate(() => { salvarServico(null); });
  await page.waitForTimeout(150);
  const novoServico = await page.evaluate(() => Store.get().servicos.find(s=>s.nome==='Instalação de ar-condicionado'));
  check('Novo serviço foi criado com os campos de precificação preenchidos', novoServico && novoServico.tempoEstimadoHoras===3 && novoServico.valorHora===30 && novoServico.custoDeslocamento===20);

  /* ==================================================================
     SERVIÇOS — detalhe (insumos reaproveitando o modal de Produtos)
     ================================================================== */
  await page.evaluate(() => { App.navigate('servicos', 'servico-limpeza'); });
  await page.waitForTimeout(150);
  texto = await page.locator('.card').first().innerText();
  check('Detalhe do serviço mostra "Insumos deste serviço"', /Insumos deste serviço/i.test(texto));

  await page.evaluate(() => { abrirAdicionarInsumoFicha('servico-limpeza', undefined, 'servico'); });
  await page.waitForTimeout(150);
  modalTexto = await page.locator('#modalGeralBox').innerText();
  check('Modal "Adicionar insumo" abre para o serviço (mesma interface de Produtos)', modalTexto.includes('Limpeza pós-obra'));

  await page.selectOption('#ai_insumo', 'insumo-material');
  await page.waitForTimeout(80);
  await page.fill('#ai_qtd', '2');
  await page.selectOption('#ai_unidade', 'un');
  await page.waitForTimeout(80);
  await page.evaluate(() => { confirmarAdicionarInsumo('servico-limpeza', 'servico'); });
  await page.waitForTimeout(150);
  check('Insumo foi adicionado ao SERVIÇO (não à ficha) via Store.addItemServico', await page.evaluate(() => Store.getServico('servico-limpeza').itens.length === 1));
  check('Modal continua aberto depois de adicionar (mesmo padrão de Produtos)', await page.evaluate(() => document.getElementById('modalGeral').classList.contains('open')));
  await page.evaluate(() => { Modal.closeCustom(); App.rerender(); });
  await page.waitForTimeout(150);

  /* ==================================================================
     PRECIFICAÇÃO — lista com Produtos e Serviços, e detalhe do serviço
     ================================================================== */
  await page.evaluate(() => { App.navigate('precificacao'); });
  await page.waitForTimeout(150);
  texto = await page.evaluate(() => document.body.innerText);
  check('Lista de Precificação também mostra a seção "Precificação por serviço"', /Precificação por serviço/i.test(texto));
  check('Lista de Precificação por serviço mostra "Limpeza pós-obra"', /Limpeza pós-obra/i.test(texto));

  await page.evaluate(() => { App.navigate('precificacao', 'srv-servico-limpeza'); });
  await page.waitForTimeout(150);
  texto = await page.locator('.card').first().innerText();
  check('Detalhe de Precificação do serviço abre pelo id com prefixo "srv-"', texto.includes('Limpeza pós-obra'));
  check('Mostra o custo de mão de obra', /Mão de obra/i.test(texto));
  check('Mostra o custo de deslocamento', /Deslocamento/i.test(texto));
  // insumo(2un*10=20) + mão de obra(2h*25=50) + deslocamento(15) = 85 variável; + custoFixoRateado manual(8) = 93; margem 40% => 130,20; posicionamento +20% => 156,24.
  check('Preço sugerido do serviço calculado certo (R$ 156,24)', /156,24/.test(texto));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste de metodologia — Precificação: Produtos + Serviços — Tela) ===');
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  if(pageErrors.length) console.log('Erros de página:', pageErrors);
  await browser.close();
  process.exit(allOk ? 0 : 1);
})();
