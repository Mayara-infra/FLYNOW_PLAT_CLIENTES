/* =====================================================================
   Teste de lógica do Store contra um Supabase FALSO (em memória).
   Não testa rede/RLS reais (isso só dá para testar com um projeto
   Supabase de verdade) — mas valida que a lógica de mapeamento de
   campos, cascata de recálculo, histórico e notificações está correta
   antes de conectar num banco real.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const toastLog = [];
const db = { companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[], custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[], contratos_parcelas:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[], orcamentos:[], orcamentos_itens:[] };
db.companies['company-teste'] = { id:'company-teste', nome:'Donana Lanchonete', faturamento_medio_mensal: 15000 };

function matchEq(rows, field, value){ return rows.filter(r=>r[field]===value); }

// Permite simular, em um teste específico, um erro "de verdade" vindo do Supabase
// (RLS, constraint, rede etc.) numa próxima chamada de insert/update — usado para
// testar que o toast de erro mostra o detalhe técnico (ver _detalheErro em store.js).
// Formato: { table:'entradas', op:'insert', error:{message:'...', code:'42501'} }
db.__forcarErro = null;
function _consumirErroForcado(table, op){
  if(db.__forcarErro && db.__forcarErro.table===table && db.__forcarErro.op===op){
    const err = db.__forcarErro.error;
    db.__forcarErro = null;
    return err;
  }
  return null;
}

function builder(table){
  const state = { filters: [], single:false };
  const self = {
    select(){ return self; },
    eq(field, value){ state.filters.push([field,value]); return self; },
    order(){ return self; },
    limit(){ return self; },
    single(){ state.single = true; return self; },
    insert(row){
      const erroForcado = _consumirErroForcado(table, 'insert');
      if(erroForcado) return Promise.resolve({ data:null, error: erroForcado });
      const rows = Array.isArray(row) ? row : [row];
      rows.forEach(r=>db[table].push(r));
      return Promise.resolve({ data: rows, error: null });
    },
    update(patch){
      return {
        eq(field, value){
          const erroForcado = _consumirErroForcado(table, 'update');
          if(erroForcado) return Promise.resolve({ data:null, error: erroForcado });
          if(table==='companies'){
            Object.assign(db.companies[value], patch);
            return Promise.resolve({ data:[db.companies[value]], error:null });
          }
          db[table].filter(r=>r[field]===value).forEach(r=>Object.assign(r, patch));
          return Promise.resolve({ data: db[table].filter(r=>r[field]===value), error: null });
        }
      };
    },
    delete(){
      return {
        eq(field, value){
          db[table] = db[table].filter(r=>r[field]!==value);
          return Promise.resolve({ data:[], error:null });
        }
      };
    },
    upsert(rows){
      // Suporta tanto upsert de 1 linha (metas/reservas/planejado, sempre com "id")
      // quanto upsert em lote de várias linhas sem "id" (caixinhas, casadas por
      // company_id+tipo) — mesma flexibilidade do supabase-js real.
      const lista = Array.isArray(rows) ? rows : [rows];
      lista.forEach(row=>{
        let idx = -1;
        if(row.id!=null){
          idx = db[table].findIndex(r=>r.id===row.id);
        }else if('tipo' in row && 'company_id' in row){
          idx = db[table].findIndex(r=>r.company_id===row.company_id && r.tipo===row.tipo);
        }
        if(idx>=0) db[table][idx] = Object.assign({}, db[table][idx], row);
        else db[table].push(row);
      });
      return Promise.resolve({ data: lista, error: null });
    },
    then(resolve, reject){
      let rows = db[table];
      if(table==='companies'){
        const filt = state.filters.find(f=>f[0]==='id');
        const row = filt ? db.companies[filt[1]] : null;
        return Promise.resolve(resolve({ data: row, error: row?null:{message:'not found'} }));
      }
      state.filters.forEach(([f,v])=>{ rows = matchEq(rows, f, v); });
      if(state.single) return Promise.resolve(resolve({ data: rows[0]||null, error: rows[0]?null:{message:'not found'} }));
      return Promise.resolve(resolve({ data: rows, error: null }));
    }
  };
  return self;
}

// Elemento #toast único e estável (o mock antigo devolvia um objeto NOVO a cada
// chamada de getElementById, então o showToast() de verdade — definido em
// js/utils.js, que sobrescreve a função showToast do sandbox assim que o
// arquivo é carregado — nunca deixava rastro nenhum pra testar; por isso o
// toastLog abaixo, apesar de continuar existindo, nunca era realmente
// preenchido). Com um objeto único e reutilizado, dá pra inspecionar
// __toastEl.textContent/className depois de uma ação para saber o que
// apareceu de verdade na tela.
const toastEl = { className:'', textContent:'', _timer:null };

const sandbox = {
  console,
  window: {},
  crypto: { randomUUID: () => nodeCrypto.randomUUID() },
  document: {
    getElementById(id){
      if(id==='toast') return toastEl;
      return null;
    }
  },
  showToast: (msg, tipo)=>{ toastLog.push({msg, tipo}); },
  supabaseClient: {
    from: (table)=>builder(table),
    // Mock simples do Storage do Supabase, só o suficiente para testar
    // Store.uploadFotoProduto (Catálogo Online) sem
    // precisar de rede/projeto real — não simula erro de upload aqui (isso
    // é testado à parte, forçando sb.storage ausente).
    storage: {
      from(bucket){
        return {
          upload(caminho, _file, _opts){ return Promise.resolve({ data:{path:caminho}, error:null }); },
          getPublicUrl(caminho){ return { data: { publicUrl: `https://fake.supabase.co/storage/v1/object/public/${bucket}/${caminho}` } }; },
          remove(_caminhos){ return Promise.resolve({ data:[], error:null }); }
        };
      }
    }
  },
  Auth: { state: { companyId: 'company-teste', empresaNome: 'Donana Lanchonete' } },
  Promise, setTimeout, clearTimeout
};
sandbox.window.crypto = sandbox.crypto;
const context = vm.createContext(sandbox);

function loadInContext(file){
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
  vm.runInContext(code, context, { filename: file });
}
loadInContext('utils.js');
loadInContext('calculos.js');
loadInContext('store.js');

const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await Store.init();
  check('Store.init() carregou meta.empresa da tabela companies', Store.get().meta.empresa === 'Donana Lanchonete');
  check('Store.init() carregou faturamento médio', Store.get().meta.faturamentoMedioMensal === 15000);

  const flush = () => new Promise(r=>setTimeout(r,0));

  const farinha = Store.addInsumo({ nome:'Farinha de trigo', categoria:'Alimentos', unidadeCompra:'kg', qtdComprada:1, valorPago:5, fornecedor:'Fornecedor A' });
  check('addInsumo retorna objeto com id', !!farinha.id);
  await flush();
  check('addInsumo grava linha em insumos (fake db)', __db.insumos.some(i=>i.id===farinha.id));
  check('addInsumo grava histórico inicial', __db.insumos_historico_precos.some(h=>h.insumo_id===farinha.id));
  check('custo por unidade de compra correto (R$5/kg)', Math.abs(Calc.custoPorUnidadeCompra(farinha) - 5) < 0.001);

  const salgado = Store.addFicha({ nome:'Salgado de frango' });
  Store.addItemFicha(salgado.id, { insumoId: farinha.id, qtdUtilizada: 500, unidadeUso: 'g' });
  check('ficha criada com 1 item', Store.getFicha(salgado.id).itens.length === 1);
  await flush();
  check('item da ficha gravado no banco falso', __db.fichas_tecnicas_itens.some(it=>it.ficha_id===salgado.id));

  const notifAntes = Store.get().notificacoes.length;
  Store.updateInsumo(farinha.id, { valorPago: 6 });
  await flush();
  const fichaAtualizada = Store.getFicha(salgado.id);
  check('histórico do insumo tem 2 entradas (não apagou a anterior)', Store.getInsumo(farinha.id).historico.length === 2);
  check('ficha foi marcada com avisoCustoAlterado', fichaAtualizada.avisoCustoAlterado === true);
  check('notificação de variação de preço foi criada', Store.get().notificacoes.length === notifAntes + 1);
  const notif = Store.get().notificacoes[0];
  check('mensagem cita variação de +20% e 1 produto', /variação de \\+20\\.0%/.test(notif.mensagem) && /1 produto\\(s\\)/.test(notif.mensagem));
  check('notificação gravada no banco falso', __db.notificacoes.some(n=>n.id===notif.id));

  Store.confirmarRevisaoCusto(salgado.id);
  await flush();
  check('aviso de custo alterado foi limpo', Store.getFicha(salgado.id).avisoCustoAlterado === false);
  check('aviso limpo persistido no banco falso', __db.fichas_tecnicas.find(f=>f.id===salgado.id).aviso_custo_alterado === false);

  const cf = Store.addCustoFixo({ categoria:'Aluguel', valorMensal: 1200 });
  await flush();
  check('custo fixo gravado', __db.custos_fixos.some(c=>c.id===cf.id));
  const taxa = Store.addTaxa({ nome:'Simples Nacional', percentual: 6 });
  await flush();
  check('taxa gravada', __db.taxas.some(t=>t.id===taxa.id));

  const remocao = Store.removeInsumo(farinha.id);
  check('remoção de insumo em uso é bloqueada', !!remocao.erro);

  Store.removeItemFicha(salgado.id, Store.getFicha(salgado.id).itens[0].id);
  await flush();
  const remocao2 = Store.removeInsumo(farinha.id);
  await flush();
  check('remoção de insumo sem uso funciona', remocao2.ok === true);
  check('insumo removido do banco falso', !__db.insumos.some(i=>i.id===farinha.id));

  // ---------------- Etapa 2: categorias / entradas / saídas / planejado ----------------
  const catVendas = Store.addCategoria({ nome:'Vendas balcão', tipo:'entrada' });
  const catAluguel = Store.addCategoria({ nome:'Aluguel', tipo:'saida' });
  await flush();
  check('addCategoria grava categoria de entrada', __db.categorias.some(c=>c.id===catVendas.id && c.tipo==='entrada'));
  check('addCategoria grava categoria de saída', __db.categorias.some(c=>c.id===catAluguel.id && c.tipo==='saida'));

  const entrada1 = Store.addEntrada({ data:'2026-08-05', valor:150, categoriaId: catVendas.id, formaPagamento:'PIX', clienteNome:'Cliente balcão', descricao:'Venda do dia' });
  const entrada2 = Store.addEntrada({ data:'2026-08-12', valor:250, categoriaId: catVendas.id, formaPagamento:'Dinheiro' });
  await flush();
  check('addEntrada retorna objeto com id', !!entrada1.id);
  check('addEntrada grava no banco falso', __db.entradas.filter(e=>e.company_id==='company-teste').length === 2);
  check('valor da entrada gravado corretamente', __db.entradas.find(e=>e.id===entrada1.id).valor === 150);

  const saida1 = Store.addSaida({ data:'2026-08-10', valor:1200, categoriaId: catAluguel.id, formaPagamento:'Boleto', fornecedor:'Imobiliária X' });
  await flush();
  check('addSaida grava no banco falso', __db.saidas.some(s=>s.id===saida1.id));

  const resumoAgosto = Calc.resumoMovimentacaoMes(Store.get().entradas, Store.get().saidas, 8, 2026);
  check('resumoMovimentacaoMes soma entradas do mês corretamente (150+250=400)', Math.abs(resumoAgosto.totalEntradas - 400) < 0.001);
  check('resumoMovimentacaoMes soma saídas do mês corretamente (1200)', Math.abs(resumoAgosto.totalSaidas - 1200) < 0.001);
  check('resumoMovimentacaoMes calcula saldo corretamente (400-1200=-800)', Math.abs(resumoAgosto.saldo - (-800)) < 0.001);

  Store.definirPlanejado(catVendas.id, 8, 2026, 500);
  Store.definirPlanejado(catAluguel.id, 8, 2026, 1200);
  await flush();
  check('definirPlanejado grava valor estimado no banco falso', __db.planejado.length === 2);
  check('getPlanejado encontra o valor definido', Store.getPlanejado(catVendas.id, 8, 2026).valorEstimado === 500);

  // Redefinir o mesmo planejado (categoria/mês/ano) deve fazer UPSERT, não duplicar linha.
  Store.definirPlanejado(catVendas.id, 8, 2026, 600);
  await flush();
  check('definirPlanejado em cima do mesmo período faz upsert (não duplica)', __db.planejado.filter(p=>p.categoria_id===catVendas.id && p.mes===8 && p.ano===2026).length === 1);
  check('definirPlanejado upsert atualizou o valor (500 -> 600)', Store.getPlanejado(catVendas.id, 8, 2026).valorEstimado === 600);

  const pxr = Calc.planejadoXRealizado(Store.get(), 8, 2026);
  const linhaVendas = pxr.find(l=>l.categoria.id===catVendas.id);
  const linhaAluguel = pxr.find(l=>l.categoria.id===catAluguel.id);
  check('planejadoXRealizado calcula realizado de entradas corretamente', Math.abs(linhaVendas.realizado - 400) < 0.001);
  check('planejadoXRealizado calcula diferença corretamente (400-600=-200)', Math.abs(linhaVendas.diferenca - (-200)) < 0.001);
  check('planejadoXRealizado calcula realizado de saídas corretamente', Math.abs(linhaAluguel.realizado - 1200) < 0.001);
  check('planejadoXRealizado bate estimado de saída (diferença = 0)', Math.abs(linhaAluguel.diferenca - 0) < 0.001);

  // ---------------- Cartões de crédito + Compras no cartão (pedido da usuária) ----------------
  const cartaoNubank = Store.addCartao({ nome:'Nubank PJ' });
  await flush();
  check('addCartao grava no banco falso', __db.cartoes.some(c=>c.id===cartaoNubank.id));

  Store.updateCartao(cartaoNubank.id, { nome:'Nubank PJ (renomeado)' });
  await flush();
  check('updateCartao grava o novo nome no banco falso', __db.cartoes.find(c=>c.id===cartaoNubank.id).nome === 'Nubank PJ (renomeado)');

  // Compra de 05/08/2026, dia de pagamento 10 (ainda não passou no dia 5 -> 1ª
  // parcela cai no mesmo mês da compra), em 3x de um valor que não divide exato
  // (testa o arredondamento ficando na última parcela).
  const compraNotebook = Store.addCompraCartao({
    cartaoId: cartaoNubank.id, categoriaId: catAluguel.id, item:'Notebook novo', fornecedor:'Loja X',
    valorTotal: 100, parcelas: 3, diaPagamento: 10, dataCompra: '2026-08-05'
  });
  await flush();
  check('addCompraCartao grava no banco falso', __db.compras_cartao.some(c=>c.id===compraNotebook.id));

  const parcelasNotebook = Calc.parcelasCompraCartao(compraNotebook);
  check('parcelasCompraCartao gera 1 parcela por mês contratado (3)', parcelasNotebook.length === 3);
  check('1ª parcela cai no mês da compra (dia de pagamento 10 ainda não passou no dia 5)', parcelasNotebook[0].mes === 8 && parcelasNotebook[0].ano === 2026);
  check('2ª e 3ª parcelas vêm nos meses seguintes (set/out de 2026)', parcelasNotebook[1].mes === 9 && parcelasNotebook[2].mes === 10);
  check('soma das parcelas bate exatamente com o valor total (100)', Math.abs(parcelasNotebook.reduce((s,p)=>s+p.valor,0) - 100) < 0.001);
  check('o resto do arredondamento (1 centavo) fica na última parcela (33.34)', Math.abs(parcelasNotebook[2].valor - 33.34) < 0.001);

  const pxrComCartao = Calc.planejadoXRealizado(Store.get(), 8, 2026);
  const linhaAluguelComCartao = pxrComCartao.find(l=>l.categoria.id===catAluguel.id);
  check('planejadoXRealizado soma a parcela do cartão em cima do planejado manual (1200+33.33≈1233.33)', Math.abs(linhaAluguelComCartao.estimado - 1233.33) < 0.01);
  check('planejadoXRealizado expõe o valor manual e o previsto de cartão separados', Math.abs(linhaAluguelComCartao.estimadoManual - 1200) < 0.001 && Math.abs(linhaAluguelComCartao.previstoCartao - 33.33) < 0.01);

  // Dezembro/2026 não tem nenhuma parcela desta compra (só 3 meses: ago/set/out) — não pode inventar previsto.
  const pxrDezembro = Calc.planejadoXRealizado(Store.get(), 12, 2026);
  const linhaAluguelDezembro = pxrDezembro.find(l=>l.categoria.id===catAluguel.id);
  check('mês sem nenhuma parcela de cartão não soma nada extra ao planejado', !linhaAluguelDezembro || linhaAluguelDezembro.previstoCartao === 0);

  // Categoria SEM planejado manual, mas COM parcela de cartão: ainda deve aparecer
  // com um "estimado" (deixa de ser "não definido" na tela) — pedido explícito da
  // usuária ("já ficar cadastrado nos planejamentos dos meses").
  const catEscritorio = Store.addCategoria({ nome:'Materiais de escritório', tipo:'saida' });
  await flush();
  const compraImpressora = Store.addCompraCartao({
    cartaoId: cartaoNubank.id, categoriaId: catEscritorio.id, item:'Impressora', fornecedor:'',
    valorTotal: 60, parcelas: 1, diaPagamento: 20, dataCompra: '2026-09-01'
  });
  await flush();
  const linhaMateriais = Calc.planejadoXRealizado(Store.get(), 9, 2026).find(l=>l.categoria.id===catEscritorio.id);
  check('categoria sem planejado manual, mas com parcela de cartão, já aparece com estimado', !!linhaMateriais && linhaMateriais.estimadoManual === null && Math.abs(linhaMateriais.estimado - 60) < 0.001);

  // Editar a compra reorganiza o calendário inteiro sozinho (não existe uma lista
  // de parcelas gravada linha a linha pra sincronizar manualmente).
  Store.updateCompraCartao(compraImpressora.id, { valorTotal: 60, parcelas: 2, diaPagamento: 20, dataCompra:'2026-09-01', cartaoId: cartaoNubank.id, categoriaId: catEscritorio.id });
  await flush();
  check('updateCompraCartao persiste a mudança de nº de parcelas no banco falso', __db.compras_cartao.find(c=>c.id===compraImpressora.id).parcelas === 2);
  const parcelasImpressoraEditada = Calc.parcelasCompraCartao(Store.getCompraCartao(compraImpressora.id));
  check('editar a compra recalcula o calendário inteiro sozinho (agora 2 parcelas de 30)', parcelasImpressoraEditada.length === 2 && Math.abs(parcelasImpressoraEditada[0].valor - 30) < 0.001 && Math.abs(parcelasImpressoraEditada[1].valor - 30) < 0.001);

  Store.removeCartao(cartaoNubank.id);
  await flush();
  check('removeCartao remove do banco falso', !__db.cartoes.some(c=>c.id===cartaoNubank.id));
  check('remoção do cartão NÃO apaga as compras já lançadas nele (só desvincula, mesmo padrão de removeCliente)', Store.getCompraCartao(compraNotebook.id) && Store.getCompraCartao(compraNotebook.id).cartaoId === null);

  Store.removeCompraCartao(compraNotebook.id);
  await flush();
  check('removeCompraCartao remove do banco falso', !__db.compras_cartao.some(c=>c.id===compraNotebook.id));
  check('depois de remover a compra, a previsão some do Planejado x Realizado do mês', !Calc.planejadoXRealizado(Store.get(), 8, 2026).find(l=>l.categoria.id===catAluguel.id && l.previstoCartao>0));

  const remocaoCatEmUso = Store.removeCategoria(catVendas.id);
  check('removeCategoria bloqueia exclusão de categoria em uso (tem lançamentos)', !!remocaoCatEmUso.erro);

  const catSemUso = Store.addCategoria({ nome:'Categoria sem uso', tipo:'entrada' });
  await flush();
  const remocaoCatLivre = Store.removeCategoria(catSemUso.id);
  await flush();
  check('removeCategoria funciona para categoria sem nenhum lançamento/planejado', remocaoCatLivre.ok === true);
  check('categoria removida do banco falso', !__db.categorias.some(c=>c.id===catSemUso.id));

  /* ----------------------------------------------------------------
     Fase 4/parte 42 — Custos Fixos ligados a uma categoria de saída,
     somando automaticamente no Planejado (pedido: "quero que quando eu
     cadastre os custos fixos nas categorias, já puxe em planejado x
     realizado... para não digitar novamente").
  ---------------------------------------------------------------- */
  check('obterOuCriarCategoriaSaidaPorNome reaproveita a categoria "Aluguel" já existente (mesmo nome, sem diferenciar caixa)', Store.obterOuCriarCategoriaSaidaPorNome('aluguel').id === catAluguel.id);

  const custoFixoAluguel = Store.addCustoFixo({ categoria:'Aluguel', categoriaId: catAluguel.id, descricao:'', valorMensal: 425, dataVencimento: null });
  await flush();
  check('addCustoFixo grava categoria_id vinculado no banco falso', __db.custos_fixos.find(c=>c.id===custoFixoAluguel.id).categoria_id === catAluguel.id);

  // catAluguel já tinha planejado manual de 1200 (definido lá em cima) — o
  // custo fixo de 425 deve SOMAR em cima disso (mesma regra de cartão).
  const pxrComCustoFixo = Calc.planejadoXRealizado(Store.get(), 8, 2026);
  const linhaAluguelComCustoFixo = pxrComCustoFixo.find(l=>l.categoria.id===catAluguel.id);
  check('planejadoXRealizado expõe previstoCustoFixo (425) separado do manual', Math.abs(linhaAluguelComCustoFixo.previstoCustoFixo - 425) < 0.001);
  check('estimado soma manual (1200) + custo fixo (425) = 1625', Math.abs(linhaAluguelComCustoFixo.estimado - 1625) < 0.001);

  // Custo fixo é recorrente — sem parcela de cartão nenhuma em dezembro, mas
  // o custo fixo ainda soma igual (não é ligado a mês/ano nenhum).
  const pxrDezembroComCustoFixo = Calc.planejadoXRealizado(Store.get(), 12, 2026);
  const linhaAluguelDezembroCF = pxrDezembroComCustoFixo.find(l=>l.categoria.id===catAluguel.id);
  check('custo fixo soma em QUALQUER mês (recorrente, não tem data) — dezembro também tem os 425', !!linhaAluguelDezembroCF && Math.abs(linhaAluguelDezembroCF.previstoCustoFixo - 425) < 0.001);

  // Categoria nova, sem nenhum planejado manual nem cartão — só o custo fixo
  // já deve fazer a categoria aparecer no comparativo (mesmo pedido já
  // aplicado a Compras no Cartão, agora vale pra Custos Fixos também).
  const catAgua = Store.obterOuCriarCategoriaSaidaPorNome('Água');
  await flush();
  check('obterOuCriarCategoriaSaidaPorNome cria a categoria "Água" (tipo saída) quando não existe ainda', __db.categorias.some(c=>c.id===catAgua.id && c.tipo==='saida'));
  const custoFixoAgua = Store.addCustoFixo({ categoria: catAgua.nome, categoriaId: catAgua.id, descricao:'', valorMensal: 90, dataVencimento: null });
  await flush();
  const linhaAgua = Calc.planejadoXRealizado(Store.get(), 8, 2026).find(l=>l.categoria.id===catAgua.id);
  check('categoria só com Custo Fixo (sem planejado manual nem lançamento) já aparece em Planejado x Realizado', !!linhaAgua && linhaAgua.estimadoManual===null && Math.abs(linhaAgua.estimado - 90) < 0.001);

  // Editar o custo fixo pra outra categoria muda o vínculo corretamente.
  Store.updateCustoFixo(custoFixoAgua.id, { categoria: catAluguel.nome, categoriaId: catAluguel.id, descricao:'', valorMensal: 90, dataVencimento: null });
  await flush();
  check('updateCustoFixo grava a troca de categoria_id no banco falso', __db.custos_fixos.find(c=>c.id===custoFixoAgua.id).categoria_id === catAluguel.id);
  // Ajuste pós-69 — pedido da usuária: TODA categoria cadastrada aparece
  // sempre no comparativo, em qualquer mês, mesmo sem nada ligado a ela
  // (a tela virou só uma lista pra editar, nunca "some" uma categoria que
  // ainda existe no cadastro). "Água" continua aparecendo, só que agora
  // sem nenhum estimado (volta a "não definido").
  const linhaAguaSemCusto = Calc.planejadoXRealizado(Store.get(), 8, 2026).find(l=>l.categoria.id===catAgua.id);
  check('depois de mudar de categoria, a categoria antiga (Água) continua no comparativo (nunca some — só edita), mas sem estimado (nada mais ligado a ela)', !!linhaAguaSemCusto && linhaAguaSemCusto.estimado===null && linhaAguaSemCusto.estimadoManual===null && linhaAguaSemCusto.previstoCustoFixo===0);
  const linhaAluguelDoisCustos = Calc.planejadoXRealizado(Store.get(), 8, 2026).find(l=>l.categoria.id===catAluguel.id);
  check('categoria nova (Aluguel) agora soma os DOIS custos fixos (425+90=515) além do manual (1200) = 1715', Math.abs(linhaAluguelDoisCustos.estimado - 1715) < 0.001);

  // Categoria em uso por um Custo Fixo não pode ser excluída (mesma regra já
  // aplicada a lançamentos/planejado).
  const remocaoCatComCustoFixo = Store.removeCategoria(catAluguel.id);
  check('removeCategoria bloqueia exclusão de categoria usada por um Custo Fixo', !!remocaoCatComCustoFixo.erro);

  Store.removeCustoFixo(custoFixoAluguel.id);
  Store.removeCustoFixo(custoFixoAgua.id);
  await flush();
  check('removeCustoFixo remove os dois custos fixos do banco falso', __db.custos_fixos.filter(c=>c.categoria_id===catAluguel.id).length === 0);
  const linhaAluguelSemCustoFixo = Calc.planejadoXRealizado(Store.get(), 8, 2026).find(l=>l.categoria.id===catAluguel.id);
  check('depois de remover os custos fixos, o estimado volta a ser só o manual (1200)', Math.abs(linhaAluguelSemCustoFixo.estimado - 1200) < 0.001 && linhaAluguelSemCustoFixo.previstoCustoFixo === 0);

  // ---------------- Etapa 3: clientes / vendas ----------------
  const clienteJoao = Store.addCliente({ nome:'João', telefone:'11999990000' });
  await flush();
  check('addCliente grava no banco falso', __db.clientes.some(c=>c.id===clienteJoao.id));

  const produtoVenda = Store.addFicha({ nome:'Combo teste' });
  await flush();

  const vendaPaga = Store.addVenda({
    data:'2026-08-06', clienteId: clienteJoao.id, formaPagamento:'PIX', status:'pago',
    itens:[{ fichaId: produtoVenda.id, quantidade:2, precoUnitario:25 }]
  });
  await flush();
  check('addVenda retorna venda com valorTotal correto (2x25=50)', Math.abs(vendaPaga.valorTotal - 50) < 0.001);
  check('addVenda grava a venda no banco falso', __db.vendas.some(v=>v.id===vendaPaga.id));
  check('addVenda grava os itens da venda no banco falso', __db.vendas_itens.filter(it=>it.venda_id===vendaPaga.id).length === 1);
  check('venda "pago" gera uma Entrada automaticamente', Store.get().entradas.some(e=>e.vendaId===vendaPaga.id));
  const entradaDaVenda = Store.get().entradas.find(e=>e.vendaId===vendaPaga.id);
  check('a Entrada gerada tem o valor correto da venda (50)', Math.abs(entradaDaVenda.valor - 50) < 0.001);

  const vendaFiado = Store.addVenda({
    data:'2026-08-07', clienteId: null, formaPagamento:'Fiado / a prazo', status:'fiado',
    itens:[{ fichaId: produtoVenda.id, quantidade:1, precoUnitario:30 }]
  });
  await flush();
  check('venda "fiado" NÃO gera Entrada na hora', !Store.get().entradas.some(e=>e.vendaId===vendaFiado.id));
  check('venda fiado fica com status fiado', Store.getVenda(vendaFiado.id).status === 'fiado');

  Store.marcarVendaRecebida(vendaFiado.id, '2026-08-15');
  await flush();
  check('marcarVendaRecebida muda o status pra pago', Store.getVenda(vendaFiado.id).status === 'pago');
  check('marcarVendaRecebida gera a Entrada agora, com a data do recebimento', Store.get().entradas.some(e=>e.vendaId===vendaFiado.id && e.data==='2026-08-15'));

  const vendasAgosto = Calc.filtrarVendasPorMes(Store.get().vendas, 8, 2026);
  check('filtrarVendasPorMes encontra as 2 vendas de agosto', vendasAgosto.length === 2);
  const ticket = Calc.ticketMedio(vendasAgosto);
  check('ticketMedio calcula corretamente ((50+30)/2=40)', Math.abs(ticket - 40) < 0.001);
  check('ticketMedio retorna null para lista vazia (não inventa valor)', Calc.ticketMedio([]) === null);

  const ranking = Calc.produtosMaisVendidos(vendasAgosto, Store.get().fichas);
  const linhaProduto = ranking.find(p=>p.fichaId===produtoVenda.id);
  check('produtosMaisVendidos soma a quantidade certa (2+1=3)', linhaProduto.quantidade === 3);
  check('produtosMaisVendidos soma o faturamento certo (50+30=80)', Math.abs(linhaProduto.faturamento - 80) < 0.001);

  const resumoVendasAgosto = Calc.resumoVendas(vendasAgosto);
  check('resumoVendas conta todas as vendas como pagas depois do recebimento', resumoVendasAgosto.totalPago === 80 && resumoVendasAgosto.totalFiado === 0);

  const removida = Store.removeVenda(vendaPaga.id);
  await flush();
  check('removeVenda remove a venda do banco falso', !__db.vendas.some(v=>v.id===vendaPaga.id));
  check('removeVenda NÃO apaga a Entrada gerada (não some dinheiro do caixa silenciosamente)', __db.entradas.some(e=>e.id===entradaDaVenda.id));
  check('removeVenda desvincula a Entrada da venda removida (venda_id vira null localmente)', Store.get().entradas.find(e=>e.id===entradaDaVenda.id).vendaId === null);
  // Fase 4, parte 88 — pedido da Mayara: "a venda vai para entrada mas vai
  // incompleta... quero que já va com todas essas informações". A Entrada
  // gerada por uma venda agora SEMPRE sai com o clienteId preenchido (não só
  // o clienteNome em texto livre) — e, por ser gravado direto na Entrada (não
  // só inferido via vendaId→venda.clienteId), esse vínculo sobrevive mesmo
  // que a venda de origem seja removida depois (como aqui). Não duplica nada
  // em faturamentoPorCliente/topClientesPeriodo porque os dois já contam a
  // mesma Entrada uma única vez (passagem única, sem somar por dois
  // caminhos ao mesmo tempo) — ver os testes mais abaixo que conferem os
  // valores exatos com essa Entrada "órfã" ainda contando pro João.
  check('a Entrada gerada por uma venda já sai com o clienteId preenchido (não só clienteNome)', Store.get().entradas.find(e=>e.id===entradaDaVenda.id).clienteId === clienteJoao.id);

  // ---------------- Ajuste "Cliente na Entrada" — dropdown de clientes cadastrados no
  // formulário de "Nova entrada", vinculando entradas AVULSAS (sem produto/serviço,
  // logo sem virar Venda) a um cliente já cadastrado, pra contar no "Valor faturado"
  // dele (aba Clientes) e no Top Clientes do Dashboard. ----------------
  const faturamentoJoaoAntes = Calc.faturamentoPorCliente(clienteJoao.id, Store.get().vendas, Store.get().contratos, Store.get().entradas);
  const entradaAvulsaComCliente = Store.addEntrada({ data:'2026-08-20', valor:70, clienteId: clienteJoao.id, clienteNome:'João', descricao:'Aporte' });
  await flush();
  check('addEntrada aceita clienteId e grava cliente_id no banco falso', __db.entradas.find(e=>e.id===entradaAvulsaComCliente.id).cliente_id === clienteJoao.id);
  const faturamentoJoaoDepois = Calc.faturamentoPorCliente(clienteJoao.id, Store.get().vendas, Store.get().contratos, Store.get().entradas);
  check('faturamentoPorCliente soma a entrada avulsa vinculada ao cliente (+70)', Math.abs(faturamentoJoaoDepois - (faturamentoJoaoAntes+70)) < 0.001);
  // Pedido da usuária: faturamentoPorCliente passou a somar SÓ Entradas —
  // sem o 4º parâmetro (entradas) não tem o que somar, então agora sempre
  // devolve 0 (nunca inventa um valor a partir de vendas/contratos direto).
  check('faturamentoPorCliente sem o 4º parâmetro (entradas) devolve 0 (o cálculo agora é só sobre entradas)', Calc.faturamentoPorCliente(clienteJoao.id, Store.get().vendas, Store.get().contratos) === 0);

  const topClientesComEntradaAvulsa = Calc.topClientesPeriodo(Calc.filtrarVendasPorMes(Store.get().vendas,8,2026), Store.get().clientes, 5, Calc.filtrarPorMes(Store.get().entradas,8,2026));
  const linhaJoaoTop = topClientesComEntradaAvulsa.find(p=>p.clienteId===clienteJoao.id);
  // Fase 4, parte 88 — o total do João aqui passou a ser 50+70=120, não só
  // 70: a Entrada da vendaPaga (removida acima, mas nunca apagada) já vem
  // com clienteId=João desde que foi gerada, e como ficou sem vendaId
  // depois do removeVenda, entra na soma via entradas (e.clienteId, sem
  // e.vendaId) igual a uma entrada avulsa de verdade — o que é correto,
  // esse dinheiro do João realmente entrou no caixa em agosto.
  check('topClientesPeriodo (Dashboard) inclui a entrada avulsa do cliente no ranking', !!linhaJoaoTop && Math.abs(linhaJoaoTop.valor-120)<0.001);

  // updateEntrada também persiste clienteId (edição do vínculo depois de criada).
  const clienteMaria = Store.addCliente({ nome:'Maria' });
  await flush();
  Store.updateEntrada(entradaAvulsaComCliente.id, { clienteId: clienteMaria.id, clienteNome:'Maria' });
  await flush();
  check('updateEntrada atualiza o cliente_id no banco falso', __db.entradas.find(e=>e.id===entradaAvulsaComCliente.id).cliente_id === clienteMaria.id);
  check('faturamentoPorCliente reflete a troca de cliente na entrada avulsa (some do João, aparece na Maria)',
    Math.abs(Calc.faturamentoPorCliente(clienteJoao.id, Store.get().vendas, Store.get().contratos, Store.get().entradas) - faturamentoJoaoAntes) < 0.001 &&
    Math.abs(Calc.faturamentoPorCliente(clienteMaria.id, Store.get().vendas, Store.get().contratos, Store.get().entradas) - 70) < 0.001
  );

  // removeCliente desvincula (NUNCA apaga) as entradas avulsas dele — mesmo padrão já usado pra vendas.
  Store.removeCliente(clienteMaria.id);
  await flush();
  check('removeCliente desvincula clienteId da entrada avulsa (fica null) sem apagar a entrada', Store.getEntrada(entradaAvulsaComCliente.id).clienteId === null && !!Store.getEntrada(entradaAvulsaComCliente.id));

  // ---------------- Etapa 4: produtos ampliados (estoque), serviços, custos fixos/variáveis, metas, reservas ----------------
  const bolo = Store.addFicha({ nome:'Bolo de cenoura', codigo:'BOL-01', fornecedor:'Padaria Central', estoqueQtd: 10, estoqueReporEm: 3 });
  await flush();
  check('addFicha grava código/fornecedor/estoque no banco falso', __db.fichas_tecnicas.find(f=>f.id===bolo.id).codigo === 'BOL-01' && __db.fichas_tecnicas.find(f=>f.id===bolo.id).estoque_qtd === 10);
  check('Store.getFicha reflete estoqueQtd/estoqueReporEm', Store.getFicha(bolo.id).estoqueQtd === 10 && Store.getFicha(bolo.id).estoqueReporEm === 3);
  check('produtosComEstoqueBaixo NÃO lista o bolo ainda (10 > 3)', Calc.produtosComEstoqueBaixo(Store.get().fichas).every(f=>f.id!==bolo.id));

  // ---------------- Fase 4, parte 40 — "Taxas específicas deste produto" pode ser R$ (padrão) ou % ----------------
  const brigadeiro = Store.addFicha({ nome:'Brigadeiro gourmet' });
  await flush();
  check('addFicha nasce com taxaTipo "rs" por padrão (compatibilidade com todo produto já existente)', Store.getFicha(brigadeiro.id).custosAdicionais.taxaTipo === 'rs');
  check('addFicha grava taxa_extra_tipo "rs" no banco falso desde o início', __db.fichas_tecnicas.find(f=>f.id===brigadeiro.id).taxa_extra_tipo === 'rs');

  Store.updateFicha(brigadeiro.id, { custosAdicionais: { ...Store.getFicha(brigadeiro.id).custosAdicionais, taxas: 12, taxaTipo: 'pct' } });
  await flush();
  check('updateFicha grava taxas_extra (12) e taxa_extra_tipo ("pct") no banco falso', __db.fichas_tecnicas.find(f=>f.id===brigadeiro.id).taxas_extra === 12 && __db.fichas_tecnicas.find(f=>f.id===brigadeiro.id).taxa_extra_tipo === 'pct');
  check('Store.getFicha reflete taxaTipo "pct" em memória', Store.getFicha(brigadeiro.id).custosAdicionais.taxaTipo === 'pct');

  // Recarregar do banco falso (simula reabrir o sistema) deve trazer taxaTipo de volta certinho.
  await Store.init();
  await flush();
  check('depois de recarregar do banco, taxaTipo "pct" e o valor (12) continuam certos', Store.getFicha(brigadeiro.id).custosAdicionais.taxaTipo === 'pct' && Store.getFicha(brigadeiro.id).custosAdicionais.taxas === 12);

  // Calc.calcularCustoFicha não deve mais somar essa taxa como custo (R$) quando é %.
  check('com taxaTipo "pct", a taxa NÃO soma em custoAdicionais (R$) — vira percentual embutido no preço, não custo', Calc.calcularCustoFicha(Store.getFicha(brigadeiro.id), {}).custoAdicionais === 0);

  // Voltar pra "rs" (R$) deve voltar a somar como custo normalmente.
  Store.updateFicha(brigadeiro.id, { custosAdicionais: { ...Store.getFicha(brigadeiro.id).custosAdicionais, taxaTipo: 'rs' } });
  await flush();
  check('voltando taxaTipo pra "rs", a mesma taxa (12) volta a somar como custoAdicionais (R$)', Calc.calcularCustoFicha(Store.getFicha(brigadeiro.id), {}).custoAdicionais === 12);
  check('banco falso reflete a volta pra "rs"', __db.fichas_tecnicas.find(f=>f.id===brigadeiro.id).taxa_extra_tipo === 'rs');

  // ---------------- Catálogo Online — fotos, variação de tamanho (flexível, Fase 4/parte 39), campos de catálogo ----------------
  const tenis = Store.addFicha({ nome:'Tênis Casual', tipoProduto:'revenda', precoCompra:80, precoAtual:150 });
  await flush();
  check('addFicha nasce sem variação de tamanho por padrão (temVariacao=false)', Store.getFicha(tenis.id).temVariacao === false);
  check('addFicha nasce fora do catálogo por padrão (visivelCatalogo=false)', Store.getFicha(tenis.id).visivelCatalogo === false);

  Store.updateFicha(tenis.id, { temVariacao: true });
  await flush();
  check('updateFicha({temVariacao:true}) SÓ liga a flag — não cria nenhuma linha sozinho (grade é escolhida à parte)', Store.getFicha(tenis.id).temVariacao === true && Store.getFicha(tenis.id).variacoes.length === 0);

  // A grade em si é criada por Store.criarVariacoesTamanho, com a lista já
  // resolvida por quem chama (preset "Calçados"/"Roupas" ou personalizado —
  // ver CATALOGO_PRESET_TAMANHOS em js/render-catalogo.js). Aqui simulamos
  // o preset "Calçados" (33 a 44) — mesma faixa de sempre, só que agora como
  // texto, não mais uma faixa fixa embutida no Store.
  const presetCalcados = Array.from({length:12}, (_,i)=>({ tamanho:String(33+i), ordem:i+1 }));
  const rCriar = Store.criarVariacoesTamanho(tenis.id, presetCalcados);
  await flush();
  check('criarVariacoesTamanho cria as 12 linhas do preset', !rCriar.erro && Store.getFicha(tenis.id).variacoes.length === 12);
  check('os rótulos são texto ("38", não 38) — nunca mais número', Store.getFicha(tenis.id).variacoes.every(v=>typeof v.tamanho==='string'));
  check('as 12 linhas cobrem exatamente 33 a 44, sem pular nenhum', JSON.stringify(Store.getFicha(tenis.id).variacoes.map(v=>v.tamanho).sort((a,b)=>Number(a)-Number(b))) === JSON.stringify(['33','34','35','36','37','38','39','40','41','42','43','44']));
  check('cada linha nasce com sua "ordem" (1 a 12, na ordem do preset)', JSON.stringify(Store.getFicha(tenis.id).variacoes.slice().sort((a,b)=>a.ordem-b.ordem).map(v=>v.ordem)) === JSON.stringify([1,2,3,4,5,6,7,8,9,10,11,12]));
  check('cada tamanho nasce com estoque 0', Store.getFicha(tenis.id).variacoes.every(v=>v.estoqueQtd===0));
  check('estoqueQtd do produto vira 0 (soma dos 12 tamanhos, todos zerados)', Store.getFicha(tenis.id).estoqueQtd === 0);
  check('as 12 linhas foram persistidas no banco falso (fichas_tecnicas_variacoes), já com "ordem"', __db.fichas_tecnicas_variacoes.filter(v=>v.ficha_id===tenis.id).length === 12 && __db.fichas_tecnicas_variacoes.find(v=>v.ficha_id===tenis.id && v.tamanho==='38').ordem === 6);
  check('o estoque_qtd=0 também foi persistido na própria ficha', __db.fichas_tecnicas.find(f=>f.id===tenis.id).estoque_qtd === 0);
  check('criarVariacoesTamanho NÃO deixa recriar a grade de um produto que já tem uma (usar adicionar/remover)', !!Store.criarVariacoesTamanho(tenis.id, presetCalcados).erro);

  const r38 = Store.updateEstoqueVariacao(tenis.id, '38', 5);
  const r39 = Store.updateEstoqueVariacao(tenis.id, '39', 3);
  await flush();
  check('updateEstoqueVariacao atualiza o estoque do tamanho certo (38 -> 5)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38').estoqueQtd === 5);
  check('updateEstoqueVariacao não mexe nos outros tamanhos (39 -> 3, continua isolado)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='39').estoqueQtd === 3);
  check('estoqueQtd do produto é recalculado como a soma de todos os tamanhos (5+3=8)', Store.getFicha(tenis.id).estoqueQtd === 8);
  check('updateEstoqueVariacao persiste o tamanho editado no banco falso', __db.fichas_tecnicas_variacoes.find(v=>v.ficha_id===tenis.id && v.tamanho==='38').estoque_qtd === 5);
  check('updateEstoqueVariacao persiste a soma recalculada na própria ficha', __db.fichas_tecnicas.find(f=>f.id===tenis.id).estoque_qtd === 8);
  check('updateEstoqueVariacao devolve erro para um tamanho que não existe na grade (nunca inventa linha nova)', !!Store.updateEstoqueVariacao(tenis.id, '50', 1).erro);
  check('ligar temVariacao de novo NÃO mexe nas linhas já existentes', (Store.updateFicha(tenis.id,{temVariacao:true}), Store.getFicha(tenis.id).estoqueQtd) === 8);

  // Adicionar/remover uma linha avulsa (ex: chegou um tamanho novo) — Fase 4/parte 39.
  const rAdd = Store.adicionarVariacaoTamanho(tenis.id, '38.5');
  await flush();
  check('adicionarVariacaoTamanho cria a linha nova', !rAdd.erro && Store.getFicha(tenis.id).variacoes.some(v=>v.tamanho==='38.5'));
  check('a linha nova nasce com estoque 0 e vai pro final da ordem (13ª)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38.5').estoqueQtd === 0 && Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38.5').ordem === 13);
  check('adicionarVariacaoTamanho persistiu a linha nova no banco falso', __db.fichas_tecnicas_variacoes.some(v=>v.ficha_id===tenis.id && v.tamanho==='38.5'));
  check('adicionarVariacaoTamanho recusa um rótulo repetido (mesmo tamanho já existe)', !!Store.adicionarVariacaoTamanho(tenis.id, '38').erro);
  const linha385 = Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38.5');
  const rRemover = Store.removerVariacaoTamanho(tenis.id, linha385.id);
  await flush();
  check('removerVariacaoTamanho tira a linha da grade', !rRemover.erro && !Store.getFicha(tenis.id).variacoes.some(v=>v.tamanho==='38.5'));
  check('removerVariacaoTamanho recalcula o estoque total (volta pra 8, sem a linha removida que estava zerada)', Store.getFicha(tenis.id).estoqueQtd === 8);
  check('removerVariacaoTamanho também removeu do banco falso', !__db.fichas_tecnicas_variacoes.some(v=>v.ficha_id===tenis.id && v.tamanho==='38.5'));

  Store.updateFicha(tenis.id, { visivelCatalogo: true, descricaoCatalogo: 'Tênis casual super confortável, ótimo pro dia a dia.' });
  await flush();
  check('updateFicha grava visivelCatalogo/descricaoCatalogo no cache local', Store.getFicha(tenis.id).visivelCatalogo === true && Store.getFicha(tenis.id).descricaoCatalogo.includes('confortável'));
  check('updateFicha persiste visivel_catalogo/descricao_catalogo no banco falso', __db.fichas_tecnicas.find(f=>f.id===tenis.id).visivel_catalogo === true && __db.fichas_tecnicas.find(f=>f.id===tenis.id).descricao_catalogo.includes('confortável'));

  // uploadFotoProduto — caminho completo (upload no Storage + addFotoProduto),
  // usando o mock de Storage montado no sandbox (ver supabaseClient.storage acima).
  const fotoUpload = await Store.uploadFotoProduto(tenis.id, { name:'tenis-frente.png' });
  check('uploadFotoProduto sobe a foto e já registra no produto', !fotoUpload.erro && Store.getFicha(tenis.id).fotos.some(f=>f.id===fotoUpload.id));
  check('a URL pública devolvida pelo Storage foi guardada na foto', fotoUpload.url.includes('produtos-fotos') && fotoUpload.url.endsWith('.png'));
  check('o caminho do arquivo no Storage também foi guardado (usado depois pra apagar)', !!fotoUpload.storagePath && fotoUpload.storagePath.includes(tenis.id));
  check('uploadFotoProduto devolve erro para um produto inexistente (nunca inventa)', !!(await Store.uploadFotoProduto('id-que-nao-existe', {name:'x.jpg'})).erro);
  Store.removeFotoProduto(tenis.id, fotoUpload.id);

  const foto1 = Store.addFotoProduto(tenis.id, 'https://exemplo.supabase.co/storage/v1/produtos-fotos/tenis-1.jpg', 'company-teste/tenis-1.jpg');
  const foto2 = Store.addFotoProduto(tenis.id, 'https://exemplo.supabase.co/storage/v1/produtos-fotos/tenis-2.jpg', 'company-teste/tenis-2.jpg');
  await flush();
  check('a 1ª foto adicionada vira capa automaticamente', Store.getFicha(tenis.id).fotos.find(f=>f.id===foto1.id).capa === true);
  check('a 2ª foto NÃO nasce como capa (só a 1ª é automática)', Store.getFicha(tenis.id).fotos.find(f=>f.id===foto2.id).capa === false);
  check('as 2 fotos foram persistidas no banco falso (fichas_tecnicas_fotos)', __db.fichas_tecnicas_fotos.filter(f=>f.ficha_id===tenis.id).length === 2);

  Store.definirFotoCapa(tenis.id, foto2.id);
  await flush();
  check('definirFotoCapa troca a capa para a foto escolhida', Store.getFicha(tenis.id).fotos.find(f=>f.id===foto2.id).capa === true);
  check('definirFotoCapa desmarca a capa antiga (só uma capa por produto)', Store.getFicha(tenis.id).fotos.find(f=>f.id===foto1.id).capa === false);
  check('a troca de capa foi persistida no banco falso', __db.fichas_tecnicas_fotos.find(f=>f.id===foto2.id).capa === true && __db.fichas_tecnicas_fotos.find(f=>f.id===foto1.id).capa === false);

  const removidaFoto1 = Store.removeFotoProduto(tenis.id, foto1.id);
  await flush();
  check('removeFotoProduto funciona (não era mais a capa)', removidaFoto1.ok === true);
  check('a foto removida some do cache local', !Store.getFicha(tenis.id).fotos.some(f=>f.id===foto1.id));
  check('a foto removida some do banco falso', !__db.fichas_tecnicas_fotos.some(f=>f.id===foto1.id));
  check('a foto restante (capa) continua lá', Store.getFicha(tenis.id).fotos.length === 1 && Store.getFicha(tenis.id).fotos[0].id === foto2.id);

  const removidaFoto2 = Store.removeFotoProduto(tenis.id, foto2.id);
  await flush();
  check('remover a ÚLTIMA foto (que era a capa) não quebra nem inventa uma capa nova', removidaFoto2.ok === true && Store.getFicha(tenis.id).fotos.length === 0);

  // Catálogo Online — configuração da empresa (whatsapp/slug/ativo), via updateMeta (mesmo padrão de sempre para dados de companies).
  Store.updateMeta({ catalogoAtivo: true, catalogoSlug: 'vk-shoes', whatsappCatalogo: '5585999998888' });
  await flush();
  check('updateMeta grava os campos do catálogo no cache local', Store.get().meta.catalogoAtivo === true && Store.get().meta.catalogoSlug === 'vk-shoes' && Store.get().meta.whatsappCatalogo === '5585999998888');
  check('updateMeta persiste os campos do catálogo no banco falso (companies)', __db.companies['company-teste'].catalogo_ativo === true && __db.companies['company-teste'].catalogo_slug === 'vk-shoes' && __db.companies['company-teste'].whatsapp_catalogo === '5585999998888');

  // ---------------- Catálogo Online — Etapa B: Vendas exige tamanho ----------------
  // tenis, neste ponto: tem_variacao=true, tamanho "38" com estoque 5, tamanho "39"
  // com estoque 3, todos os outros com 0 (soma = 8).
  const clientePedro = Store.addCliente({ nome:'Pedro', telefone:'11988887777' });
  await flush();

  const vendaTenis38 = Store.addVenda({
    data:'2026-09-01', clienteId: clientePedro.id, formaPagamento:'PIX', status:'pago',
    itens:[{ tipo:'produto', fichaId: tenis.id, quantidade:2, precoUnitario:150, tamanho:'38' }]
  });
  await flush();
  check('addVenda com tamanho desconta só o tamanho vendido (38: 5-2=3)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38').estoqueQtd === 3);
  check('addVenda com tamanho NÃO mexe nos outros tamanhos (39 continua 3)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='39').estoqueQtd === 3);
  check('addVenda com tamanho recalcula o estoque total do produto (3+3=6)', Store.getFicha(tenis.id).estoqueQtd === 6);
  check('addVenda grava o tamanho vendido no banco falso (vendas_itens), como texto', __db.vendas_itens.some(it=>it.venda_id===vendaTenis38.id && it.tamanho==='38'));
  check('addVenda persiste o novo estoque do tamanho no banco falso', __db.fichas_tecnicas_variacoes.find(v=>v.ficha_id===tenis.id && v.tamanho==='38').estoque_qtd === 3);
  check('addVenda persiste o novo estoque total na própria ficha', __db.fichas_tecnicas.find(f=>f.id===tenis.id).estoque_qtd === 6);
  check('a movimentação de estoque gravada guarda o tamanho', Store.get().movimentosEstoque.some(m=>m.origemVendaId===vendaTenis38.id && m.tamanho==='38'));

  // Vender um tamanho que já está zerado (33) — decisão da usuária: avisa mas
  // deixa vender mesmo assim (fica negativo). Store não bloqueia; quem avisa
  // na tela é js/render-vendas.js.
  const vendaTenis33Esgotado = Store.addVenda({
    data:'2026-09-02', clienteId: null, formaPagamento:'Dinheiro', status:'pago',
    itens:[{ tipo:'produto', fichaId: tenis.id, quantidade:1, precoUnitario:150, tamanho:'33' }]
  });
  await flush();
  check('vender um tamanho esgotado não é bloqueado pelo Store (fica negativo)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='33').estoqueQtd === -1);
  check('estoque total do produto reflete o tamanho negativo (6-1=5)', Store.getFicha(tenis.id).estoqueQtd === 5);

  // Sem tamanho informado (ex: chamada direta, sem passar pelo formulário) —
  // proteção defensiva: não desconta nada (não haveria como saber de qual
  // tamanho tirar), a venda em si continua sendo registrada normalmente.
  const estoqueAntesSemTamanho = Store.getFicha(tenis.id).estoqueQtd;
  const vendaSemTamanho = Store.addVenda({
    data:'2026-09-03', clienteId: null, formaPagamento:'PIX', status:'pago',
    itens:[{ tipo:'produto', fichaId: tenis.id, quantidade:1, precoUnitario:150 }]
  });
  await flush();
  check('addVenda sem tamanho (proteção defensiva) não altera o estoque de nenhum tamanho', Store.getFicha(tenis.id).estoqueQtd === estoqueAntesSemTamanho);
  check('mas a venda em si é registrada normalmente', __db.vendas.some(v=>v.id===vendaSemTamanho.id));

  // Excluir a venda do tamanho 38 devolve exatamente pro tamanho 38 (nunca
  // pro estoque genérico da ficha).
  Store.removeVenda(vendaTenis38.id);
  await flush();
  check('removeVenda devolve o estoque pro tamanho certo (38: 3+2=5)', Store.getFicha(tenis.id).variacoes.find(v=>v.tamanho==='38').estoqueQtd === 5);
  check('removeVenda recalcula o estoque total do produto depois de devolver (38:5 + 39:3 + 33:-1 = 7)', Store.getFicha(tenis.id).estoqueQtd === 7);

  const entrega = Store.addServico({ nome:'Entrega', valor: 8 });
  await flush();
  check('addServico grava no banco falso', __db.servicos.some(s=>s.id===entrega.id && s.valor===8));
  Store.updateServico(entrega.id, { nome:'Entrega expressa', valor: 12 });
  await flush();
  check('updateServico atualiza nome e valor', Store.getServico(entrega.id).nome === 'Entrega expressa' && Store.getServico(entrega.id).valor === 12);

  const vendaMista = Store.addVenda({
    data:'2026-08-20', clienteId: clienteJoao.id, formaPagamento:'PIX', status:'pago',
    itens:[
      { tipo:'produto', fichaId: bolo.id, quantidade: 4, precoUnitario: 30 },
      { tipo:'servico', servicoId: entrega.id, quantidade: 1, precoUnitario: 12 }
    ]
  });
  await flush();
  check('addVenda com produto+serviço calcula valorTotal corretamente (4x30 + 1x12 = 132)', Math.abs(vendaMista.valorTotal - 132) < 0.001);
  check('addVenda grava item de produto com ficha_id e sem servico_id', __db.vendas_itens.some(it=>it.venda_id===vendaMista.id && it.ficha_id===bolo.id && !it.servico_id));
  check('addVenda grava item de serviço com servico_id e sem ficha_id', __db.vendas_itens.some(it=>it.venda_id===vendaMista.id && it.servico_id===entrega.id && !it.ficha_id));
  check('addVenda desconta o estoque do produto vendido (10-4=6)', Store.getFicha(bolo.id).estoqueQtd === 6);
  check('addVenda NÃO mexe em estoque por causa do item de serviço', Store.getFicha(bolo.id).estoqueQtd === 6);
  check('produtosComEstoqueBaixo ainda não lista o bolo (6 > 3)', Calc.produtosComEstoqueBaixo(Store.get().fichas).every(f=>f.id!==bolo.id));

  const vendaQueEsgota = Store.addVenda({
    data:'2026-08-21', status:'pago', formaPagamento:'Dinheiro',
    itens:[{ tipo:'produto', fichaId: bolo.id, quantidade: 4, precoUnitario: 30 }]
  });
  await flush();
  check('nova venda desconta estoque de novo (6-4=2)', Store.getFicha(bolo.id).estoqueQtd === 2);
  check('produtosComEstoqueBaixo agora lista o bolo (2 <= 3)', Calc.produtosComEstoqueBaixo(Store.get().fichas).some(f=>f.id===bolo.id));

  const removidaMista = Store.removeVenda(vendaQueEsgota.id);
  await flush();
  check('removeVenda devolve o estoque do produto (2+4=6)', Store.getFicha(bolo.id).estoqueQtd === 6);

  const remocaoServicoEmUso = Store.removeServico(entrega.id);
  check('removeServico bloqueia exclusão de serviço já vendido', !!remocaoServicoEmUso.erro);
  const servicoLivre = Store.addServico({ nome:'Serviço sem uso', valor: 5 });
  await flush();
  const remocaoServicoLivre = Store.removeServico(servicoLivre.id);
  await flush();
  check('removeServico funciona para serviço nunca vendido', remocaoServicoLivre.ok === true);

  const remocaoFichaEmUso = Store.removeFicha(bolo.id);
  check('removeFicha bloqueia exclusão de produto já vendido', !!remocaoFichaEmUso.erro);
  check('produto continua no banco falso (remoção bloqueada de verdade, não só na UI)', __db.fichas_tecnicas.some(f=>f.id===bolo.id));
  const fichaLivre = Store.addFicha({ nome:'Produto nunca vendido' });
  await flush();
  const remocaoFichaLivre = Store.removeFicha(fichaLivre.id);
  await flush();
  check('removeFicha funciona para produto nunca vendido', remocaoFichaLivre.ok === true);

  const ranking2 = Calc.itensMaisVendidos(Store.get().vendas, Store.get().fichas, Store.get().servicos);
  const linhaEntrega = ranking2.find(p=>p.servicoId===entrega.id);
  check('itensMaisVendidos inclui itens de serviço com o nome certo', !!linhaEntrega && linhaEntrega.nome === 'Entrega expressa');

  // Categorias com grupo (fixo/variável) + custosPorGrupo
  const catAluguelGrupo = Store.updateCategoria(catAluguel.id, { grupo: 'fixo' });
  await flush();
  check('updateCategoria grava o grupo no banco falso', __db.categorias.find(c=>c.id===catAluguel.id).grupo === 'fixo');
  const catMateriais = Store.addCategoria({ nome:'Materiais de trabalho', tipo:'saida', grupo:'variavel' });
  await flush();
  Store.addSaida({ data:'2026-08-11', valor: 300, categoriaId: catMateriais.id });
  Store.definirPlanejado(catMateriais.id, 8, 2026, 400);
  await flush();
  const grupos = Calc.custosPorGrupo(Store.get(), 8, 2026);
  check('custosPorGrupo separa "Aluguel" no grupo fixo', grupos.fixos.linhas.some(l=>l.categoria.id===catAluguel.id));
  check('custosPorGrupo separa "Materiais de trabalho" no grupo variável', grupos.variaveis.linhas.some(l=>l.categoria.id===catMateriais.id));
  check('custosPorGrupo soma o real do grupo variável corretamente (300)', Math.abs(grupos.variaveis.real - 300) < 0.001);
  check('custosPorGrupo soma o estimado do grupo variável corretamente (400)', Math.abs(grupos.variaveis.estimado - 400) < 0.001);
  const catSemGrupo = Store.addCategoria({ nome:'Categoria de saída sem grupo', tipo:'saida' });
  await flush();
  Store.addSaida({ data:'2026-08-13', valor: 50, categoriaId: catSemGrupo.id });
  await flush();
  const gruposAtualizados = Calc.custosPorGrupo(Store.get(), 8, 2026);
  check('categoria de saída sem grupo classificado cai em naoClassificados (nunca escondida)', gruposAtualizados.naoClassificados.linhas.some(l=>l.categoria.id===catSemGrupo.id));

  // Saldo inicial: soma tudo antes do mês. Em agosto/2026 não há lançamentos antes do dia 1 —
  // então o saldo inicial de agosto deve ser 0 (nada cadastrado em meses anteriores).
  const saldoInicialAgosto = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 8, 2026);
  check('saldoInicial de agosto é 0 (nenhum lançamento antes do mês)', Math.abs(saldoInicialAgosto - 0) < 0.001);
  const saldoInicialSetembro = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 9, 2026);
  const totalEntradasAgosto = Calc.somaLancamentos(Calc.filtrarPorMes(Store.get().entradas, 8, 2026));
  const totalSaidasAgosto = Calc.somaLancamentos(Calc.filtrarPorMes(Store.get().saidas, 8, 2026));
  check('saldoInicial de setembro = saldo acumulado de agosto (tudo antes de setembro)', Math.abs(saldoInicialSetembro - (totalEntradasAgosto-totalSaidasAgosto)) < 0.001);

  // Ajuste "Valor em caixa" — valor manual (5º parâmetro), só entra na conta
  // quando a data informada é igual ou anterior ao início do período consultado.
  // A partir da correção do bug de duplicidade: o valor manual vira a NOVA BASE
  // a partir da sua data — só lançamentos daquela data em diante (até o início
  // do período) somam por cima dele; lançamentos ANTERIORES à data do valor
  // manual não entram mais (senão duplicaria com o que o valor manual já
  // representa). Neste fixture, não há nenhum lançamento antes de 2026-01-01,
  // então "a partir de 01/01" ainda pega todo o acumulado de agosto — por isso
  // o resultado coincide com a soma antiga (saldoInicialSetembro + 1000).
  const saldoComManualAntes = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 9, 2026, { valor: 1000, data: '2026-01-01' });
  check('Valor em caixa manual (data bem anterior ao período, sem lançamentos antes dela) soma tudo + o manual', Math.abs(saldoComManualAntes - (saldoInicialSetembro + 1000)) < 0.001);
  const saldoComManualDepois = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 9, 2026, { valor: 1000, data: '2026-12-01' });
  check('Valor em caixa manual (data posterior ao período consultado) NÃO entra na soma', Math.abs(saldoComManualDepois - saldoInicialSetembro) < 0.001);
  // Data do valor manual EXATAMENTE no início do período consultado: nenhum
  // lançamento entre "a data do valor manual" e "o início do mês" (é o mesmo
  // instante) — o resultado deve ser só o valor manual (1000), SEM somar de
  // novo o acumulado de agosto (que é anterior à data do valor manual). Esse
  // é o caso que expõe o bug antigo: antes da correção, isto retornava
  // saldoInicialSetembro + 1000 (duplicando o saldo de agosto).
  const saldoComManualNoInicioDoMes = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 9, 2026, { valor: 1000, data: '2026-09-01' });
  check('Valor em caixa manual com data igual ao início do período NÃO duplica o acumulado anterior (é só o valor manual)', Math.abs(saldoComManualNoInicioDoMes - 1000) < 0.001);
  // Caso central do bug relatado pela usuária: lançamentos ANTES da data do
  // valor manual não podem ser somados de novo, só os de DEPOIS. Usamos a
  // data do meio de agosto (entre os lançamentos de agosto já cadastrados)
  // como data do valor em caixa e conferimos que só a parte de agosto a
  // partir dali entra na conta.
  const entradasAntesDaDataManual = Calc.filtrarPorMes(Store.get().entradas, 8, 2026).filter(e=>e.data < '2026-08-12');
  const saidasAntesDaDataManual = Calc.filtrarPorMes(Store.get().saidas, 8, 2026).filter(s=>s.data < '2026-08-12');
  check('Fixture de teste tem lançamento(s) de agosto antes de 12/08 (pré-condição do teste de duplicidade)', entradasAntesDaDataManual.length>0 || saidasAntesDaDataManual.length>0);
  const saldoComManualNoMeioDoMesAnterior = Calc.saldoInicial(Store.get().entradas, Store.get().saidas, 9, 2026, { valor: 500, data: '2026-08-12' });
  const totalEntradasDe12EmDiante = Calc.somaLancamentos(Calc.filtrarPorMes(Store.get().entradas, 8, 2026).filter(e=>e.data>='2026-08-12'));
  const totalSaidasDe12EmDiante = Calc.somaLancamentos(Calc.filtrarPorMes(Store.get().saidas, 8, 2026).filter(s=>s.data>='2026-08-12'));
  const esperadoSemDuplicar = 500 + totalEntradasDe12EmDiante - totalSaidasDe12EmDiante;
  check('Valor em caixa manual no meio do mês anterior soma só os lançamentos a partir daquela data (sem duplicar os de antes)', Math.abs(saldoComManualNoMeioDoMesAnterior - esperadoSemDuplicar) < 0.001);
  check('Valor em caixa manual no meio do mês anterior é diferente da soma antiga (comprova que o bug de duplicidade foi corrigido)', Math.abs(saldoComManualNoMeioDoMesAnterior - (saldoInicialSetembro + 500)) > 0.001);

  // "Valor em caixa" — versão ATUAL do KPI (Calc.valorEmCaixaAtual), Fase 4
  // parte 96. Histórico resumido (ver docstring em js/calculos.js): a
  // versão da parte 92 somava o valor manual com tudo lançado a partir da
  // data informada (INCLUSIVE o próprio dia), duplicando lançamentos já
  // contados no número digitado — a usuária reportou ("eu coloquei o
  // valor em caixa e não atualizou no dashboard, acho que ele fez foi
  // somar com o que ja tinha") e pediu que só mudasse quando ela mesma
  // atualizasse o campo. A versão seguinte foi ao extremo de congelar
  // 100% o valor — e ela reportou de volta, dias depois, que uma Saída
  // nova não refletia no card. Perguntada, escolheu explicitamente que o
  // valor manual vire um "ponto de partida": a partir da data cadastrada
  // (exclusive, não o próprio dia — é isso que evita a duplicidade
  // original), novas Entradas/Saídas atualizam o número sozinhas.
  const todasEntradas = Store.get().entradas;
  const todasSaidas = Store.get().saidas;
  const somaTodasEntradas = Calc.somaLancamentos(todasEntradas);
  const somaTodasSaidas = Calc.somaLancamentos(todasSaidas);
  const valorEmCaixaSemManual = Calc.valorEmCaixaAtual(todasEntradas, todasSaidas, null);
  check('valorEmCaixaAtual sem valor manual cadastrado soma TUDO que já foi lançado, sem nenhuma base', Math.abs(valorEmCaixaSemManual - (somaTodasEntradas - somaTodasSaidas)) < 0.001);

  // Caso central: valor manual cadastrado no MEIO do mês de agosto (mesmo
  // mês de vários lançamentos do fixture, incluindo um no PRÓPRIO dia
  // 12/08) — o resultado soma só os lançamentos com data DEPOIS de 12/08
  // (estritamente, exclui o próprio dia 12/08 — é o que evita a
  // duplicidade relatada pela usuária).
  const entradasDepoisDe12Ago = todasEntradas.filter(e=>e.data > '2026-08-12');
  const saidasDepoisDe12Ago = todasSaidas.filter(s=>s.data > '2026-08-12');
  const entradasNoProprioDia12Ago = todasEntradas.filter(e=>e.data === '2026-08-12');
  check('Fixture de teste tem lançamento(s) no PRÓPRIO dia 12/08 (pré-condição: prova que o dia do valor manual é excluído, não só os anteriores)', entradasNoProprioDia12Ago.length>0);
  const totalEntradasDepois = Calc.somaLancamentos(entradasDepoisDe12Ago);
  const totalSaidasDepois = Calc.somaLancamentos(saidasDepoisDe12Ago);
  const valorEmCaixaComManual = Calc.valorEmCaixaAtual(todasEntradas, todasSaidas, { valor: 500, data: '2026-08-12' });
  const esperadoComManual = 500 + totalEntradasDepois - totalSaidasDepois;
  check('valorEmCaixaAtual com valor manual soma só entradas/saídas com data DEPOIS da data do valor manual (ponto de partida)', Math.abs(valorEmCaixaComManual - esperadoComManual) < 0.001);
  check('valorEmCaixaAtual com valor manual é diferente de somar TUDO por cima (prova que não duplica o que já tinha antes/no mesmo dia)', Math.abs(valorEmCaixaComManual - (500 + somaTodasEntradas - somaTodasSaidas)) > 0.001);

  // Sem data cadastrada junto do valor manual (valor antigo, sem
  // referência de corte), não dá pra saber o que já estava incluído —
  // mantém 100% congelado, só o valor manual puro.
  const valorEmCaixaManualSemData = Calc.valorEmCaixaAtual(todasEntradas, todasSaidas, { valor: 777, data: null });
  check('valorEmCaixaAtual com valor manual SEM data cadastrada fica congelado (não dá pra saber o que já estava incluído)', valorEmCaixaManualSemData === 777);

  // Lançar uma nova entrada DEPOIS da data do valor manual AGORA deve
  // somar ao resultado automaticamente (pedido da usuária, dias depois:
  // "eu fiz uma saida agora e o valor de caixa não atualizou" — escolheu
  // a opção "vira ponto de partida" quando perguntada).
  const valorEmCaixaAntesDaNovaEntrada = Calc.valorEmCaixaAtual(Store.get().entradas, Store.get().saidas, { valor: 500, data: '2026-08-12' });
  Store.addEntrada({ data:'2026-09-05', valor: 200, descricao:'Entrada de teste — valorEmCaixaAtual DEVE somar isso (data depois do valor manual)' });
  await flush();
  const valorEmCaixaDepoisDaEntrada = Calc.valorEmCaixaAtual(Store.get().entradas, Store.get().saidas, { valor: 500, data: '2026-08-12' });
  check('valorEmCaixaAtual com valor manual (ponto de partida) SOMA uma nova entrada lançada depois da data', Math.abs(valorEmCaixaDepoisDaEntrada - (valorEmCaixaAntesDaNovaEntrada + 200)) < 0.001);

  // Uma nova Saída lançada depois da data do valor manual SUBTRAI do
  // resultado automaticamente (o caso exato que a usuária reportou).
  const valorEmCaixaAntesDaNovaSaida = valorEmCaixaDepoisDaEntrada;
  Store.addSaida({ data:'2026-09-06', valor: 90, descricao:'Saída de teste — valorEmCaixaAtual DEVE subtrair isso' });
  await flush();
  const valorEmCaixaDepoisDaSaida = Calc.valorEmCaixaAtual(Store.get().entradas, Store.get().saidas, { valor: 500, data: '2026-08-12' });
  check('valorEmCaixaAtual com valor manual (ponto de partida) SUBTRAI uma nova saída lançada depois da data', Math.abs(valorEmCaixaDepoisDaSaida - (valorEmCaixaAntesDaNovaSaida - 90)) < 0.001);

  // Se a usuária atualiza o valor manual (novo valor + nova data), o
  // resultado reflete IMEDIATAMENTE o novo número digitado, sem somar
  // nada por cima ainda (nenhum lançamento depois dessa nova data).
  const valorEmCaixaAtualizado = Calc.valorEmCaixaAtual(Store.get().entradas, Store.get().saidas, { valor: 2421.09, data: '2026-10-21' });
  check('valorEmCaixaAtual reflete imediatamente um novo valor manual cadastrado', valorEmCaixaAtualizado === 2421.09);

  // Fase 4, parte 98 — pedido da Mayara, vendo acontecer exatamente o caso
  // que a versão da parte 96 ainda deixava passar: "dei uma saida e nao
  // atualizou o caixa", com o ponto de partida E a saída no MESMO dia.
  // Desempate por HORÁRIO (saldoManual.atualizadoEm vs. l.criadoEm):
  // lançado DEPOIS do momento em que o valor foi salvo → conta; lançado
  // ANTES (já existia quando ela salvou) → não conta; sem os dois
  // horários pra comparar → cai no comportamento conservador de sempre
  // (não conta), idêntico ao já validado acima.
  {
    const saldoManualComHorario = { valor: 1000, data: '2026-09-20', atualizadoEm: '2026-09-20T15:00:00.000Z' };
    const saidaDepoisDoHorario = [{ data:'2026-09-20', valor: 150, criadoEm: '2026-09-20T15:05:00.000Z' }]; // 5min DEPOIS de salvar
    const saidaAntesDoHorario  = [{ data:'2026-09-20', valor: 150, criadoEm: '2026-09-20T09:00:00.000Z' }]; // de manhã, ANTES de salvar
    const saidaSemCriadoEm     = [{ data:'2026-09-20', valor: 150 }]; // lançamento antigo/importado, sem criadoEm

    check('Mesmo dia do ponto de partida: lançamento CRIADO DEPOIS do horário salvo ENTRA na conta',
      Math.abs(Calc.valorEmCaixaAtual([], saidaDepoisDoHorario, saldoManualComHorario) - (1000-150)) < 0.001);
    check('Mesmo dia do ponto de partida: lançamento CRIADO ANTES do horário salvo NÃO entra (já estava contado no valor digitado)',
      Calc.valorEmCaixaAtual([], saidaAntesDoHorario, saldoManualComHorario) === 1000);
    check('Mesmo dia do ponto de partida, lançamento sem criadoEm (antigo/importado): cai no padrão conservador, NÃO entra',
      Calc.valorEmCaixaAtual([], saidaSemCriadoEm, saldoManualComHorario) === 1000);
    check('Mesmo dia do ponto de partida, valor manual SEM atualizadoEm (cadastro antigo): cai no padrão conservador, NÃO entra mesmo com criadoEm',
      Calc.valorEmCaixaAtual([], saidaDepoisDoHorario, { valor: 1000, data: '2026-09-20' }) === 1000);
    check('Dia seguinte ao ponto de partida continua entrando sempre, sem precisar de horário (comportamento de sempre, sem mudança)',
      Math.abs(Calc.valorEmCaixaAtual([], [{ data:'2026-09-21', valor: 150 }], saldoManualComHorario) - (1000-150)) < 0.001);
  }

  // Store.updateMeta persiste saldoInicialCaixa/saldoInicialData (renomeação de "Saldo inicial" para "Valor em caixa").
  Store.updateMeta({ saldoInicialCaixa: 2500, saldoInicialData: '2026-01-15' });
  check('Store.updateMeta grava saldoInicialCaixa no cache local', Store.get().meta.saldoInicialCaixa === 2500);
  check('Store.updateMeta grava saldoInicialData no cache local', Store.get().meta.saldoInicialData === '2026-01-15');
  await flush();
  check('Store.updateMeta persiste saldo_inicial_caixa na tabela companies (mock)', __db.companies['company-teste'].saldo_inicial_caixa === 2500);
  check('Store.updateMeta persiste saldo_inicial_data na tabela companies (mock)', __db.companies['company-teste'].saldo_inicial_data === '2026-01-15');

  // Fase 4, parte 98 — Store.updateMeta também persiste o horário exato
  // (saldoInicialAtualizadoEm / saldo_inicial_atualizado_em), usado pelo
  // desempate do mesmo dia (ver blocos acima).
  Store.updateMeta({ saldoInicialAtualizadoEm: '2026-01-15T18:30:00.000Z' });
  check('Store.updateMeta grava saldoInicialAtualizadoEm no cache local', Store.get().meta.saldoInicialAtualizadoEm === '2026-01-15T18:30:00.000Z');
  await flush();
  check('Store.updateMeta persiste saldo_inicial_atualizado_em na tabela companies (mock)', __db.companies['company-teste'].saldo_inicial_atualizado_em === '2026-01-15T18:30:00.000Z');

  // Ajuste "Montar combos" — CRUD completo persistido no banco falso.
  // Produto próprio (nunca vendido) para não misturar com a proteção de
  // "já foi vendido" testada acima com o produto "bolo" — aqui queremos
  // isolar especificamente a proteção "está em uso num combo".
  const produtoParaCombo = Store.addFicha({ nome:'Docinho para combo' });
  await flush();
  const combo1 = Store.addCombo({ nome:'Coffee break', pessoas: 15 });
  await flush();
  check('addCombo retorna objeto com id', !!combo1.id);
  check('addCombo grava no banco falso', __db.combos.some(c=>c.id===combo1.id && c.nome==='Coffee break' && c.pessoas===15));
  const itemCombo1 = Store.addItemCombo(combo1.id, { fichaId: produtoParaCombo.id, quantidade: 5 }).itens[0];
  await flush();
  check('addItemCombo grava no cache local', Store.getCombo(combo1.id).itens.length === 1);
  check('addItemCombo grava no banco falso', __db.combos_itens.some(it=>it.combo_id===combo1.id && it.ficha_id===produtoParaCombo.id && it.quantidade===5));
  Store.updateItemCombo(combo1.id, itemCombo1.id, 8);
  await flush();
  check('updateItemCombo atualiza a quantidade no cache local', Store.getCombo(combo1.id).itens[0].quantidade === 8);
  check('updateItemCombo persiste a nova quantidade no banco falso', __db.combos_itens.find(it=>it.id===itemCombo1.id).quantidade === 8);
  Store.updateCombo(combo1.id, { precoVenda: 200 });
  await flush();
  check('updateCombo grava preco_venda no banco falso', __db.combos.find(c=>c.id===combo1.id).preco_venda === 200);
  const bloqueadoCombo = Store.removeFicha(produtoParaCombo.id);
  check('removeFicha bloqueia produto em uso num combo (mesma proteção de "já vendido")', !!bloqueadoCombo.erro && /Coffee break/.test(bloqueadoCombo.erro));
  Store.removeItemCombo(combo1.id, itemCombo1.id);
  await flush();
  check('removeItemCombo remove do cache local', Store.getCombo(combo1.id).itens.length === 0);
  check('removeItemCombo remove do banco falso', !__db.combos_itens.some(it=>it.id===itemCombo1.id));
  const liberadoAposRemoverDoCombo = Store.removeFicha(produtoParaCombo.id);
  check('removeFicha funciona depois do produto ser removido do combo', liberadoAposRemoverDoCombo.ok === true);
  Store.removeCombo(combo1.id);
  await flush();
  check('removeCombo remove do cache local', !Store.getCombo(combo1.id));
  check('removeCombo remove do banco falso', !__db.combos.some(c=>c.id===combo1.id));

  // Metas e reservas — upsert por mês/ano, valor sempre digitado pelo usuário
  Store.definirMeta(8, 2026, 6000);
  await flush();
  check('definirMeta grava no banco falso', __db.metas.some(m=>m.mes===8 && m.ano===2026 && m.valor===6000));
  check('getMeta encontra o valor definido', Store.getMeta(8,2026).valor === 6000);
  Store.definirMeta(8, 2026, 7000);
  await flush();
  check('definirMeta no mesmo mês/ano faz upsert (não duplica)', __db.metas.filter(m=>m.mes===8 && m.ano===2026).length === 1);
  check('definirMeta upsert atualizou o valor (6000 -> 7000)', Store.getMeta(8,2026).valor === 7000);

  Store.definirReserva(8, 2026, 300);
  await flush();
  check('definirReserva grava no banco falso', __db.reservas.some(r=>r.mes===8 && r.ano===2026 && r.valor===300));
  check('getReserva encontra o valor definido', Store.getReserva(8,2026).valor === 300);

  // ---------------- Etapa 5: contratos (com parcelas e vínculo automático com entradas) ----------------
  const contrato1 = Store.addContrato({
    data:'2026-08-01', clienteId: clienteJoao.id, status:'ativo', dataInicio:'2026-08-01', dataFim:'2026-11-01',
    observacoes:'Consultoria trimestral',
    parcelas:[
      { numero:1, valor:500, dataPrevista:'2026-08-01' },
      { numero:2, valor:500, dataPrevista:'2026-09-01' },
      { numero:3, valor:500, dataPrevista:'2026-10-01' }
    ]
  });
  await flush();
  check('addContrato calcula o valor total como soma das parcelas (500x3=1500)', Math.abs(contrato1.valor - 1500) < 0.001);
  check('addContrato grava o contrato no banco falso', __db.contratos.some(c=>c.id===contrato1.id && Math.abs(c.valor-1500)<0.001));
  check('addContrato grava as 3 parcelas no banco falso', __db.contratos_parcelas.filter(p=>p.contrato_id===contrato1.id).length === 3);
  check('parcelas nascem com status pendente', Store.getContrato(contrato1.id).parcelas.every(p=>p.status==='pendente'));

  const contratoUpdate = Store.updateContrato(contrato1.id, { status:'inadimplente', observacoes:'Cliente em atraso' });
  await flush();
  check('updateContrato atualiza campos de cabeçalho', contratoUpdate.status==='inadimplente' && contratoUpdate.observacoes==='Cliente em atraso');
  check('updateContrato persiste no banco falso', __db.contratos.find(c=>c.id===contrato1.id).status==='inadimplente');
  check('updateContrato NÃO mexe nas parcelas', Store.getContrato(contrato1.id).parcelas.length === 3);
  Store.updateContrato(contrato1.id, { status:'ativo' });
  await flush();

  const parcela1 = Store.getContrato(contrato1.id).parcelas.find(p=>p.numero===1);
  Store.marcarParcelaRecebida(contrato1.id, parcela1.id, '2026-08-02');
  await flush();
  check('marcarParcelaRecebida muda o status da parcela pra pago', Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcela1.id).status==='pago');
  check('marcarParcelaRecebida grava data de recebimento na parcela', Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcela1.id).dataRecebimento==='2026-08-02');
  check('marcarParcelaRecebida persiste o status/data no banco falso', __db.contratos_parcelas.find(p=>p.id===parcela1.id).status==='pago');
  const entradaDaParcela = Store.get().entradas.find(e=>e.contratoId===contrato1.id);
  check('marcarParcelaRecebida gera uma Entrada financeira vinculada ao contrato', !!entradaDaParcela);
  check('a Entrada gerada tem o valor da parcela (500) e a data do recebimento', !!entradaDaParcela && Math.abs(entradaDaParcela.valor-500)<0.001 && entradaDaParcela.data==='2026-08-02');
  check('a Entrada gerada guarda o vínculo com a parcela específica (parcelaContratoId)', !!entradaDaParcela && entradaDaParcela.parcelaContratoId === parcela1.id);

  // Pedido da usuária: "Valor faturado" (tela de Clientes) deve somar só as
  // Entradas de verdade. Neste ponto do teste, o João tem: a Entrada "órfã"
  // da 1ª venda dele, removida lá em cima mas nunca apagada (50 — ver Fase
  // 4, parte 88: ela já nasceu com clienteId=João, então continua contando
  // mesmo sem a venda de origem), a venda paga mais recente (vendaMista,
  // R$132) e agora também a Entrada gerada por esta parcela já recebida
  // (500) — total 50+132+500=682. As outras 2 parcelas do contrato (ainda
  // pendentes, 500 cada, 1000 no total) NÃO devem entrar, mesmo sendo parte
  // do mesmo contrato de R$1500.
  const faturamentoJoaoComContrato = Calc.faturamentoPorCliente(clienteJoao.id, Store.get().vendas, Store.get().contratos, Store.get().entradas);
  check('faturamentoPorCliente soma a Entrada gerada por uma parcela de contrato já recebida (50 órfã + 132 da venda + 500 da parcela = 682)', Math.abs(faturamentoJoaoComContrato - 682) < 0.001);
  check('faturamentoPorCliente NÃO soma as parcelas ainda pendentes do contrato (não conta o total de R$1500 do contrato, só o que já foi recebido de verdade)', faturamentoJoaoComContrato < 1499);

  // removeParcelaContrato — pedido posterior da usuária: excluir também
  // tem que funcionar numa parcela já recebida (não é mais bloqueada como
  // antes), e tem que excluir junto a Entrada financeira gerada por ela,
  // senão sobra um lançamento financeiro solto sem a parcela que o
  // originou. Testado com uma parcela extra criada e removida só pra este
  // teste (valor 300, some de novo depois), pra não afetar os totais do
  // contrato usados nos checks mais abaixo.
  const parcelaParaExcluir = Store.addParcelaContrato(contrato1.id, { valor: 300, dataPrevista:'2026-08-05' });
  await flush();
  const idParcelaParaExcluir = Store.getContrato(contrato1.id).parcelas.find(p=>Math.abs(p.valor-300)<0.001 && p.dataPrevista==='2026-08-05').id;
  Store.marcarParcelaRecebida(contrato1.id, idParcelaParaExcluir, '2026-08-06');
  await flush();
  const entradaParaExcluir = Store.get().entradas.find(e=>e.parcelaContratoId===idParcelaParaExcluir);
  check('parcela criada e recebida só para o teste de remoção gerou sua própria Entrada vinculada', !!entradaParaExcluir);
  const remocaoParcelaPaga = Store.removeParcelaContrato(contrato1.id, idParcelaParaExcluir);
  await flush();
  check('removeParcelaContrato agora permite remover uma parcela já recebida', remocaoParcelaPaga.ok === true);
  check('removeParcelaContrato sinaliza que a Entrada vinculada foi encontrada e removida', remocaoParcelaPaga.entradaRemovida === true);
  check('a parcela removida some do cache local', !Store.getContrato(contrato1.id).parcelas.some(p=>p.id===idParcelaParaExcluir));
  check('a parcela removida some do banco falso', !__db.contratos_parcelas.some(p=>p.id===idParcelaParaExcluir));
  check('a Entrada vinculada também foi removida do cache local', !Store.get().entradas.some(e=>e.id===entradaParaExcluir.id));
  check('a Entrada vinculada também foi removida do banco falso', !__db.entradas.some(e=>e.id===entradaParaExcluir.id));
  check('valor do contrato volta ao original (1500) depois de adicionar e remover essa parcela extra', Math.abs(Store.getContrato(contrato1.id).valor - 1500) < 0.001);

  const parcela2 = Store.getContrato(contrato1.id).parcelas.find(p=>p.numero===2);
  const remocaoParcelaPendente = Store.removeParcelaContrato(contrato1.id, parcela2.id);
  await flush();
  check('removeParcelaContrato funciona para parcela ainda pendente', remocaoParcelaPendente.ok === true);
  check('valor do contrato é recalculado após remover parcela (1500-500=1000)', Math.abs(Store.getContrato(contrato1.id).valor - 1000) < 0.001);
  check('valor recalculado também persistido no banco falso', Math.abs(__db.contratos.find(c=>c.id===contrato1.id).valor - 1000) < 0.001);

  const novaParcela = Store.addParcelaContrato(contrato1.id, { valor: 200, dataPrevista:'2026-12-01' });
  await flush();
  check('addParcelaContrato adiciona nova parcela e recalcula o valor (1000+200=1200)', Math.abs(novaParcela.valor - 1200) < 0.001);
  check('addParcelaContrato grava a nova parcela no banco falso', __db.contratos_parcelas.some(p=>p.contrato_id===contrato1.id && Math.abs(p.valor-200)<0.001));

  const resumoContrato1 = Calc.contratoResumo(Store.getContrato(contrato1.id));
  check('contratoResumo conta 1 parcela paga e 2 pendentes', resumoContrato1.pagas===1 && resumoContrato1.pendentes===2);
  check('contratoResumo soma o valor recebido corretamente (500)', Math.abs(resumoContrato1.valorRecebido-500)<0.001);
  check('contratoResumo soma o valor pendente corretamente (700)', Math.abs(resumoContrato1.valorPendente-700)<0.001);

  // updateParcelaContrato — pedido da usuária: editar valor/data de uma parcela sem excluir e recriar.
  // Pedido posterior da usuária: editar uma parcela JÁ RECEBIDA também tem que
  // funcionar (não é mais bloqueada como antes) — e tem que corrigir junto a
  // Entrada financeira que essa parcela gerou, senão os dois ficam desalinhados.
  const edicaoParcelaPaga = Store.updateParcelaContrato(contrato1.id, parcela1.id, { valor: 550, dataRecebimento:'2026-08-03' });
  await flush();
  check('updateParcelaContrato agora permite editar uma parcela já recebida', edicaoParcelaPaga.ok === true);
  check('valor da parcela recebida foi atualizado (500 -> 550)', Math.abs(Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcela1.id).valor - 550) < 0.001);
  check('data de recebimento da parcela foi atualizada', Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcela1.id).dataRecebimento === '2026-08-03');
  check('edição de parcela recebida persistida no banco falso (contratos_parcelas)', Math.abs(__db.contratos_parcelas.find(p=>p.id===parcela1.id).valor - 550) < 0.001 && __db.contratos_parcelas.find(p=>p.id===parcela1.id).data_recebimento === '2026-08-03');
  check('updateParcelaContrato sinaliza que a entrada vinculada foi encontrada e atualizada', edicaoParcelaPaga.entradaAtualizada === true);
  const entradaAposEdicao = Store.get().entradas.find(e=>e.id===entradaDaParcela.id);
  check('a entrada vinculada foi corrigida junto (valor 500 -> 550, data 02 -> 03/08)', Math.abs(entradaAposEdicao.valor - 550) < 0.001 && entradaAposEdicao.data === '2026-08-03');
  check('a correção da entrada vinculada também foi persistida no banco falso', Math.abs(__db.entradas.find(e=>e.id===entradaDaParcela.id).valor - 550) < 0.001 && __db.entradas.find(e=>e.id===entradaDaParcela.id).data === '2026-08-03');

  // Uma parcela recebida SEM vínculo salvo (ex: recebida antes deste ajuste, ou
  // sem nenhuma entrada correspondente por qualquer motivo) ainda edita a
  // parcela, mas avisa (via entradaAtualizada:false) que não achou o que corrigir.
  const parcelaSemVinculo = { id: 'parcela-sem-vinculo', numero: 99, valor: 100, dataPrevista: '2026-08-01', status: 'pago', dataRecebimento: '2026-08-01' };
  contrato1.parcelas.push(parcelaSemVinculo);
  const edicaoSemVinculo = Store.updateParcelaContrato(contrato1.id, parcelaSemVinculo.id, { valor: 150 });
  check('parcela paga sem entrada vinculada encontrada ainda é editada normalmente', edicaoSemVinculo.ok === true);
  check('mas sinaliza que NÃO encontrou entrada pra corrigir junto', edicaoSemVinculo.entradaAtualizada === false);

  // Mesma ideia, agora para remoção: uma parcela paga sem Entrada vinculada
  // encontrada (ex: recebida antes deste ajuste) ainda é removida
  // normalmente, mas o retorno avisa que não achou entrada nenhuma pra
  // remover junto — usa a própria removeParcelaContrato pra limpar essa
  // parcela sintética (em vez do filter manual de antes), testando de
  // verdade esse caminho.
  const remocaoSemVinculo = Store.removeParcelaContrato(contrato1.id, parcelaSemVinculo.id);
  await flush();
  check('removeParcelaContrato remove parcela paga mesmo sem achar a Entrada vinculada', remocaoSemVinculo.ok === true);
  check('mas sinaliza que NÃO encontrou Entrada pra remover junto', remocaoSemVinculo.entradaRemovida === false);
  check('a parcela sintética some do cache local depois de removida', !Store.getContrato(contrato1.id).parcelas.some(p=>p.id===parcelaSemVinculo.id));

  const parcelaNova = Store.getContrato(contrato1.id).parcelas.find(p=>Math.abs(p.valor-200)<0.001);
  const edicaoOk = Store.updateParcelaContrato(contrato1.id, parcelaNova.id, { valor: 350, dataPrevista:'2027-01-15' });
  await flush();
  check('updateParcelaContrato edita valor e data de uma parcela ainda pendente', edicaoOk.ok === true);
  check('valor da parcela foi atualizado (200 -> 350)', Math.abs(Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcelaNova.id).valor - 350) < 0.001);
  check('data prevista da parcela foi atualizada', Store.getContrato(contrato1.id).parcelas.find(p=>p.id===parcelaNova.id).dataPrevista === '2027-01-15');
  // Total agora: parcela1 (550, editada mais acima) + parcela3 (500) + parcelaNova (350) = 1400.
  check('valor do contrato é recalculado após editar a parcela (550+500+350=1400)', Math.abs(Store.getContrato(contrato1.id).valor - 1400) < 0.001);
  check('edição da parcela persistida no banco falso', Math.abs(__db.contratos_parcelas.find(p=>p.id===parcelaNova.id).valor - 350) < 0.001 && __db.contratos_parcelas.find(p=>p.id===parcelaNova.id).data_prevista === '2027-01-15');
  check('valor recalculado do contrato também persistido no banco falso', Math.abs(__db.contratos.find(c=>c.id===contrato1.id).valor - 1400) < 0.001);

  const edicaoParcelaInexistente = Store.updateParcelaContrato(contrato1.id, 'id-que-nao-existe', { valor: 10 });
  check('updateParcelaContrato devolve erro para parcela inexistente (nunca inventa)', !!edicaoParcelaInexistente.erro);

  // Parcela com data prevista no passado (não recebida) deve contar como atrasada.
  const contrato2 = Store.addContrato({
    data:'2026-01-01', clienteId: null, status:'ativo',
    parcelas:[{ numero:1, valor:100, dataPrevista:'2026-01-15' }]
  });
  await flush();
  const resumoAtrasado = Calc.contratoResumo(contrato2);
  check('contratoResumo detecta parcela atrasada (data prevista já passou)', resumoAtrasado.atrasadas === 1);
  check('contratosComParcelaAtrasada lista o contrato2', Calc.contratosComParcelaAtrasada(Store.get().contratos).some(c=>c.id===contrato2.id));

  const removidoContrato2 = Store.removeContrato(contrato2.id);
  await flush();
  check('removeContrato remove o contrato do banco falso', !__db.contratos.some(c=>c.id===contrato2.id));
  check('removeContrato some da lista local também', !Store.get().contratos.some(c=>c.id===contrato2.id));

  const removidoContrato1 = Store.removeContrato(contrato1.id);
  await flush();
  check('removeContrato NÃO apaga a Entrada gerada pela parcela paga (não some dinheiro do caixa)', __db.entradas.some(e=>e.id===entradaDaParcela.id));
  check('removeContrato desvincula a Entrada do contrato removido (contrato_id vira null localmente)', Store.get().entradas.find(e=>e.id===entradaDaParcela.id).contratoId === null);

  // ---------------- Etapa 5 (Ajuste 6): 4 caixinhas ----------------
  check('Calc.dataParaSemanaISO calcula a semana ISO corretamente (18/08/2026 é semana 34)', Calc.dataParaSemanaISO(new Date(2026,7,18)) === '2026-W34');
  const intervaloSemana34 = Calc.semanaISOParaIntervalo('2026-W34');
  check('Calc.semanaISOParaIntervalo("2026-W34") começa numa segunda (17/08/2026)', intervaloSemana34.inicio === '2026-08-17');
  check('Calc.semanaISOParaIntervalo("2026-W34") termina num domingo (23/08/2026)', intervaloSemana34.fim === '2026-08-23');
  check('Calc.semanaISOParaIntervalo retorna null para string inválida', Calc.semanaISOParaIntervalo('lixo') === null);

  // Percentuais das caixinhas: nenhum valor padrão — começam todos nulos.
  check('Nenhuma caixinha tem percentual definido antes de salvar (nunca inventa)', Store.get().caixinhas.length === 0);
  Store.salvarPercentuaisCaixinhas({ operacional:40, investimento:20, reserva_emergencia:20, pro_labore:20 });
  await flush();
  check('salvarPercentuaisCaixinhas grava os 4 percentuais no banco falso', __db.caixinhas.filter(c=>c.company_id==='company-teste').length === 4);
  check('Calc.somaPercentuaisCaixinhas soma 100 depois de salvos', Math.abs(Calc.somaPercentuaisCaixinhas(Store.get().caixinhas) - 100) < 0.001);
  check('getCaixinha encontra o percentual salvo (operacional=40)', Store.getCaixinha('operacional').percentual === 40);

  // Redefinir os percentuais deve fazer upsert (não duplicar linhas).
  Store.salvarPercentuaisCaixinhas({ operacional:25, investimento:25, reserva_emergencia:25, pro_labore:25 });
  await flush();
  check('salvarPercentuaisCaixinhas em cima do mesmo tipo faz upsert (ainda 4 linhas)', __db.caixinhas.filter(c=>c.company_id==='company-teste').length === 4);
  check('salvarPercentuaisCaixinhas upsert atualizou o valor (40 -> 25)', Store.getCaixinha('operacional').percentual === 25);

  // Entradas reais da semana 34/2026 (17 a 23/08) — usadas para simular a divisão automática.
  // Nota: já existem outras entradas de testes anteriores (vendas de 20 e 21/08) dentro
  // deste mesmo período — por isso comparamos o total ANTES e DEPOIS (delta), em vez de
  // assumir que 1000 é o único valor da semana.
  const totalAntesEntradaSemana = Calc.resumoSemana(Store.get().entradas, Store.get().saidas, intervaloSemana34.inicio, intervaloSemana34.fim).totalEntradas;
  Store.addEntrada({ data:'2026-08-18', valor:1000, categoriaId: null, formaPagamento:'PIX' });
  await flush();
  const resumoSemana34 = Calc.resumoSemana(Store.get().entradas, Store.get().saidas, intervaloSemana34.inicio, intervaloSemana34.fim);
  check('Calc.resumoSemana soma a nova entrada dentro do período (delta de 1000)', Math.abs(resumoSemana34.totalEntradas - totalAntesEntradaSemana - 1000) < 0.001);
  check('Calc.resumoSemana NÃO inclui entradas fora do período (05/08, fora da semana 34)', !resumoSemana34.entradasSemana.some(e=>e.data==='2026-08-05'));

  check('semanaJaDividida é falso antes de qualquer divisão', Store.semanaJaDividida('2026-W34') === false);
  const lancOperacional = Store.addLancamentoCaixinha({ caixinhaTipo:'operacional', tipo:'entrada', valor:250, data:'2026-08-24', descricao:'Divisão da semana 2026-W34', semanaOrigem:'2026-W34' });
  await flush();
  check('addLancamentoCaixinha grava no banco falso', __db.caixinhas_lancamentos.some(l=>l.id===lancOperacional.id && Math.abs(l.valor-250)<0.001));
  check('semanaJaDividida passa a ser true depois da divisão', Store.semanaJaDividida('2026-W34') === true);

  const saldoOperacional = Calc.saldoCaixinha(Store.get().caixinhasLancamentos, 'operacional');
  check('Calc.saldoCaixinha soma entradas da caixinha (250)', Math.abs(saldoOperacional.totalEntradas - 250) < 0.001);
  check('Calc.saldoCaixinha calcula saldo corretamente (250-0=250)', Math.abs(saldoOperacional.saldo - 250) < 0.001);

  const retirada = Store.addLancamentoCaixinha({ caixinhaTipo:'operacional', tipo:'saida', valor:100, data:'2026-08-25', descricao:'Compra de material' });
  await flush();
  const saldoOperacionalApos = Calc.saldoCaixinha(Store.get().caixinhasLancamentos, 'operacional');
  check('Calc.saldoCaixinha desconta a saída registrada (250-100=150)', Math.abs(saldoOperacionalApos.saldo - 150) < 0.001);
  check('Calc.saldoCaixinha NÃO mistura lançamentos de outra caixinha', Calc.saldoCaixinha(Store.get().caixinhasLancamentos, 'investimento').lancamentos.length === 0);

  const removidoLancamento = Store.removeLancamentoCaixinha(retirada.id);
  await flush();
  check('removeLancamentoCaixinha remove do banco falso', !__db.caixinhas_lancamentos.some(l=>l.id===retirada.id));
  check('removeLancamentoCaixinha some da lista local também', !Store.get().caixinhasLancamentos.some(l=>l.id===retirada.id));
  check('saldo da caixinha volta a 250 depois de remover a retirada', Math.abs(Calc.saldoCaixinha(Store.get().caixinhasLancamentos, 'operacional').saldo - 250) < 0.001);
  check('lançamentos de caixinha NUNCA tocam a tabela real de entradas (continua só a entrada de 1000 registrada)', Store.get().entradas.filter(e=>Math.abs(e.valor-1000)<0.001).length === 1);

  // Diagnóstico do erro "Não foi possível salvar 'entrada'..." que a usuária reportou
  // acontecer sempre ao registrar uma entrada (inclusive vindas de parcela de contrato
  // recebida), mesmo a entrada aparecendo salva na tela. Sem acesso ao projeto Supabase
  // dela para ver o erro real, o toast agora inclui o detalhe técnico (mensagem + código)
  // devolvido pelo banco, pra próxima vez que acontecer dar pra saber a causa exata só
  // pelo print da tela (RLS, constraint, coluna obrigatória, etc.).
  __db.__forcarErro = { table:'entradas', op:'insert', error:{ message:'new row violates row-level security policy for table "entradas"', code:'42501' } };
  Store.addEntrada({ data:'2026-08-19', valor:50, categoriaId:null, formaPagamento:'PIX' });
  await flush();
  check('erro de verdade na gravação da entrada dispara o toast de erro', __toastEl.className.includes('toast-erro'));
  check('toast de erro de entrada inclui a mensagem técnica devolvida pelo banco', __toastEl.textContent.includes('new row violates row-level security policy'));
  check('toast de erro de entrada inclui o código do erro', __toastEl.textContent.includes('42501'));
  check('mesmo com erro forçado na gravação, a entrada continua no estado local (é por isso que "salva mesmo assim" na tela)', Store.get().entradas.some(e=>e.data==='2026-08-19' && Math.abs(e.valor-50)<0.001));
  __toastEl.className = ''; __toastEl.textContent = ''; // limpa o toast proposital deste teste antes do check final abaixo

  check('nenhum toast de erro disparado', !__toastEl.className.includes('toast-erro'));

  console.log('=== RESULTADO (mock Store / lógica, sem RLS real) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? '\\nTODOS OS TESTES PASSARAM' : '\\nALGUM TESTE FALHOU');
  __setExit(allOk?0:1);
})().catch(e=>{ console.error('ERRO NO TESTE:', e); __setExit(1); });
`;

sandbox.__db = db;
sandbox.__toastLog = toastLog;
sandbox.__toastEl = toastEl;
sandbox.__setExit = (code)=>{ process.exitCode = code; };

vm.runInContext(testBody, context, { filename: 'test-body.js' });
