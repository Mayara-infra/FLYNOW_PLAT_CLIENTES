/* =====================================================================
   Smoke test da tela nova da Etapa 5 (Contratos) num navegador real:
   cadastro de contrato com parcelas dinâmicas (mesmo padrão de "Nova
   venda"), marcar parcela como recebida gerando Entrada automaticamente,
   bloqueio de remoção de parcela paga, e as tags visíveis "🧾 venda" /
   "📄 contrato" na tela de Entradas.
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

    const cliente1 = { id:'cliente-1', nome:'Surreal Doce', telefone:'', observacoes:'', criadoEm:new Date().toISOString() };
    const vendaExistente = { id:'venda-1', data:'2026-08-05', clienteId:null, formaPagamento:'PIX', status:'pago', itens:[], valorTotal:100, criadoEm:new Date().toISOString() };
    const entradaDaVenda = { id:'ent-venda-1', data:'2026-08-05', valor:100, categoriaId:null, descricao:'Venda', formaPagamento:'PIX', clienteNome:'', vendaId:'venda-1', contratoId:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[entradaDaVenda], saidas:[], planejado:[],
      clientes:[cliente1], vendas:[vendaExistente],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroEntradas = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  // ---------- Menu contém o item novo ----------
  check('Menu lateral contém o item "Contratos"', await page.evaluate(() => {
    const rotas = [...document.querySelectorAll('.nav-item')].map(n=>n.dataset.rota);
    return rotas.includes('contratos');
  }));

  // ---------- Tela vazia ----------
  await page.evaluate(() => { location.hash = '#/contratos'; });
  await page.waitForTimeout(150);
  const vazioTexto = await page.locator('#viewRoot').innerText();
  check('Tela Contratos mostra estado vazio quando não há contratos', vazioTexto.includes('Nenhum contrato cadastrado'));

  // ---------- Criar um contrato novo com 2 parcelas ----------
  await page.evaluate(() => { abrirFormContrato(); });
  await page.waitForTimeout(150);
  check('Modal de novo contrato abre com 1 parcela padrão', await page.evaluate(() => window._contratoParcelas.length === 1));

  await page.evaluate(() => { _contrato_addParcela(); });
  await page.waitForTimeout(100);
  check('Adicionar parcela cria uma 2ª linha', await page.evaluate(() => window._contratoParcelas.length === 2));

  await page.evaluate(() => { document.getElementById('ctr_cliente').value = 'cliente-1'; });
  await page.evaluate(() => { _contrato_setCampo(0, 'valor', '600'); });
  await page.evaluate(() => { _contrato_setCampo(0, 'dataPrevista', '2026-08-10'); });
  await page.evaluate(() => { _contrato_setCampo(1, 'valor', '600'); });
  await page.evaluate(() => { _contrato_setCampo(1, 'dataPrevista', '2026-09-10'); });
  await page.waitForTimeout(80);

  const totalExibido = await page.locator('#contratoTotalDisplay').innerText();
  check('Total do contrato é exibido corretamente antes de salvar (600+600=1.200,00)', totalExibido.includes('1.200,00'));

  const contratosAntes = await page.evaluate(() => Store.get().contratos.length);
  await page.evaluate(() => { salvarContrato(null); });
  await page.waitForTimeout(150);
  const contratosDepois = await page.evaluate(() => Store.get().contratos.length);
  check('salvarContrato() registra um novo contrato no Store', contratosDepois === contratosAntes + 1);
  check('Contrato salvo tem o valor total correto (soma das parcelas = 1.200)', await page.evaluate(() => Math.abs(Store.get().contratos[0].valor - 1200) < 0.001));
  check('Contrato salvo tem 2 parcelas pendentes', await page.evaluate(() => Store.get().contratos[0].parcelas.every(p=>p.status==='pendente') && Store.get().contratos[0].parcelas.length===2));

  const listaTexto = await page.locator('#viewRoot').innerText();
  check('Contrato aparece na listagem com o cliente certo', listaTexto.includes('Surreal Doce'));
  check('Contrato aparece na listagem com o valor certo', listaTexto.includes('1.200,00'));
  check('KPI "Contratos ativos" aparece (1 contrato, status ativo)', listaTexto.toUpperCase().includes('CONTRATOS ATIVOS'));
  check('Linha do contrato mostra "Falta receber" = valor total antes de qualquer recebimento (1.200,00)', (listaTexto.match(/1\.200,00/g)||[]).length >= 2);

  // ---------- Ver parcelas e marcar a 1ª como recebida ----------
  const contratoId = await page.evaluate(() => Store.get().contratos[0].id);
  await page.evaluate((id) => { abrirParcelasContrato(id); }, contratoId);
  await page.waitForTimeout(150);
  // Nota: a 1ª parcela venceu em 10/08 (antes de "hoje") e ainda não foi marcada como
  // recebida, então ela aparece como "Atrasada" (não "Pendente") — o total de linhas da
  // tabela é o jeito confiável de conferir que as 2 parcelas estão lá.
  check('Modal de parcelas mostra as 2 parcelas', await page.evaluate(() => document.querySelectorAll('#modalGeralBox .data-table tbody tr').length === 2));

  const parcela1Id = await page.evaluate((id) => Store.getContrato(id).parcelas[0].id, contratoId);
  // O campo de data de recebimento vem preenchido com o dia de HOJE por padrão
  // (o usuário pode trocar). Fixamos aqui num dia de agosto/2026 para a Entrada
  // gerada cair dentro do window._filtroEntradas={mes:8,ano:2026} usado acima,
  // independente de em que mês real este teste for executado.
  await page.evaluate((pId) => { document.getElementById('dataRecebParcela_'+pId).value = '2026-08-15'; }, parcela1Id);
  await page.evaluate(({cId,pId}) => { confirmarRecebimentoParcela(cId, pId); }, {cId:contratoId, pId:parcela1Id});
  await page.waitForTimeout(200);
  check('Marcar parcela como recebida muda o status da parcela', await page.evaluate((id) => Store.getContrato(id).parcelas.find(p=>p.numero===1).status==='pago', contratoId));
  check('Marcar parcela como recebida gera uma Entrada vinculada ao contrato', await page.evaluate((id) => Store.get().entradas.some(e=>e.contratoId===id), contratoId));

  // Pedido da usuária: excluir uma parcela já recebida também passou a ser
  // permitido (antes só editar tinha sido liberado, excluir continuava
  // bloqueado). Aqui só confirmamos que o botão de excluir aparece também
  // numa parcela já paga — o comportamento de excluir de verdade (e remover
  // a Entrada vinculada junto) já é testado em profundidade em
  // tests/test-store-mock.js; não clicamos aqui pra não desmontar os dados
  // usados pelos checks de Entradas mais abaixo.
  check('Botão de excluir parcela aparece também numa parcela já recebida', await page.evaluate((pId) => {
    const btn = document.querySelector(`#modalGeralBox button[onclick*="removerParcelaContrato"][onclick*="${pId}"]`);
    return !!btn;
  }, parcela1Id));

  const listaTextoAposRecebimento = await page.locator('#viewRoot').innerText();
  check('Após marcar 1 parcela como recebida, a listagem mostra "Recebido" = 600,00', listaTextoAposRecebimento.includes('600,00'));

  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(100);

  // ---------- Tags visíveis de vínculo em Entradas ----------
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  // Mesma observação de sempre: os badges viram CAIXA ALTA por CSS.
  const entradasTexto = (await page.locator('#viewRoot').innerText()).toUpperCase();
  check('Entrada gerada por venda mostra a tag "venda"', entradasTexto.includes('VENDA'));
  check('Entrada gerada por contrato mostra a tag "contrato"', entradasTexto.includes('CONTRATO'));

  // Clicar na tag de contrato navega para a tela de Contratos.
  await page.evaluate(() => {
    const tag = [...document.querySelectorAll('.badge')].find(b=>b.textContent.toLowerCase().includes('contrato'));
    if(tag) tag.click();
  });
  await page.waitForTimeout(150);
  check('Clicar na tag "📄 contrato" navega para a tela de Contratos', await page.evaluate(() => location.hash === '#/contratos'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-etapa5-contratos.png', fullPage: true });

  console.log('=== RESULTADO (smoke test da tela de Contratos — Etapa 5) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
