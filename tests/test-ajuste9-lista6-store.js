/* =====================================================================
   Testes da NOVA lista de 6 ajustes pedida pela usuária logo depois da
   entrega do Ajuste 8 (Precificação sobre custo + revenda + filtro +
   exportação + caixinha gerando Saída). Cobre a parte de STORE/CÁLCULO
   (sem tela — isso é coberto por tests/test-ajuste9-lista6-render.js):

   1. "puxe a categoria de entrada de acordo com o cadastro" —
      Store.obterOuCriarCategoriaEntradaPorNome (encontra por nome, cria
      se não existir).
   2. "gerente e admin tenha a opção de excluir usuarios" —
      Store.excluirUsuarioEmpresa / AdminStore.excluirUsuarioEmpresa
      (passam pela função de servidor api/excluir-usuario.js, aqui
      mockada — o teste confere só se Store/AdminStore chamam certo e
      atualizam o cache local).
   2b. (Fase 4, parte 53) "quero conseguir excluir contas inativas" —
      AdminStore.excluirEmpresa (passa pela função de servidor
      api/excluir-empresa.js, aqui mockada) — confere que chama a API
      com o companyId certo, remove a empresa do cache local e registra
      auditoria com company_id NULO (a empresa já não existe mais — ver
      comentário em AdminStore.excluirEmpresa) mas o id real dentro de
      "detalhes".
   3. "a categoria do produto seja uma lista suspensa de acordo com os
      cadastros (que precisa adicionar também)" —
      Store.addCategoriaProduto / obterOuCriarCategoriaProdutoPorNome /
      removeCategoriaProduto (bloqueado se em uso por algum produto).
   5. "adicione um campo de data ao cadastrar um custo fixo para ter um
      lembrete" — Store.addCustoFixo/updateCustoFixo persistindo
      dataVencimento, e Alertas.gerar produzindo o alerta de vencimento
      próximo/atrasado.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

/* =====================================================================
   PARTE 1 — Store da empresa (banco falso em memória)
   ===================================================================== */
