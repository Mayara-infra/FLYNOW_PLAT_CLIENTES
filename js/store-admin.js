/* =====================================================================
   FLYNOW GESTÃO — Camada de dados do Admin Flynow (Etapa 6.1)
   ---------------------------------------------------------------------
   Módulo SEPARADO do Store principal (js/store.js) — de propósito.
   O Store existente é sempre "da empresa logada" (tudo filtrado por
   company_id). O AdminStore é o oposto: só carrega dados quando o
   usuário logado é flynow_admin, e enxerga TODAS as empresas — o
   acesso cross-tenant é liberado pelas policies novas de RLS
   (sql/008_etapa6_planos_admin.sql), nunca pelo front.

   Por isso o AdminStore:
     - NÃO é carregado em App.iniciarAposLogin() para todo usuário —
       só quando uma rota #/admin... é acessada (ver js/app.js).
     - Reaproveita os mesmos utilitários do Store principal (_sb(),
       _persistir(), uuidv4()) já declarados em js/store.js, que é
       carregado antes deste arquivo em index.html.
     - Segue o mesmo padrão "otimista": atualiza o cache local em
       memória na hora, e dispara a gravação real no Supabase em
       paralelo — se a gravação falhar, o usuário vê um toast de erro
       (nunca fica um erro escondido).
   ===================================================================== */

function _estadoAdminPadrao(){
  return {
    plans: [],
    planFeatures: [],
    companies: [],
    users: []
  };
}