async function testarStoreEmpresa(){
  const db = {
    companies:{}, insumos:[], insumos_historico_precos:[], insumos_itens_preparo:[], fichas_tecnicas:[], fichas_tecnicas_itens:[],
    custos_fixos:[], taxas:[], notificacoes:[], categorias:[], categorias_produto:[], entradas:[], saidas:[], planejado:[],
    clientes:[], vendas:[], vendas_itens:[], servicos:[], servicos_itens:[], metas:[], reservas:[], contratos:[],
    contratos_parcelas:[], caixinhas:[], caixinhas_lancamentos:[], users:[], lojas:[], movimentos_estoque:[], combos:[], combos_itens:[], cartoes:[], compras_cartao:[], fichas_tecnicas_variacoes:[], fichas_tecnicas_fotos:[], fretes:[], fichas_tecnicas_cores:[]
  };
  db.companies['company-teste'] = { id:'company-teste', nome:'Donana Lanchonete', faturamento_medio_mensal: 15000 };

  function matchEq(rows, field, value){ return rows.filter(r=>r[field]===value); }
  function builder(table){
    const state = { filters: [], single:false };
    const self = {
      select(){ return self; },
      eq(field, value){ state.filters.push([field,value]); return self; },
      order(){ return self; },
      limit(){ return self; },
      single(){ state.single = true; return self; },
      insert(row){
        const rows = Array.isArray(row) ? row : [row];
        rows.forEach(r=>db[table].push(r));
        return Promise.resolve({ data: rows, error: null });
      },
      update(patch){
        return {
          eq(field, value){
            if(table==='companies'){ Object.assign(db.companies[value], patch); return Promise.resolve({ data:[db.companies[value]], error:null }); }
            db[table].filter(r=>r[field]===value).forEach(r=>Object.assign(r, patch));
            return Promise.resolve({ data: db[table].filter(r=>r[field]===value), error: null });
          }
        };
      },
      delete(){ return { eq(field, value){ db[table] = db[table].filter(r=>r[field]!==value); return Promise.resolve({ data:[], error:null }); } }; },
      then(resolve){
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

  const toastLog = [];
  const sandbox = {
    console,
    window: {},
    crypto: { randomUUID: () => nodeCrypto.randomUUID() },
    document: { getElementById(id){ if(id==='toast') return { className:'', textContent:'', _timer:null }; return null; } },
    showToast: (msg, tipo)=>{ toastLog.push({msg, tipo}); },
    supabaseClient: {
      from: (table)=>builder(table),
      auth: { getSession: async()=>({ data: { session: { access_token: 'tok-fake' } } }) }
    },
    Auth: { state: { companyId: 'company-teste', userId: 'user-gerente-1', empresaNome: 'Donana Lanchonete', papel: 'company_admin' } },
    Promise, setTimeout, clearTimeout
  };
  sandbox.window.crypto = sandbox.crypto;
  sandbox.window.fetch = async ()=>({ ok:true, json: async()=>({}) });
  const context = vm.createContext(sandbox);

  function loadInContext(file){
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  loadInContext('utils.js');
  loadInContext('store.js');
  loadInContext('calculos.js');
  loadInContext('alertas.js');

  await new Promise((resolve, reject)=>{
    sandbox.__resolve = resolve;
    sandbox.__reject = reject;
    const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }
  const flush = () => new Promise(r=>setTimeout(r,0));

  await Store.init();

  /* ---------------- 1. Categoria de entrada "puxada" do cadastro ---------------- */
  // Nota (Ajuste 19): Store.init() agora auto-cria a categoria especial "Transferência
  // entre contas" (tipo entrada e tipo saída) via _garantirCategoriasEspeciais, então
  // excluímos categorias com transferencia:true desta contagem inicial.
  check('obterOuCriarCategoriaEntradaPorNome cria a categoria quando ainda não existe', Store.get().categorias.filter(c=>c.tipo==='entrada' && !c.transferencia).length===0);
  const catEspetinho = Store.obterOuCriarCategoriaEntradaPorNome('Espetinho');
  check('categoria criada tem o nome do produto e tipo entrada', catEspetinho.nome==='Espetinho' && catEspetinho.tipo==='entrada');
  check('categoria criada foi persistida no banco falso', __db.categorias.some(c=>c.id===catEspetinho.id && c.nome==='Espetinho'));
  const catEspetinhoDeNovo = Store.obterOuCriarCategoriaEntradaPorNome('espetinho');
  check('chamando de novo (case diferente) encontra a MESMA categoria, não duplica', catEspetinhoDeNovo.id===catEspetinho.id);
  check('não duplicou a categoria no banco falso', __db.categorias.filter(c=>c.nome.toLowerCase()==='espetinho').length===1);
  check('nome vazio/nulo não cria nada e devolve null', Store.obterOuCriarCategoriaEntradaPorNome('')===null && Store.obterOuCriarCategoriaEntradaPorNome(null)===null);

  /* ---------------- 3. Categorias de produto (cadastro próprio) ---------------- */
  const catProdutoBebidas = Store.addCategoriaProduto('Bebidas');
  await flush();
  check('addCategoriaProduto adiciona no cache local', Store.get().categoriasProduto.some(c=>c.id===catProdutoBebidas.id && c.nome==='Bebidas'));
  check('addCategoriaProduto persiste no banco falso (categorias_produto)', __db.categorias_produto.some(c=>c.id===catProdutoBebidas.id && c.nome==='Bebidas'));

  const catProdutoBebidasDeNovo = Store.obterOuCriarCategoriaProdutoPorNome('bebidas');
  check('obterOuCriarCategoriaProdutoPorNome encontra por nome (case-insensitive), não duplica', catProdutoBebidasDeNovo.id===catProdutoBebidas.id && Store.get().categoriasProduto.length===1);

  const catProdutoSalgados = Store.obterOuCriarCategoriaProdutoPorNome('Salgados');
  check('obterOuCriarCategoriaProdutoPorNome cria quando não existe ainda', Store.get().categoriasProduto.length===2 && catProdutoSalgados.nome==='Salgados');

  // Cadastra um produto usando a categoria "Bebidas" para testar o bloqueio de exclusão em uso.
  const fichaCoca = Store.addFicha({ nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade', tipoProduto:'revenda', precoCompra:3, precoAtual:6 });
  await flush();
  const bloqueado = Store.removeCategoriaProduto(catProdutoBebidas.id);
  check('removeCategoriaProduto bloqueia exclusão quando um produto usa essa categoria', !!bloqueado.erro);
  check('categoria em uso continua no cache local (bloqueio de verdade)', Store.get().categoriasProduto.some(c=>c.id===catProdutoBebidas.id));

  const removidoOk = Store.removeCategoriaProduto(catProdutoSalgados.id);
  check('removeCategoriaProduto funciona normalmente quando a categoria não está em uso', removidoOk.ok===true && !Store.get().categoriasProduto.some(c=>c.id===catProdutoSalgados.id));
  check('removeCategoriaProduto removeu do banco falso também', !__db.categorias_produto.some(c=>c.id===catProdutoSalgados.id));

  /* ---------------- 2. Excluir usuário da empresa (Gerente) ---------------- */
  Store._state.usuariosEmpresa = [
    { id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null },
    { id:'user-colab-1', nome:'Zeca', email:'zeca@donana.com', papel:'company_user', funcao:'Caixa', criadoEm:new Date().toISOString(), ultimoAcesso:null }
  ];
  let ultimaChamadaExcluir = null;
  chamarApiExcluirUsuario = async (payload) => { ultimaChamadaExcluir = payload; return { ok:true, userId: payload.userId }; };
  const rExcluir = await Store.excluirUsuarioEmpresa('user-colab-1');
  check('Store.excluirUsuarioEmpresa chama a API com o userId certo', ultimaChamadaExcluir && ultimaChamadaExcluir.userId==='user-colab-1');
  check('Store.excluirUsuarioEmpresa remove o usuário do cache local', !Store.get().usuariosEmpresa.some(u=>u.id==='user-colab-1'));
  check('Store.excluirUsuarioEmpresa devolve ok', rExcluir.ok===true);
  check('o Gerente continua no cache local (só o Colaborador foi excluído)', Store.get().usuariosEmpresa.some(u=>u.id==='user-gerente-1'));

  // Erro da API chega até quem chamou, não é escondido.
  chamarApiExcluirUsuario = async () => { throw new Error('Como Gerente, você só pode excluir Colaboradores — não outro Gerente ou Admin FLYNOW.'); };
  let erroCapturado = null;
  Store._state.usuariosEmpresa.push({ id:'user-gerente-2', nome:'Outro Gerente', email:'g2@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null });
  try{ await Store.excluirUsuarioEmpresa('user-gerente-2'); }catch(e){ erroCapturado = e.message; }
  check('erro de permissão da API chega até quem chamou Store.excluirUsuarioEmpresa', erroCapturado==='Como Gerente, você só pode excluir Colaboradores — não outro Gerente ou Admin FLYNOW.');
  check('usuário NÃO foi removido do cache local quando a API recusou', Store.get().usuariosEmpresa.some(u=>u.id==='user-gerente-2'));

  /* ---------------- 5. Custo fixo com data de vencimento + alerta ---------------- */
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  function dataMaisDias(dias){ const d = new Date(hoje); d.setDate(d.getDate()+dias); return d.toISOString().substring(0,10); }

  const cfPerto = Store.addCustoFixo({ categoria:'Aluguel', descricao:'Aluguel da loja', valorMensal:1200, dataVencimento: dataMaisDias(3) });
  await flush();
  check('addCustoFixo grava dataVencimento no objeto local', cfPerto.dataVencimento===dataMaisDias(3));
  check('addCustoFixo persiste data_vencimento no banco falso', __db.custos_fixos.some(c=>c.id===cfPerto.id && c.data_vencimento===dataMaisDias(3)));

  const cfLonge = Store.addCustoFixo({ categoria:'Internet', descricao:'', valorMensal:150, dataVencimento: dataMaisDias(20) });
  const cfAtrasado = Store.addCustoFixo({ categoria:'Água', descricao:'', valorMensal:80, dataVencimento: dataMaisDias(-2) });
  const cfSemData = Store.addCustoFixo({ categoria:'Contabilidade', descricao:'', valorMensal:300, dataVencimento: null });
  await flush();

  Store.updateCustoFixo(cfLonge.id, { categoria:'Internet', descricao:'', valorMensal:150, dataVencimento: dataMaisDias(1) });
  await flush();
  check('updateCustoFixo atualiza dataVencimento no cache local', Store.get().custosFixos.find(c=>c.id===cfLonge.id).dataVencimento===dataMaisDias(1));
  check('updateCustoFixo persiste a nova data no banco falso', __db.custos_fixos.find(c=>c.id===cfLonge.id).data_vencimento===dataMaisDias(1));

  const alertas = Alertas.gerar([], Store.get());
  const alertasVencimento = alertas.filter(a=>a.tipo==='custo_fixo_vencimento');
  check('gera alerta para custo fixo vencendo em 3 dias (dentro dos 7 dias de aviso)', alertasVencimento.some(a=>a.custoFixoId===cfPerto.id && a.nivel==='atencao'));
  check('gera alerta CRÍTICO para custo fixo já atrasado', alertasVencimento.some(a=>a.custoFixoId===cfAtrasado.id && a.nivel==='critico'));
  check('gera alerta para custo fixo vencendo em 1 dia (depois de editado)', alertasVencimento.some(a=>a.custoFixoId===cfLonge.id));
  check('NÃO gera alerta para custo fixo sem data de vencimento', !alertasVencimento.some(a=>a.custoFixoId===cfSemData.id));
  check('mensagem do alerta menciona a categoria e o valor', alertasVencimento.find(a=>a.custoFixoId===cfPerto.id).mensagem.includes('Aluguel'));

  check('nenhum toast de erro disparado durante o teste (empresa)', __toastLog.filter(t=>t.tipo==='erro').length === 0);

  __setResultados(checks);
})().catch(e=>{ __reject(e); });
`;
    sandbox.__db = db;
    sandbox.__toastLog = toastLog;
    sandbox.__setResultados = (r)=>{ r.forEach(c=>check(c.name, c.ok)); resolve(); };
    try{
      vm.runInContext(testBody, context, { filename: 'test-body-ajuste9-store-empresa.js' });
    }catch(e){ reject(e); }
  });
}

/* =====================================================================
   PARTE 2 — AdminStore.excluirUsuarioEmpresa (flynow_admin, cross-tenant)
   ===================================================================== */
async function testarAdminStore(){
  const db = { plans:[], plan_features:[], companies:[], users:[], admin_audit_logs:[] };
  function builder(table){
    const state = { filters: [], single:false };
    const self = {
      select(){ return self; }, eq(f,v){ state.filters.push([f,v]); return self; },
      order(){ return self; }, limit(){ return self; }, single(){ state.single=true; return self; },
      insert(row){ const rows = Array.isArray(row)?row:[row]; rows.forEach(r=>db[table].push(r)); return Promise.resolve({data:rows,error:null}); },
      delete(){ return { eq(f,v){ db[table] = db[table].filter(r=>r[f]!==v); return Promise.resolve({data:[],error:null}); } }; },
      then(resolve){
        let rows = db[table];
        state.filters.forEach(([f,v])=>{ rows = rows.filter(r=>r[f]===v); });
        if(state.single) return Promise.resolve(resolve({ data: rows[0]||null, error: rows[0]?null:{message:'not found'} }));
        return Promise.resolve(resolve({ data: rows, error: null }));
      }
    };
    return self;
  }
  const sandbox = {
    console, window: {}, crypto: { randomUUID: () => nodeCrypto.randomUUID() },
    supabaseClient: { from: (table)=>builder(table) },
    Auth: { state: { companyId: 'company-flynow-interna', userId: 'user-admin-1', empresaNome: 'FLYNOW Consultoria', papel: 'flynow_admin' } },
    Promise, setTimeout, clearTimeout
  };
  sandbox.window.crypto = sandbox.crypto;
  const context = vm.createContext(sandbox);
  function loadInContext(file){
    const code = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  loadInContext('utils.js');
  loadInContext('store.js');
  loadInContext('store-admin.js');

  await new Promise((resolve, reject)=>{
    const testBody = `
(async () => {
  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  AdminStore._state = {
    plans:[], planFeatures:[], companies:[{id:'comp-a', nome:'Empresa A'}, {id:'comp-b', nome:'Empresa B (de teste, sem usuário)'}],
    users:[{ id:'user-a1', nome:'Ana', email:'ana@empresaa.com', papel:'company_admin', companyId:'comp-a', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
  };
  let ultimaChamada = null;
  chamarApiExcluirUsuario = async (payload) => { ultimaChamada = payload; return { ok:true, userId: payload.userId }; };

  const r = await AdminStore.excluirUsuarioEmpresa('user-a1');
  check('AdminStore.excluirUsuarioEmpresa chama a API com o userId certo', ultimaChamada && ultimaChamada.userId==='user-a1');
  check('AdminStore.excluirUsuarioEmpresa remove do cache local', !AdminStore.get().users.some(u=>u.id==='user-a1'));
  check('AdminStore.excluirUsuarioEmpresa devolve ok', r.ok===true);
  check('AdminStore.excluirUsuarioEmpresa registra auditoria administrativa', __db.admin_audit_logs.some(l=>l.acao==='excluir_usuario' && l.detalhes && l.detalhes.userId==='user-a1'));

  /* ---------------- 2b. Excluir empresa (Fase 4, parte 53) ---------------- */
  let ultimaChamadaEmpresa = null;
  chamarApiExcluirEmpresa = async (payload) => { ultimaChamadaEmpresa = payload; return { ok:true, companyId: payload.companyId, nome:'Empresa B (de teste, sem usuário)' }; };

  const rEmpresa = await AdminStore.excluirEmpresa('comp-b');
  check('AdminStore.excluirEmpresa chama a API com o companyId certo', ultimaChamadaEmpresa && ultimaChamadaEmpresa.companyId==='comp-b');
  check('AdminStore.excluirEmpresa remove a empresa do cache local', !AdminStore.get().companies.some(c=>c.id==='comp-b'));
  check('A empresa A (não excluída) continua no cache local', AdminStore.get().companies.some(c=>c.id==='comp-a'));
  check('AdminStore.excluirEmpresa devolve ok', rEmpresa.ok===true);
  check('AdminStore.excluirEmpresa registra auditoria com company_id nulo (a empresa já não existe mais) mas o id real dentro de "detalhes"', __db.admin_audit_logs.some(l=>l.acao==='excluir_empresa' && l.company_id==null && l.detalhes && l.detalhes.companyId==='comp-b'));

  // Erro da API (ex: empresa ainda com usuário) chega até quem chamou, não é escondido.
  chamarApiExcluirEmpresa = async () => { throw new Error('Esta empresa ainda tem 1 usuário(s) vinculado(s). Exclua os usuários dela primeiro (na tela de detalhe da empresa) antes de excluir a empresa.'); };
  let erroEmpresa = null;
  try{ await AdminStore.excluirEmpresa('comp-a'); }catch(e){ erroEmpresa = e.message; }
  check('erro da API (empresa ainda com usuário) chega até quem chamou AdminStore.excluirEmpresa', erroEmpresa==='Esta empresa ainda tem 1 usuário(s) vinculado(s). Exclua os usuários dela primeiro (na tela de detalhe da empresa) antes de excluir a empresa.');
  check('empresa A continua no cache local depois do erro (nada foi removido)', AdminStore.get().companies.some(c=>c.id==='comp-a'));

  __setResultados(checks);
})().catch(e=>{ __reject(e); });
`;
    sandbox.__db = db;
    sandbox.__setResultados = (r)=>{ r.forEach(c=>check(c.name, c.ok)); resolve(); };
    sandbox.__reject = reject;
    try{
      vm.runInContext(testBody, context, { filename: 'test-body-ajuste9-adminstore.js' });
    }catch(e){ reject(e); }
  });
}

(async () => {
  try{
    await testarStoreEmpresa();
    await testarAdminStore();
  }catch(e){
    console.error('ERRO NO TESTE:', e);
  }

  console.log('=== RESULTADO FINAL (Lista de 6 ajustes pós-Ajuste 8 — Store) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
  process.exitCode = allOk ? 0 : 1;
})();