const AdminStore = {
  _state: null,

  async init(){
    console.log('[AdminStore] init() — carregando dados administrativos (todas as empresas)');
    this._state = await this._carregarDoSupabase();
    console.log('[AdminStore] init() concluído.');
    return this._state;
  },

  get(){
    if(!this._state) throw new Error('AdminStore.get() chamado antes de AdminStore.init().');
    return this._state;
  },

  async _carregarDoSupabase(){
    const sb = _sb();
    const estado = _estadoAdminPadrao();

    const [plansRes, featuresRes, companiesRes, usersRes] = await Promise.all([
      sb.from('plans').select('*').order('ordem', {ascending:true}),
      sb.from('plan_features').select('*'),
      sb.from('companies').select('*').order('criado_em', {ascending:false}),
      sb.from('users').select('id, nome, email, papel, company_id, criado_em, ultimo_acesso').order('criado_em', {ascending:true})
    ]);

    [
      ['plans', plansRes], ['plan_features', featuresRes],
      ['companies', companiesRes], ['users', usersRes]
    ].forEach(([nome, res])=>{
      if(res.error) console.error(`[AdminStore] Falha ao carregar "${nome}":`, res.error);
    });

    estado.plans = (plansRes.data || []).map(p=>({
      id: p.id, chave: p.chave, nome: p.nome, valorMensal: Number(p.valor_mensal),
      descricao: p.descricao || '', limiteUsuarios: p.limite_usuarios==null ? null : Number(p.limite_usuarios),
      ordem: p.ordem, ativo: !!p.ativo, criadoEm: p.criado_em
    }));

    estado.planFeatures = (featuresRes.data || []).map(f=>({
      id: f.id, planId: f.plan_id, featureKey: f.feature_key, enabled: !!f.enabled
    }));

    estado.companies = (companiesRes.data || []).map(c=>({
      id: c.id, nome: c.nome, status: c.status, plano: c.plano || 'padrao',
      planId: c.plan_id || null, faturamentoMedioMensal: c.faturamento_medio_mensal==null ? null : Number(c.faturamento_medio_mensal),
      segmentoNegocio: c.segmento_negocio || null, criadoEm: c.criado_em
    }));

    estado.users = (usersRes.data || []).map(u=>({
      id: u.id, nome: u.nome, email: u.email, papel: u.papel, companyId: u.company_id,
      criadoEm: u.criado_em, ultimoAcesso: u.ultimo_acesso
    }));

    return estado;
  },

  /* ---------------- Auditoria administrativa ---------------- */
  _registrarAuditoria(acao, companyId, detalhes){
    _persistir(_sb().from('admin_audit_logs').insert({
      id: uuidv4(), admin_user_id: Auth.state.userId, company_id: companyId || null,
      acao, detalhes: detalhes || null
    }), `auditoria administrativa (${acao})`);
  },

  /* ---------------- PLANOS ---------------- */
  listarPlanos(){
    return this._state.plans;
  },
  getPlano(id){
    return this._state.plans.find(p=>p.id===id) || null;
  },
  featuresDoPlano(planId){
    return this._state.planFeatures.filter(f=>f.planId===planId);
  },
  addPlano(dados){
    const id = uuidv4();
    const item = {
      id, chave: dados.chave, nome: dados.nome, valorMensal: Number(dados.valorMensal)||0,
      descricao: dados.descricao || '', limiteUsuarios: dados.limiteUsuarios==null || dados.limiteUsuarios===''? null : Number(dados.limiteUsuarios),
      ordem: dados.ordem==null ? (this._state.plans.length+1) : Number(dados.ordem),
      ativo: dados.ativo!==false, criadoEm: new Date().toISOString()
    };
    this._state.plans.push(item);
    _persistir(_sb().from('plans').insert({
      id, chave: item.chave, nome: item.nome, valor_mensal: item.valorMensal,
      descricao: item.descricao, limite_usuarios: item.limiteUsuarios, ordem: item.ordem, ativo: item.ativo
    }), `plano "${item.nome}"`);
    this._registrarAuditoria('criar_plano', null, {planoId:id, nome:item.nome});
    return item;
  },
  updatePlano(id, dados){
    const item = this.getPlano(id);
    if(!item) return null;
    Object.assign(item, dados);
    if('valorMensal' in dados) item.valorMensal = Number(item.valorMensal)||0;
    if('limiteUsuarios' in dados) item.limiteUsuarios = (item.limiteUsuarios==null || item.limiteUsuarios==='') ? null : Number(item.limiteUsuarios);
    _persistir(_sb().from('plans').update({
      chave: item.chave, nome: item.nome, valor_mensal: item.valorMensal, descricao: item.descricao,
      limite_usuarios: item.limiteUsuarios, ordem: item.ordem, ativo: item.ativo
    }).eq('id', id), `plano "${item.nome}"`);
    this._registrarAuditoria('editar_plano', null, {planoId:id, nome:item.nome});
    return item;
  },
  /** Remove um plano — bloqueado se alguma empresa estiver vinculada a ele, para nunca deixar uma empresa "órfã" de plano sem o admin decidir isso explicitamente. */
  removePlano(id){
    const emUso = this._state.companies.some(c=>c.planId===id);
    if(emUso) return {erro:'Este plano está atribuído a uma ou mais empresas e não pode ser removido. Troque o plano dessas empresas primeiro.'};
    const item = this.getPlano(id);
    this._state.plans = this._state.plans.filter(p=>p.id!==id);
    this._state.planFeatures = this._state.planFeatures.filter(f=>f.planId!==id);
    _persistir(_sb().from('plans').delete().eq('id', id), `remoção do plano "${item ? item.nome : ''}"`);
    this._registrarAuditoria('excluir_plano', null, {planoId:id, nome: item ? item.nome : ''});
    return {ok:true};
  },
  /** Liga/desliga uma feature de um plano (upsert por plan_id+feature_key). */
  definirFeaturePlano(planId, featureKey, enabled){
    let item = this._state.planFeatures.find(f=>f.planId===planId && f.featureKey===featureKey);
    if(item){
      item.enabled = enabled;
    }else{
      item = {id: uuidv4(), planId, featureKey, enabled};
      this._state.planFeatures.push(item);
    }
    _persistir(
      _sb().from('plan_features').upsert({
        id: item.id, plan_id: planId, feature_key: featureKey, enabled
      }, {onConflict: 'plan_id,feature_key'}),
      `feature "${featureKey}" do plano`
    );
    return item;
  },

  /* ---------------- EMPRESAS (visão administrativa) ---------------- */
  listarEmpresas(){
    return this._state.companies;
  },
  getEmpresa(id){
    return this._state.companies.find(c=>c.id===id) || null;
  },
  usuariosDaEmpresa(companyId){
    return this._state.users.filter(u=>u.companyId===companyId);
  },
  /**
   * Ajuste pós-7.3 — Admin FLYNOW exclui um usuário de qualquer empresa
   * (pedido: "gerente e admin tenha a opção de excluir usuarios"). Passa
   * pela mesma função de servidor api/excluir-usuario.js usada pelo
   * Gerente (ver js/render-usuarios.js) — lá a permissão de flynow_admin
   * já é mais ampla (qualquer papel, qualquer empresa, exceto si mesmo).
   */
  async excluirUsuarioEmpresa(userId){
    const usuario = this._state.users.find(u=>u.id===userId);
    await chamarApiExcluirUsuario({ userId });
    this._state.users = this._state.users.filter(u=>u.id!==userId);
    this._registrarAuditoria('excluir_usuario', usuario ? usuario.companyId : null, {userId, nome: usuario ? usuario.nome : ''});
    return {ok:true};
  },
  /**
   * Fase 4, parte 53 — Admin FLYNOW exclui uma empresa inteira (pedido:
   * "quero conseguir excluir contas inativas", print do Admin Flynow com
   * várias linhas duplicadas/de teste sem usuário nenhum). Passa por
   * api/excluir-empresa.js (só ela tem service role key) — lá é onde a
   * permissão (só flynow_admin) e o pré-requisito (empresa sem nenhum
   * usuário vinculado) são checados de verdade; o front nunca decide
   * isso sozinho. Excluir a empresa apaga em cascata TODOS os dados dela
   * em todas as tabelas (é o "on delete cascade" de company_id, já
   * existente desde a Etapa 1) — permanente, sem volta.
   */
  async excluirEmpresa(companyId){
    const empresa = this.getEmpresa(companyId);
    await chamarApiExcluirEmpresa({ companyId });
    this._state.companies = this._state.companies.filter(c=>c.id!==companyId);
    this._registrarAuditoria('excluir_empresa', null, {companyId, nome: empresa ? empresa.nome : ''});
    return {ok:true};
  },
  /** Atribui/troca o plano de uma empresa. Sempre uma ação explícita do Admin Flynow — nunca automática nesta etapa. */
  atribuirPlanoEmpresa(companyId, planId){
    const empresa = this.getEmpresa(companyId);
    if(!empresa) return null;
    const planoAnteriorId = empresa.planId;
    empresa.planId = planId || null;
    _persistir(_sb().from('companies').update({plan_id: empresa.planId}).eq('id', companyId), `plano da empresa "${empresa.nome}"`);
    this._registrarAuditoria('atribuir_plano_empresa', companyId, {planoAnteriorId, planoNovoId: empresa.planId});
    return empresa;
  },

  /* ---------------- CRIAÇÃO DE EMPRESA (Etapa 6.2) ---------------- */
  /**
   * Cadastra uma empresa nova + o primeiro usuário dela (sempre Gerente
   * — não faz sentido uma empresa nascer sem ninguém com acesso
   * completo) numa única chamada, via a função de servidor
   * api/criar-usuario.js (só ela pode criar um login de verdade).
   * Assíncrona de propósito — quem chamar precisa usar await e tratar
   * o erro (ver render-admin-empresas.js).
   * dadosEmpresa: { nome, status?, faturamentoMedioMensal?, segmentoNegocio? }
   * dadosGerente: { nome, email, senha }
   */
  async criarEmpresaComGerente(dadosEmpresa, dadosGerente){
    const resultado = await chamarApiCriarUsuario({
      nome: dadosGerente.nome, email: dadosGerente.email, senha: dadosGerente.senha,
      novaEmpresa: {
        nome: dadosEmpresa.nome, status: dadosEmpresa.status || 'teste',
        faturamentoMedioMensal: dadosEmpresa.faturamentoMedioMensal ?? null,
        segmentoNegocio: dadosEmpresa.segmentoNegocio || null
      }
    });
    this._state.companies.unshift({
      id: resultado.companyId, nome: dadosEmpresa.nome, status: dadosEmpresa.status || 'teste',
      planId: null, faturamentoMedioMensal: dadosEmpresa.faturamentoMedioMensal ?? null,
      segmentoNegocio: dadosEmpresa.segmentoNegocio || null, criadoEm: new Date().toISOString()
    });
    this._state.users.push({
      id: resultado.userId, nome: dadosGerente.nome, email: dadosGerente.email, papel: 'company_admin',
      companyId: resultado.companyId, criadoEm: new Date().toISOString(), ultimoAcesso: null
    });
    this._registrarAuditoria('criar_empresa', resultado.companyId, {nome: dadosEmpresa.nome});
    return resultado;
  },

  /* ---------------- KPIs básicos do dashboard admin (Etapa 6.1) ---------------- */
  /**
   * KPIs que já dá pra calcular sem tabela de assinatura ainda — só a
   * partir de companies.status. MRR, churn, trial e afins dependem de
   * `subscriptions` (Etapa 6.2) e NÃO são inventados aqui.
   */
  kpisBasicos(){
    const empresas = this._state.companies;
    const porStatus = {ativa:0, inativa:0, teste:0};
    empresas.forEach(c=>{ if(porStatus[c.status]!=null) porStatus[c.status]++; });
    return {
      totalEmpresas: empresas.length,
      porStatus,
      totalUsuarios: this._state.users.length
    };
  }
};
