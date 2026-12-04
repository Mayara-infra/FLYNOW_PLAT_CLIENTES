/* =====================================================================
   FLYNOW GESTÃO — Camada de dados (Store)
   ---------------------------------------------------------------------
   Responsabilidade única: guardar e persistir os DADOS inseridos pelo
   usuário (insumos, fichas técnicas, custos fixos, taxas, notificações).

   Esta camada NÃO faz cálculo financeiro (isso fica em calculos.js) e
   NÃO decide o que mostrar na tela (isso fica nos módulos render-*.js).

   ---------------------------------------------------------------------
   MUDANÇA DA ETAPA 1: antes os dados viviam só no localStorage do
   navegador. Agora vivem no banco de dados (Supabase/Postgres), sempre
   vinculados à empresa (company_id) do usuário logado — com isolamento
   garantido por Row Level Security no próprio banco.

   Para não ter que reescrever as telas (render-*.js), a forma de USAR
   o Store continua a mesma: Store.get() devolve o estado da empresa de
   forma síncrona, e addX/updateX/removeX continuam síncronos do ponto
   de vista de quem chama. Por trás, cada mutação:
     1. Atualiza um cache local em memória (this._state) na hora —
        é esse cache que todas as telas leem.
     2. Dispara, em paralelo, a gravação real no Supabase.
   Se a gravação falhar (sem internet, sessão expirada etc.), o usuário
   vê um aviso (toast de erro) — o erro nunca é escondido.
   ===================================================================== */

function estadoPadrao(){
  return {
    meta: { empresa: '', faturamentoMedioMensal: null, segmentoNegocio: null, saldoInicialCaixa: null, saldoInicialData: null, saldoInicialAtualizadoEm: null, atualizadoEm: null,
      // Catálogo Online — ver sql/025.
      catalogoAtivo: false, catalogoSlug: null, whatsappCatalogo: '',
      // Catálogo Online — logo e cores personalizadas da vitrine (Fase 4, parte 37, ver sql/029).
      catalogoLogoUrl: null, catalogoLogoStoragePath: null, catalogoCorPrimaria: null, catalogoCorSecundaria: null,
      // Catálogo Online — frase (slogan) abaixo do nome + encaixe (posição/zoom) da logo maior (Fase 4, parte 74, ver sql/037).
      catalogoSlogan: null, catalogoLogoPosX: 50, catalogoLogoPosY: 50, catalogoLogoEscala: 1,
      // Catálogo Online — permitir "retirar na loja" na vitrine pública (Fase 4, parte 75, ver sql/038). Localidades/valores de frete ficam em estado.fretes, não aqui.
      catalogoPermiteRetirada: true,
      // Personalizar menu — rotas que a empresa escolheu ocultar da barra lateral (Fase 4, parte 48, ver sql/036).
      abasOcultas: [],
      // Logo do cliente na marca interna (barra lateral), no lugar da logo
      // da FLYNOW (Fase 4, parte 79, ver sql/041) — diferente da logo da
      // vitrine pública (catalogoLogoUrl, acima).
      logoSistemaUrl: null, logoSistemaStoragePath: null,
      // Fase 4, parte 87 — CNPJ + endereço da empresa, usados no cabeçalho
      // do PDF de orçamento (ver sql/045). Mesmo formato estruturado do
      // endereço de Clientes (Fase 4, parte 86).
      cnpj: '', enderecoCep: '', enderecoRua: '', enderecoNumero: '', enderecoComplemento: '',
      enderecoBairro: '', enderecoCidade: '', enderecoEstado: '' },
    insumos: [],
    fichas: [],
    custosFixos: [],
    taxas: [],
    notificacoes: [],
    // Pedido da Mayara (tela de Fiados, "quero que fique registrado as
    // alterações"): trilha de auditoria genérica de edições feitas pela
    // própria empresa (não confundir com admin_audit_logs, que é só do
    // painel interno da FLYNOW) — tabela "auditoria" já existia desde a
    // Etapa 1 mas nunca tinha sido usada por nenhuma tela até agora.
    auditoria: [],
    // Etapa 2
    categorias: [],
    // Catálogo Online — frete por localidade (Fase 4, parte 75, ver sql/038).
    fretes: [],
    // Ajuste pós-7.3 — categorias de PRODUTO (separadas das financeiras acima),
    // usadas como lista suspensa ao cadastrar uma ficha técnica.
    categoriasProduto: [],
    entradas: [],
    saidas: [],
    planejado: [],
    // Etapa 3
    clientes: [],
    vendas: [],
    // Fase 4, parte 85 — "Vendas" (Orçamentos): documento com vários
    // itens, pra imprimir/mandar pro cliente ANTES de virar venda de
    // verdade (ver Store.addOrcamento/aprovarOrcamento).
    orcamentos: [],
    // Etapa 4
    servicos: [],
    metas: [],
    reservas: [],
    // Etapa 5
    contratos: [],
    // Etapa 5 (Ajuste 6) — 4 caixinhas
    caixinhas: [],
    caixinhasLancamentos: [],
    // Etapa 6.2 — usuários da própria empresa (Gerente + Atendentes de caixa)
    usuariosEmpresa: [],
    // Ajuste pós-7.2, parte 3 — Estoque separado da Precificação:
    // Movimentações (histórico completo de entrada/saída/ajuste/transferência)
    // e Lojas (rótulo de rastreio — o saldo de estoque continua sendo um
    // número só por empresa, nunca separado por loja).
    lojas: [],
    movimentosEstoque: [],
    // Ajuste "Montar combos" — pacotes de produtos já cadastrados (ex: coffee
    // break), salvos como cadastro reutilizável (ver sql/021).
    combos: [],
    // Pedido da usuária — compras parceladas no cartão de crédito, previstas
    // em Planejado x Realizado (ver sql/023 e Calc.parcelasCompraCartao).
    cartoes: [],
    comprasCartao: []
  };
}

function _sb(){
  return supabaseClient;
}

/** Roda uma escrita no Supabase em segundo plano; nunca esconde erro. */
/** Monta um sufixo com o detalhe técnico do erro (mensagem + código do Postgres/Supabase,
 * quando existirem), para aparecer junto do toast de erro. Isso existe porque, sem acesso
 * direto ao projeto Supabase da cliente, o único jeito de diagnosticar um erro de gravação
 * que ela reporta é o texto que aparece na tela dela — por isso não escondemos mais o
 * detalhe técnico do erro, mesmo sendo menos "bonito". */
function _detalheErro(error){
  if(!error) return '';
  const partes = [];
  if(error.message) partes.push(error.message);
  else if(typeof error === 'string' && error) partes.push(error);
  if(error.code) partes.push(`código ${error.code}`);
  return partes.length ? ` (${partes.join(' — ')})` : '';
}

function _persistir(promessa, contexto){
  // Retorna uma Promise que NUNCA rejeita (resolve sempre, com {ok, error}),
  // pra quem quiser "esperar terminar de salvar" sem precisar de try/catch —
  // usado por fluxos críticos (ex: Nova entrada/venda) que preferem só
  // confirmar sucesso pro usuário depois que a gravação de verdade terminou,
  // reduzindo a chance de perder a gravação se a aba for trocada/fechada
  // logo depois de clicar em salvar.
  return Promise.resolve(promessa).then(({error})=>{
    if(error){
      console.error(`[Store] Falha ao salvar (${contexto}):`, error);
      showToast(`Não foi possível salvar "${contexto}" no banco de dados${_detalheErro(error)}. Verifique sua conexão e tente novamente.`, 'erro');
      return { ok:false, error };
    }
    return { ok:true, error:null };
  }).catch(e=>{
    console.error(`[Store] Falha ao salvar (${contexto}):`, e);
    showToast(`Não foi possível salvar "${contexto}" no banco de dados${_detalheErro(e)}. Verifique sua conexão e tente novamente.`, 'erro');
    return { ok:false, error:e };
  });
}

const Store = {
  _state: null,
  _companyId: null,

  async init(){
    this._companyId = Auth.state.companyId;
    console.log('[Store] init() — carregando dados da empresa', this._companyId);
    if(!this._companyId){
      throw new Error('Empresa não identificada (Auth.state.companyId vazio) — login incompleto.');
    }
    this._state = await this._carregarDoSupabase();
    console.log('[Store] init() concluído.');
    return this._state;
  },

  get(){
    if(!this._state) throw new Error('Store.get() chamado antes de Store.init() — verifique se o login já foi concluído.');
    // Defensivo (Ajuste pós-7.2, parte 3): um estado montado à mão (testes,
    // ou qualquer código antigo que ainda não conhecia estes dois campos)
    // pode não ter "lojas"/"movimentosEstoque" — nunca deixamos isso quebrar
    // uma tela, em vez de exigir que todo mock/teste antigo seja atualizado.
    if(!this._state.lojas) this._state.lojas = [];
    if(!this._state.movimentosEstoque) this._state.movimentosEstoque = [];
    if(!this._state.categoriasProduto) this._state.categoriasProduto = [];
    if(!this._state.combos) this._state.combos = [];
    if(!this._state.cartoes) this._state.cartoes = [];
    if(!this._state.comprasCartao) this._state.comprasCartao = [];
    if(!this._state.fretes) this._state.fretes = [];
    if(!this._state.orcamentos) this._state.orcamentos = [];
    if(!this._state.auditoria) this._state.auditoria = [];
    if(this._state.meta.catalogoPermiteRetirada==null) this._state.meta.catalogoPermiteRetirada = true;
    // Ajuste 19, ponto 2 — recalculado a cada leitura (nunca persistido)
    // para nunca depender de passar por addEntrada/updateEntrada: cobre
    // também um estado montado à mão (testes) ou qualquer forma futura de
    // um lançamento entrar em _state.entradas/_state.saidas sem passar por
    // essas duas funções.
    this._marcarTransferencias(this._state);
    return this._state;
  },

  async _carregarDoSupabase(){
    const companyId = this._companyId;
    const sb = _sb();
    const estado = estadoPadrao();

    const [empresaRes, insumosRes, histRes, itensPreparoRes, fichasRes, itensRes, custosRes, taxasRes, notifRes, categoriasRes, categoriasProdutoRes, entradasRes, saidasRes, planejadoRes, clientesRes, vendasRes, vendasItensRes, servicosRes, servicosItensRes, metasRes, reservasRes, contratosRes, contratosParcelasRes, caixinhasRes, caixinhasLancamentosRes, usuariosEmpresaRes, lojasRes, movimentosEstoqueRes, combosRes, combosItensRes, cartoesRes, comprasCartaoRes, fichasVariacoesRes, fichasFotosRes, fretesRes, fichasCoresRes, orcamentosRes, orcamentosItensRes, auditoriaRes] = await Promise.all([
      sb.from('companies').select('nome, faturamento_medio_mensal, segmento_negocio, saldo_inicial_caixa, saldo_inicial_data, saldo_inicial_atualizado_em, catalogo_ativo, catalogo_slug, whatsapp_catalogo, catalogo_logo_url, catalogo_logo_storage_path, catalogo_cor_primaria, catalogo_cor_secundaria, catalogo_slogan, catalogo_logo_pos_x, catalogo_logo_pos_y, catalogo_logo_escala, catalogo_permite_retirada, abas_ocultas, logo_sistema_url, logo_sistema_storage_path, cnpj, endereco_cep, endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_estado').eq('id', companyId).single(),
      sb.from('insumos').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('insumos_historico_precos').select('*').eq('company_id', companyId).order('data', {ascending:true}),
      sb.from('insumos_itens_preparo').select('*').eq('company_id', companyId),
      sb.from('fichas_tecnicas').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('fichas_tecnicas_itens').select('*').eq('company_id', companyId),
      sb.from('custos_fixos').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('taxas').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('notificacoes').select('*').eq('company_id', companyId).order('criado_em', {ascending:false}).limit(50),
      sb.from('categorias').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('categorias_produto').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('entradas').select('*').eq('company_id', companyId).order('data', {ascending:false}),
      sb.from('saidas').select('*').eq('company_id', companyId).order('data', {ascending:false}),
      sb.from('planejado').select('*').eq('company_id', companyId),
      sb.from('clientes').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('vendas').select('*').eq('company_id', companyId).order('data', {ascending:false}),
      sb.from('vendas_itens').select('*').eq('company_id', companyId),
      sb.from('servicos').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('servicos_itens').select('*').eq('company_id', companyId),
      sb.from('metas').select('*').eq('company_id', companyId),
      sb.from('reservas').select('*').eq('company_id', companyId),
      sb.from('contratos').select('*').eq('company_id', companyId).order('data', {ascending:false}),
      sb.from('contratos_parcelas').select('*').eq('company_id', companyId),
      sb.from('caixinhas').select('*').eq('company_id', companyId),
      sb.from('caixinhas_lancamentos').select('*').eq('company_id', companyId).order('data', {ascending:false}),
      sb.from('users').select('id, nome, email, papel, criado_em, ultimo_acesso, funcao').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('lojas').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('movimentos_estoque').select('*').eq('company_id', companyId).order('criado_em', {ascending:false}),
      sb.from('combos').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('combos_itens').select('*').eq('company_id', companyId),
      sb.from('cartoes').select('*').eq('company_id', companyId).order('criado_em', {ascending:true}),
      sb.from('compras_cartao').select('*').eq('company_id', companyId).order('data_compra', {ascending:false}),
      // Catálogo Online — ver sql/025.
      sb.from('fichas_tecnicas_variacoes').select('*').eq('company_id', companyId),
      sb.from('fichas_tecnicas_fotos').select('*').eq('company_id', companyId).order('ordem', {ascending:true}),
      // Catálogo Online — frete por localidade (Fase 4, parte 75, ver sql/038).
      sb.from('fretes').select('*').eq('company_id', companyId).order('localidade', {ascending:true}),
      // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
      sb.from('fichas_tecnicas_cores').select('*').eq('company_id', companyId).order('ordem', {ascending:true}),
      // Fase 4, parte 85 — "Vendas" (Orçamentos), ver sql/043.
      sb.from('orcamentos').select('*').eq('company_id', companyId).order('numero', {ascending:false}),
      sb.from('orcamentos_itens').select('*').eq('company_id', companyId).order('ordem', {ascending:true}),
      // Tela de Fiados (ver render-fiados.js) — trilha de alterações. A
      // tabela "auditoria" já existia desde a Etapa 1 (sql/001), só não
      // era lida/gravada por nenhuma tela até agora.
      sb.from('auditoria').select('*').eq('company_id', companyId).order('criado_em', {ascending:false})
    ]);

    if(empresaRes.data){
      estado.meta.empresa = empresaRes.data.nome || '';
      estado.meta.faturamentoMedioMensal = empresaRes.data.faturamento_medio_mensal;
      estado.meta.segmentoNegocio = empresaRes.data.segmento_negocio || null;
      estado.meta.saldoInicialCaixa = empresaRes.data.saldo_inicial_caixa==null ? null : Number(empresaRes.data.saldo_inicial_caixa);
      estado.meta.saldoInicialData = empresaRes.data.saldo_inicial_data || null;
      estado.meta.saldoInicialAtualizadoEm = empresaRes.data.saldo_inicial_atualizado_em || null;
      // Catálogo Online — ver sql/025.
      estado.meta.catalogoAtivo = !!empresaRes.data.catalogo_ativo;
      estado.meta.catalogoSlug = empresaRes.data.catalogo_slug || null;
      estado.meta.whatsappCatalogo = empresaRes.data.whatsapp_catalogo || '';
      // Catálogo Online — logo e cores personalizadas (Fase 4, parte 37, ver sql/029).
      estado.meta.catalogoLogoUrl = empresaRes.data.catalogo_logo_url || null;
      estado.meta.catalogoLogoStoragePath = empresaRes.data.catalogo_logo_storage_path || null;
      estado.meta.catalogoCorPrimaria = empresaRes.data.catalogo_cor_primaria || null;
      estado.meta.catalogoCorSecundaria = empresaRes.data.catalogo_cor_secundaria || null;
      // Catálogo Online — slogan + encaixe da logo (Fase 4, parte 74, ver sql/037).
      estado.meta.catalogoSlogan = empresaRes.data.catalogo_slogan || null;
      estado.meta.catalogoLogoPosX = empresaRes.data.catalogo_logo_pos_x==null ? 50 : Number(empresaRes.data.catalogo_logo_pos_x);
      estado.meta.catalogoLogoPosY = empresaRes.data.catalogo_logo_pos_y==null ? 50 : Number(empresaRes.data.catalogo_logo_pos_y);
      estado.meta.catalogoLogoEscala = empresaRes.data.catalogo_logo_escala==null ? 1 : Number(empresaRes.data.catalogo_logo_escala);
      // Catálogo Online — frete por localidade + retirada em loja (Fase 4, parte 75, ver sql/038).
      estado.meta.catalogoPermiteRetirada = empresaRes.data.catalogo_permite_retirada==null ? true : !!empresaRes.data.catalogo_permite_retirada;
      // Personalizar menu (Fase 4, parte 48, ver sql/036).
      estado.meta.abasOcultas = Array.isArray(empresaRes.data.abas_ocultas) ? empresaRes.data.abas_ocultas : [];
      // Logo do cliente na marca interna/barra lateral (Fase 4, parte 79, ver sql/041).
      estado.meta.logoSistemaUrl = empresaRes.data.logo_sistema_url || null;
      estado.meta.logoSistemaStoragePath = empresaRes.data.logo_sistema_storage_path || null;
      // CNPJ + endereço da empresa (Fase 4, parte 87, ver sql/045).
      estado.meta.cnpj = empresaRes.data.cnpj || '';
      estado.meta.enderecoCep = empresaRes.data.endereco_cep || '';
      estado.meta.enderecoRua = empresaRes.data.endereco_rua || '';
      estado.meta.enderecoNumero = empresaRes.data.endereco_numero || '';
      estado.meta.enderecoComplemento = empresaRes.data.endereco_complemento || '';
      estado.meta.enderecoBairro = empresaRes.data.endereco_bairro || '';
      estado.meta.enderecoCidade = empresaRes.data.endereco_cidade || '';
      estado.meta.enderecoEstado = empresaRes.data.endereco_estado || '';
    }

    const historicoPorInsumo = {};
    (histRes.data || []).forEach(h=>{
      (historicoPorInsumo[h.insumo_id] ||= []).push({
        data: h.data,
        qtdComprada: h.quantidade_compra,
        valorPago: h.valor_compra,
        unidadeCompra: h.unidade_compra,
        fornecedor: h.fornecedor,
        custoPorUnidadeCompra: Number(h.custo_por_unidade_compra),
        variacaoPct: h.variacao_pct==null ? null : Number(h.variacao_pct),
        motivo: h.motivo
      });
    });

    const itensPreparoPorInsumo = {};
    (itensPreparoRes.data || []).forEach(it=>{
      (itensPreparoPorInsumo[it.insumo_id] ||= []).push({
        id: it.id, insumoBaseId: it.insumo_base_id, qtdUtilizada: Number(it.quantidade), unidadeUso: it.unidade_uso
      });
    });

    estado.insumos = (insumosRes.data || []).map(i=>({
      id: i.id,
      nome: i.nome,
      categoria: i.categoria || 'Outros',
      // Insumo preparado (sub-receita/preparo interno) — ver sql/017.
      // Insumos criados antes dessa migration não têm a coluna preenchida
      // (ou o banco ainda não rodou a migration); tratados como 'comprado',
      // o comportamento de sempre.
      tipoOrigem: i.tipo_origem==='preparado' ? 'preparado' : 'comprado',
      unidadeCompra: i.unidade_compra,
      qtdComprada: Number(i.quantidade_compra),
      valorPago: Number(i.valor_compra),
      fornecedor: i.fornecedor || '',
      dataCompra: i.data_compra,
      observacoes: i.observacoes || '',
      criadoEm: i.criado_em,
      historico: historicoPorInsumo[i.id] || [],
      itensPreparo: itensPreparoPorInsumo[i.id] || [],
      // Etapa 7.1/7.2 — saldo de estoque real do insumo (antes só existia
      // o retrato da última compra, quantidade_compra/valor_compra acima).
      // null = estoque deste insumo ainda não está sendo controlado.
      estoqueQtd: i.estoque_qtd==null ? null : Number(i.estoque_qtd),
      estoqueMinimo: i.estoque_minimo==null ? null : Number(i.estoque_minimo),
      estoqueMaximo: i.estoque_maximo==null ? null : Number(i.estoque_maximo),
      fatorConversaoUso: i.fator_conversao_uso==null ? null : Number(i.fator_conversao_uso),
      // Ajuste 19, ponto 3 — vencimento (versão simples, sem controle de
      // lote): mesmo padrão de custos_fixos.data_vencimento (sql/016).
      dataVencimento: i.data_vencimento || null
    }));

    const itensPorFicha = {};
    (itensRes.data || []).forEach(it=>{
      (itensPorFicha[it.ficha_id] ||= []).push({
        id: it.id, insumoId: it.insumo_id, qtdUtilizada: Number(it.quantidade), unidadeUso: it.unidade_uso
      });
    });

    // Catálogo Online — ver sql/025. A partir da Fase 4/parte 39 (sql/031),
    // "tamanho" é texto livre (rótulo, ex: "38"/"P"/"300g") — nunca mais
    // convertido com Number(); "ordem" (numérica) é quem controla a ordem
    // de exibição nas telas, independente do texto do rótulo.
    const variacoesPorFicha = {};
    (fichasVariacoesRes.data || []).forEach(v=>{
      (variacoesPorFicha[v.ficha_id] ||= []).push({
        // Pedido da usuária: "MESMO COM O TAMANHO NO CATALAGO, ELE DIZ QUE
        // ESTA ESGOTADO E NÇAO COLOCA NO CARRINHO" — investigando, a causa
        // era um tamanho às vezes chegando como NÚMERO em vez de TEXTO
        // (ex: banco ainda não migrado pelo sql/031, ou algum registro
        // antigo), o que quebrava toda comparação `v.tamanho===tamanho`
        // pelo sistema (Store.updateEstoqueVariacao, venda por tamanho,
        // Catálogo Online) — "41" (texto, sempre o que vem de um <select>
        // ou de um clique na tela) nunca é igual a 41 (número) numa
        // comparação estrita, mesmo sendo "o mesmo tamanho" pra qualquer
        // pessoa lendo a tela. `String(v.tamanho)` aqui garante que TODO
        // tamanho já entra no estado do sistema como texto, não importa o
        // que o banco tenha devolvido — mesmo princípio já documentado em
        // vários pontos do código ("tamanho é texto livre, nunca Number()").
        id: v.id, tamanho: String(v.tamanho), ordem: v.ordem==null ? 0 : Number(v.ordem), estoqueQtd: Number(v.estoque_qtd),
        // Catálogo Online — cores por produto (Fase 4, parte 76, ver
        // sql/039). Nulo = produto sem cor (comportamento de sempre).
        corId: v.cor_id || null
      });
    });
    // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
    // Pedido da Mayara: "cadastrar um único produto e cadastrar as cores
    // deles... no catálogo ficar as bolinhas com as cores correspondentes
    // e numerações disponíveis". Cada cor guarda só nome/hex — a grade de
    // tamanhos dela mora em variacoesPorFicha, casada pelo corId acima.
    const coresPorFicha = {};
    (fichasCoresRes.data || []).forEach(cor=>{
      (coresPorFicha[cor.ficha_id] ||= []).push({
        id: cor.id, nome: cor.nome, hex: cor.hex || '#CCCCCC', ordem: cor.ordem==null ? 0 : Number(cor.ordem)
      });
    });
    const fotosPorFicha = {};
    (fichasFotosRes.data || []).forEach(foto=>{
      (fotosPorFicha[foto.ficha_id] ||= []).push({
        id: foto.id, url: foto.url, storagePath: foto.storage_path, capa: !!foto.capa, ordem: foto.ordem
      });
    });

    estado.fichas = (fichasRes.data || []).map(f=>({
      id: f.id,
      nome: f.nome,
      categoria: f.categoria || 'Outros',
      unidadeVenda: f.unidade_venda || '1 unidade',
      itens: itensPorFicha[f.id] || [],
      // Fase 4, parte 40: "taxas" pode ser R$ (padrão, sempre foi) ou %
      // (taxaTipo==='pct') — ver sql/032 e js/calculos.js.
      custosAdicionais: { embalagem: Number(f.embalagem)||0, frete: Number(f.frete)||0, taxas: Number(f.taxas_extra)||0, outros: Number(f.outros_custos)||0, taxaTipo: f.taxa_extra_tipo==='pct' ? 'pct' : 'rs' },
      precoAtual: f.preco_atual==null ? null : Number(f.preco_atual),
      // Etapa 7.3 — preço de compra, só relevante para tipo_produto=revenda
      // (lucro automático = precoAtual − precoCompra, ver Calc.lucroRevenda).
      precoCompra: f.preco_compra==null ? null : Number(f.preco_compra),
      margemDesejadaPct: f.margem_desejada_pct==null ? 30 : Number(f.margem_desejada_pct),
      volumeVendidoMensal: f.volume_vendido_mensal==null ? null : Number(f.volume_vendido_mensal),
      // Ajuste de metodologia (custo fixo oficial + posicionamento + análise
      // de mercado) — ver sql/020. custoFixoRateado: null = usa o rateio
      // automático (Calc.custoFixoSugeridoPorUnidade); um valor aqui
      // sobrescreve (edição manual da usuária).
      custoFixoRateado: f.custo_fixo_rateado==null ? null : Number(f.custo_fixo_rateado),
      posicionamentoPct: f.posicionamento_pct==null ? 0 : Number(f.posicionamento_pct),
      precoMercadoMin: f.preco_mercado_min==null ? null : Number(f.preco_mercado_min),
      precoMercadoMax: f.preco_mercado_max==null ? null : Number(f.preco_mercado_max),
      avisoCustoAlterado: !!f.aviso_custo_alterado,
      codigo: f.codigo || '',
      fornecedor: f.fornecedor || '',
      estoqueQtd: f.estoque_qtd==null ? null : Number(f.estoque_qtd),
      estoqueReporEm: f.estoque_repor_em==null ? null : Number(f.estoque_repor_em),
      // Etapa 7.1/7.2 — tipoProduto/estoqueMinimo/estoqueMaximo substituem
      // estoqueReporEm (mantida acima só por compatibilidade). estoqueMinimo
      // cai de volta para estoqueReporEm se, por algum motivo, ainda não
      // tiver sido migrado (nunca trata estoque controlado como "sem alerta").
      tipoProduto: f.tipo_produto || null,
      estoqueMinimo: f.estoque_minimo==null ? (f.estoque_repor_em==null?null:Number(f.estoque_repor_em)) : Number(f.estoque_minimo),
      estoqueMaximo: f.estoque_maximo==null ? null : Number(f.estoque_maximo),
      // Ajuste 19, ponto 3 — vencimento (versão simples, sem controle de
      // lote): mesmo padrão de custos_fixos.data_vencimento (sql/016).
      dataVencimento: f.data_vencimento || null,
      criadoPor: f.criado_por || null,
      criadoEm: f.criado_em,
      // Catálogo Online — ver sql/025. temVariacao=true
      // significa que estoqueQtd (acima) é sempre a SOMA de "variacoes"
      // (uma linha por tamanho, 33 a 44) — ver Store.updateEstoqueVariacao.
      temVariacao: !!f.tem_variacao,
      visivelCatalogo: !!f.visivel_catalogo,
      descricaoCatalogo: f.descricao_catalogo || '',
      // Fase 4, parte 46 — ver sql/035. Independente de visivelCatalogo:
      // controla só a faixa de "Destaques" no topo da vitrine pública.
      destaqueCatalogo: !!f.destaque_catalogo,
      variacoes: variacoesPorFicha[f.id] || [],
      fotos: fotosPorFicha[f.id] || [],
      // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
      // temCor=true significa que "variacoes" (acima) é sempre organizada
      // POR COR (cada linha tem corId preenchido, nunca misturada com uma
      // grade "sem cor") — ver Store.criarVariacoesTamanho/addCorProduto.
      temCor: !!f.tem_cor,
      cores: (coresPorFicha[f.id] || []).slice().sort((a,b)=>a.ordem-b.ordem),
      // Catálogo Online — pronta entrega + encomenda (Fase 4, parte 77, ver
      // sql/040). aceitaEncomenda independe de temVariacao/temCor e do
      // estoque atual: um produto pode estar disponível AGORA (com
      // estoque) e, ao mesmo tempo, aceitar encomenda — quando o estoque
      // zera, o produto nunca "esgota" de verdade, só passa a mostrar
      // "Sob encomenda" em vez de "Esgotado" (ver js/catalogo-publico.js).
      aceitaEncomenda: !!f.aceita_encomenda,
      prazoEncomenda: f.prazo_encomenda || null,
      // "Arquivar produto" (Fase 4, parte 83, ver sql/042).
      arquivado: !!f.arquivado
    }));

    estado.custosFixos = (custosRes.data || []).map(c=>({
      id: c.id, categoria: c.categoria, categoriaId: c.categoria_id || null, descricao: c.descricao || '', valorMensal: Number(c.valor_mensal),
      dataVencimento: c.data_vencimento || null,
      // Fase 4/parte 43 — dia fixo do mês (1-31); null = ainda usando a
      // data única antiga (ver comentário em Store.addCustoFixo).
      diaVencimento: c.dia_vencimento==null ? null : Number(c.dia_vencimento)
    }));

    estado.taxas = (taxasRes.data || []).map(t=>({
      id: t.id, nome: t.nome, tipo: t.tipo || 'outra', percentual: Number(t.percentual)
    }));

    estado.notificacoes = (notifRes.data || []).map(n=>({
      id: n.id, tipo: n.tipo, mensagem: n.mensagem, data: n.criado_em, lida: n.lida,
      relacionadoInsumoId: n.relacionado_insumo_id, relacionadoFichaIds: n.relacionado_ficha_ids || []
    }));

    // ---------------- Etapa 2 ----------------
    estado.categorias = (categoriasRes.data || []).map(c=>({
      id: c.id, nome: c.nome, tipo: c.tipo, grupo: c.grupo || null,
      // Ajuste 19, ponto 2 — true só nas duas categorias de sistema
      // "Transferência entre contas" (ver _garantirCategoriasEspeciais).
      transferencia: !!c.transferencia, criadoEm: c.criado_em
    }));

    // Ajuste pós-7.3 — categorias de produto (separadas das financeiras acima).
    estado.categoriasProduto = (categoriasProdutoRes.data || []).map(c=>({
      id: c.id, nome: c.nome, criadoEm: c.criado_em
    }));

    estado.entradas = (entradasRes.data || []).map(e=>({
      id: e.id, data: e.data, valor: Number(e.valor), categoriaId: e.categoria_id,
      descricao: e.descricao || '', formaPagamento: e.forma_pagamento || '',
      clienteNome: e.cliente_nome || '', clienteId: e.cliente_id || null, vendaId: e.venda_id || null,
      contratoId: e.contrato_id || null, parcelaContratoId: e.parcela_contrato_id || null,
      criadoPor: e.criado_por || null, criadoEm: e.criado_em,
      // Ajuste pós-7.2 — campos informativos opcionais do form único de "Nova entrada".
      taxas: e.taxas==null ? null : Number(e.taxas), desconto: e.desconto==null ? null : Number(e.desconto),
      // Importação de relatório de fluxo de caixa — ver js/import-fluxocaixa.js.
      referenciaExterna: e.referencia_externa || null,
      // Pagamento dividido em mais de uma forma (ver sql/053) — pedido da Mayara.
      formasPagamento: Array.isArray(e.formas_pagamento) ? e.formas_pagamento : null
    }));

    estado.saidas = (saidasRes.data || []).map(s=>({
      id: s.id, data: s.data, valor: Number(s.valor), categoriaId: s.categoria_id,
      descricao: s.descricao || '', formaPagamento: s.forma_pagamento || '',
      fornecedor: s.fornecedor || '', criadoPor: s.criado_por || null, criadoEm: s.criado_em,
      // Ajuste pós-7.3, ponto 6 — preenchido quando esta saída foi gerada
      // automaticamente por uma retirada de caixinha.
      caixinhaLancamentoId: s.caixinha_lancamento_id || null,
      // Importação de relatório de fluxo de caixa — ver js/import-fluxocaixa.js.
      referenciaExterna: s.referencia_externa || null
    }));

    estado.planejado = (planejadoRes.data || []).map(p=>({
      id: p.id, categoriaId: p.categoria_id, mes: p.mes, ano: p.ano, valorEstimado: Number(p.valor_estimado)
    }));

    // ---------------- Etapa 3 ----------------
    estado.clientes = (clientesRes.data || []).map(c=>({
      id: c.id, nome: c.nome, telefone: c.telefone || '', observacoes: c.observacoes || '', criadoEm: c.criado_em,
      // Fase 4, parte 86 — endereço completo (opcional), usado no orçamento/PDF.
      enderecoCep: c.endereco_cep || '', enderecoRua: c.endereco_rua || '', enderecoNumero: c.endereco_numero || '',
      enderecoComplemento: c.endereco_complemento || '', enderecoBairro: c.endereco_bairro || '',
      enderecoCidade: c.endereco_cidade || '', enderecoEstado: c.endereco_estado || ''
    }));

    const itensPorVenda = {};
    (vendasItensRes.data || []).forEach(it=>{
      (itensPorVenda[it.venda_id] ||= []).push({
        id: it.id,
        tipo: it.servico_id ? 'servico' : 'produto',
        fichaId: it.ficha_id || null,
        servicoId: it.servico_id || null,
        quantidade: Number(it.quantidade), precoUnitario: Number(it.preco_unitario),
        // Catálogo Online — Etapa B, ver sql/027. A partir da parte 39
        // (sql/031), tamanho é texto livre — nunca mais Number().
        tamanho: it.tamanho!=null ? it.tamanho : null,
        // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
        corId: it.cor_id || null, corNome: it.cor_nome || null,
        // Generalização de orcamentos_itens.descricao (sql/052) pra
        // qualquer venda (ver sql/054) — pedido da Mayara.
        descricao: it.descricao || null
      });
    });
    estado.vendas = (vendasRes.data || []).map(v=>({
      id: v.id, data: v.data, clienteId: v.cliente_id, formaPagamento: v.forma_pagamento || '',
      status: v.status, valorTotal: Number(v.valor_total), itens: itensPorVenda[v.id] || [], criadoEm: v.criado_em,
      // Ajuste pós-7.2 — campos do form único de "Nova entrada" quando o lançamento
      // tem um item vinculado (nome de cliente digitado livremente, categoria,
      // descrição e os campos informativos de taxas/desconto).
      clienteNome: v.cliente_nome || '', categoriaId: v.categoria_id || null,
      descricao: v.descricao || '', taxas: v.taxas==null ? null : Number(v.taxas),
      desconto: v.desconto==null ? null : Number(v.desconto),
      // Fase 4, parte 85 — ver sql/043 (frete da venda, quando aprovada a partir de um orçamento).
      frete: v.frete==null ? 0 : Number(v.frete),
      // Correção: dataPrevistaPagamento (sql/050) e statusEntrega (sql/051)
      // eram gravados no banco mas nunca eram lidos de volta aqui — depois
      // de um recarregamento de página, toda venda voltava mostrando
      // "Programada" e sem data prevista, mesmo quando o valor real salvo
      // era outro. Achado ao implementar a edição de status de entrega
      // depois de criada (pedido da Mayara: "venda finalizada").
      dataPrevistaPagamento: v.data_prevista_pagamento || null,
      statusEntrega: v.status_entrega || 'programada',
      // Pagamento dividido em mais de uma forma (ver sql/053) — pedido da Mayara.
      formasPagamento: Array.isArray(v.formas_pagamento) ? v.formas_pagamento : null,
      // "Um local FIADOS" (ver sql/055) — se uma venda ainda está com
      // status='fiado', ela OBVIAMENTE foi fiado, mesmo numa linha antiga
      // de antes desta coluna existir (foi_fiado null/undefined no banco);
      // só pra venda já 'pago' é que dependemos mesmo da coluna gravada
      // (sql/055 faz um backfill best-effort nas linhas antigas que dá pra
      // reconhecer pela Entrada gerada, mas pode não achar 100% das
      // antigas já quitadas antes da migration).
      foiFiado: v.foi_fiado===true || v.status==='fiado'
    }));

    // Tela de Fiados — histórico de alterações (ver _registrarAuditoria/
    // listarAuditoriaRegistro mais abaixo). Já vem ordenado do mais recente
    // pro mais antigo (order feito na query acima).
    estado.auditoria = (auditoriaRes.data || []).map(a=>({
      id: a.id, tabela: a.tabela, registroId: a.registro_id, acao: a.acao,
      dadosAntes: a.dados_antes || null, dadosDepois: a.dados_depois || null,
      userId: a.user_id || null, criadoEm: a.criado_em
    }));

    // ---------------- Etapa 4 ----------------
    // Ajuste de metodologia — Precificação de Serviços (ver sql/020):
    // servicos_itens espelha fichas_tecnicas_itens (mesma estrutura de
    // insumo/quantidade/unidade), reutilizando a mesma tela de "Adicionar
    // insumo" de Produtos.
    const itensPorServico = {};
    (servicosItensRes.data || []).forEach(it=>{
      (itensPorServico[it.servico_id] ||= []).push({
        id: it.id, insumoId: it.insumo_id, qtdUtilizada: Number(it.quantidade), unidadeUso: it.unidade_uso
      });
    });

    estado.servicos = (servicosRes.data || []).map(s=>({
      id: s.id, nome: s.nome, valor: Number(s.valor), criadoEm: s.criado_em,
      itens: itensPorServico[s.id] || [],
      tempoEstimadoHoras: s.tempo_estimado_horas==null ? null : Number(s.tempo_estimado_horas),
      valorHora: s.valor_hora==null ? null : Number(s.valor_hora),
      custoDeslocamento: s.custo_deslocamento==null ? 0 : Number(s.custo_deslocamento),
      volumeVendidoMensal: s.volume_vendido_mensal==null ? null : Number(s.volume_vendido_mensal),
      custoFixoRateado: s.custo_fixo_rateado==null ? null : Number(s.custo_fixo_rateado),
      margemDesejadaPct: s.margem_desejada_pct==null ? 30 : Number(s.margem_desejada_pct),
      posicionamentoPct: s.posicionamento_pct==null ? 0 : Number(s.posicionamento_pct),
      precoMercadoMin: s.preco_mercado_min==null ? null : Number(s.preco_mercado_min),
      precoMercadoMax: s.preco_mercado_max==null ? null : Number(s.preco_mercado_max)
    }));

    estado.metas = (metasRes.data || []).map(m=>({
      id: m.id, mes: m.mes, ano: m.ano, valor: Number(m.valor)
    }));

    estado.reservas = (reservasRes.data || []).map(r=>({
      id: r.id, mes: r.mes, ano: r.ano, valor: Number(r.valor)
    }));

    // ---------------- Etapa 5 ----------------
    const parcelasPorContrato = {};
    (contratosParcelasRes.data || []).forEach(p=>{
      (parcelasPorContrato[p.contrato_id] ||= []).push({
        id: p.id, numero: p.numero, valor: Number(p.valor), dataPrevista: p.data_prevista,
        status: p.status, dataRecebimento: p.data_recebimento
      });
    });
    estado.contratos = (contratosRes.data || []).map(c=>({
      id: c.id, data: c.data, clienteId: c.cliente_id, status: c.status,
      dataInicio: c.data_inicio || null, dataFim: c.data_fim || null,
      observacoes: c.observacoes || '', valor: Number(c.valor),
      parcelas: (parcelasPorContrato[c.id] || []).sort((a,b)=>a.numero-b.numero),
      criadoEm: c.criado_em
    }));

    // ---------------- Etapa 5 (Ajuste 6) — 4 caixinhas ----------------
    estado.caixinhas = (caixinhasRes.data || []).map(c=>({
      tipo: c.tipo, percentual: c.percentual==null ? null : Number(c.percentual)
    }));
    estado.caixinhasLancamentos = (caixinhasLancamentosRes.data || []).map(l=>({
      id: l.id, caixinhaTipo: l.caixinha_tipo, tipo: l.tipo, valor: Number(l.valor),
      data: l.data, descricao: l.descricao || '', semanaOrigem: l.semana_origem || null,
      criadoEm: l.criado_em
    }));

    // ---------------- Etapa 6.2 — usuários da própria empresa ----------------
    estado.usuariosEmpresa = (usuariosEmpresaRes.data || []).map(u=>({
      id: u.id, nome: u.nome, email: u.email, papel: u.papel, criadoEm: u.criado_em, ultimoAcesso: u.ultimo_acesso,
      // Etapa 7.1/7.2 — texto livre, organizacional (ex: "Caixa", "Cozinha").
      // Nunca usado para decidir permissão — isso continua sendo só "papel".
      funcao: u.funcao || ''
    }));

    // ---------------- Ajuste pós-7.2, parte 3 — Estoque separado ----------------
    estado.lojas = (lojasRes.data || []).map(l=>({
      id: l.id, nome: l.nome, criadoEm: l.criado_em
    }));

    estado.movimentosEstoque = (movimentosEstoqueRes.data || []).map(m=>({
      id: m.id, data: m.data, fichaId: m.ficha_id || null, insumoId: m.insumo_id || null,
      tipoMovimento: m.tipo_movimento, origem: m.origem, origemVendaId: m.origem_venda_id || null,
      quantidade: Number(m.quantidade),
      estoqueAntes: m.estoque_antes==null ? null : Number(m.estoque_antes),
      estoqueDepois: m.estoque_depois==null ? null : Number(m.estoque_depois),
      // Catálogo Online — Etapa B, ver sql/027. Texto livre desde a parte 39 (sql/031).
      tamanho: m.tamanho!=null ? m.tamanho : null,
      // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
      corId: m.cor_id || null, corNome: m.cor_nome || null,
      lojaId: m.loja_id || null, lojaDestinoId: m.loja_destino_id || null,
      motivo: m.motivo || '', observacao: m.observacao || '',
      criadoPor: m.criado_por || null, criadoEm: m.criado_em
    }));

    // Ajuste "Montar combos" — pacotes de produtos já cadastrados (ver sql/021).
    const itensComboPorCombo = {};
    (combosItensRes.data || []).forEach(it=>{
      (itensComboPorCombo[it.combo_id] ||= []).push({ id: it.id, fichaId: it.ficha_id, quantidade: Number(it.quantidade) });
    });
    estado.combos = (combosRes.data || []).map(c=>({
      id: c.id, nome: c.nome,
      pessoas: c.pessoas==null ? null : Number(c.pessoas),
      precoVenda: c.preco_venda==null ? null : Number(c.preco_venda),
      observacoes: c.observacoes || '',
      criadoPor: c.criado_por || null, criadoEm: c.criado_em,
      itens: itensComboPorCombo[c.id] || []
    }));

    // Fase 4, parte 85 — "Vendas" (Orçamentos), ver sql/043. Mesmo formato
    // de item de vendas_itens (produto, quantidade, preço, tamanho/cor).
    const itensPorOrcamento = {};
    (orcamentosItensRes.data || []).forEach(it=>{
      (itensPorOrcamento[it.orcamento_id] ||= []).push({
        id: it.id, fichaId: it.ficha_id,
        quantidade: Number(it.quantidade), precoUnitario: Number(it.preco_unitario),
        tamanho: it.tamanho!=null ? it.tamanho : null,
        corId: it.cor_id || null, corNome: it.cor_nome || null,
        // Descrição/observação livre deste item (ver sql/052).
        descricao: it.descricao || null,
        ordem: it.ordem || 0
      });
    });
    estado.orcamentos = (orcamentosRes.data || []).map(o=>({
      id: o.id, numero: o.numero, clienteId: o.cliente_id,
      dataEmissao: o.data_emissao, dataValidade: o.data_validade || null,
      dataEntregaPrevista: o.data_entrega_prevista || null,
      frete: Number(o.frete) || 0, observacoes: o.observacoes || '',
      status: o.status, vendaId: o.venda_id || null,
      criadoPor: o.criado_por || null, criadoEm: o.criado_em,
      // Fase 4, parte 88 — "arquivar" (ver sql/046), mesmo princípio de Produtos.
      arquivado: !!o.arquivado,
      itens: (itensPorOrcamento[o.id] || []).sort((a,b)=>(a.ordem||0)-(b.ordem||0))
    }));

    // Pedido da usuária — cadastro de cartões + compras parceladas no cartão
    // (previsão em Planejado x Realizado, ver sql/023).
    estado.cartoes = (cartoesRes.data || []).map(c=>({
      id: c.id, nome: c.nome, criadoEm: c.criado_em
    }));
    estado.comprasCartao = (comprasCartaoRes.data || []).map(c=>({
      id: c.id, cartaoId: c.cartao_id || null, categoriaId: c.categoria_id || null,
      item: c.item, fornecedor: c.fornecedor || '', valorTotal: Number(c.valor_total),
      parcelas: Number(c.parcelas), diaPagamento: Number(c.dia_pagamento),
      dataCompra: c.data_compra, criadoEm: c.criado_em,
      // Fase 4, parte 90 — "arquivar depois de finalizado" (ver sql/047).
      arquivado: !!c.arquivado
    }));

    // Catálogo Online — frete por localidade (Fase 4, parte 75, ver sql/038).
    estado.fretes = (fretesRes.data || []).map(f=>({
      id: f.id, localidade: f.localidade, valor: Number(f.valor)||0, criadoEm: f.criado_em
    }));

    // Ajuste 19, ponto 2 — garante que as duas categorias de sistema
    // "Transferência entre contas" (uma de entrada, uma de saída) existem,
    // criando-as automaticamente na primeira vez (o pedido foi "o sistema
    // entender", não algo que a usuária precisa configurar manualmente).
    await this._garantirCategoriasEspeciais(estado);
    // Com as categorias já carregadas (incluindo as recém-criadas acima),
    // marca cada entrada/saída já existente que usa uma categoria de
    // transferência — usado por Calc.somaLancamentos para excluir esses
    // lançamentos de todo total financeiro do sistema.
    this._marcarTransferencias(estado);

    return estado;
  },

  salvar(){
    // Mantido por compatibilidade com quem ainda chama Store.salvar() —
    // cada método de mutação já grava sua própria mudança no banco.
    this._state.meta.atualizadoEm = new Date().toISOString();
  },

  updateMeta(dados){
    Object.assign(this._state.meta, dados);
    this._state.meta.atualizadoEm = new Date().toISOString();
    const patch = {};
    if('empresa' in dados) patch.nome = dados.empresa;
    if('faturamentoMedioMensal' in dados) patch.faturamento_medio_mensal = dados.faturamentoMedioMensal;
    if('segmentoNegocio' in dados) patch.segmento_negocio = dados.segmentoNegocio;
    if('saldoInicialCaixa' in dados) patch.saldo_inicial_caixa = dados.saldoInicialCaixa;
    if('saldoInicialData' in dados) patch.saldo_inicial_data = dados.saldoInicialData;
    if('saldoInicialAtualizadoEm' in dados) patch.saldo_inicial_atualizado_em = dados.saldoInicialAtualizadoEm;
    // Catálogo Online — ver sql/025.
    if('catalogoAtivo' in dados) patch.catalogo_ativo = dados.catalogoAtivo;
    if('catalogoSlug' in dados) patch.catalogo_slug = dados.catalogoSlug;
    if('whatsappCatalogo' in dados) patch.whatsapp_catalogo = dados.whatsappCatalogo;
    // Catálogo Online — logo e cores personalizadas (Fase 4, parte 37, ver sql/029).
    if('catalogoLogoUrl' in dados) patch.catalogo_logo_url = dados.catalogoLogoUrl;
    if('catalogoLogoStoragePath' in dados) patch.catalogo_logo_storage_path = dados.catalogoLogoStoragePath;
    if('catalogoCorPrimaria' in dados) patch.catalogo_cor_primaria = dados.catalogoCorPrimaria;
    if('catalogoCorSecundaria' in dados) patch.catalogo_cor_secundaria = dados.catalogoCorSecundaria;
    // Catálogo Online — slogan + encaixe da logo (Fase 4, parte 74, ver sql/037).
    if('catalogoSlogan' in dados) patch.catalogo_slogan = dados.catalogoSlogan;
    if('catalogoLogoPosX' in dados) patch.catalogo_logo_pos_x = dados.catalogoLogoPosX;
    if('catalogoLogoPosY' in dados) patch.catalogo_logo_pos_y = dados.catalogoLogoPosY;
    if('catalogoLogoEscala' in dados) patch.catalogo_logo_escala = dados.catalogoLogoEscala;
    // Catálogo Online — "retirar na loja" (Fase 4, parte 75, ver sql/038).
    if('catalogoPermiteRetirada' in dados) patch.catalogo_permite_retirada = dados.catalogoPermiteRetirada;
    // Personalizar menu (Fase 4, parte 48, ver sql/036).
    if('abasOcultas' in dados) patch.abas_ocultas = dados.abasOcultas;
    // Logo do cliente na marca interna/barra lateral (Fase 4, parte 79, ver sql/041).
    if('logoSistemaUrl' in dados) patch.logo_sistema_url = dados.logoSistemaUrl;
    if('logoSistemaStoragePath' in dados) patch.logo_sistema_storage_path = dados.logoSistemaStoragePath;
    // CNPJ + endereço da empresa (Fase 4, parte 87, ver sql/045).
    if('cnpj' in dados) patch.cnpj = dados.cnpj;
    if('enderecoCep' in dados) patch.endereco_cep = dados.enderecoCep;
    if('enderecoRua' in dados) patch.endereco_rua = dados.enderecoRua;
    if('enderecoNumero' in dados) patch.endereco_numero = dados.enderecoNumero;
    if('enderecoComplemento' in dados) patch.endereco_complemento = dados.enderecoComplemento;
    if('enderecoBairro' in dados) patch.endereco_bairro = dados.enderecoBairro;
    if('enderecoCidade' in dados) patch.endereco_cidade = dados.enderecoCidade;
    if('enderecoEstado' in dados) patch.endereco_estado = dados.enderecoEstado;
    if(Object.keys(patch).length){
      _persistir(_sb().from('companies').update(patch).eq('id', this._companyId), 'dados da empresa');
    }
  },

  /**
   * Personalizar menu (Fase 4, parte 48). Pedido da usuária: "gostaria
   * nas configurações gerais eu podesse ocutar algumas abas que não usa,
   * ocultar e reexibir sempre que quiser". Guarda só a LISTA de rotas
   * ocultas (ver comentário da coluna em sql/036) — quem decide o que
   * mostrar na barra lateral com essa lista é App.montarMenu()
   * (js/app.js). "dashboard" e "config" nunca podem entrar aqui: sem
   * isso, a usuária poderia ocultar a própria tela de Configurações e
   * ficar sem nenhum jeito de reabrir uma aba escondida.
   */
  alternarAbaOculta(rota, ocultar){
    if(rota==='dashboard' || rota==='config') return; // nunca ocultáveis — ver comentário acima
    const atuais = this._state.meta.abasOcultas || [];
    const novaLista = ocultar
      ? (atuais.includes(rota) ? atuais : [...atuais, rota])
      : atuais.filter(r=>r!==rota);
    this.updateMeta({ abasOcultas: novaLista });
  },

  /** Reexibe todas as abas ocultas de uma vez — link "Reexibir todas" da tela. */
  reexibirTodasAbas(){
    this.updateMeta({ abasOcultas: [] });
  },

  resetarTudo(){
    // Zera apenas os dados DESTA empresa (nunca de outras) — usado na
    // "zona de risco" das Configurações.
    const companyId = this._companyId;
    const sb = _sb();
    this._state = estadoPadrao();
    this._state.meta.empresa = Auth.state.empresaNome || '';
    _persistir(Promise.all([
      sb.from('fichas_tecnicas_itens').delete().eq('company_id', companyId),
      sb.from('insumos_historico_precos').delete().eq('company_id', companyId),
      sb.from('notificacoes').delete().eq('company_id', companyId),
      // combos_itens referencia fichas_tecnicas com "on delete restrict" (ver
      // sql/021) — precisa ser apagado ANTES de fichas_tecnicas, senão a
      // exclusão de fichas falha. Apagar "combos" já basta: combos_itens
      // está em cascade a partir de combos (ver sql/021).
      sb.from('combos').delete().eq('company_id', companyId)
    ]).then(()=>Promise.all([
      sb.from('fichas_tecnicas').delete().eq('company_id', companyId),
      sb.from('insumos').delete().eq('company_id', companyId),
      sb.from('custos_fixos').delete().eq('company_id', companyId),
      sb.from('taxas').delete().eq('company_id', companyId)
    ])).then(()=>({error:null})), 'reinício dos dados da empresa');
  },

  exportarJSON(){
    return JSON.stringify(this._state, null, 2);
  },

  /* ---------------- INSUMOS ---------------- */
  /**
   * Cadastra um insumo. Aceita dois tipos de origem (dados.tipoOrigem):
   *   'comprado'  (padrão) — comportamento de sempre: quantidade comprada
   *               + valor pago, custo por unidade calculado.
   *   'preparado' — NOVO: sub-receita/preparo interno (ex: "Massa pronta
   *               de salgado"). unidadeCompra/qtdComprada passam a
   *               representar a UNIDADE e QUANTIDADE DE RENDIMENTO da
   *               receita (ex: "rende 1.600 g"), e valorPago começa
   *               zerado — ele é calculado sozinho a partir dos
   *               ingredientes, adicionados depois via addItemPreparo (o
   *               preparo é criado primeiro, vazio, e os ingredientes
   *               entram um a um — mesmo fluxo já usado em fichas
   *               técnicas). fornecedor/dataCompra não se aplicam a um
   *               preparo interno (não é uma compra) e são ignorados.
   */
  addInsumo(dados){
    const id = uuidv4();
    const agora = new Date().toISOString();
    const tipoOrigem = dados.tipoOrigem==='preparado' ? 'preparado' : 'comprado';
    const valorPago = tipoOrigem==='preparado' ? 0 : dados.valorPago;
    const fornecedor = tipoOrigem==='preparado' ? '' : (dados.fornecedor || '');
    const dataCompra = tipoOrigem==='preparado' ? null : (dados.dataCompra || null);
    const insumo = {
      id,
      nome: dados.nome,
      categoria: dados.categoria || 'Outros',
      tipoOrigem,
      unidadeCompra: dados.unidadeCompra,
      qtdComprada: dados.qtdComprada,
      valorPago,
      fornecedor,
      dataCompra,
      observacoes: dados.observacoes || '',
      estoqueQtd: dados.estoqueQtd ?? null,
      estoqueMinimo: dados.estoqueMinimo ?? null,
      estoqueMaximo: dados.estoqueMaximo ?? null,
      fatorConversaoUso: dados.fatorConversaoUso ?? null,
      // Ajuste 19, ponto 3 — vencimento (versão simples, sem controle de
      // lote): mesmo padrão de custos_fixos.data_vencimento (sql/016).
      dataVencimento: dados.dataVencimento ?? null,
      // Receita do preparo (só relevante quando tipoOrigem==='preparado') —
      // sempre inicializada como array, mesmo para um insumo comprado,
      // para nenhuma tela precisar checar undefined antes de iterar.
      itensPreparo: [],
      criadoEm: agora,
      historico: [{
        data: agora,
        qtdComprada: dados.qtdComprada,
        valorPago,
        unidadeCompra: dados.unidadeCompra,
        fornecedor,
        custoPorUnidadeCompra: Calc.custoPorUnidadeCompra({qtdComprada: dados.qtdComprada, valorPago}),
        variacaoPct: null,
        motivo: 'Cadastro inicial'
      }]
    };
    this._state.insumos.push(insumo);

    const companyId = this._companyId;
    _persistir(
      _sb().from('insumos').insert({
        id, company_id: companyId, nome: insumo.nome, categoria: insumo.categoria,
        tipo_origem: insumo.tipoOrigem,
        unidade_compra: insumo.unidadeCompra, quantidade_compra: insumo.qtdComprada,
        valor_compra: insumo.valorPago, fornecedor: insumo.fornecedor,
        data_compra: insumo.dataCompra, observacoes: insumo.observacoes,
        estoque_qtd: insumo.estoqueQtd, estoque_minimo: insumo.estoqueMinimo,
        estoque_maximo: insumo.estoqueMaximo, fator_conversao_uso: insumo.fatorConversaoUso,
        data_vencimento: insumo.dataVencimento
      }).then(async r=>{
        if(r.error) return r;
        return _sb().from('insumos_historico_precos').insert({
          id: uuidv4(), company_id: companyId, insumo_id: id,
          custo_por_unidade_compra: insumo.historico[0].custoPorUnidadeCompra,
          variacao_pct: null, quantidade_compra: insumo.qtdComprada, valor_compra: insumo.valorPago,
          unidade_compra: insumo.unidadeCompra, fornecedor: insumo.fornecedor, motivo: 'Cadastro inicial'
        });
      }),
      `insumo "${insumo.nome}"`
    );
    return insumo;
  },

  getInsumo(id){
    return this._state.insumos.find(i=>i.id===id) || null;
  },

  /**
   * Atualiza um insumo (dados de cadastro — nome, categoria, quantidade,
   * valor, estoque etc; nunca o tipoOrigem, que não é editável depois de
   * criado, e nunca itensPreparo, que tem suas próprias funções abaixo).
   * Se o custo por unidade mudar, registra no histórico (sem apagar o
   * anterior) e propaga a mudança — é a "REGRA DE OURO": o insumo é
   * cadastrado uma vez e usado em várias fichas (e agora também em
   * outros insumos preparados); quando o custo muda, tudo que depende
   * dele deve ser avisado ou recalculado, em cadeia (ver
   * _propagarMudancaCustoInsumo).
   */
  updateInsumo(id, dados){
    const insumo = this.getInsumo(id);
    if(!insumo) return null;
    const custoAnterior = Calc.custoPorUnidadeCompra(insumo);
    Object.assign(insumo, dados);
    const custoNovo = Calc.custoPorUnidadeCompra(insumo);
    const companyId = this._companyId;

    const patch = {
      nome: insumo.nome, categoria: insumo.categoria, unidade_compra: insumo.unidadeCompra,
      quantidade_compra: insumo.qtdComprada, valor_compra: insumo.valorPago,
      fornecedor: insumo.fornecedor, data_compra: insumo.dataCompra, observacoes: insumo.observacoes,
      estoque_qtd: insumo.estoqueQtd, estoque_minimo: insumo.estoqueMinimo,
      estoque_maximo: insumo.estoqueMaximo, fator_conversao_uso: insumo.fatorConversaoUso,
      data_vencimento: insumo.dataVencimento ?? null
    };
    let escrita = _sb().from('insumos').update(patch).eq('id', id);

    const mudouPreco = custoAnterior>0 && isFinite(custoNovo) && Math.abs(custoNovo-custoAnterior) > 0.0001;
    let variacaoPct = null;
    if(mudouPreco){
      variacaoPct = ((custoNovo-custoAnterior)/custoAnterior)*100;
      const entradaHistorico = {
        data: new Date().toISOString(),
        qtdComprada: insumo.qtdComprada,
        valorPago: insumo.valorPago,
        unidadeCompra: insumo.unidadeCompra,
        fornecedor: insumo.fornecedor,
        custoPorUnidadeCompra: custoNovo,
        variacaoPct,
        motivo: 'Atualização de preço'
      };
      insumo.historico.push(entradaHistorico);

      escrita = escrita.then(async r=>{
        if(r.error) return r;
        return _sb().from('insumos_historico_precos').insert({
          id: uuidv4(), company_id: companyId, insumo_id: id,
          custo_por_unidade_compra: custoNovo, variacao_pct: variacaoPct,
          quantidade_compra: insumo.qtdComprada, valor_compra: insumo.valorPago,
          unidade_compra: insumo.unidadeCompra, fornecedor: insumo.fornecedor, motivo: 'Atualização de preço'
        });
      });
    }

    _persistir(escrita, `insumo "${insumo.nome}"`);
    if(mudouPreco) this._propagarMudancaCustoInsumo(id, variacaoPct);
    return insumo;
  },

  removeInsumo(id){
    const emUsoFicha = this._state.fichas.some(f=>f.itens.some(it=>it.insumoId===id));
    if(emUsoFicha) return {erro:'Este insumo está sendo usado em uma ou mais fichas técnicas e não pode ser removido. Remova-o das fichas primeiro.'};
    const emUsoPreparo = this._state.insumos.some(i=>i.id!==id && (i.itensPreparo||[]).some(it=>it.insumoBaseId===id));
    if(emUsoPreparo) return {erro:'Este insumo está sendo usado como ingrediente de um ou mais insumos preparados e não pode ser removido. Remova-o dessas receitas primeiro.'};
    const insumo = this.getInsumo(id);
    this._state.insumos = this._state.insumos.filter(i=>i.id!==id);
    _persistir(_sb().from('insumos').delete().eq('id', id), `remoção do insumo "${insumo ? insumo.nome : ''}"`);
    return {ok:true};
  },

  /**
   * Adiciona um ingrediente à receita de um insumo PREPARADO (ex:
   * adicionar "Farinha de trigo" na receita de "Massa pronta de
   * salgado"). Recalcula o custo do preparo na hora, a partir da soma
   * dos ingredientes — mesmo fluxo de addItemFicha, só que o "dono" da
   * receita aqui é outro insumo, não uma ficha técnica.
   */
  addItemPreparo(insumoId, item){
    const insumo = this.getInsumo(insumoId);
    if(!insumo || insumo.tipoOrigem!=='preparado') return null;
    const id = uuidv4();
    insumo.itensPreparo.push({ id, insumoBaseId: item.insumoBaseId, qtdUtilizada: item.qtdUtilizada, unidadeUso: item.unidadeUso });
    _persistir(_sb().from('insumos_itens_preparo').insert({
      id, company_id: this._companyId, insumo_id: insumoId, insumo_base_id: item.insumoBaseId,
      quantidade: item.qtdUtilizada, unidade_uso: item.unidadeUso
    }), `ingrediente do preparo "${insumo.nome}"`);
    this._recalcularCustoPreparo(insumoId);
    return insumo;
  },

  removeItemPreparo(insumoId, itemId){
    const insumo = this.getInsumo(insumoId);
    if(!insumo) return null;
    insumo.itensPreparo = (insumo.itensPreparo||[]).filter(it=>it.id!==itemId);
    _persistir(_sb().from('insumos_itens_preparo').delete().eq('id', itemId), `remoção de ingrediente do preparo "${insumo.nome}"`);
    this._recalcularCustoPreparo(insumoId);
    return insumo;
  },

  /**
   * Recalcula o custo total (valorPago) de um insumo PREPARADO a partir
   * da receita atual (soma dos ingredientes), registra a variação no
   * histórico de preço se o custo por unidade mudou, e propaga essa
   * mudança para quem usa esse preparo (outra ficha técnica, ou outro
   * insumo preparado que o usa como ingrediente).
   */
  _recalcularCustoPreparo(insumoId, visitados){
    const insumo = this.getInsumo(insumoId);
    if(!insumo || insumo.tipoOrigem!=='preparado') return;
    const custoAnterior = Calc.custoPorUnidadeCompra(insumo);
    const insumosPorId = Object.fromEntries(this._state.insumos.map(i=>[i.id,i]));
    const { custoTotal } = Calc.calcularCustoPreparo(insumo.itensPreparo, insumosPorId);
    insumo.valorPago = custoTotal;
    const custoNovo = Calc.custoPorUnidadeCompra(insumo);
    const companyId = this._companyId;
    let escrita = _sb().from('insumos').update({ valor_compra: custoTotal }).eq('id', insumoId);

    const mudou = Math.abs(custoNovo-custoAnterior) > 0.0001;
    let variacaoPct = null;
    if(mudou){
      variacaoPct = custoAnterior>0 ? ((custoNovo-custoAnterior)/custoAnterior)*100 : null;
      insumo.historico.push({
        data: new Date().toISOString(), qtdComprada: insumo.qtdComprada, valorPago: custoTotal,
        unidadeCompra: insumo.unidadeCompra, fornecedor: '', custoPorUnidadeCompra: custoNovo,
        variacaoPct, motivo: 'Receita do preparo alterada'
      });
      escrita = escrita.then(async r=>{
        if(r.error) return r;
        return _sb().from('insumos_historico_precos').insert({
          id: uuidv4(), company_id: companyId, insumo_id: insumoId,
          custo_por_unidade_compra: custoNovo, variacao_pct: variacaoPct,
          quantidade_compra: insumo.qtdComprada, valor_compra: custoTotal,
          unidade_compra: insumo.unidadeCompra, fornecedor: '', motivo: 'Receita do preparo alterada'
        });
      });
    }
    _persistir(escrita, `custo do preparo "${insumo.nome}"`);
    if(mudou) this._propagarMudancaCustoInsumo(insumoId, variacaoPct, visitados);
  },

  /**
   * Propaga uma mudança de custo de um insumo para tudo que depende dele:
   * (a) fichas técnicas (produtos) que o usam diretamente — marca aviso
   * de custo alterado, como já acontecia; (b) outros insumos PREPARADOS
   * que o usam como ingrediente da própria receita — recalcula o custo
   * deles automaticamente e, se o custo deles também mudar, propaga de
   * novo (em cadeia: insumo → preparo A → preparo B → produto).
   * `variacaoPct` (quando conhecida) entra na mensagem da notificação,
   * mesmo texto de sempre. `visitados` evita loop infinito numa
   * referência circular (a tela já impede escolher um preparo como
   * ingrediente dele mesmo, ou de outro preparo que já o usa, mas isto é
   * uma proteção a mais).
   */
  _propagarMudancaCustoInsumo(insumoId, variacaoPct, visitados){
    visitados = visitados || new Set();
    if(visitados.has(insumoId)) return;
    visitados.add(insumoId);

    const insumo = this.getInsumo(insumoId);
    if(!insumo) return;

    const fichasAfetadas = this._state.fichas.filter(f => f.itens.some(it=>it.insumoId===insumoId));
    if(fichasAfetadas.length){
      const descricaoVariacao = variacaoPct==null
        ? `O custo do insumo "${insumo.nome}" mudou.`
        : `O insumo "${insumo.nome}" teve variação de ${variacaoPct>=0?'+':''}${variacaoPct.toFixed(1)}%.`;
      this.addNotificacao({
        tipo: 'insumo',
        mensagem: `${descricaoVariacao} ${fichasAfetadas.length} produto(s) utilizam este insumo. Revise os custos e preços de venda.`,
        relacionadoInsumoId: insumoId,
        relacionadoFichaIds: fichasAfetadas.map(f=>f.id)
      });
      fichasAfetadas.forEach(f=>{
        f.avisoCustoAlterado = true;
        _persistir(_sb().from('fichas_tecnicas').update({aviso_custo_alterado:true}).eq('id', f.id), `aviso na ficha "${f.nome}"`);
      });
    }

    const preparosAfetados = this._state.insumos.filter(i =>
      i.tipoOrigem==='preparado' && i.id!==insumoId && (i.itensPreparo||[]).some(it=>it.insumoBaseId===insumoId)
    );
    preparosAfetados.forEach(preparo => this._recalcularCustoPreparo(preparo.id, visitados));
  },

  /**
   * Transforma uma ficha técnica (produto) já cadastrada num insumo
   * PREPARADO — para o caso (pedido da usuária) de um preparo interno
   * (ex: "Massa pronta de salgado", que rende várias porções e não é
   * vendido direto) ter sido cadastrado por engano como se fosse um
   * produto. Mantém a mesma receita (mesmos insumos e quantidades);
   * pede o rendimento total, que uma ficha técnica não tem. Bloqueada
   * nas mesmas condições de excluirFicha (produto já vendido não pode
   * "desaparecer" da lista de Produtos) — converter é, no fim das
   * contas, uma forma de remover a ficha técnica.
   */
  converterFichaEmInsumoPreparado(fichaId, dados){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return { erro: 'Produto não encontrado.' };
    const emUso = this._state.vendas.some(v=>v.itens.some(it=>it.fichaId===fichaId));
    if(emUso) return { erro: 'Este produto já foi vendido (existe em uma ou mais vendas registradas) e não pode ser convertido, para não perder o histórico.' };
    if(!dados || !dados.qtdRendimento || dados.qtdRendimento<=0) return { erro: 'Informe o rendimento total da receita (quanto ela produz).' };

    // Soma só os campos que são de fato R$ — desde a Fase 4, parte 40,
    // "taxas" pode guardar um percentual (taxaTipo==='pct'), que não pode
    // ser somado aqui como se fosse R$ (e Object.values somaria os dois
    // tipos misturados, além do próprio texto "rs"/"pct", sem sentido).
    const caConv = ficha.custosAdicionais || {};
    const taxasEmRS = caConv.taxaTipo==='pct' ? 0 : (Number(caConv.taxas)||0);
    const custosAdicionaisSoma = (Number(caConv.embalagem)||0) + (Number(caConv.frete)||0) + taxasEmRS + (Number(caConv.outros)||0);

    const novoInsumo = this.addInsumo({
      nome: ficha.nome,
      categoria: ficha.categoria,
      tipoOrigem: 'preparado',
      unidadeCompra: dados.unidadeRendimento,
      qtdComprada: dados.qtdRendimento
    });
    (ficha.itens||[]).forEach(item=>{
      this.addItemPreparo(novoInsumo.id, { insumoBaseId: item.insumoId, qtdUtilizada: item.qtdUtilizada, unidadeUso: item.unidadeUso });
    });
    this.removeFicha(fichaId);

    return { ok:true, insumo: novoInsumo, custosAdicionaisIgnorados: custosAdicionaisSoma>0 ? custosAdicionaisSoma : 0 };
  },

  /* ---------------- FICHAS TÉCNICAS ---------------- */
  addFicha(dados){
    const id = uuidv4();
    const ficha = {
      id,
      nome: dados.nome,
      categoria: dados.categoria || 'Outros',
      unidadeVenda: dados.unidadeVenda || '1 unidade',
      itens: [],
      custosAdicionais: { embalagem:0, frete:0, taxas:0, outros:0, taxaTipo:'rs' },
      precoAtual: dados.precoAtual ?? null,
      // Etapa 7.3 — preço de compra (só usado quando tipoProduto=revenda).
      precoCompra: dados.precoCompra ?? null,
      margemDesejadaPct: dados.margemDesejadaPct ?? 30,
      // Parte 45.3 — antes só existia em updateFicha (só dava pra
      // preencher reabrindo pelo lápis depois de criar); agora o
      // formulário de criação também manda esse campo, então addFicha
      // precisa aceitá-lo desde o início (updateFicha já aceitava).
      volumeVendidoMensal: dados.volumeVendidoMensal ?? null,
      // Ajuste de metodologia — ver sql/020.
      custoFixoRateado: dados.custoFixoRateado ?? null,
      posicionamentoPct: dados.posicionamentoPct ?? 0,
      precoMercadoMin: dados.precoMercadoMin ?? null,
      precoMercadoMax: dados.precoMercadoMax ?? null,
      avisoCustoAlterado: false,
      codigo: dados.codigo || '',
      fornecedor: dados.fornecedor || '',
      estoqueQtd: dados.estoqueQtd ?? null,
      // estoqueReporEm mantido só por compatibilidade (Etapa 4) — sempre
      // espelha estoqueMinimo a partir daqui, nunca mais editado por conta
      // própria. Quem decide o valor de verdade é estoqueMinimo.
      estoqueReporEm: dados.estoqueMinimo ?? dados.estoqueReporEm ?? null,
      tipoProduto: dados.tipoProduto || null,
      estoqueMinimo: dados.estoqueMinimo ?? null,
      estoqueMaximo: dados.estoqueMaximo ?? null,
      // Ajuste 19, ponto 3 — vencimento (versão simples, sem controle de
      // lote): mesmo padrão de custos_fixos.data_vencimento (sql/016).
      dataVencimento: dados.dataVencimento ?? null,
      criadoEm: new Date().toISOString(),
      // Catálogo Online — ver sql/025.
      temVariacao: !!dados.temVariacao,
      visivelCatalogo: !!dados.visivelCatalogo,
      descricaoCatalogo: dados.descricaoCatalogo || '',
      // Fase 4, parte 46 — ver sql/035.
      destaqueCatalogo: !!dados.destaqueCatalogo,
      variacoes: [],
      fotos: [],
      // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
      temCor: !!dados.temCor,
      cores: [],
      // Catálogo Online — pronta entrega + encomenda (Fase 4, parte 77, ver sql/040).
      aceitaEncomenda: !!dados.aceitaEncomenda,
      prazoEncomenda: dados.prazoEncomenda || null,
      // "Arquivar produto" (Fase 4, parte 83, ver sql/042) — todo produto
      // nasce não-arquivado; nunca criado já arquivado.
      arquivado: false
    };
    this._state.fichas.push(ficha);
    _persistir(_sb().from('fichas_tecnicas').insert({
      id, company_id: this._companyId, nome: ficha.nome, categoria: ficha.categoria,
      unidade_venda: ficha.unidadeVenda, margem_desejada_pct: ficha.margemDesejadaPct,
      volume_vendido_mensal: ficha.volumeVendidoMensal,
      embalagem: 0, frete: 0, taxas_extra: 0, outros_custos: 0, taxa_extra_tipo: 'rs', aviso_custo_alterado: false,
      codigo: ficha.codigo, fornecedor: ficha.fornecedor,
      estoque_qtd: ficha.estoqueQtd, estoque_repor_em: ficha.estoqueReporEm,
      tipo_produto: ficha.tipoProduto, estoque_minimo: ficha.estoqueMinimo, estoque_maximo: ficha.estoqueMaximo,
      data_vencimento: ficha.dataVencimento,
      preco_atual: ficha.precoAtual, preco_compra: ficha.precoCompra,
      custo_fixo_rateado: ficha.custoFixoRateado, posicionamento_pct: ficha.posicionamentoPct,
      preco_mercado_min: ficha.precoMercadoMin, preco_mercado_max: ficha.precoMercadoMax,
      tem_variacao: ficha.temVariacao, visivel_catalogo: ficha.visivelCatalogo, descricao_catalogo: ficha.descricaoCatalogo,
      destaque_catalogo: ficha.destaqueCatalogo, tem_cor: ficha.temCor,
      aceita_encomenda: ficha.aceitaEncomenda, prazo_encomenda: ficha.prazoEncomenda,
      arquivado: ficha.arquivado
    }), `ficha técnica "${ficha.nome}"`);
    // Catálogo Online — a partir da Fase 4/parte 39, ligar "tem variação"
    // NÃO cria mais nenhuma linha sozinho: a grade (que tamanhos existem)
    // é escolhida explicitamente pela empresa na tela Cadastros → Catálogo
    // (preset "Calçados"/"Roupas" ou lista personalizada) — ver
    // Store.criarVariacoesTamanho e js/render-catalogo.js. Antes disso,
    // "temVariacao" pode ficar true com "variacoes" ainda vazio.
    return ficha;
  },

  getFicha(id){
    return this._state.fichas.find(f=>f.id===id) || null;
  },

  updateFicha(id, dados){
    const ficha = this.getFicha(id);
    if(!ficha) return null;
    Object.assign(ficha, dados);
    const patch = {};
    if('nome' in dados) patch.nome = ficha.nome;
    if('categoria' in dados) patch.categoria = ficha.categoria;
    if('unidadeVenda' in dados) patch.unidade_venda = ficha.unidadeVenda;
    if('precoAtual' in dados) patch.preco_atual = ficha.precoAtual;
    if('precoCompra' in dados) patch.preco_compra = ficha.precoCompra;
    if('margemDesejadaPct' in dados) patch.margem_desejada_pct = ficha.margemDesejadaPct;
    if('volumeVendidoMensal' in dados) patch.volume_vendido_mensal = ficha.volumeVendidoMensal;
    // Ajuste de metodologia — ver sql/020.
    if('custoFixoRateado' in dados) patch.custo_fixo_rateado = ficha.custoFixoRateado;
    if('posicionamentoPct' in dados) patch.posicionamento_pct = ficha.posicionamentoPct;
    if('precoMercadoMin' in dados) patch.preco_mercado_min = ficha.precoMercadoMin;
    if('precoMercadoMax' in dados) patch.preco_mercado_max = ficha.precoMercadoMax;
    if('avisoCustoAlterado' in dados) patch.aviso_custo_alterado = ficha.avisoCustoAlterado;
    if('custosAdicionais' in dados){
      patch.embalagem = ficha.custosAdicionais.embalagem;
      patch.frete = ficha.custosAdicionais.frete;
      patch.taxas_extra = ficha.custosAdicionais.taxas;
      patch.outros_custos = ficha.custosAdicionais.outros;
      // Fase 4, parte 40: 'rs' (padrão) ou 'pct' — ver sql/032.
      patch.taxa_extra_tipo = ficha.custosAdicionais.taxaTipo==='pct' ? 'pct' : 'rs';
    }
    if('codigo' in dados) patch.codigo = ficha.codigo;
    if('fornecedor' in dados) patch.fornecedor = ficha.fornecedor;
    if('estoqueQtd' in dados) patch.estoque_qtd = ficha.estoqueQtd;
    if('tipoProduto' in dados) patch.tipo_produto = ficha.tipoProduto;
    if('estoqueMinimo' in dados){
      patch.estoque_minimo = ficha.estoqueMinimo;
      // estoqueReporEm (Etapa 4) espelha estoqueMinimo daqui em diante, para
      // qualquer leitura antiga que ainda exista continuar coerente.
      ficha.estoqueReporEm = ficha.estoqueMinimo;
      patch.estoque_repor_em = ficha.estoqueReporEm;
    }
    if('estoqueMaximo' in dados) patch.estoque_maximo = ficha.estoqueMaximo;
    if('dataVencimento' in dados) patch.data_vencimento = ficha.dataVencimento;
    // Catálogo Online — ver sql/025.
    if('visivelCatalogo' in dados) patch.visivel_catalogo = ficha.visivelCatalogo;
    if('descricaoCatalogo' in dados) patch.descricao_catalogo = ficha.descricaoCatalogo;
    // Fase 4, parte 46 — ver sql/035.
    if('destaqueCatalogo' in dados) patch.destaque_catalogo = ficha.destaqueCatalogo;
    // Ligar/desligar "tem variação" só grava a flag — a grade em si
    // (quais tamanhos existem) é escolhida à parte, em
    // Store.criarVariacoesTamanho, chamada pela tela Cadastros → Catálogo
    // (ver comentário em addFicha, acima).
    if('temVariacao' in dados) patch.tem_variacao = ficha.temVariacao;
    // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
    // Mesmo princípio de temVariacao: ligar a flag NÃO cria nenhuma cor
    // sozinha — a empresa cadastra as cores explicitamente, ver
    // Store.addCorProduto.
    if('temCor' in dados) patch.tem_cor = ficha.temCor;
    // Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040) —
    // independente de temVariacao/temCor/estoque: ver comentário em
    // _carregarDoSupabase sobre o significado de aceitaEncomenda.
    if('aceitaEncomenda' in dados) patch.aceita_encomenda = ficha.aceitaEncomenda;
    if('prazoEncomenda' in dados) patch.prazo_encomenda = ficha.prazoEncomenda;
    // "Arquivar produto" (Fase 4, parte 83, ver sql/042).
    if('arquivado' in dados) patch.arquivado = ficha.arquivado;
    if(Object.keys(patch).length){
      _persistir(_sb().from('fichas_tecnicas').update(patch).eq('id', id), `ficha técnica "${ficha.nome}"`);
    }
    return ficha;
  },

  /**
   * Cria a grade de variações (tamanho/cor/porção etc.) de um produto que
   * acabou de ligar "tem variação" — a partir da Fase 4/parte 39, a lista
   * de rótulos não é mais fixa (33 a 44): quem chama decide, escolhendo um
   * dos presets prontos ("Calçados"/"Roupas", ver CATALOGO_PRESETS_TAMANHO
   * em js/render-catalogo.js) ou digitando uma lista personalizada — os
   * dois caminhos chegam aqui já resolvidos em `linhas`.
   * `linhas`: array de {tamanho, ordem} — tamanho é o rótulo (texto livre,
   * ex: "38"/"P"/"300g"), ordem é a posição de exibição (1, 2, 3...).
   * Só cria a grade a primeira vez (variações vazias) — pra adicionar uma
   * linha depois de já existir uma grade, usar adicionarVariacaoTamanho.
   *
   * `corId` (Fase 4, parte 76, ver sql/039) — opcional, nulo por padrão
   * (comportamento de sempre, produto sem cor). Quando um produto tem
   * cores (ficha.temCor=true), cada cor tem sua PRÓPRIA grade de
   * tamanhos, criada uma vez por cor passando o id dela aqui — por isso
   * a checagem de "já existe grade" abaixo é sempre escopada à mesma
   * cor (ou à ausência de cor), nunca ao produto inteiro.
   */
  criarVariacoesTamanho(fichaId, linhas, corId){
    corId = corId || null;
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    if(!ficha.temVariacao) return {erro:'Este produto não tem variação ligada.'};
    const jaTemGrade = ficha.variacoes.some(v=>(v.corId||null)===corId);
    if(jaTemGrade) return {erro:'Este produto já tem uma grade de tamanhos — use adicionar/remover linha em vez de recriar.'};
    if(!Array.isArray(linhas) || linhas.length===0) return {erro:'Escolha pelo menos um tamanho.'};
    const vistos = new Set();
    const linhasProntas = linhas.map((l,i)=>{
      const rotulo = String(l.tamanho||'').trim();
      return { id: uuidv4(), tamanho: rotulo, ordem: l.ordem ?? (i+1), estoqueQtd: 0, corId };
    }).filter(l=>{
      if(!l.tamanho || vistos.has(l.tamanho)) return false; // ignora vazio/duplicado
      vistos.add(l.tamanho);
      return true;
    });
    if(linhasProntas.length===0) return {erro:'Escolha pelo menos um tamanho.'};
    ficha.variacoes = ficha.variacoes.concat(linhasProntas);
    ficha.estoqueQtd = ficha.variacoes.reduce((s,v)=>s+v.estoqueQtd, 0);
    const companyId = this._companyId;
    _persistir(_sb().from('fichas_tecnicas_variacoes').insert(
      linhasProntas.map(v=>({ id: v.id, company_id: companyId, ficha_id: ficha.id, cor_id: v.corId, tamanho: v.tamanho, ordem: v.ordem, estoque_qtd: v.estoqueQtd }))
    ).then(async r=>{
      if(r.error) return r;
      return _sb().from('fichas_tecnicas').update({ estoque_qtd: ficha.estoqueQtd }).eq('id', ficha.id);
    }), `tamanhos do produto "${ficha.nome}"`);
    return {ok:true, ficha};
  },

  /** Adiciona UMA linha nova na grade já existente de um produto (ex: chegou um tamanho novo) — vai para o final da ordem de exibição, estoque 0. `corId` (Fase 4, parte 76): opcional, escopa a checagem de duplicado e a nova linha à grade daquela cor específica. */
  adicionarVariacaoTamanho(fichaId, rotulo, corId){
    corId = corId || null;
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const tamanho = String(rotulo||'').trim();
    if(!tamanho) return {erro:'Digite um tamanho.'};
    const daMesmaCor = ficha.variacoes.filter(v=>(v.corId||null)===corId);
    if(daMesmaCor.some(v=>v.tamanho===tamanho)) return {erro:'Este produto já tem um tamanho com esse mesmo rótulo.'};
    const maiorOrdem = daMesmaCor.reduce((m,v)=>Math.max(m, v.ordem||0), 0);
    const variacao = { id: uuidv4(), tamanho, ordem: maiorOrdem+1, estoqueQtd: 0, corId };
    ficha.variacoes.push(variacao);
    const companyId = this._companyId;
    _persistir(_sb().from('fichas_tecnicas_variacoes').insert({
      id: variacao.id, company_id: companyId, ficha_id: ficha.id, cor_id: corId, tamanho: variacao.tamanho, ordem: variacao.ordem, estoque_qtd: 0
    }), `novo tamanho "${tamanho}" de "${ficha.nome}"`);
    return {ok:true, ficha};
  },

  /** Remove UMA linha da grade de um produto (ex: tamanho descontinuado) e recalcula o estoque total (soma de todas as cores/tamanhos restantes). Não mexe no histórico de vendas/movimentações que já citam esse tamanho — só some da grade de cadastro daqui pra frente. */
  removerVariacaoTamanho(fichaId, variacaoId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const variacao = ficha.variacoes.find(v=>v.id===variacaoId);
    if(!variacao) return {erro:'Tamanho não encontrado para este produto.'};
    ficha.variacoes = ficha.variacoes.filter(v=>v.id!==variacaoId);
    ficha.estoqueQtd = ficha.variacoes.reduce((s,v)=>s+v.estoqueQtd, 0);
    const escrita = _sb().from('fichas_tecnicas_variacoes').delete().eq('id', variacaoId).then(async r=>{
      if(r.error) return r;
      return _sb().from('fichas_tecnicas').update({ estoque_qtd: ficha.estoqueQtd }).eq('id', fichaId);
    });
    _persistir(escrita, `remoção do tamanho "${variacao.tamanho}" de "${ficha.nome}"`);
    return {ok:true, ficha};
  },

  /**
   * Atualiza o estoque de UMA variação (tamanho/cor/porção) de um produto,
   * e recalcula fichas_tecnicas.estoque_qtd como a soma de todas — assim o
   * resto do sistema (alertas de estoque baixo, Lista de Compras, Controle
   * de Estoque) continua lendo estoqueQtd exatamente como sempre, sem
   * precisar saber que por trás existe uma grade de variações. `tamanho`
   * é sempre comparado como texto (rótulo livre desde a Fase 4/parte 39 —
   * nunca mais convertido com Number()). `corId` (Fase 4, parte 76):
   * opcional, nulo por padrão — escopa a busca do tamanho à grade daquela
   * cor específica (o mesmo rótulo "38" pode existir em Branco E em Preto).
   */
  updateEstoqueVariacao(fichaId, tamanho, estoqueQtd, corId){
    corId = corId || null;
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const rotulo = String(tamanho);
    const variacao = ficha.variacoes.find(v=>v.tamanho===rotulo && (v.corId||null)===corId);
    if(!variacao) return {erro:'Tamanho não encontrado para este produto.'};
    variacao.estoqueQtd = Number(estoqueQtd)||0;
    ficha.estoqueQtd = ficha.variacoes.reduce((s,v)=>s+v.estoqueQtd, 0);
    const escrita = _sb().from('fichas_tecnicas_variacoes').update({ estoque_qtd: variacao.estoqueQtd }).eq('id', variacao.id).then(async r=>{
      if(r.error) return r;
      return _sb().from('fichas_tecnicas').update({ estoque_qtd: ficha.estoqueQtd }).eq('id', fichaId);
    });
    _persistir(escrita, `estoque do tamanho ${rotulo} de "${ficha.nome}"`);
    return {ok:true, ficha};
  },

  /* ---------------- Catálogo Online — cores por produto (Fase 4, parte 76) ----------------
     Pedido da Mayara: "cadastrar um único produto e cadastrar as cores
     deles, e no catálogo ficar as bolinhas com as cores correspondentes
     e numerações disponíveis". Cada cor tem sua própria grade de
     tamanhos (ver parâmetro corId em criarVariacoesTamanho/
     adicionarVariacaoTamanho/updateEstoqueVariacao, acima) — estoque
     100% independente de cor pra cor (decisão já tomada com a Mayara). */
  getCorProduto(fichaId, corId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return null;
    return ficha.cores.find(c=>c.id===corId) || null;
  },
  addCorProduto(fichaId, dados){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    if(!ficha.temCor) return {erro:'Este produto não tem cores ligado.'};
    const nome = (dados.nome||'').trim();
    if(!nome) return {erro:'Informe o nome da cor.'};
    if(ficha.cores.some(c=>c.nome.trim().toLowerCase()===nome.toLowerCase())) return {erro:'Este produto já tem uma cor com esse nome.'};
    const hex = dados.hex || '#CCCCCC';
    const maiorOrdem = ficha.cores.reduce((m,c)=>Math.max(m, c.ordem||0), 0);
    const cor = { id: uuidv4(), nome, hex, ordem: maiorOrdem+1 };
    ficha.cores.push(cor);
    const companyId = this._companyId;
    _persistir(_sb().from('fichas_tecnicas_cores').insert({
      id: cor.id, company_id: companyId, ficha_id: fichaId, nome: cor.nome, hex: cor.hex, ordem: cor.ordem
    }), `cor "${nome}" de "${ficha.nome}"`);
    return {ok:true, cor, ficha};
  },
  updateCorProduto(fichaId, corId, dados){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const cor = ficha.cores.find(c=>c.id===corId);
    if(!cor) return {erro:'Cor não encontrada para este produto.'};
    const patch = {};
    if('nome' in dados){
      const nome = (dados.nome||'').trim();
      if(!nome) return {erro:'Informe o nome da cor.'};
      if(ficha.cores.some(c=>c.id!==corId && c.nome.trim().toLowerCase()===nome.toLowerCase())) return {erro:'Este produto já tem uma cor com esse nome.'};
      cor.nome = nome; patch.nome = nome;
    }
    if('hex' in dados){ cor.hex = dados.hex || '#CCCCCC'; patch.hex = cor.hex; }
    if(Object.keys(patch).length){
      _persistir(_sb().from('fichas_tecnicas_cores').update(patch).eq('id', corId), `cor "${cor.nome}" de "${ficha.nome}"`);
    }
    return {ok:true, cor, ficha};
  },
  /** Remove uma cor e toda a grade de tamanhos dela. Bloqueado se já existir alguma venda registrada com essa cor — histórico nunca é apagado por uma exclusão de cadastro (mesmo princípio de removeCategoria). */
  removerCorProduto(fichaId, corId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const cor = ficha.cores.find(c=>c.id===corId);
    if(!cor) return {erro:'Cor não encontrada para este produto.'};
    const emUso = (this._state.vendas||[]).some(v=>(v.itens||[]).some(it=>it.corId===corId));
    if(emUso) return {erro:'Esta cor já tem venda registrada e não pode ser removida — deixe o estoque zerado em vez de excluir, se ela saiu de linha.'};
    ficha.cores = ficha.cores.filter(c=>c.id!==corId);
    ficha.variacoes = ficha.variacoes.filter(v=>v.corId!==corId);
    ficha.estoqueQtd = ficha.variacoes.reduce((s,v)=>s+(Number(v.estoqueQtd)||0), 0);
    const escrita = _sb().from('fichas_tecnicas_cores').delete().eq('id', corId).then(async r=>{
      if(r.error) return r;
      return _sb().from('fichas_tecnicas').update({ estoque_qtd: ficha.estoqueQtd }).eq('id', fichaId);
    });
    _persistir(escrita, `remoção da cor "${cor.nome}" de "${ficha.nome}"`);
    return {ok:true, ficha};
  },

  /**
   * Ferramenta de mesclagem automática (Fase 4, parte 76) — pedido da
   * Mayara: "Quero uma ferramenta de juntar automaticamente" produtos
   * hoje cadastrados em separado por cor (ex: "SAPATO 01 BRANCO" +
   * "SAPATO 01 PRETO") num único produto com cores.
   *
   * `fichaPrincipalId` é o produto que sobrevive (o que o catálogo e as
   * vendas passam a mostrar). `secundarias` é um array
   * [{fichaId, nomeCor, hex}] — um produto secundário por cor nova.
   *
   * O que é preservado, sempre repontando pro produto principal em vez
   * de apagar: histórico de vendas (vendas_itens) e de movimentações de
   * estoque, com a cor nova já registrada nelas; fotos do produto
   * secundário; e o estoque atual (copiado pra grade de tamanhos da cor
   * nova — ou uma única linha "Único", se o produto secundário não tinha
   * variação de tamanho nenhuma). Só a "receita" de cada secundário
   * (fichas_tecnicas_itens) se perde — não faz sentido reaproveitar
   * depois da mesclagem. Os produtos secundários são excluídos ao final,
   * só depois que tudo que apontava pra eles já foi repontado pro
   * principal (senão o próprio banco recusaria a exclusão).
   */
  mesclarFichasEmCores(fichaPrincipalId, secundarias){
    const principal = this.getFicha(fichaPrincipalId);
    if(!principal) return {erro:'Produto principal não encontrado.'};
    if(!Array.isArray(secundarias) || secundarias.length===0) return {erro:'Escolha pelo menos um produto para mesclar.'};
    if(secundarias.some(s=>s.fichaId===fichaPrincipalId)) return {erro:'O produto principal não pode aparecer também como secundário.'};
    const comFicha = secundarias.map(s=>({ ...s, ficha: this.getFicha(s.fichaId) }));
    const faltando = comFicha.find(s=>!s.ficha);
    if(faltando) return {erro:'Um dos produtos escolhidos não foi encontrado.'};
    const semNomeCor = comFicha.find(s=>!(s.nomeCor||'').trim());
    if(semNomeCor) return {erro:`Informe o nome da cor para "${semNomeCor.ficha.nome}".`};
    const nomesRepetidos = new Set();
    for(const s of comFicha){
      const chave = s.nomeCor.trim().toLowerCase();
      if(nomesRepetidos.has(chave) || principal.cores.some(c=>c.nome.trim().toLowerCase()===chave)) return {erro:`Já existe uma cor "${s.nomeCor.trim()}" — escolha um nome diferente para cada cor nova.`};
      nomesRepetidos.add(chave);
    }

    const companyId = this._companyId;
    const escritasRepontar = [];
    const idsFichasRemovidas = [];

    if(!principal.temCor){ principal.temCor = true; escritasRepontar.push(_sb().from('fichas_tecnicas').update({tem_cor:true}).eq('id', principal.id)); }
    if(!principal.temVariacao){ principal.temVariacao = true; escritasRepontar.push(_sb().from('fichas_tecnicas').update({tem_variacao:true}).eq('id', principal.id)); }

    comFicha.forEach(({fichaId, nomeCor, hex, ficha: secundaria})=>{
      const nome = nomeCor.trim();
      const corId = uuidv4();
      const cor = { id: corId, nome, hex: hex || '#CCCCCC', ordem: principal.cores.reduce((m,c)=>Math.max(m,c.ordem||0),0)+1 };
      principal.cores.push(cor);
      escritasRepontar.push(_sb().from('fichas_tecnicas_cores').insert({ id: corId, company_id: companyId, ficha_id: principal.id, nome: cor.nome, hex: cor.hex, ordem: cor.ordem }));

      // Grade de tamanhos: reaproveita a grade da secundária (se tinha) ou
      // sintetiza uma única linha "Único" (se era um produto simples, sem
      // variação de tamanho) — sempre com o estoque atual copiado.
      const linhasOrigem = (secundaria.temVariacao && secundaria.variacoes.length>0)
        ? secundaria.variacoes.map(v=>({ tamanhoOrigem: v.tamanho, ordem: v.ordem, estoqueQtd: v.estoqueQtd }))
        : [{ tamanhoOrigem: null, ordem: 1, estoqueQtd: Number(secundaria.estoqueQtd)||0 }];

      const novasVariacoes = linhasOrigem.map(l=>({
        id: uuidv4(), tamanho: l.tamanhoOrigem!=null ? l.tamanhoOrigem : 'Único', ordem: l.ordem, estoqueQtd: l.estoqueQtd, corId
      }));
      principal.variacoes = principal.variacoes.concat(novasVariacoes);
      escritasRepontar.push(_sb().from('fichas_tecnicas_variacoes').insert(
        novasVariacoes.map(v=>({ id: v.id, company_id: companyId, ficha_id: principal.id, cor_id: corId, tamanho: v.tamanho, ordem: v.ordem, estoque_qtd: v.estoqueQtd }))
      ));
      // Acha a variação nova correspondente a um tamanho vendido/movimentado
      // no produto secundário — quando ele não tinha variação nenhuma, tudo
      // cai na única linha "Único" criada acima.
      const acharVariacaoNova = (tamanhoAntigo)=> tamanhoAntigo!=null
        ? novasVariacoes.find(v=>v.tamanho===String(tamanhoAntigo))
        : (novasVariacoes.length===1 ? novasVariacoes[0] : null);

      // Repontar vendas_itens — FK "on delete restrict": TEM que ser
      // repontado antes de excluir a secundária, senão o próprio banco
      // recusa a exclusão (proteção que já existia, ver sql/003).
      (this._state.vendas||[]).forEach(venda=>{
        (venda.itens||[]).forEach(item=>{
          if(item.fichaId!==fichaId) return;
          const variacaoNova = acharVariacaoNova(item.tamanho);
          item.fichaId = principal.id;
          item.corId = corId;
          item.corNome = nome;
          if(variacaoNova) item.tamanho = variacaoNova.tamanho;
          escritasRepontar.push(_sb().from('vendas_itens').update({ ficha_id: principal.id, cor_id: corId, cor_nome: nome, tamanho: item.tamanho }).eq('id', item.id));
        });
      });

      // Repontar movimentos_estoque — FK "on delete cascade" (se não
      // repontássemos, seria apagado sozinho ao excluir a secundária);
      // decisão já tomada: repontar mesmo assim, pra preservar o histórico
      // de entradas/saídas do produto que está sendo mesclado.
      (this._state.movimentosEstoque||[]).forEach(mov=>{
        if(mov.fichaId!==fichaId) return;
        const variacaoNova = acharVariacaoNova(mov.tamanho);
        mov.fichaId = principal.id;
        mov.corId = corId;
        mov.corNome = nome;
        if(variacaoNova) mov.tamanho = variacaoNova.tamanho;
        escritasRepontar.push(_sb().from('movimentos_estoque').update({ ficha_id: principal.id, cor_id: corId, cor_nome: nome, tamanho: mov.tamanho }).eq('id', mov.id));
      });

      // Repontar combos_itens — FK "on delete restrict", sem noção de
      // tamanho/cor (combo só referencia o produto em si).
      (this._state.combos||[]).forEach(combo=>{
        (combo.itens||[]).forEach(item=>{
          if(item.fichaId!==fichaId) return;
          item.fichaId = principal.id;
          escritasRepontar.push(_sb().from('combos_itens').update({ ficha_id: principal.id }).eq('id', item.id));
        });
      });

      // Repontar fotos — FK "on delete cascade"; decisão já tomada:
      // repontar pra preservar as imagens (mesmo sem UI própria ainda pra
      // foto por cor — elas passam a aparecer junto das fotos gerais do
      // produto principal).
      (secundaria.fotos||[]).forEach(foto=>{
        escritasRepontar.push(_sb().from('fichas_tecnicas_fotos').update({ ficha_id: principal.id }).eq('id', foto.id));
        principal.fotos.push(foto);
      });

      idsFichasRemovidas.push(fichaId);
    });

    principal.estoqueQtd = principal.variacoes.reduce((s,v)=>s+(Number(v.estoqueQtd)||0), 0);
    escritasRepontar.push(_sb().from('fichas_tecnicas').update({ estoque_qtd: principal.estoqueQtd }).eq('id', principal.id));

    // Remove os produtos secundários da lista local JÁ AGORA (a tela nunca
    // deve continuar mostrando um produto que virou uma cor) — a exclusão
    // real no banco só acontece depois que todo o repontamento acima
    // (sobretudo vendas_itens/combos_itens, que bloqueiam a exclusão se
    // ainda apontarem pro secundário) já tiver terminado.
    this._state.fichas = this._state.fichas.filter(f=>!idsFichasRemovidas.includes(f.id));

    const escritaTotal = Promise.all(escritasRepontar).then(async ()=>{
      return Promise.all(idsFichasRemovidas.map(id=>_sb().from('fichas_tecnicas').delete().eq('id', id)));
    });
    _persistir(escritaTotal, `mesclagem de cores em "${principal.nome}"`);
    return {ok:true, ficha: principal};
  },

  /* ---------------- Catálogo Online — fotos do produto ---------------- */
  /**
   * Envia uma foto (arquivo escolhido pela usuária) pro Storage do Supabase
   * (bucket "produtos-fotos", ver sql/025) e já registra no produto — a
   * tela só chama este método, sem precisar conhecer Storage/caminho de
   * arquivo. Assíncrono porque o upload em si depende de rede (diferente
   * do resto do Store, que é sempre otimista/local-primeiro).
   */
  async uploadFotoProduto(fichaId, file){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const sb = _sb();
    if(!sb || !sb.storage) return {erro:'Conexão com o banco não configurada — não foi possível enviar a foto.'};
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${this._companyId}/${fichaId}/${Date.now()}.${ext}`;
    const { error: erroUpload } = await sb.storage.from('produtos-fotos').upload(path, file, { upsert:false });
    if(erroUpload){
      return {erro: `Não foi possível enviar a foto (${erroUpload.message||'erro desconhecido'}). Verifique se o bucket "produtos-fotos" existe e está público (ver sql/025).`};
    }
    const { data: urlData } = sb.storage.from('produtos-fotos').getPublicUrl(path);
    return this.addFotoProduto(fichaId, urlData.publicUrl, path);
  },
  /** Adiciona uma foto já enviada ao Storage (bucket "produtos-fotos"). A primeira foto de um produto vira capa automaticamente. */
  addFotoProduto(fichaId, url, storagePath){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const id = uuidv4();
    const capa = ficha.fotos.length===0;
    const ordem = ficha.fotos.length;
    const foto = { id, url, storagePath, capa, ordem };
    ficha.fotos.push(foto);
    _persistir(_sb().from('fichas_tecnicas_fotos').insert({
      id, company_id: this._companyId, ficha_id: fichaId, url, storage_path: storagePath, capa, ordem
    }), `foto do produto "${ficha.nome}"`);
    return foto;
  },
  /** Remove uma foto (do cache local, do banco, e do arquivo em si no Storage). Se a removida era a capa, a próxima foto (se houver) vira capa. */
  removeFotoProduto(fichaId, fotoId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const foto = ficha.fotos.find(f=>f.id===fotoId);
    if(!foto) return {erro:'Foto não encontrada.'};
    const eraCapa = foto.capa;
    ficha.fotos = ficha.fotos.filter(f=>f.id!==fotoId);
    if(eraCapa && ficha.fotos.length>0){
      ficha.fotos[0].capa = true;
      _persistir(_sb().from('fichas_tecnicas_fotos').update({ capa:true }).eq('id', ficha.fotos[0].id), 'nova capa do produto');
    }
    _persistir(_sb().from('fichas_tecnicas_fotos').delete().eq('id', fotoId), `remoção de foto do produto "${ficha.nome}"`);
    // Apaga também o arquivo no Storage — sem isso, o bucket acumularia
    // fotos órfãs que ninguém mais referencia.
    if(foto.storagePath && _sb().storage){
      _sb().storage.from('produtos-fotos').remove([foto.storagePath]);
    }
    return {ok:true};
  },
  /** Marca uma foto como capa (desmarca as outras) — só uma capa por produto. */
  definirFotoCapa(fichaId, fotoId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return {erro:'Produto não encontrado.'};
    const foto = ficha.fotos.find(f=>f.id===fotoId);
    if(!foto) return {erro:'Foto não encontrada.'};
    ficha.fotos.forEach(f=>{ f.capa = (f.id===fotoId); });
    _persistir(_sb().from('fichas_tecnicas_fotos').update({ capa:false }).eq('ficha_id', fichaId).then(async r=>{
      if(r.error) return r;
      return _sb().from('fichas_tecnicas_fotos').update({ capa:true }).eq('id', fotoId);
    }), 'capa do produto');
    return {ok:true};
  },

  /* ---------------- Catálogo Online — logo da vitrine (Fase 4, parte 37) ---------------- */
  /**
   * Envia a logo da loja pro Storage do Supabase — reaproveita o mesmo
   * bucket "produtos-fotos" (ver sql/025), num "subcaminho" próprio
   * (`<companyId>/_logo/...`) que não pertence a nenhum produto, então
   * não precisa criar bucket nem política nova nenhuma. Assíncrono pelo
   * mesmo motivo de uploadFotoProduto (depende de rede).
   */
  async uploadLogoEmpresa(file){
    const sb = _sb();
    if(!sb || !sb.storage) return {erro:'Conexão com o banco não configurada — não foi possível enviar a logo.'};
    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    const path = `${this._companyId}/_logo/${Date.now()}.${ext}`;
    const { error: erroUpload } = await sb.storage.from('produtos-fotos').upload(path, file, { upsert:false });
    if(erroUpload){
      return {erro: `Não foi possível enviar a logo (${erroUpload.message||'erro desconhecido'}). Verifique se o bucket "produtos-fotos" existe e está público (ver sql/025).`};
    }
    const { data: urlData } = sb.storage.from('produtos-fotos').getPublicUrl(path);
    const logoAnterior = this._state.meta.catalogoLogoStoragePath;
    this.updateMeta({ catalogoLogoUrl: urlData.publicUrl, catalogoLogoStoragePath: path });
    // Apaga a logo antiga do Storage (se havia uma) — sem isso, o bucket
    // acumularia logos velhas que ninguém mais referencia.
    if(logoAnterior) sb.storage.from('produtos-fotos').remove([logoAnterior]);
    return {ok:true, url: urlData.publicUrl};
  },
  /** Remove a logo atual (do cadastro e do arquivo em si no Storage). */
  removerLogoEmpresa(){
    const path = this._state.meta.catalogoLogoStoragePath;
    this.updateMeta({ catalogoLogoUrl: null, catalogoLogoStoragePath: null });
    if(path && _sb().storage) _sb().storage.from('produtos-fotos').remove([path]);
    return {ok:true};
  },

  /**
   * Logo do cliente na marca interna (barra lateral), no lugar da logo da
   * FLYNOW (Fase 4, parte 79, ver sql/041) — pedido da Mayara. Mesmo
   * bucket/subcaminho de uploadLogoEmpresa (acima), só que grava em
   * logoSistemaUrl/logoSistemaStoragePath em vez de catalogoLogoUrl —
   * são duas logos independentes: esta aqui é a marca do sistema em si
   * (aparece pra qualquer empresa, mesmo quem não usa Catálogo Online);
   * a outra é só pro cabeçalho da vitrine pública.
   */
  async uploadLogoSistema(file){
    const sb = _sb();
    if(!sb || !sb.storage) return {erro:'Conexão com o banco não configurada — não foi possível enviar a logo.'};
    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    const path = `${this._companyId}/_logo-sistema/${Date.now()}.${ext}`;
    const { error: erroUpload } = await sb.storage.from('produtos-fotos').upload(path, file, { upsert:false });
    if(erroUpload){
      return {erro: `Não foi possível enviar a logo (${erroUpload.message||'erro desconhecido'}). Verifique se o bucket "produtos-fotos" existe e está público (ver sql/025).`};
    }
    const { data: urlData } = sb.storage.from('produtos-fotos').getPublicUrl(path);
    const logoAnterior = this._state.meta.logoSistemaStoragePath;
    this.updateMeta({ logoSistemaUrl: urlData.publicUrl, logoSistemaStoragePath: path });
    if(logoAnterior) sb.storage.from('produtos-fotos').remove([logoAnterior]);
    return {ok:true, url: urlData.publicUrl};
  },
  /** Remove a logo do sistema atual (volta a mostrar a logo padrão da FLYNOW). */
  removerLogoSistema(){
    const path = this._state.meta.logoSistemaStoragePath;
    this.updateMeta({ logoSistemaUrl: null, logoSistemaStoragePath: null });
    if(path && _sb().storage) _sb().storage.from('produtos-fotos').remove([path]);
    return {ok:true};
  },

  /**
   * Remove uma ficha técnica. Bloqueada se o produto já foi vendido —
   * o banco também impede isso (chave estrangeira "on delete restrict"
   * em vendas_itens), mas checar aqui evita que a tela pareça ter
   * excluído o produto (otimista) quando na verdade a gravação real
   * falhou e ele continua existindo no banco.
   */
  removeFicha(id){
    const emUso = this._state.vendas.some(v=>v.itens.some(it=>it.fichaId===id));
    if(emUso) return {erro:'Este produto já foi vendido (existe em uma ou mais vendas registradas) e não pode ser excluído, para não perder o histórico. Se não quiser mais vendê-lo, você pode apenas deixar de usá-lo.'};
    // Ajuste "Montar combos" — combos_itens referencia a ficha no banco com
    // "on delete restrict" (ver sql/021): bloqueamos aqui também, para não
    // deixar o Store local fora de sincronia com o banco (a exclusão local
    // aconteceria, mas a exclusão real falharia).
    const emCombo = (this._state.combos||[]).filter(c=>c.itens.some(it=>it.fichaId===id));
    if(emCombo.length>0) return {erro:`Este produto está sendo usado no(s) combo(s) "${emCombo.map(c=>c.nome).join('", "')}" e não pode ser excluído. Remova-o do(s) combo(s) primeiro.`};
    // Fase 4, parte 85 — mesmo princípio de combos_itens acima:
    // orcamentos_itens.ficha_id também é "on delete restrict" no banco
    // (ver sql/043), então bloqueamos aqui também para não deixar o Store
    // local fora de sincronia. Se o produto não vai mais ser vendido, a
    // saída é ARQUIVAR (Fase 4, parte 83) em vez de excluir.
    const emOrcamento = (this._state.orcamentos||[]).filter(o=>o.itens.some(it=>it.fichaId===id));
    if(emOrcamento.length>0) return {erro:`Este produto está em um ou mais orçamentos (nº ${emOrcamento.map(o=>o.numero).join(', ')}) e não pode ser excluído. Remova-o do(s) orçamento(s) primeiro, ou arquive o produto em vez de excluir.`};
    const ficha = this.getFicha(id);
    this._state.fichas = this._state.fichas.filter(f=>f.id!==id);
    _persistir(_sb().from('fichas_tecnicas').delete().eq('id', id), `remoção da ficha "${ficha ? ficha.nome : ''}"`);
    return {ok:true};
  },

  /**
   * "Arquivar produto" (Fase 4, parte 83) — pedido da Mayara: um produto já
   * vendido não pode ser excluído (removeFicha, acima, bloqueia de
   * propósito — perderia o histórico), mas isso deixava produtos
   * descontinuados acumulando pra sempre nas listas de Produtos e
   * Catálogo. Arquivar tira o produto das listas ATIVAS sem apagar nada:
   * a ficha continua existindo inteira (histórico de vendas, relatórios,
   * Dashboard, Análise — tudo intacto), só passa a ficar de fora das
   * telas do dia a dia (ver renderListaFichas/renderListaFichasArquivadas
   * em js/render-fichas.js e o filtro em js/render-catalogo.js). Também
   * desliga visivelCatalogo — um produto arquivado nunca deveria continuar
   * na vitrine pública.
   */
  arquivarFicha(id){
    const ficha = this.getFicha(id);
    if(!ficha) return {erro:'Produto não encontrado.'};
    this.updateFicha(id, { arquivado:true, visivelCatalogo:false });
    return {ok:true, ficha};
  },
  /** Desfaz o arquivamento — o produto volta a aparecer nas listas ativas de
   * Produtos e Catálogo. Não liga visivelCatalogo de volta sozinho: a
   * empresa decide se quer mostrar esse produto na vitrine de novo, igual
   * qualquer outro produto (editando em Cadastros → Catálogo). */
  desarquivarFicha(id){
    const ficha = this.getFicha(id);
    if(!ficha) return {erro:'Produto não encontrado.'};
    this.updateFicha(id, { arquivado:false });
    return {ok:true, ficha};
  },

  addItemFicha(fichaId, item){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return null;
    const id = uuidv4();
    ficha.itens.push({ id, insumoId: item.insumoId, qtdUtilizada: item.qtdUtilizada, unidadeUso: item.unidadeUso });
    _persistir(_sb().from('fichas_tecnicas_itens').insert({
      id, company_id: this._companyId, ficha_id: fichaId, insumo_id: item.insumoId,
      quantidade: item.qtdUtilizada, unidade_uso: item.unidadeUso
    }), `item da ficha "${ficha.nome}"`);
    return ficha;
  },

  removeItemFicha(fichaId, itemId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return null;
    ficha.itens = ficha.itens.filter(it=>it.id!==itemId);
    _persistir(_sb().from('fichas_tecnicas_itens').delete().eq('id', itemId), `remoção de item da ficha "${ficha.nome}"`);
    return ficha;
  },

  confirmarRevisaoCusto(fichaId){
    const ficha = this.getFicha(fichaId);
    if(!ficha) return;
    ficha.avisoCustoAlterado = false;
    _persistir(_sb().from('fichas_tecnicas').update({aviso_custo_alterado:false}).eq('id', fichaId), `revisão de custo da ficha "${ficha.nome}"`);
  },

  /* ---------------- CUSTOS FIXOS ---------------- */
  addCustoFixo(dados){
    const id = uuidv4();
    // Fase 4/parte 42: categoriaId liga este custo fixo a uma categoria de
    // saída de verdade (ver obterOuCriarCategoriaSaidaPorNome), pra somar
    // automaticamente no "Planejado" dela em Planejado x Realizado — sem
    // isso, custo fixo antigo (de antes desta entrega) continua funcionando
    // igual, só sem o auto-preenchimento.
    // Fase 4/parte 43: diaVencimento (1-31) é o dia fixo do mês em que este
    // custo fixo normalmente vence — quando preenchido, a PRÓXIMA ocorrência
    // é sempre recalculada a partir de hoje (Calc.proximoVencimentoDiaFixo),
    // nunca mais precisa atualizar a data manualmente depois de pagar.
    // dataVencimento (data única, antiga) continua existindo por
    // compatibilidade, pra quem ainda não migrou.
    const item = { id, categoria: dados.categoria, categoriaId: dados.categoriaId || null, descricao: dados.descricao||'', valorMensal: dados.valorMensal, dataVencimento: dados.dataVencimento || null, diaVencimento: dados.diaVencimento || null };
    this._state.custosFixos.push(item);
    _persistir(_sb().from('custos_fixos').insert({
      id, company_id: this._companyId, categoria: item.categoria, categoria_id: item.categoriaId, descricao: item.descricao, valor_mensal: item.valorMensal, data_vencimento: item.dataVencimento, dia_vencimento: item.diaVencimento
    }), `custo fixo "${item.categoria}"`);
    return item;
  },
  updateCustoFixo(id, dados){
    const item = this._state.custosFixos.find(c=>c.id===id);
    if(!item) return null;
    Object.assign(item, dados);
    _persistir(_sb().from('custos_fixos').update({
      categoria: item.categoria, categoria_id: item.categoriaId || null, descricao: item.descricao, valor_mensal: item.valorMensal, data_vencimento: item.dataVencimento || null, dia_vencimento: item.diaVencimento || null
    }).eq('id', id), `custo fixo "${item.categoria}"`);
    return item;
  },
  removeCustoFixo(id){
    this._state.custosFixos = this._state.custosFixos.filter(c=>c.id!==id);
    _persistir(_sb().from('custos_fixos').delete().eq('id', id), 'remoção de custo fixo');
  },

  /* ---------------- TAXAS E DESPESAS ---------------- */
  addTaxa(dados){
    const id = uuidv4();
    const item = { id, nome: dados.nome, tipo: dados.tipo||'outra', percentual: dados.percentual };
    this._state.taxas.push(item);
    _persistir(_sb().from('taxas').insert({
      id, company_id: this._companyId, nome: item.nome, tipo: item.tipo, percentual: item.percentual
    }), `taxa "${item.nome}"`);
    return item;
  },
  updateTaxa(id, dados){
    const item = this._state.taxas.find(t=>t.id===id);
    if(!item) return null;
    Object.assign(item, dados);
    _persistir(_sb().from('taxas').update({
      nome: item.nome, tipo: item.tipo, percentual: item.percentual
    }).eq('id', id), `taxa "${item.nome}"`);
    return item;
  },
  removeTaxa(id){
    this._state.taxas = this._state.taxas.filter(t=>t.id!==id);
    _persistir(_sb().from('taxas').delete().eq('id', id), 'remoção de taxa');
  },

  /* ---------------- NOTIFICAÇÕES / ALERTAS DE EVENTO ---------------- */
  addNotificacao(dados){
    const id = uuidv4();
    const agora = new Date().toISOString();
    const notif = {
      id,
      tipo: dados.tipo,
      mensagem: dados.mensagem,
      data: agora,
      lida: false,
      relacionadoInsumoId: dados.relacionadoInsumoId || null,
      relacionadoFichaIds: dados.relacionadoFichaIds || []
    };
    this._state.notificacoes.unshift(notif);
    this._state.notificacoes = this._state.notificacoes.slice(0, 50);
    _persistir(_sb().from('notificacoes').insert({
      id, company_id: this._companyId, tipo: notif.tipo, mensagem: notif.mensagem,
      relacionado_insumo_id: notif.relacionadoInsumoId, relacionado_ficha_ids: notif.relacionadoFichaIds, lida: false
    }), 'notificação');
    return notif;
  },
  marcarNotificacaoLida(id){
    const n = this._state.notificacoes.find(n=>n.id===id);
    if(n) n.lida = true;
    _persistir(_sb().from('notificacoes').update({lida:true}).eq('id', id), 'notificação lida');
  },
  notificacoesNaoLidas(){
    return this._state.notificacoes.filter(n=>!n.lida);
  },

  /* ---------------- ETAPA 2: CATEGORIAS ---------------- */
  addCategoria(dados){
    const id = uuidv4();
    const item = { id, nome: dados.nome, tipo: dados.tipo, grupo: dados.grupo || null, transferencia: !!dados.transferencia, criadoEm: new Date().toISOString() };
    this._state.categorias.push(item);
    _persistir(_sb().from('categorias').insert({
      id, company_id: this._companyId, nome: item.nome, tipo: item.tipo, grupo: item.grupo, transferencia: item.transferencia
    }), `categoria "${item.nome}"`);
    return item;
  },
  getCategoria(id){
    return this._state.categorias.find(c=>c.id===id) || null;
  },
  updateCategoria(id, dados){
    const item = this.getCategoria(id);
    if(!item) return null;
    Object.assign(item, dados);
    _persistir(_sb().from('categorias').update({
      nome: item.nome, tipo: item.tipo, grupo: item.grupo || null
    }).eq('id', id), `categoria "${item.nome}"`);
    return item;
  },
  removeCategoria(id){
    const item = this.getCategoria(id);
    // Ajuste 19, ponto 2 — as duas categorias de sistema "Transferência
    // entre contas" nunca podem ser excluídas (o sistema depende delas
    // existirem para reconhecer um lançamento como transferência).
    if(item && item.transferencia) return {erro:'Esta é uma categoria especial do sistema ("Transferência entre contas") e não pode ser excluída.'};
    const emUso = this._state.entradas.some(e=>e.categoriaId===id)
      || this._state.saidas.some(s=>s.categoriaId===id)
      || this._state.planejado.some(p=>p.categoriaId===id)
      // Fase 4/parte 42 — custo fixo linkado também conta como "em uso":
      // apagar a categoria sem isso deixaria o custo fixo apontando pra
      // uma categoria inexistente.
      || (this._state.custosFixos||[]).some(c=>c.categoriaId===id);
    if(emUso) return {erro:'Esta categoria está sendo usada em lançamentos, no planejado ou em um custo fixo e não pode ser removida. Remova ou reclassifique isso primeiro.'};
    this._state.categorias = this._state.categorias.filter(c=>c.id!==id);
    _persistir(_sb().from('categorias').delete().eq('id', id), `remoção da categoria "${item ? item.nome : ''}"`);
    return {ok:true};
  },

  /* ---------------- CATÁLOGO ONLINE: FRETES (Fase 4, parte 75) ----------------
     Pedido da Mayara: "incluir no catálogo localidades e valores do frete...
     tenha uma cadastro de fretes onde eu coloque a localidade e o valor do
     frete". Cada empresa cadastra as suas próprias — nunca um valor sugerido
     pelo sistema. */
  getFrete(id){
    return this._state.fretes.find(f=>f.id===id) || null;
  },
  addFrete(dados){
    const localidade = (dados.localidade||'').trim();
    if(!localidade) return {erro:'Informe a localidade.'};
    const valor = Number(dados.valor);
    if(!isFinite(valor) || valor<0) return {erro:'Informe um valor de frete válido.'};
    if(this._state.fretes.some(f=>f.localidade.trim().toLowerCase()===localidade.toLowerCase())){
      return {erro:'Já existe um frete cadastrado para essa localidade.'};
    }
    const id = uuidv4();
    const item = { id, localidade, valor, criadoEm: new Date().toISOString() };
    this._state.fretes.push(item);
    this._state.fretes.sort((a,b)=>a.localidade.localeCompare(b.localidade,'pt-BR'));
    _persistir(_sb().from('fretes').insert({
      id, company_id: this._companyId, localidade: item.localidade, valor: item.valor
    }), `frete "${item.localidade}"`);
    return item;
  },
  updateFrete(id, dados){
    const item = this.getFrete(id);
    if(!item) return null;
    if('localidade' in dados){
      const localidade = (dados.localidade||'').trim();
      if(!localidade) return {erro:'Informe a localidade.'};
      if(this._state.fretes.some(f=>f.id!==id && f.localidade.trim().toLowerCase()===localidade.toLowerCase())){
        return {erro:'Já existe um frete cadastrado para essa localidade.'};
      }
      item.localidade = localidade;
    }
    if('valor' in dados){
      const valor = Number(dados.valor);
      if(!isFinite(valor) || valor<0) return {erro:'Informe um valor de frete válido.'};
      item.valor = valor;
    }
    this._state.fretes.sort((a,b)=>a.localidade.localeCompare(b.localidade,'pt-BR'));
    _persistir(_sb().from('fretes').update({
      localidade: item.localidade, valor: item.valor
    }).eq('id', id), `frete "${item.localidade}"`);
    return item;
  },
  removeFrete(id){
    const item = this.getFrete(id);
    this._state.fretes = this._state.fretes.filter(f=>f.id!==id);
    _persistir(_sb().from('fretes').delete().eq('id', id), `remoção do frete "${item ? item.localidade : ''}"`);
    return {ok:true};
  },

  /**
   * Ajuste 19, ponto 2 — garante que a empresa tem as duas categorias de
   * sistema "Transferência entre contas" (uma de tipo 'entrada', uma de
   * tipo 'saida'), criando as que faltarem. Chamada uma vez a cada
   * carregamento (Store.init), assim a usuária nunca precisa cadastrar
   * isso manualmente — pedido literal: "e o sistema entender que essa
   * categoria é só registro". Idempotente: se já existir uma categoria
   * marcada como transferência daquele tipo, não cria outra.
   */
  async _garantirCategoriasEspeciais(estado){
    const nome = 'Transferência entre contas';
    for(const tipo of ['entrada','saida']){
      if(estado.categorias.some(c=>c.tipo===tipo && c.transferencia)) continue;
      const id = uuidv4();
      const item = { id, nome, tipo, grupo: null, transferencia: true, criadoEm: new Date().toISOString() };
      estado.categorias.push(item);
      _persistir(_sb().from('categorias').insert({
        id, company_id: this._companyId, nome, tipo, grupo: null, transferencia: true
      }), `categoria "${nome}" (${tipo})`);
    }
  },
  /** Verdadeiro se a categoria informada é uma das categorias de sistema "Transferência entre contas" (ver _garantirCategoriasEspeciais). */
  _ehCategoriaTransferencia(categoriaId){
    if(!categoriaId) return false;
    const cat = this._state.categorias.find(c=>c.id===categoriaId);
    return !!(cat && cat.transferencia);
  },
  /**
   * Marca (campo em memória, nunca persistido — é sempre recalculado a
   * partir de categoriaId + categorias) cada entrada/saída cuja categoria
   * é de transferência. Calc.somaLancamentos usa esse sinal para excluir
   * esses lançamentos de QUALQUER total financeiro do sistema (Dashboard,
   * Análise FLYNOW, Planejado x Realizado, relatório em PDF, e as
   * próprias telas de Entradas/Saídas) — confirmado com a usuária que a
   * exclusão vale "em todo lugar", não só nessas duas telas.
   */
  _marcarTransferencias(estado){
    const categorias = estado.categorias || [];
    (estado.entradas||[]).forEach(e=>{ e.ehTransferencia = categorias.some(c=>c.id===e.categoriaId && c.transferencia); });
    (estado.saidas||[]).forEach(s=>{ s.ehTransferencia = categorias.some(c=>c.id===s.categoriaId && c.transferencia); });
  },

  /**
   * Ajuste pós-7.3 — "preciso que você puxe a categoria de entrada de
   * acordo com o cadastro": quando um produto é escolhido em "Nova
   * entrada", a categoria financeira do lançamento passa a seguir
   * automaticamente a categoria já cadastrada NO PRODUTO (ficha.categoria)
   * — em vez de depender de uma lista de categorias financeiras mantida
   * à parte, sem relação com o que a usuária já organiza em Produtos.
   * Procura uma categoria de entrada com o mesmo nome (sem diferenciar
   * maiúsculas/acentos de caixa) e, se não existir ainda, cria na hora —
   * assim a lista de Categorias vai crescendo sozinha, espelhando as
   * categorias de produto que a usuária já cadastra.
   */
  obterOuCriarCategoriaEntradaPorNome(nome){
    const alvo = (nome||'').trim();
    if(!alvo) return null;
    const existente = this._state.categorias.find(c=>c.tipo==='entrada' && c.nome.trim().toLowerCase()===alvo.toLowerCase());
    if(existente) return existente;
    return this.addCategoria({ nome: alvo, tipo:'entrada' });
  },

  /**
   * Fase 4/parte 42 — mesmo espírito de obterOuCriarCategoriaEntradaPorNome
   * acima, só que pra categoria de SAÍDA: usado pela tela de Custos Fixos,
   * pra ligar cada custo fixo a uma categoria de saída de verdade (a mesma
   * lista usada em Planejado x Realizado) em vez de um texto solto sem
   * nenhuma relação com o resto do sistema.
   */
  obterOuCriarCategoriaSaidaPorNome(nome){
    const alvo = (nome||'').trim();
    if(!alvo) return null;
    const existente = this._state.categorias.find(c=>c.tipo==='saida' && !c.transferencia && c.nome.trim().toLowerCase()===alvo.toLowerCase());
    if(existente) return existente;
    return this.addCategoria({ nome: alvo, tipo:'saida' });
  },

  /* ---------------- AJUSTE PÓS-7.3 — CATEGORIAS DE PRODUTO ---------------- */
  /**
   * Cadastro próprio de categorias de PRODUTO (ex: "Espetinhos", "Bebidas"),
   * separado das categorias financeiras acima — pedido: "a categoria do
   * produto na hora do cadastro seja uma lista suspensa de acordo com os
   * cadastros (que precisa adicionar também)". Usado como lista suspensa
   * em Fichas Técnicas (js/render-fichas.js) e gerenciado na tela de
   * Categorias (js/render-categorias.js).
   */
  addCategoriaProduto(nome){
    const alvo = (nome||'').trim();
    if(!alvo) return null;
    const id = uuidv4();
    const item = { id, nome: alvo, criadoEm: new Date().toISOString() };
    this._state.categoriasProduto.push(item);
    _persistir(_sb().from('categorias_produto').insert({
      id, company_id: this._companyId, nome: item.nome
    }), `categoria de produto "${item.nome}"`);
    return item;
  },
  /** Encontra por nome (sem diferenciar caixa) ou cria na hora — usado quando o nome vem digitado livremente. */
  obterOuCriarCategoriaProdutoPorNome(nome){
    const alvo = (nome||'').trim();
    if(!alvo) return null;
    const existente = this._state.categoriasProduto.find(c=>c.nome.trim().toLowerCase()===alvo.toLowerCase());
    if(existente) return existente;
    return this.addCategoriaProduto(alvo);
  },
  removeCategoriaProduto(id){
    const emUso = this._state.fichas.some(f=>{
      const cat = this._state.categoriasProduto.find(c=>c.id===id);
      return cat && f.categoria === cat.nome;
    });
    if(emUso) return {erro:'Esta categoria está sendo usada em um ou mais produtos e não pode ser removida. Troque a categoria desses produtos primeiro.'};
    const item = this._state.categoriasProduto.find(c=>c.id===id);
    this._state.categoriasProduto = this._state.categoriasProduto.filter(c=>c.id!==id);
    _persistir(_sb().from('categorias_produto').delete().eq('id', id), `remoção da categoria de produto "${item ? item.nome : ''}"`);
    return {ok:true};
  },

  /* ---------------- ETAPA 2: ENTRADAS ---------------- */
  /**
   * `opts.aguardar` (opcional): uma Promise que resolve com `{ok, error}"
   * (o mesmo formato que _persistir devolve) — quando informada, a
   * GRAVAÇÃO NO BANCO desta entrada só é disparada depois que essa Promise
   * terminar, e só de fato acontece se ela tiver terminado com sucesso.
   *
   * Existe por causa de um bug real encontrado (não é só sobre a aba ser
   * trocada): Store.addVenda cria a Venda e a Entrada vinculada (com
   * `venda_id` apontando pra ela) e, sem isto, as DUAS gravações disparavam
   * pro banco ao mesmo tempo, como duas requisições de rede concorrentes,
   * SEM NENHUMA garantia de qual chega primeiro no Supabase. Como
   * `entradas.venda_id` tem uma restrição de chave estrangeira pra
   * `vendas.id` (sql/003), se a gravação da Entrada chegasse no banco antes
   * da Venda terminar de ser gravada, o banco rejeitava a Entrada (violação
   * de chave estrangeira — venda_id apontando pra uma venda que "ainda não
   * existe" do ponto de vista do banco naquele instante) — só a Venda ficava
   * salva, sobrando exatamente o padrão relatado pela usuária ("registro uma
   * entrada e depois... some das entradas"), de forma consistente, não só
   * quando a aba é trocada. `aguardar` faz a Entrada esperar a Venda
   * REALMENTE terminar de gravar (não só o clique) antes de tentar gravar,
   * eliminando essa corrida.
   *
   * O item ainda é criado e aparece no estado local IMEDIATAMENTE, como
   * sempre (a tela não fica travada esperando) — só a gravação de verdade
   * no banco é adiada.
   */
  addEntrada(dados, opts){
    const id = uuidv4();
    // Mesma correção aplicada em Store.addVenda: se veio clienteId sem
    // clienteNome resolvido, busca o nome na hora em vez de gravar vazio.
    const clienteNomeResolvidoEntrada = (dados.clienteNome && String(dados.clienteNome).trim()!=='')
      ? dados.clienteNome
      : (dados.clienteId ? (this.getCliente(dados.clienteId)?.nome || '') : '');
    const item = {
      id, data: dados.data, valor: dados.valor, categoriaId: dados.categoriaId || null,
      descricao: dados.descricao || '', formaPagamento: dados.formaPagamento || '',
      // Ajuste "Cliente na Entrada" — clienteId (opcional) vincula a entrada a
      // um cliente já cadastrado (aba Clientes), pra contabilizar o "Valor
      // faturado" dele e aparecer no Top Clientes do Dashboard (ver
      // Calc.faturamentoPorCliente/topClientesPeriodo). clienteNome continua
      // existindo à parte (texto livre) para entradas antigas/importadas que
      // nunca tiveram um cliente formalmente vinculado.
      clienteNome: clienteNomeResolvidoEntrada, clienteId: dados.clienteId || null, vendaId: dados.vendaId || null,
      contratoId: dados.contratoId || null,
      // Pedido da Mayara: "as vezes o cliente paga em duas ou mais formas de
      // pagamento" — array opcional [{forma,valor}] (ver sql/053). Quando
      // presente, formaPagamento acima já chega como o texto-resumo
      // ("Dinheiro + PIX"), montado por _pagDividido_lerEValidar (js/utils.js).
      formasPagamento: Array.isArray(dados.formasPagamento) && dados.formasPagamento.length>0 ? dados.formasPagamento : null,
      // Pedido da usuária — vínculo com a parcela específica que gerou esta
      // entrada (preenchido só por Store.marcarParcelaRecebida), pra
      // Store.updateParcelaContrato conseguir corrigir esta entrada quando a
      // parcela já recebida for editada, em vez de deixar os dois
      // desalinhados (ver sql/024).
      parcelaContratoId: dados.parcelaContratoId || null,
      // Ajuste pós-7.2 — campos informativos opcionais do form único de "Nova entrada".
      taxas: dados.taxas!=null && dados.taxas!=='' ? Number(dados.taxas) : null,
      desconto: dados.desconto!=null && dados.desconto!=='' ? Number(dados.desconto) : null,
      // Importação de relatório de fluxo de caixa — guarda o ID/código da linha no
      // sistema de origem, pra nunca importar a mesma linha duas vezes (ver
      // js/import-fluxocaixa.js e Store.importarLancamentosFluxoCaixa). NULL para
      // entradas digitadas manualmente.
      referenciaExterna: dados.referenciaExterna || null,
      criadoEm: new Date().toISOString()
    };
    // Ajuste 19, ponto 2 — sinal em memória (nunca persistido, sempre
    // recalculado a partir da categoria) usado por Calc.somaLancamentos
    // para excluir transferências entre contas de todo total financeiro.
    item.ehTransferencia = this._ehCategoriaTransferencia(item.categoriaId);
    this._state.entradas.unshift(item);
    const gate = (opts && opts.aguardar) ? Promise.resolve(opts.aguardar) : Promise.resolve({ ok:true, error:null });
    const escritaEntrada = gate.then(resultadoAnterior => {
      if(resultadoAnterior && resultadoAnterior.ok===false){
        // A gravação da qual esta entrada dependia (a Venda) falhou — não
        // adianta tentar gravar a Entrada (o venda_id não existe no banco,
        // ia só falhar de novo por chave estrangeira). O erro já foi
        // avisado pra usuária quando a Venda falhou; não repete o toast.
        return { ok:false, error: resultadoAnterior.error };
      }
      return _persistir(_sb().from('entradas').insert({
        id, company_id: this._companyId, data: item.data, valor: item.valor, categoria_id: item.categoriaId,
        descricao: item.descricao, forma_pagamento: item.formaPagamento, cliente_nome: item.clienteNome,
        cliente_id: item.clienteId,
        venda_id: item.vendaId, contrato_id: item.contratoId, parcela_contrato_id: item.parcelaContratoId,
        taxas: item.taxas, desconto: item.desconto, referencia_externa: item.referenciaExterna,
        formas_pagamento: item.formasPagamento
      }), 'entrada');
    });
    // Promise "quando terminar de gravar de verdade no banco" — de propósito
    // NÃO-enumerável (não aparece em {...item}, Object.keys, JSON.stringify
    // nem é persistida em lugar nenhum): existe só pra quem chamou addEntrada
    // poder, opcionalmente, "esperar terminar de salvar" antes de confirmar
    // sucesso pro usuário (ver salvarLancamento em render-vendas.js). Nunca
    // rejeita — resolve sempre com {ok, error}.
    Object.defineProperty(item, '_prontoEscrita', { value: escritaEntrada, enumerable:false, configurable:true });
    return item;
  },
  getEntrada(id){
    return this._state.entradas.find(e=>e.id===id) || null;
  },
  updateEntrada(id, dados){
    const item = this.getEntrada(id);
    if(!item) return null;
    Object.assign(item, dados);
    item.ehTransferencia = this._ehCategoriaTransferencia(item.categoriaId);
    _persistir(_sb().from('entradas').update({
      data: item.data, valor: item.valor, categoria_id: item.categoriaId,
      descricao: item.descricao, forma_pagamento: item.formaPagamento, cliente_nome: item.clienteNome,
      cliente_id: item.clienteId ?? null,
      taxas: item.taxas ?? null, desconto: item.desconto ?? null,
      formas_pagamento: item.formasPagamento ?? null
    }).eq('id', id), 'entrada');
    return item;
  },
  /**
   * Pedido da usuária: "eu preciso que o sistema entenda se eu apago uma
   * entrada ou um saida ele suma de todos os historico, vendas, estoque,
   * produto, ele não contabilize mais em nada." Até aqui, excluir uma
   * Entrada gerada por uma Venda (e.vendaId) só apagava a LINHA
   * FINANCEIRA — a Venda em si (com seus itens, ligados ao produto) e a
   * baixa de estoque que ela causou continuavam existindo pra sempre,
   * órfãs. Consequências reais que a usuária bateu: (1) o produto
   * continuava bloqueado em "já foi vendido" mesmo sem nenhuma entrada
   * visível dele; (2) o estoque descontado pela venda nunca era
   * devolvido. Agora, excluir a Entrada de uma venda exclui a Venda
   * inteira junto — Store.removeVenda já devolve o estoque (soma por
   * ficha+tamanho) e apaga a Venda/itens do banco — simétrico ao que
   * excluirVenda (js/render-vendas.js) já fazia no sentido contrário.
   * Uma Entrada sem venda vinculada (lançamento manual) continua
   * excluída normalmente, sem nenhuma mudança de comportamento.
   */
  removeEntrada(id){
    const entrada = this.getEntrada(id);
    if(entrada && entrada.vendaId){
      this.removeVenda(entrada.vendaId);
    }
    this._state.entradas = this._state.entradas.filter(e=>e.id!==id);
    _persistir(_sb().from('entradas').delete().eq('id', id), 'remoção de entrada');
  },

  /* ---------------- ETAPA 2: SAÍDAS ---------------- */
  addSaida(dados){
    const id = uuidv4();
    const item = {
      id, data: dados.data, valor: dados.valor, categoriaId: dados.categoriaId || null,
      descricao: dados.descricao || '', formaPagamento: dados.formaPagamento || '',
      fornecedor: dados.fornecedor || '', criadoEm: new Date().toISOString(),
      // Ajuste pós-7.3, ponto 6 — preenchido só quando esta saída é gerada
      // automaticamente por uma retirada de caixinha (ver addLancamentoCaixinha).
      caixinhaLancamentoId: dados.caixinhaLancamentoId || null,
      // Importação de relatório de fluxo de caixa — guarda o ID/código da linha no
      // sistema de origem, pra nunca importar a mesma linha duas vezes (ver
      // js/import-fluxocaixa.js e Store.importarLancamentosFluxoCaixa). NULL para
      // saídas digitadas manualmente.
      referenciaExterna: dados.referenciaExterna || null
    };
    // Ajuste 19, ponto 2 — mesmo sinal em memória usado em addEntrada.
    item.ehTransferencia = this._ehCategoriaTransferencia(item.categoriaId);
    this._state.saidas.unshift(item);
    _persistir(_sb().from('saidas').insert({
      id, company_id: this._companyId, data: item.data, valor: item.valor, categoria_id: item.categoriaId,
      descricao: item.descricao, forma_pagamento: item.formaPagamento, fornecedor: item.fornecedor,
      caixinha_lancamento_id: item.caixinhaLancamentoId, referencia_externa: item.referenciaExterna
    }), 'saída');
    return item;
  },
  getSaida(id){
    return this._state.saidas.find(s=>s.id===id) || null;
  },
  updateSaida(id, dados){
    const item = this.getSaida(id);
    if(!item) return null;
    Object.assign(item, dados);
    item.ehTransferencia = this._ehCategoriaTransferencia(item.categoriaId);
    _persistir(_sb().from('saidas').update({
      data: item.data, valor: item.valor, categoria_id: item.categoriaId,
      descricao: item.descricao, forma_pagamento: item.formaPagamento, fornecedor: item.fornecedor
    }).eq('id', id), 'saída');
    return item;
  },
  removeSaida(id){
    this._state.saidas = this._state.saidas.filter(s=>s.id!==id);
    _persistir(_sb().from('saidas').delete().eq('id', id), 'remoção de saída');
  },

  /**
   * Importação de relatório de fluxo de caixa (ver js/import-fluxocaixa.js).
   * Pedido da usuária: "um botão no fluxo de caixa onde eu posso colocar o
   * relatório de entradas e saídas (que pode ser de outro sistema) e
   * cadastrar automaticamente no nosso sistema, com todos os dados".
   *
   * Recebe uma lista já conferida pela usuária na tela (uma linha por
   * lançamento, com `tipo` 'entrada' ou 'saida' já definido linha a linha —
   * ela pediu para o sistema "analisar se é entrada ou saída" em vez de
   * assumir um tipo fixo pro arquivo inteiro) e usa exatamente as mesmas
   * funções do cadastro manual (addEntrada/addSaida/updateEntrada/
   * updateSaida), pra nenhuma regra de negócio (persistência, RLS, formato
   * dos campos) ser duplicada aqui.
   *
   * Ajuste — "quando eu colocar relatorios ele não duplique, substitua":
   * até esta entrega, uma linha cuja `referenciaExterna` já existia era
   * simplesmente PULADA — o que impedia, por exemplo, corrigir um
   * lançamento reimportando uma versão corrigida do mesmo relatório do dia.
   * Agora, se a referência já existe (entre entradas ou saídas, conforme o
   * tipo da linha), o lançamento existente é ATUALIZADO com os dados da
   * nova linha — nunca cria um segundo lançamento pra mesma referência.
   * Este é o mesmo princípio de "sobrepor" já usado nas importações de
   * Produtos e Insumos (lá por nome; aqui pela referência externa, que é a
   * identidade mais confiável quando ela existe). Duas linhas com a mesma
   * referência dentro do MESMO arquivo também se sobrepõem entre si — a
   * última linha lida vence, mesma regra de sempre. O índice único parcial
   * (company_id, referencia_externa) do sql/018_importacao_fluxo_caixa.sql
   * continua garantindo, no banco, que nunca existam dois lançamentos com a
   * mesma referência.
   */
  importarLancamentosFluxoCaixa(itens){
    const mapaEntradaPorRef = new Map(this._state.entradas.filter(e=>e.referenciaExterna).map(e=>[e.referenciaExterna, e]));
    const mapaSaidaPorRef = new Map(this._state.saidas.filter(s=>s.referenciaExterna).map(s=>[s.referenciaExterna, s]));
    let importadosEntrada = 0, importadosSaida = 0, atualizadosEntrada = 0, atualizadosSaida = 0;
    const erros = [];
    (itens||[]).forEach((it, i)=>{
      if(!it || !it.data || !(Number(it.valor)>0)){
        erros.push({ linha: i+1, motivo: 'Data ou valor inválido.' });
        return;
      }
      const ehSaida = it.tipo === 'saida';
      const mapa = ehSaida ? mapaSaidaPorRef : mapaEntradaPorRef;
      const existente = it.referenciaExterna ? mapa.get(it.referenciaExterna) : null;
      if(existente){
        if(ehSaida){
          this.updateSaida(existente.id, {
            data: it.data, valor: Number(it.valor), formaPagamento: it.formaPagamento || '',
            fornecedor: it.clienteNome || '(não informado)', descricao: it.descricao || ''
          });
          atualizadosSaida++;
        }else{
          this.updateEntrada(existente.id, {
            data: it.data, valor: Number(it.valor), formaPagamento: it.formaPagamento || '',
            clienteNome: it.clienteNome || '(não informado)', descricao: it.descricao || ''
          });
          atualizadosEntrada++;
        }
        return;
      }
      let novo;
      if(ehSaida){
        novo = this.addSaida({
          data: it.data, valor: Number(it.valor), formaPagamento: it.formaPagamento || '',
          fornecedor: it.clienteNome || '(não informado)', descricao: it.descricao || '',
          referenciaExterna: it.referenciaExterna || null
        });
        importadosSaida++;
      }else{
        novo = this.addEntrada({
          data: it.data, valor: Number(it.valor), formaPagamento: it.formaPagamento || '',
          clienteNome: it.clienteNome || '(não informado)', descricao: it.descricao || '',
          referenciaExterna: it.referenciaExterna || null
        });
        importadosEntrada++;
      }
      if(it.referenciaExterna) mapa.set(it.referenciaExterna, novo);
    });
    return { importadosEntrada, importadosSaida, atualizadosEntrada, atualizadosSaida, erros };
  },

  /**
   * Fase 4, parte 54 — Importar planilha modelo FLYNOW (js/import-planilha-flynow.js).
   * Pedido da usuária: "quero uma forma de imputar essa planilha no
   * sistema e puxar todos os dados de uma vez só" — ela usava a planilha
   * padrão da FLYNOW com um cliente real (SANTOS CORREIA ARQ. E ENG.)
   * antes de vir pro sistema.
   *
   * Recebe as seções já revisadas na tela de conferência (nada é
   * inventado aqui — cada linha já passou pela conferência da usuária,
   * com a caixinha "Importar" marcada ou não) e aplica cada uma na ORDEM
   * que faz sentido: Serviços e Clientes primeiro (porque Entradas
   * tentam linkar o Cliente pelo nome), Caixinhas (independente),
   * Entradas e Saídas por último.
   *
   * Regra de duplicidade — igual ao resto do sistema, cada tipo de dado
   * com sua própria regra:
   *   - Serviços/Clientes: se já existe um com o MESMO NOME (sem
   *     diferenciar maiúsculas/acentos), a linha da planilha é IGNORADA
   *     (nunca sobrescreve um cadastro que a usuária pode já ter ajustado
   *     manualmente) — diferente da regra de "sobrepõe por nome" usada em
   *     Produtos (js/import-produtos.js), escolhida ali porque lá é o
   *     único jeito de reimportar uma planilha corrigida; aqui, como cada
   *     empresa passa por isto uma vez só (migração inicial), a opção mais
   *     segura é nunca mexer no que já existe.
   *   - Caixinhas: só salva se os 4 percentuais vieram da planilha E somam
   *     exatamente 100% — mesma validação que a tela de Caixinhas já exige
   *     manualmente (ver js/render-caixinhas.js). Não tenta "consertar"
   *     percentuais que não somam 100%, nem inventa o que falta.
   *   - Entradas/Saídas: mesmo padrão de referenciaExterna + upsert já
   *     usado em importarLancamentosFluxoCaixa acima — reimportar a mesma
   *     planilha (ou a mesma aba corrigida) atualiza em vez de duplicar.
   *
   * @param {object} dados
   * @param {Array}  [dados.servicos]  [{nome, valor}]
   * @param {Array}  [dados.clientes]  [{nome, telefone, observacoes}]
   * @param {object|null} [dados.caixinhas] {operacional, investimento, pro_labore, reserva_emergencia} (0-100)
   * @param {Array}  [dados.entradas]  [{referenciaExterna, data, valor, categoriaNome, clienteNome, descricao, formaPagamento, taxas}]
   * @param {Array}  [dados.saidas]    [{referenciaExterna, data, valor, categoriaNome, descricao, formaPagamento}]
   */
  importarPlanilhaFlynow(dados){
    const resultado = {
      servicos: { criados: 0, existentes: 0 },
      clientes: { criados: 0, existentes: 0 },
      categoriasSaida: { criadas: 0, classificadas: 0, existentes: 0 },
      caixinhas: { salvo: false, motivoNaoSalvo: null },
      entradas: { importados: 0, atualizados: 0, erros: [] },
      saidas: { importados: 0, atualizados: 0, erros: [] },
      contratos: { criados: 0, jaExistiam: 0 }
    };

    /* ---------- Serviços ---------- */
    (dados.servicos || []).forEach(s=>{
      const nome = (s.nome || '').trim();
      if(!nome) return;
      const existente = this._state.servicos.find(sv => sv.nome.trim().toLowerCase() === nome.toLowerCase());
      if(existente){ resultado.servicos.existentes++; return; }
      this.addServico({ nome, valor: Number(s.valor) || 0 });
      resultado.servicos.criados++;
    });

    /* ---------- Clientes ---------- */
    (dados.clientes || []).forEach(c=>{
      const nome = (c.nome || '').trim();
      if(!nome) return;
      const existente = this._state.clientes.find(cl => cl.nome.trim().toLowerCase() === nome.toLowerCase());
      if(existente){ resultado.clientes.existentes++; return; }
      this.addCliente({ nome, telefone: c.telefone || '', observacoes: c.observacoes || '' });
      resultado.clientes.criados++;
    });

    /* ---------- Categorias de saída (lista oficial "Gastos Fixos"/"Gastos Variáveis") ----------
       Processado ANTES de Saídas de propósito — assim, quando uma linha de
       Saída importada logo abaixo precisar de uma categoria, ela já encontra
       a categoria certa (com o grupo fixo/variável certo) em vez de criar
       uma nova categoria "sem grupo" na hora. */
    (dados.categoriasSaida || []).forEach(c=>{
      const nome = (c.nome || '').trim();
      if(!nome) return;
      const grupo = (c.grupo === 'fixo' || c.grupo === 'variavel') ? c.grupo : null;
      const existente = this._state.categorias.find(cat => cat.tipo === 'saida' && !cat.transferencia && cat.nome.trim().toLowerCase() === nome.toLowerCase());
      if(existente){
        resultado.categoriasSaida.existentes++;
        // Só completa o grupo se ainda estiver em branco — nunca sobrepõe uma
        // classificação que a usuária já tenha escolhido manualmente.
        if(!existente.grupo && grupo){
          this.updateCategoria(existente.id, { grupo });
          resultado.categoriasSaida.classificadas++;
          resultado.categoriasSaida.existentes--;
        }
        return;
      }
      this.addCategoria({ nome, tipo: 'saida', grupo });
      resultado.categoriasSaida.criadas++;
    });

    /* ---------- Caixinhas (percentuais) ---------- */
    if(dados.caixinhas){
      const tipos = ['operacional', 'investimento', 'pro_labore', 'reserva_emergencia'];
      const completos = tipos.every(t => dados.caixinhas[t] != null && !isNaN(Number(dados.caixinhas[t])));
      const soma = tipos.reduce((s,t)=> s + (Number(dados.caixinhas[t]) || 0), 0);
      if(!completos){
        resultado.caixinhas.motivoNaoSalvo = 'A planilha não trouxe os 4 percentuais das caixinhas.';
      }else if(Math.abs(soma - 100) >= 0.01){
        resultado.caixinhas.motivoNaoSalvo = `Os percentuais encontrados somam ${soma.toFixed(2)}%, não 100% — não foram salvos (confira a aba CAIXINHAS da planilha).`;
      }else{
        const percentuais = {};
        tipos.forEach(t => { percentuais[t] = Number(dados.caixinhas[t]); });
        this.salvarPercentuaisCaixinhas(percentuais);
        resultado.caixinhas.salvo = true;
      }
    }

    /* ---------- Entradas ---------- */
    const mapaEntradaPorRef = new Map(this._state.entradas.filter(e=>e.referenciaExterna).map(e=>[e.referenciaExterna, e]));
    (dados.entradas || []).forEach((it, i)=>{
      if(!it || !it.data || !(Number(it.valor) > 0)){
        resultado.entradas.erros.push({ linha: i+1, motivo: 'Data ou valor inválido.' });
        return;
      }
      const categoria = it.categoriaNome ? this.obterOuCriarCategoriaEntradaPorNome(it.categoriaNome) : null;
      const nomeCliente = (it.clienteNome || '').trim();
      const clienteExistente = nomeCliente ? this._state.clientes.find(c => c.nome.trim().toLowerCase() === nomeCliente.toLowerCase()) : null;
      const existente = it.referenciaExterna ? mapaEntradaPorRef.get(it.referenciaExterna) : null;
      const camposComuns = {
        data: it.data, valor: Number(it.valor), categoriaId: categoria ? categoria.id : null,
        formaPagamento: it.formaPagamento || '', clienteNome: nomeCliente || '(não informado)',
        clienteId: clienteExistente ? clienteExistente.id : null,
        descricao: it.descricao || '', taxas: it.taxas != null && it.taxas !== '' ? Number(it.taxas) : null
      };
      if(existente){
        this.updateEntrada(existente.id, camposComuns);
        resultado.entradas.atualizados++;
      }else{
        const novo = this.addEntrada({ ...camposComuns, referenciaExterna: it.referenciaExterna || null });
        resultado.entradas.importados++;
        if(it.referenciaExterna) mapaEntradaPorRef.set(it.referenciaExterna, novo);
      }
    });

    /* ---------- Saídas ---------- */
    const mapaSaidaPorRef = new Map(this._state.saidas.filter(s=>s.referenciaExterna).map(s=>[s.referenciaExterna, s]));
    (dados.saidas || []).forEach((it, i)=>{
      if(!it || !it.data || !(Number(it.valor) > 0)){
        resultado.saidas.erros.push({ linha: i+1, motivo: 'Data ou valor inválido.' });
        return;
      }
      const categoria = it.categoriaNome ? this.obterOuCriarCategoriaSaidaPorNome(it.categoriaNome) : null;
      const existente = it.referenciaExterna ? mapaSaidaPorRef.get(it.referenciaExterna) : null;
      const camposComuns = {
        data: it.data, valor: Number(it.valor), categoriaId: categoria ? categoria.id : null,
        formaPagamento: it.formaPagamento || '', descricao: it.descricao || ''
      };
      if(existente){
        this.updateSaida(existente.id, camposComuns);
        resultado.saidas.atualizados++;
      }else{
        const novo = this.addSaida({ ...camposComuns, referenciaExterna: it.referenciaExterna || null });
        resultado.saidas.importados++;
        if(it.referenciaExterna) mapaSaidaPorRef.set(it.referenciaExterna, novo);
      }
    });

    /* ---------- Contratos ----------
       Duas linhas da planilha ("PLANEJADO"/"REAL") já foram resumidas em UM
       contrato antes de chegar aqui (ver js/import-planilha-flynow.js) — só
       as parcelas PREVISTAS entram (addContrato sempre cria parcela como
       'pendente'; o dinheiro que já foi recebido segundo a planilha já
       chegou pelas Entradas importadas acima, então NUNCA duplicamos aqui
       chamando marcarParcelaRecebida). Dedup por cliente+data de início — a
       tabela `contratos` não tem uma coluna de referência externa própria
       (evita uma migração de banco só pra isto), então reimportar o mesmo
       contrato (mesmo cliente, mesma data de assinatura) é reconhecido e
       pulado, em vez de duplicado. */
    (dados.contratos || []).forEach(c=>{
      if(!c || !c.parcelas || c.parcelas.length===0) return;
      const nomeCliente = (c.clienteNome || '').trim();
      const cliente = nomeCliente ? this._state.clientes.find(cl => cl.nome.trim().toLowerCase() === nomeCliente.toLowerCase()) : null;
      const clienteId = cliente ? cliente.id : null;
      const jaExiste = this._state.contratos.some(ct => ct.clienteId === clienteId && ct.dataInicio === (c.dataInicio || null));
      if(jaExiste){ resultado.contratos.jaExistiam++; return; }
      this.addContrato({
        data: c.dataInicio || new Date().toISOString().substring(0,10),
        clienteId, dataInicio: c.dataInicio || null, dataFim: c.dataFim || null,
        observacoes: nomeCliente && !clienteId ? `Cliente "${nomeCliente}" (planilha) não encontrado no cadastro — contrato importado sem vínculo.` : '',
        parcelas: c.parcelas
      });
      resultado.contratos.criados++;
    });

    return resultado;
  },

  /* ---------------- ETAPA 2: PLANEJADO (estimado por categoria/mês) ---------------- */
  getPlanejado(categoriaId, mes, ano){
    return this._state.planejado.find(p=>p.categoriaId===categoriaId && p.mes===mes && p.ano===ano) || null;
  },
  /** Cria ou atualiza (upsert) o valor estimado de uma categoria num mês/ano. */
  definirPlanejado(categoriaId, mes, ano, valorEstimado){
    let item = this.getPlanejado(categoriaId, mes, ano);
    if(item){
      item.valorEstimado = valorEstimado;
    }else{
      item = { id: uuidv4(), categoriaId, mes, ano, valorEstimado };
      this._state.planejado.push(item);
    }
    _persistir(
      _sb().from('planejado').upsert({
        id: item.id, company_id: this._companyId, categoria_id: categoriaId,
        mes, ano, valor_estimado: valorEstimado
      }, { onConflict: 'company_id,categoria_id,mes,ano' }),
      'planejado'
    );
    return item;
  },
  /**
   * Remove o valor manual definido pra uma categoria num mês/ano (Fase 4,
   * parte 81) — pedido da Mayara, vendo o aviso "confira se não é
   * contagem em dobro" preso em categorias onde o valor manual era, na
   * verdade, o MESMO número já cadastrado em Custo Fixo (dobrando o
   * planejado à toa). Sem esta função, a única forma de "corrigir" pela
   * tela era editar o valor manual pra 0 — mas isso não bastava: um
   * registro com valorEstimado=0 continua sendo um valor DEFINIDO
   * (diferente de nenhum valor manual cadastrado), então o aviso nunca
   * sumia, mesmo corrigido. Removendo o registro inteiro (em vez de só
   * zerar), a categoria volta a usar só o que já vem automático de Custo
   * Fixo/compras no cartão — e o aviso, que só aparece quando HÁ valor
   * manual, some de verdade.
   */
  removerPlanejado(categoriaId, mes, ano){
    const item = this.getPlanejado(categoriaId, mes, ano);
    if(!item) return {ok:true};
    this._state.planejado = this._state.planejado.filter(p=>p.id!==item.id);
    _persistir(_sb().from('planejado').delete().eq('id', item.id), 'remoção de valor planejado manual');
    return {ok:true};
  },

  /* ---------------------------------------------------------------
     CARTÕES DE CRÉDITO + COMPRAS NO CARTÃO (pedido da usuária, ver sql/023)
     ---------------------------------------------------------------
     "Cartões" é um cadastro simples (só nome), igual Clientes. "Compras
     no cartão" guarda a compra inteira (item, fornecedor, valor total,
     nº de parcelas, dia de pagamento, data da compra) — NUNCA uma lista
     de parcelas: o calendário de parcelas é sempre recalculado a partir
     desses 4 campos na hora de exibir (Calc.parcelasCompraCartao), então
     editar valorTotal/parcelas/diaPagamento/dataCompra já reorganiza tudo
     sozinho. As parcelas só entram como PREVISÃO em Planejado x
     Realizado — nunca geram uma Saída sozinhas.
  --------------------------------------------------------------- */
  addCartao(dados){
    const id = uuidv4();
    const item = { id, nome: dados.nome, criadoEm: new Date().toISOString() };
    this._state.cartoes.push(item);
    _persistir(_sb().from('cartoes').insert({
      id, company_id: this._companyId, nome: item.nome
    }), `cartão "${item.nome}"`);
    return item;
  },
  getCartao(id){
    return this._state.cartoes.find(c=>c.id===id) || null;
  },
  updateCartao(id, dados){
    const item = this.getCartao(id);
    if(!item) return null;
    Object.assign(item, dados);
    _persistir(_sb().from('cartoes').update({ nome: item.nome }).eq('id', id), `cartão "${item.nome}"`);
    return item;
  },
  removeCartao(id){
    const item = this.getCartao(id);
    this._state.cartoes = this._state.cartoes.filter(c=>c.id!==id);
    _persistir(_sb().from('cartoes').delete().eq('id', id), `remoção do cartão "${item ? item.nome : ''}"`);
    // Compras já lançadas nesse cartão continuam existindo — só perdem a
    // referência (o banco marca cartao_id como nulo automaticamente, "on
    // delete set null"), mesmo padrão de removeCliente.
    this._state.comprasCartao.forEach(c=>{ if(c.cartaoId===id) c.cartaoId = null; });
  },

  addCompraCartao(dados){
    const id = uuidv4();
    const item = {
      id, cartaoId: dados.cartaoId || null, categoriaId: dados.categoriaId || null,
      item: dados.item, fornecedor: dados.fornecedor || '', valorTotal: Number(dados.valorTotal) || 0,
      parcelas: Math.max(1, Math.round(Number(dados.parcelas) || 1)),
      diaPagamento: Math.min(31, Math.max(1, Math.round(Number(dados.diaPagamento) || 1))),
      dataCompra: dados.dataCompra, criadoEm: new Date().toISOString(),
      arquivado: false
    };
    this._state.comprasCartao.unshift(item);
    _persistir(_sb().from('compras_cartao').insert({
      id, company_id: this._companyId, cartao_id: item.cartaoId, categoria_id: item.categoriaId,
      item: item.item, fornecedor: item.fornecedor, valor_total: item.valorTotal,
      parcelas: item.parcelas, dia_pagamento: item.diaPagamento, data_compra: item.dataCompra
    }), 'compra no cartão');
    return item;
  },
  getCompraCartao(id){
    return this._state.comprasCartao.find(c=>c.id===id) || null;
  },
  updateCompraCartao(id, dados){
    const item = this.getCompraCartao(id);
    if(!item) return null;
    Object.assign(item, dados);
    item.valorTotal = Number(item.valorTotal) || 0;
    item.parcelas = Math.max(1, Math.round(Number(item.parcelas) || 1));
    item.diaPagamento = Math.min(31, Math.max(1, Math.round(Number(item.diaPagamento) || 1)));
    _persistir(_sb().from('compras_cartao').update({
      cartao_id: item.cartaoId, categoria_id: item.categoriaId, item: item.item,
      fornecedor: item.fornecedor, valor_total: item.valorTotal, parcelas: item.parcelas,
      dia_pagamento: item.diaPagamento, data_compra: item.dataCompra
    }).eq('id', id), 'compra no cartão');
    return item;
  },
  removeCompraCartao(id){
    this._state.comprasCartao = this._state.comprasCartao.filter(c=>c.id!==id);
    _persistir(_sb().from('compras_cartao').delete().eq('id', id), 'remoção de compra no cartão');
  },
  /**
   * "Arquivar" uma compra no cartão (Fase 4, parte 90) — pedido da usuária:
   * "colocar um sinal de finalizado e a opção de arquivar depois de
   * finalizado". Só libera arquivar quando TODAS as parcelas já venceram
   * (ver Calc.parcelasPagasCompraCartao, campo `finalizado`) — enquanto
   * ainda está parcelando, ela continua relevante pro Planejado x
   * Realizado dos próximos meses, e arquivar faria ela sumir da lista sem
   * motivo. Nunca apaga nada (mesmo princípio de arquivarFicha/
   * arquivarOrcamento) — só tira da lista ativa de "Compras no cartão".
   */
  arquivarCompraCartao(id){
    const item = this.getCompraCartao(id);
    if(!item) return {erro:'Compra no cartão não encontrada.'};
    if(!Calc.parcelasPagasCompraCartao(item).finalizado){
      return {erro:'Essa compra ainda não terminou de parcelar — só dá pra arquivar depois que a última parcela vencer.'};
    }
    item.arquivado = true;
    _persistir(_sb().from('compras_cartao').update({ arquivado:true }).eq('id', id), 'compra no cartão (arquivar)');
    return {ok:true, compra:item};
  },
  desarquivarCompraCartao(id){
    const item = this.getCompraCartao(id);
    if(!item) return {erro:'Compra no cartão não encontrada.'};
    item.arquivado = false;
    _persistir(_sb().from('compras_cartao').update({ arquivado:false }).eq('id', id), 'compra no cartão (desarquivar)');
    return {ok:true, compra:item};
  },

  /* ---------------- ETAPA 3: CLIENTES ---------------- */
  addCliente(dados){
    const id = uuidv4();
    const item = {
      id, nome: dados.nome, telefone: dados.telefone || '', observacoes: dados.observacoes || '', criadoEm: new Date().toISOString(),
      // Fase 4, parte 86 — endereço completo (todos os campos opcionais).
      enderecoCep: dados.enderecoCep || '', enderecoRua: dados.enderecoRua || '', enderecoNumero: dados.enderecoNumero || '',
      enderecoComplemento: dados.enderecoComplemento || '', enderecoBairro: dados.enderecoBairro || '',
      enderecoCidade: dados.enderecoCidade || '', enderecoEstado: dados.enderecoEstado || ''
    };
    this._state.clientes.push(item);
    _persistir(_sb().from('clientes').insert({
      id, company_id: this._companyId, nome: item.nome, telefone: item.telefone, observacoes: item.observacoes,
      endereco_cep: item.enderecoCep, endereco_rua: item.enderecoRua, endereco_numero: item.enderecoNumero,
      endereco_complemento: item.enderecoComplemento, endereco_bairro: item.enderecoBairro,
      endereco_cidade: item.enderecoCidade, endereco_estado: item.enderecoEstado
    }), `cliente "${item.nome}"`);
    return item;
  },
  getCliente(id){
    return this._state.clientes.find(c=>c.id===id) || null;
  },
  updateCliente(id, dados){
    const item = this.getCliente(id);
    if(!item) return null;
    Object.assign(item, dados);
    _persistir(_sb().from('clientes').update({
      nome: item.nome, telefone: item.telefone, observacoes: item.observacoes,
      endereco_cep: item.enderecoCep, endereco_rua: item.enderecoRua, endereco_numero: item.enderecoNumero,
      endereco_complemento: item.enderecoComplemento, endereco_bairro: item.enderecoBairro,
      endereco_cidade: item.enderecoCidade, endereco_estado: item.enderecoEstado
    }).eq('id', id), `cliente "${item.nome}"`);
    return item;
  },
  removeCliente(id){
    const item = this.getCliente(id);
    this._state.clientes = this._state.clientes.filter(c=>c.id!==id);
    _persistir(_sb().from('clientes').delete().eq('id', id), `remoção do cliente "${item ? item.nome : ''}"`);
    // Vendas e entradas antigas desse cliente continuam existindo — só perdem a
    // referência (o banco marca cliente_id como nulo automaticamente, "on
    // delete set null").
    this._state.vendas.forEach(v=>{ if(v.clienteId===id) v.clienteId = null; });
    this._state.entradas.forEach(e=>{ if(e.clienteId===id) e.clienteId = null; });
    // Fase 4, parte 85 — mesmo princípio acima: orcamentos.cliente_id
    // também é "on delete set null" no banco (ver sql/043). "||[]" de
    // propósito: testes/fixtures mais antigos que montam Store._state na
    // mão (sem passar por _carregarDoSupabase) podem não ter esta chave.
    (this._state.orcamentos||[]).forEach(o=>{ if(o.clienteId===id) o.clienteId = null; });
  },

  /* ---------------- ETAPA 3: VENDAS ---------------- */
  /**
   * Registra uma venda com um ou mais itens. Cada item é um PRODUTO
   * (ficha técnica) OU um SERVIÇO — nunca os dois ao mesmo tempo.
   * dados: { data, clienteId, formaPagamento, status:'pago'|'fiado',
   *          itens:[{tipo:'produto'|'servico', fichaId, servicoId, quantidade, precoUnitario}] }
   * Quando status==='pago', gera automaticamente uma Entrada correspondente
   * (vinculada à venda) — assim o usuário não precisa lançar duas vezes.
   * Quando status==='fiado', a entrada só é criada depois, em marcarVendaRecebida().
   * Itens de produto com estoque controlado (estoqueQtd preenchido) têm o
   * estoque descontado na hora — a mercadoria sai do estoque no momento da
   * venda, independente de já ter sido paga ou não.
   * dados.dataPrevistaPagamento (opcional): quando a venda é 'fiado', pedido
   * da Mayara pra saber quando espera receber — usado pela tela de Entradas
   * pra avisar quando uma venda fiado estiver perto do vencimento ou já
   * atrasada (ver _ent_badgeVencimentoFiado, js/render-entradas.js).
   * dados.statusEntrega ('programada'|'entregue'|'concluida', default
   * 'programada'): pedido da Mayara — status de ENTREGA da venda, separado
   * do status de PAGAMENTO (pago/fiado) acima. Escolhido uma única vez no
   * momento da criação da venda (decisão explícita da Mayara: não existe
   * tela/fluxo pra mudar depois).
   */
  addVenda(dados){
    const id = uuidv4();
    const itens = (dados.itens||[]).map(it=>({
      id: uuidv4(),
      tipo: it.tipo === 'servico' ? 'servico' : 'produto',
      fichaId: it.tipo === 'servico' ? null : (it.fichaId || null),
      servicoId: it.tipo === 'servico' ? (it.servicoId || null) : null,
      quantidade: it.quantidade, precoUnitario: it.precoUnitario,
      // Catálogo Online — Etapa B: tamanho vendido, só
      // relevante pra produtos com temVariacao — ver sql/027. Texto livre
      // desde a parte 39 (sql/031) — nunca mais Number().
      tamanho: it.tipo === 'servico' ? null : (it.tamanho!=null && it.tamanho!=='' ? String(it.tamanho) : null),
      // Catálogo Online — cores por produto (Fase 4, parte 76, ver
      // sql/039). corNome é uma fotografia do nome da cor NA VENDA — se a
      // cor for renomeada/removida depois, o histórico não muda (mesmo
      // princípio de precoUnitario).
      corId: it.tipo === 'servico' ? null : (it.corId || null),
      corNome: it.tipo === 'servico' ? null : (it.corNome || null),
      // Generalização do campo de Orçamentos (sql/052) pra qualquer venda
      // (ver sql/054) — pedido da Mayara: "as vezes precisa especifiicar
      // melhor o produto para o cliente enteder", agora também em "Nova
      // entrada"/"Nova venda", e levado de carona ao aprovar um orçamento
      // (ver Store.aprovarOrcamento), não só quando ainda era orçamento.
      descricao: it.descricao!=null && String(it.descricao).trim()!=='' ? String(it.descricao).trim() : null
    }));
    // Fase 4, parte 85 — "Vendas" (Orçamentos): frete é opcional e, quando
    // informado, entra na soma do valorTotal (é dinheiro que realmente
    // entra no caixa junto com os itens) — diferente de taxas/desconto,
    // abaixo, que são só informativos e nunca alteram o valor da venda/
    // Entrada gerada. Usado hoje só por Store.aprovarOrcamento, mas fica
    // disponível pra qualquer chamador de addVenda.
    const frete = dados.frete!=null && dados.frete!=='' ? Number(dados.frete) : 0;
    const valorTotal = itens.reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0) + frete;
    // Correção (relato da Mayara: "está cadastrada o cliente mas ao abrir e
    // ao gerar o PDF não sai o nome do cliente") — quando quem chamou
    // addVenda passou clienteId mas não resolveu/passou clienteNome (ex.:
    // o cliente não estava no array já carregado na tela no momento do
    // salvamento), busca o nome na hora por conta própria, ao invés de
    // deixar a venda gravada com clienteNome vazio pra sempre. Mesmo
    // princípio que já era usado só pra Entrada auto-gerada logo abaixo
    // (quando status='pago') — agora a própria Venda também se protege.
    const clienteNomeResolvido = (dados.clienteNome && String(dados.clienteNome).trim()!=='')
      ? dados.clienteNome
      : (dados.clienteId ? (this.getCliente(dados.clienteId)?.nome || '') : '');
    const statusInicialVenda = dados.status || 'pago';
    const venda = {
      id, data: dados.data, clienteId: dados.clienteId || null, formaPagamento: dados.formaPagamento || '',
      status: statusInicialVenda, valorTotal, itens, criadoEm: new Date().toISOString(),
      // Pedido da Mayara: "um local FIADOS, onde fica consolidado todos os
      // fiados cadastrados" — precisa reconhecer uma venda que FOI fiado
      // mesmo depois de já ter sido totalmente recebida (venda.status vira
      // 'pago' nesse momento, perdendo o rastro). Gravado uma única vez na
      // criação, nunca apagado depois (nem marcarVendaRecebida nem
      // registrarPagamentoParcialVenda mexem nisso) — ver sql/055.
      foiFiado: statusInicialVenda==='fiado',
      // Ajuste pós-7.2 — campos do form único de "Nova entrada" (todos opcionais).
      clienteNome: clienteNomeResolvido, categoriaId: dados.categoriaId || null,
      descricao: dados.descricao || '',
      taxas: dados.taxas!=null && dados.taxas!=='' ? Number(dados.taxas) : null,
      desconto: dados.desconto!=null && dados.desconto!=='' ? Number(dados.desconto) : null,
      frete,
      // Pedido da Mayara: "quando eu colocar fiado, tenha a opção de data
      // prevista de pagamento" — só faz sentido pra venda fiado, mas o campo
      // fica aceito independente do status (nunca usado quando 'pago'; se
      // vier preenchido mesmo assim, é só guardado, sem efeito em nada).
      dataPrevistaPagamento: dados.dataPrevistaPagamento || null,
      // Pedido da Mayara: "quero que os status adicione: venda programada,
      // venda entregue, venda concluída" — status de ENTREGA, independente
      // do status de pagamento (pago/fiado) acima. Default 'programada'.
      statusEntrega: dados.statusEntrega || 'programada',
      // Pedido da Mayara: "as vezes o cliente paga em duas ou mais formas de
      // pagamento" — mesmo campo de Store.addEntrada (ver sql/053), repassado
      // de carona pra Entrada gerada abaixo (quando status='pago') e por
      // marcarVendaRecebida (quando o fiado for recebido depois).
      formasPagamento: Array.isArray(dados.formasPagamento) && dados.formasPagamento.length>0 ? dados.formasPagamento : null
    };
    this._state.vendas.unshift(venda);

    const companyId = this._companyId;
    let escrita = _sb().from('vendas').insert({
      id, company_id: companyId, data: venda.data, cliente_id: venda.clienteId, cliente_nome: venda.clienteNome || null,
      categoria_id: venda.categoriaId, descricao: venda.descricao || null,
      taxas: venda.taxas, desconto: venda.desconto, frete: venda.frete,
      data_prevista_pagamento: venda.dataPrevistaPagamento,
      status_entrega: venda.statusEntrega,
      forma_pagamento: venda.formaPagamento, formas_pagamento: venda.formasPagamento,
      status: venda.status, valor_total: venda.valorTotal, foi_fiado: venda.foiFiado
    }).then(async r=>{
      if(r.error) return r;
      return _sb().from('vendas_itens').insert(itens.map(it=>({
        id: it.id, company_id: companyId, venda_id: id, ficha_id: it.fichaId, servico_id: it.servicoId,
        quantidade: it.quantidade, preco_unitario: it.precoUnitario, tamanho: it.tamanho,
        cor_id: it.corId, cor_nome: it.corNome, descricao: it.descricao
      })));
    });
    const escritaVenda = _persistir(escrita, 'venda');

    // Desconta estoque dos produtos vendidos (soma por ficha+tamanho, caso
    // o mesmo produto/tamanho apareça em mais de uma linha da venda).
    // Catálogo Online — Etapa B: um produto com variação
    // de tamanho desconta do TAMANHO específico (nunca do "estoqueQtd"
    // genérico, que é sempre a soma dos tamanhos — ver sql/025).
    const decrementoPorChave = {};
    itens.forEach(it=>{
      if(it.tipo==='produto' && it.fichaId){
        const chave = it.fichaId + '|' + (it.corId||'') + '|' + (it.tamanho!=null ? it.tamanho : '');
        if(!decrementoPorChave[chave]) decrementoPorChave[chave] = { fichaId: it.fichaId, tamanho: it.tamanho, corId: it.corId, qtd: 0 };
        decrementoPorChave[chave].qtd += (Number(it.quantidade)||0);
      }
    });
    Object.values(decrementoPorChave).forEach(({fichaId, tamanho, corId, qtd})=>{
      const ficha = this.getFicha(fichaId);
      if(!ficha) return;
      if(ficha.temVariacao){
        // Sem tamanho informado não dá pra saber de qual variação
        // descontar — a tela sempre exige escolher (ver js/render-vendas.js);
        // isto é só uma proteção defensiva caso Store.addVenda seja chamado
        // diretamente sem passar pelo formulário.
        if(tamanho!=null){
          this.addMovimentoEstoque({
            data: venda.data, tipoMovimento:'saida', origem:'venda', origemVendaId: id,
            fichaId, quantidade: qtd, tamanho, corId, observacao: `Baixa automática por venda (tamanho ${tamanho})`
          });
        }
      }else if(ficha.estoqueQtd!=null){
        // Ajuste pós-7.2, parte 3 — além de descontar o saldo, grava a
        // baixa no histórico de Movimentações do Estoque (rastreabilidade
        // completa: toda venda que sai de estoque deixa um rastro).
        this.addMovimentoEstoque({
          data: venda.data, tipoMovimento:'saida', origem:'venda', origemVendaId: id,
          fichaId, quantidade: qtd, observacao: 'Baixa automática por venda'
        });
      }
    });

    let escritaEntrada = null;
    if(venda.status==='pago'){
      const cliente = venda.clienteId ? this.getCliente(venda.clienteId) : null;
      // `{ aguardar: escritaVenda }` é o ponto principal da correção: a
      // gravação da Entrada só é disparada pro banco depois que a Venda
      // REALMENTE terminar de ser gravada (não só depois do clique) — ver o
      // comentário grande em Store.addEntrada explicando a corrida de chave
      // estrangeira que causava a perda da Entrada de forma consistente,
      // não só quando a aba era trocada.
      const entradaGerada = this.addEntrada({
        data: venda.data, valor: venda.valorTotal, formaPagamento: venda.formaPagamento,
        clienteNome: venda.clienteNome || (cliente ? cliente.nome : ''),
        // Fase 4, parte 88: a Entrada gerada automaticamente também precisa do
        // clienteId (não só do nome em texto) — sem isso ela aparecia como
        // "Sem cliente identificado" na tela de Entradas mesmo quando a venda
        // já tinha um cliente de verdade vinculado. Confirmado que isso não
        // causa contagem em dobro em Calc.faturamentoPorCliente (passagem
        // única) nem em Calc.topClientesPeriodo (que já se protege via
        // `if(!e.clienteId || e.vendaId) return;`, baseado em vendaId).
        clienteId: venda.clienteId || null,
        categoriaId: venda.categoriaId,
        descricao: venda.descricao || `Venda${itens.length>1?` (${itens.length} itens)`:''}`,
        taxas: venda.taxas, desconto: venda.desconto,
        formasPagamento: venda.formasPagamento,
        vendaId: id
      }, { aguardar: escritaVenda });
      escritaEntrada = entradaGerada._prontoEscrita;
    }
    // Promise "quando terminar de gravar TUDO de verdade no banco" (venda +
    // itens + a Entrada vinculada, quando existir) — não-enumerável pelo
    // mesmo motivo de addEntrada acima. Usada por salvarLancamento() em
    // render-vendas.js pra só fechar o formulário/avisar "salvo com
    // sucesso" depois que as duas gravações realmente terminarem — reduz
    // (mas não elimina 100%, já que o navegador pode matar a aba a qualquer
    // momento) o risco de a pessoa trocar de aba/aplicativo bem no meio do
    // salvamento.
    Object.defineProperty(venda, '_prontoEscrita', {
      value: Promise.all([escritaVenda, escritaEntrada].filter(Boolean)),
      enumerable:false, configurable:true
    });
    return venda;
  },
  getVenda(id){
    return this._state.vendas.find(v=>v.id===id) || null;
  },
  /**
   * Soma de tudo que já entrou (Entradas) vinculado a esta venda — usada
   * tanto pra venda 'fiado' com pagamentos PARCIAIS (ver
   * registrarPagamentoParcialVenda) quanto pra venda 'pago' comum (nesse
   * caso dá o valor da Entrada única de sempre). De propósito nunca é um
   * campo novo gravado na venda — é sempre recalculada a partir das
   * Entradas reais, pra nunca ficar dessincronizada se uma Entrada for
   * editada/excluída por fora.
   */
  valorPagoVenda(id){
    return this._state.entradas.filter(e=>e.vendaId===id).reduce((s,e)=>s + (Number(e.valor)||0), 0);
  },
  /** Quanto ainda falta pra quitar esta venda (nunca negativo). */
  saldoDevedorVenda(id){
    const venda = this.getVenda(id);
    if(!venda) return 0;
    const saldo = venda.valorTotal - this.valorPagoVenda(id);
    return Math.max(Math.round(saldo*100)/100, 0);
  },
  /**
   * Registra um pagamento PARCIAL de uma venda 'fiado' — pedido da Mayara:
   * "implementar a uma venda que é fiado, a possibilidade de ir dando
   * baixa de acordo com o valor que o cliente for pagando, nem sempre ele
   * paga tudo de uma vez". Cada pagamento parcial gera sua PRÓPRIA Entrada
   * (igual já acontecia só no recebimento total, em marcarVendaRecebida),
   * vinculada a esta venda (vendaId) — "quanto já foi pago" é sempre a
   * SOMA de todas as Entradas com esse vendaId (ver valorPagoVenda acima),
   * nunca um novo campo pra manter sincronizado à parte. Quando a soma
   * bate com o valor total da venda (tolerância de 1 centavo, por causa de
   * arredondamento), a venda vira 'pago' sozinha — mesmo efeito final de
   * um recebimento único, só que feito aos poucos.
   * dados: { valor (obrigatório, >0), data, formaPagamento, formasPagamento }
   */
  registrarPagamentoParcialVenda(id, dados){
    const venda = this.getVenda(id);
    if(!venda) return {erro:'Venda não encontrada.'};
    if(venda.status!=='fiado') return {erro:'Esta venda não está mais pendente como fiado.'};
    const valor = Number(dados && dados.valor) || 0;
    if(valor<=0) return {erro:'Informe um valor de pagamento maior que zero.'};
    const saldoDevedor = this.saldoDevedorVenda(id);
    if(valor - saldoDevedor > 0.01){
      return {erro:`Esse valor é maior que o saldo devedor desta venda (R$ ${saldoDevedor.toFixed(2).replace('.',',')}).`};
    }
    const cliente = venda.clienteId ? this.getCliente(venda.clienteId) : null;
    const novoSaldo = Math.max(Math.round((saldoDevedor - valor)*100)/100, 0);
    const quitada = novoSaldo <= 0.01;
    const entrada = this.addEntrada({
      data: (dados && dados.data) || new Date().toISOString().substring(0,10),
      valor,
      formaPagamento: (dados && dados.formaPagamento) || venda.formaPagamento,
      formasPagamento: (dados && dados.formasPagamento) || null,
      clienteNome: venda.clienteNome || (cliente ? cliente.nome : ''),
      clienteId: venda.clienteId || null,
      categoriaId: venda.categoriaId,
      descricao: venda.descricao
        ? `${venda.descricao} — pagamento parcial${quitada ? ' (quitação)' : ''}`
        : `Pagamento parcial de venda fiado${quitada ? ' (quitação)' : ''}`,
      vendaId: id
    });
    let escritaVenda = null;
    if(quitada){
      venda.status = 'pago';
      escritaVenda = _persistir(_sb().from('vendas').update({ status:'pago' }).eq('id', id), 'venda (quitação do fiado)');
    }
    Object.defineProperty(entrada, '_prontoEscrita', {
      value: Promise.all([entrada._prontoEscrita, escritaVenda].filter(Boolean)),
      enumerable:false, configurable:true
    });
    return {ok:true, venda, entrada, saldoDevedor: novoSaldo, quitada};
  },
  /**
   * Pedido da Mayara: "depois que eu vendi eu quero editar ou adicionar
   * mais um item mesmo depois que finalizado" — até aqui, uma vez
   * registrada (Nova entrada/Nova venda/Aprovar orçamento), os itens de
   * uma venda nunca podiam mudar depois — igual ainda vale pro
   * ORÇAMENTO (Store.updateOrcamento continua travando os itens depois
   * de aprovado: aquele é o documento histórico). Esta função é só pra
   * VENDA (a transação em si, já aprovada/paga ou não, "finalizada" ou
   * não — statusEntrega nunca trava nada aqui).
   *
   * Confirmado com ela (duas perguntas):
   *  1) Mudar quantidade/preço, ou adicionar/remover um item, AJUSTA O
   *     ESTOQUE automaticamente — a diferença entre a composição antiga e
   *     a nova (nunca os dois ajustes separados: um único movimento por
   *     produto/cor/tamanho que mudou, pra não poluir o histórico).
   *  2) Se a venda já tem uma Entrada financeira vinculada (já foi
   *     marcada como Paga), o VALOR dessa Entrada é atualizado junto, pra
   *     sempre bater com o novo total da venda.
   *
   * Mesmo princípio de updateOrcamento (apaga e reinsere todos os itens
   * no banco) — e mesma troca de ids de sempre (Store.updateOrcamento já
   * tinha esse comportamento): todo item recebe um id novo a cada
   * chamada, então quem chama nunca deve reaproveitar um id de item
   * capturado antes desta função ser chamada outra vez.
   */
  /**
   * Monta um dump de auditoria GENÉRICO (grava na tabela "auditoria", já
   * criada desde a Etapa 1 mas nunca usada por nenhuma tela até a tela de
   * Fiados pedir "que fique registrado as alterações"). dadosAntes/
   * dadosDepois trazem só os CAMPOS que de fato mudaram (ex:
   * {cliente:'João'} / {cliente:'João Silva'}) — nunca o registro inteiro,
   * pra ficar legível no histórico (ver _fiados_htmlHistorico em
   * render-vendas.js).
   */
  _registrarAuditoria(tabela, registroId, dadosAntes, dadosDepois){
    const idAud = uuidv4();
    const userId = (Auth.state && Auth.state.userId) || null;
    const criadoEm = new Date().toISOString();
    // Otimista — aparece na tela na hora, sem esperar a escrita no banco.
    // unshift porque a lista fica sempre do mais recente pro mais antigo
    // (mesma ordem da query de carregamento, feita com order criado_em desc).
    this._state.auditoria.unshift({ id: idAud, tabela, registroId, acao:'editar', dadosAntes: dadosAntes||null, dadosDepois: dadosDepois||null, userId, criadoEm });
    return _persistir(_sb().from('auditoria').insert({
      id: idAud, company_id: this._companyId, user_id: userId, tabela, registro_id: registroId,
      acao: 'editar', dados_antes: dadosAntes||null, dados_depois: dadosDepois||null
    }), 'auditoria (edição)');
  },
  /** Histórico de alterações de UM registro específico (ex: uma venda) — já vem do mais recente pro mais antigo. */
  listarAuditoriaRegistro(tabela, registroId){
    return (this._state.auditoria||[]).filter(a=>a.tabela===tabela && a.registroId===registroId);
  },
  /** Resumo em uma linha dos itens de uma venda, só pra exibir no histórico de auditoria (nunca usado em cálculo nenhum). */
  _resumoItensParaAuditoria(itens){
    return (itens||[]).map(it=>{
      const ficha = it.tipo!=='servico' ? this.getFicha(it.fichaId) : null;
      const servico = it.tipo==='servico' ? (this._state.servicos||[]).find(s=>s.id===it.servicoId) : null;
      let nome = ficha ? ficha.nome : (servico ? servico.nome : (it.tipo==='servico' ? 'Serviço removido' : 'Produto removido'));
      if(it.corNome) nome += ` ${it.corNome}`;
      if(it.tamanho) nome += ` (${it.tamanho})`;
      const preco = (Number(it.precoUnitario)||0).toFixed(2).replace('.', ',');
      return `${nome} ×${it.quantidade} (R$ ${preco})`;
    }).join('; ');
  },
  /**
   * Edita uma venda já registrada. Pedido original da Mayara: "depois que
   * eu vendi eu quero editar ou adicionar mais um item mesmo depois que
   * finalizado" (itens). Pedido novo (tela de Fiados): "eu consiga editar
   * os fiados, nomes, valor, notas, produtos, tudo" — "valor" continua
   * sendo só derivado dos itens (confirmado com ela: edita pelos
   * produtos, o total se recalcula sozinho, nunca um campo de total
   * sobrescrevível à parte), então esta função ganhou dois campos NOVOS,
   * opcionais e independentes entre si: clienteNome e descricao (notas).
   * Qualquer combinação pode vir junto (só itens, só cliente, os três).
   * Toda mudança de verdade (comparando com o valor anterior) vira uma
   * linha na auditoria (ver _registrarAuditoria acima).
   */
  updateVenda(id, dados){
    const venda = this.getVenda(id);
    if(!venda) return {erro:'Venda não encontrada.'};
    const mudouItens = Array.isArray(dados.itens);
    const mudouCliente = dados.clienteNome !== undefined;
    const mudouDescricao = dados.descricao !== undefined;
    if(!mudouItens && !mudouCliente && !mudouDescricao) return {erro:'Nenhuma alteração informada.'};
    if(mudouItens){
      if(dados.itens.length===0) return {erro:'A venda precisa ter ao menos um item.'};
      for(const it of dados.itens){
        if(!(Number(it.quantidade)>0)) return {erro:'Cada item precisa ter uma quantidade maior que zero.'};
        if(!(Number(it.precoUnitario)>=0)) return {erro:'Cada item precisa ter um preço unitário válido.'};
      }
    }

    // -------- Monta o antes/depois pra auditoria (só os campos que realmente mudaram) --------
    const dadosAntes = {}, dadosDepois = {};
    const camposVendaDb = {};

    if(mudouCliente){
      const nomeAntigo = venda.clienteNome || '';
      const nomeNovo = (dados.clienteNome||'').trim();
      if(nomeNovo !== nomeAntigo){ dadosAntes.cliente = nomeAntigo || null; dadosDepois.cliente = nomeNovo || null; }
      venda.clienteNome = nomeNovo;
      camposVendaDb.cliente_nome = nomeNovo;
    }
    if(mudouDescricao){
      const notaAntiga = venda.descricao || '';
      const notaNova = (dados.descricao||'').trim();
      if(notaNova !== notaAntiga){ dadosAntes.notas = notaAntiga || null; dadosDepois.notas = notaNova || null; }
      venda.descricao = notaNova;
      camposVendaDb.descricao = notaNova;
    }

    let novosItens = null, novoValorTotal = venda.valorTotal;
    if(mudouItens){
      novosItens = dados.itens.map(it=>({
        id: uuidv4(),
        tipo: it.tipo === 'servico' ? 'servico' : 'produto',
        fichaId: it.tipo === 'servico' ? null : (it.fichaId || null),
        servicoId: it.tipo === 'servico' ? (it.servicoId || null) : null,
        quantidade: Number(it.quantidade)||0, precoUnitario: Number(it.precoUnitario)||0,
        tamanho: it.tipo === 'servico' ? null : (it.tamanho!=null && it.tamanho!=='' ? String(it.tamanho) : null),
        corId: it.tipo === 'servico' ? null : (it.corId || null),
        corNome: it.tipo === 'servico' ? null : (it.corNome || null),
        descricao: it.descricao!=null && String(it.descricao).trim()!=='' ? String(it.descricao).trim() : null
      }));

      // -------- Ajuste de estoque: só a DIFERENÇA entre a composição antiga e a nova --------
      // Soma (negativa) o que a venda ANTIGA descontava e (positiva) o que a
      // NOVA composição desconta, por ficha+cor+tamanho — o saldo líquido é
      // o único movimento de estoque gerado por produto/variação, em vez de
      // "devolve tudo" + "desconta tudo" como dois passos separados.
      const chaveDe = (it) => (it.fichaId||'') + '|' + (it.corId||'') + '|' + (it.tamanho!=null?it.tamanho:'');
      const deltaPorChave = {};
      (venda.itens||[]).forEach(it=>{
        if(it.tipo!=='produto' || !it.fichaId) return;
        const chave = chaveDe(it);
        (deltaPorChave[chave] ||= { fichaId: it.fichaId, corId: it.corId, tamanho: it.tamanho, delta: 0 }).delta -= (Number(it.quantidade)||0);
      });
      novosItens.forEach(it=>{
        if(it.tipo!=='produto' || !it.fichaId) return;
        const chave = chaveDe(it);
        (deltaPorChave[chave] ||= { fichaId: it.fichaId, corId: it.corId, tamanho: it.tamanho, delta: 0 }).delta += (Number(it.quantidade)||0);
      });
      const hoje = new Date().toISOString().substring(0,10);
      Object.values(deltaPorChave).forEach(({fichaId, corId, tamanho, delta})=>{
        if(!delta) return;
        const ficha = this.getFicha(fichaId);
        if(!ficha) return;
        const saida = delta>0; // delta>0 = a nova composição vende MAIS desse produto → desconta a diferença; delta<0 → devolve.
        if(ficha.temVariacao){
          if(tamanho!=null){
            this.addMovimentoEstoque({
              data: hoje, tipoMovimento: saida?'saida':'entrada', origem: saida?'venda':'ajuste', origemVendaId: id,
              fichaId, quantidade: Math.abs(delta), tamanho, corId,
              observacao: `Ajuste automático por edição da venda (tamanho ${tamanho})`
            });
          }
        }else if(ficha.estoqueQtd!=null){
          this.addMovimentoEstoque({
            data: hoje, tipoMovimento: saida?'saida':'entrada', origem: saida?'venda':'ajuste', origemVendaId: id,
            fichaId, quantidade: Math.abs(delta),
            observacao: 'Ajuste automático por edição da venda'
          });
        }
      });

      // -------- Recalcula o total (mesma conta de addVenda: itens + frete, nunca taxas/desconto) --------
      const totalItens = novosItens.reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0);
      novoValorTotal = totalItens + (venda.frete||0);
      if(novoValorTotal !== venda.valorTotal){ dadosAntes.valorTotal = venda.valorTotal; dadosDepois.valorTotal = novoValorTotal; }
      const resumoAntigo = this._resumoItensParaAuditoria(venda.itens);
      const resumoNovo = this._resumoItensParaAuditoria(novosItens);
      if(resumoAntigo !== resumoNovo){ dadosAntes.produtos = resumoAntigo; dadosDepois.produtos = resumoNovo; }
      venda.itens = novosItens;
      venda.valorTotal = novoValorTotal;
      camposVendaDb.valor_total = novoValorTotal;
    }

    const companyId = this._companyId;
    let escrita = Object.keys(camposVendaDb).length>0
      ? _sb().from('vendas').update(camposVendaDb).eq('id', id)
      : Promise.resolve({error:null});
    if(mudouItens){
      escrita = escrita.then(async r=>{
        if(r.error) return r;
        const del = await _sb().from('vendas_itens').delete().eq('venda_id', id);
        if(del.error) return del;
        return _sb().from('vendas_itens').insert(novosItens.map(it=>({
          id: it.id, company_id: companyId, venda_id: id, ficha_id: it.fichaId, servico_id: it.servicoId,
          quantidade: it.quantidade, preco_unitario: it.precoUnitario, tamanho: it.tamanho,
          cor_id: it.corId, cor_nome: it.corNome, descricao: it.descricao
        })));
      });
    }
    const escritaVenda = _persistir(escrita, 'venda (edição)');

    // -------- Sincroniza a(s) Entrada(s) vinculada(s), se existirem --------
    // Correção (ver Store.registrarPagamentoParcialVenda) — uma venda
    // 'fiado' com pagamentos PARCIAIS já registrados pode ter VÁRIAS
    // Entradas vinculadas (uma por pagamento), não mais só uma. Sincronizar
    // o VALOR aqui só faz sentido no caso de sempre (venda 'pago' com
    // exatamente UMA Entrada, a gerada automaticamente) — com mais de uma,
    // ou ainda 'fiado', a tentativa de "corrigir" sobrescreveria o valor de
    // um pagamento parcial, bagunçando o que o cliente já pagou de verdade.
    // O NOME do cliente, diferente do valor, não tem esse risco de "contar
    // duas vezes" — sincroniza em TODAS as Entradas vinculadas.
    const escritasEntradas = [];
    const entradasVinculadas = this._state.entradas.filter(e=>e.vendaId===id);
    if(mudouItens && entradasVinculadas.length===1 && venda.status==='pago' && entradasVinculadas[0].valor !== novoValorTotal){
      const entradaVinculada = entradasVinculadas[0];
      entradaVinculada.valor = novoValorTotal;
      escritasEntradas.push(_persistir(_sb().from('entradas').update({ valor: novoValorTotal }).eq('id', entradaVinculada.id), 'entrada (sincronizada com a edição da venda)'));
    }
    if(mudouCliente){
      entradasVinculadas.forEach(e=>{
        if(e.clienteNome !== venda.clienteNome){
          e.clienteNome = venda.clienteNome;
          escritasEntradas.push(_persistir(_sb().from('entradas').update({ cliente_nome: venda.clienteNome }).eq('id', e.id), 'entrada (nome do cliente sincronizado)'));
        }
      });
    }

    const escritaAuditoria = Object.keys(dadosDepois).length>0
      ? this._registrarAuditoria('vendas', id, dadosAntes, dadosDepois)
      : null;

    Object.defineProperty(venda, '_prontoEscrita', {
      value: Promise.all([escritaVenda, ...escritasEntradas, escritaAuditoria].filter(Boolean)),
      enumerable:false, configurable:true
    });
    return {ok:true, venda};
  },
  /**
   * Marca uma venda "fiado" como totalmente recebida — gera a Entrada
   * nesse momento (data do recebimento). Correção (ver
   * registrarPagamentoParcialVenda acima): quando a venda já teve algum
   * pagamento PARCIAL registrado antes, gera a Entrada só pelo SALDO que
   * ainda faltava (nunca pelo valorTotal inteiro de novo — isso contaria
   * o que já foi pago uma segunda vez). Se o saldo já estava zerado (os
   * parciais já cobriram tudo), só finaliza o status, sem Entrada nova.
   */
  marcarVendaRecebida(id, dataRecebimento){
    const venda = this.getVenda(id);
    if(!venda || venda.status==='pago') return null;
    const saldoDevedor = this.saldoDevedorVenda(id);
    venda.status = 'pago';
    const escritaVenda = _persistir(_sb().from('vendas').update({ status:'pago' }).eq('id', id), 'venda (recebimento)');
    if(saldoDevedor<=0.01){
      Object.defineProperty(venda, '_prontoEscrita', {
        value: Promise.all([escritaVenda]), enumerable:false, configurable:true
      });
      return venda;
    }
    const cliente = venda.clienteId ? this.getCliente(venda.clienteId) : null;
    const entradaGerada = this.addEntrada({
      data: dataRecebimento || new Date().toISOString().substring(0,10),
      valor: saldoDevedor, formaPagamento: venda.formaPagamento,
      clienteNome: venda.clienteNome || (cliente ? cliente.nome : ''),
      // Fase 4, parte 88 — mesma correção de addVenda acima: manter o
      // clienteId na Entrada gerada no recebimento do fiado.
      clienteId: venda.clienteId || null,
      categoriaId: venda.categoriaId,
      descricao: venda.descricao || `Recebimento de venda fiado`,
      taxas: venda.taxas, desconto: venda.desconto,
      formasPagamento: venda.formasPagamento,
      vendaId: id
    });
    // Mesmo padrão não-enumerável de addVenda/addEntrada — ver comentário lá.
    Object.defineProperty(venda, '_prontoEscrita', {
      value: Promise.all([escritaVenda, entradaGerada._prontoEscrita]),
      enumerable:false, configurable:true
    });
    return venda;
  },
  /**
   * Muda o status de ENTREGA (Programada/Entregue/Finalizada) de uma venda
   * já existente. Pedido da Mayara: até aqui esse status só dava pra
   * escolher na hora de CRIAR a venda (ver addVenda/aprovarOrcamento),
   * sem nenhuma tela pra mudar depois — "mesmo não precisando de edição
   * depois", confirmado na época (ver README 101). Agora ela pediu pra
   * poder mudar direto nas listas de Vendas e Entradas, então esta função
   * existe especificamente pra isso — mexe só nesse UM campo, igual
   * marcarVendaRecebida mexe só no status de pagamento.
   */
  mudarStatusEntregaVenda(id, novoStatus){
    const venda = this.getVenda(id);
    if(!venda) return {erro:'Venda não encontrada.'};
    if(!VENDA_STATUS_ENTREGA_OPCOES.includes(novoStatus)) return {erro:'Status de entrega inválido.'};
    venda.statusEntrega = novoStatus;
    _persistir(_sb().from('vendas').update({ status_entrega: novoStatus }).eq('id', id), 'venda (status de entrega)');
    return {ok:true, venda};
  },
  removeVenda(id){
    const venda = this.getVenda(id);
    if(!venda) return null;
    this._state.vendas = this._state.vendas.filter(v=>v.id!==id);
    // A entrada gerada por essa venda (se existir) fica órfã no banco (venda_id vira nulo
    // via "on delete set null") — não é apagada automaticamente, para nunca sumir dinheiro
    // do controle de caixa sem o usuário decidir isso explicitamente.
    this._state.entradas.forEach(e=>{ if(e.vendaId===id) e.vendaId = null; });
    // Devolve ao estoque os produtos vendidos (mesma lógica somada por
    // ficha+tamanho, o inverso do desconto feito em addVenda) — se a ficha
    // já foi excluída, não há o que devolver.
    const incrementoPorChave = {};
    (venda.itens||[]).forEach(it=>{
      if(it.tipo==='produto' && it.fichaId){
        const chave = it.fichaId + '|' + (it.tamanho!=null ? it.tamanho : '');
        if(!incrementoPorChave[chave]) incrementoPorChave[chave] = { fichaId: it.fichaId, tamanho: it.tamanho, qtd: 0 };
        incrementoPorChave[chave].qtd += (Number(it.quantidade)||0);
      }
    });
    Object.values(incrementoPorChave).forEach(({fichaId, tamanho, qtd})=>{
      const ficha = this.getFicha(fichaId);
      if(!ficha) return;
      if(ficha.temVariacao){
        if(tamanho!=null){
          this.addMovimentoEstoque({
            data: new Date().toISOString().substring(0,10), tipoMovimento:'entrada', origem:'ajuste',
            fichaId, quantidade: qtd, tamanho, observacao: `Estorno automático (tamanho ${tamanho}) — venda que gerou esta baixa foi excluída`
          });
        }
      }else if(ficha.estoqueQtd!=null){
        this.addMovimentoEstoque({
          data: new Date().toISOString().substring(0,10), tipoMovimento:'entrada', origem:'ajuste',
          fichaId, quantidade: qtd, observacao: 'Estorno automático — venda que gerou esta baixa foi excluída'
        });
      }
    });
    _persistir(_sb().from('vendas').delete().eq('id', id), `remoção da venda`);
    return venda;
  },

  /**
   * Pedido da usuária (continuação): "AInda ta com esse problema" — mesmo
   * depois de removeEntrada passar a excluir a Venda junto (comentário
   * acima), uma Venda cuja Entrada já tinha sido excluída ANTES dessa
   * correção existir (ou por qualquer outro motivo — ex: a Entrada foi
   * excluída direto no banco) continua "órfã" pra sempre: sem nenhuma
   * Entrada vinculada, mas com seus itens (ligados ao produto) e a baixa
   * de estoque que causou, contando normalmente em "Produtos mais
   * vendidos" e travando a exclusão do produto em removeFicha.
   *
   * Esta função identifica essas vendas — status 'pago' (já recebida, ou
   * nasceu paga) mas SEM nenhuma Entrada com vendaId apontando pra ela —
   * pra a tela de Entradas oferecer um jeito de encontrar e limpar isso
   * (ver renderEntradas/excluirVendaOrfa, js/render-entradas.js). Excluir
   * uma venda órfã usa o mesmo Store.removeVenda de sempre (devolve
   * estoque, remove itens/histórico).
   *
   * Uma venda 'fiado' ainda não recebida NUNCA entra aqui — não ter
   * Entrada ainda é o comportamento esperado (só marcarVendaRecebida cria
   * a Entrada, no momento do recebimento) — ver addVenda/marcarVendaRecebida.
   */
  listarVendasOrfas(){
    const idsComEntrada = new Set(this._state.entradas.filter(e=>e.vendaId).map(e=>e.vendaId));
    return this._state.vendas.filter(v=>v.status==='pago' && !idsComEntrada.has(v.id));
  },
  /**
   * Pedido da usuária (bug real, não histórico — "meus clientes estão
   * reclamando que registram uma entrada e depois... some das entradas"):
   * recria a Entrada que faltou pra uma venda órfã, usando os dados da
   * PRÓPRIA venda (data, valor, forma de pagamento, cliente, categoria,
   * descrição) — igual ao que addVenda faria no momento em que a venda foi
   * registrada, se a gravação da Entrada não tivesse se perdido.
   *
   * De propósito é uma ação EXPLÍCITA (botão "Registrar a entrada que
   * faltou" em js/render-entradas.js), nunca automática/silenciosa: uma
   * venda pode estar "sem entrada" também porque alguém decidiu excluir só
   * a entrada de propósito em algum momento antes da correção em cascata
   * existir — recriar sozinho, sem confirmação, arriscaria reviver dinheiro
   * que a usuária já tinha decidido remover, ou (com duas pessoas usando o
   * sistema ao mesmo tempo) criar a mesma entrada em duplicidade.
   *
   * Protegida contra duplicidade mesmo assim: se a venda já tiver ganho uma
   * Entrada entre a tela carregar e o clique (outro dispositivo, ou clique
   * duplo), não faz nada e devolve null em vez de criar duas.
   */
  recuperarEntradaDeVenda(vendaId){
    const venda = this.getVenda(vendaId);
    if(!venda || venda.status!=='pago') return null;
    const jaTemEntrada = this._state.entradas.some(e=>e.vendaId===vendaId);
    if(jaTemEntrada) return null;
    const cliente = venda.clienteId ? this.getCliente(venda.clienteId) : null;
    return this.addEntrada({
      data: venda.data, valor: venda.valorTotal, formaPagamento: venda.formaPagamento,
      clienteNome: venda.clienteNome || (cliente ? cliente.nome : ''),
      clienteId: venda.clienteId || null,
      categoriaId: venda.categoriaId,
      descricao: venda.descricao || `Venda${venda.itens.length>1?` (${venda.itens.length} itens)`:''} (entrada recuperada)`,
      taxas: venda.taxas, desconto: venda.desconto,
      vendaId
    });
  },

  /* ----------------------------------------------------------------
     Fase 4, parte 85 — "Vendas" (Orçamentos)
     ------------------------------------------------------------------
     Pedido da Mayara: um documento com VÁRIOS produtos (carrinho),
     associado a um cliente já cadastrado, com data de validade, data de
     entrega prevista e frete — pensado pra imprimir/gerar PDF e enviar
     ao cliente ANTES de fechar negócio (ver sql/043). Nunca mexe em
     estoque nem no Fluxo de Caixa sozinho: só quando é APROVADO é que
     vira uma venda de verdade, reaproveitando Store.addVenda (que já
     desconta estoque e gera a Entrada financeira) — ver aprovarOrcamento,
     abaixo. Fluxo de status: rascunho → enviado → aprovado/recusado
     (aprovado é definitivo — trava edição; recusado/rascunho podem ser
     reabertos um pro outro, ver voltarOrcamentoParaRascunho).
     ---------------------------------------------------------------- */
  getOrcamento(id){
    return this._state.orcamentos.find(o=>o.id===id) || null;
  },
  /** Próximo número sequencial (1, 2, 3...) — não reaproveita número de um orçamento excluído. */
  _proximoNumeroOrcamento(){
    return this._state.orcamentos.reduce((max,o)=>Math.max(max, o.numero||0), 0) + 1;
  },
  /**
   * dados: { clienteId, dataValidade, dataEntregaPrevista, frete, observacoes,
   *          itens:[{fichaId, quantidade, precoUnitario, tamanho, corId, corNome}] }
   * Sempre nasce como 'rascunho' — dá pra editar à vontade até mandar pro
   * cliente (marcarOrcamentoEnviado) ou aprovar direto.
   */
  addOrcamento(dados){
    const id = uuidv4();
    const numero = this._proximoNumeroOrcamento();
    const itens = (dados.itens||[]).map((it,i)=>({
      id: uuidv4(), fichaId: it.fichaId,
      quantidade: Number(it.quantidade)||0, precoUnitario: Number(it.precoUnitario)||0,
      tamanho: it.tamanho!=null && it.tamanho!=='' ? String(it.tamanho) : null,
      corId: it.corId || null, corNome: it.corNome || null,
      // Descrição/observação livre deste item (ver sql/052) — pedido da
      // Mayara: "as vezes precisa especifiicar melhor o produto para o
      // cliente enteder". Opcional, mostrada na tela e no PDF do orçamento.
      descricao: it.descricao!=null && String(it.descricao).trim()!=='' ? String(it.descricao).trim() : null,
      ordem: i
    }));
    const orcamento = {
      id, numero, clienteId: dados.clienteId || null,
      dataEmissao: dados.dataEmissao || new Date().toISOString().substring(0,10),
      dataValidade: dados.dataValidade || null,
      dataEntregaPrevista: dados.dataEntregaPrevista || null,
      frete: dados.frete!=null && dados.frete!=='' ? Number(dados.frete) : 0,
      observacoes: dados.observacoes || '',
      status: 'rascunho', vendaId: null,
      criadoPor: Auth.state.userId || null, criadoEm: new Date().toISOString(),
      arquivado: false,
      itens
    };
    this._state.orcamentos.unshift(orcamento);

    const companyId = this._companyId;
    let escrita = _sb().from('orcamentos').insert({
      id, company_id: companyId, numero, cliente_id: orcamento.clienteId,
      data_emissao: orcamento.dataEmissao, data_validade: orcamento.dataValidade,
      data_entrega_prevista: orcamento.dataEntregaPrevista, frete: orcamento.frete,
      observacoes: orcamento.observacoes || null, status: orcamento.status,
      criado_por: orcamento.criadoPor
    }).then(async r=>{
      if(r.error) return r;
      if(itens.length===0) return r;
      return _sb().from('orcamentos_itens').insert(itens.map(it=>({
        id: it.id, company_id: companyId, orcamento_id: id, ficha_id: it.fichaId,
        quantidade: it.quantidade, preco_unitario: it.precoUnitario, tamanho: it.tamanho,
        cor_id: it.corId, cor_nome: it.corNome, descricao: it.descricao, ordem: it.ordem
      })));
    });
    Object.defineProperty(orcamento, '_prontoEscrita', { value: _persistir(escrita, 'orçamento'), enumerable:false, configurable:true });
    return orcamento;
  },
  /**
   * Edita um orçamento — cabeçalho (cliente, datas, frete, observações) e,
   * se `dados.itens` for passado, substitui a lista de itens inteira (mais
   * simples e seguro que tentar "diferenciar" o que mudou linha a linha —
   * mesmo princípio já usado em telas como Combos).
   *
   * Fase 4, parte 88 — pedido da Mayara ("...a opção de... editar [um
   * orçamento já aprovado]"): o CABEÇALHO pode ser editado a qualquer
   * momento, mesmo depois de aprovado (ex: corrigir um dado do cliente,
   * ajustar uma observação). Os ITENS, porém, continuam travados depois de
   * aprovado — a venda de verdade já foi gerada com aquela composição
   * exata (estoque descontado, Entrada lançada); deixar editar os itens
   * aqui dessincronizaria o documento da venda já concluída, sem refletir
   * em nada do que já aconteceu no caixa/estoque.
   */
  updateOrcamento(id, dados){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    const temNovosItens = Array.isArray(dados.itens);
    if(orc.status==='aprovado' && temNovosItens){
      return {erro:'Este orçamento já virou uma venda de verdade — os itens não podem mais ser alterados (o estoque e a Entrada já foram gerados com essa composição). Você ainda pode editar os dados do cabeçalho (cliente, datas, frete, observações).'};
    }
    if('clienteId' in dados) orc.clienteId = dados.clienteId || null;
    if('dataValidade' in dados) orc.dataValidade = dados.dataValidade || null;
    if('dataEntregaPrevista' in dados) orc.dataEntregaPrevista = dados.dataEntregaPrevista || null;
    if('frete' in dados) orc.frete = dados.frete!=null && dados.frete!=='' ? Number(dados.frete) : 0;
    if('observacoes' in dados) orc.observacoes = dados.observacoes || '';
    if(temNovosItens){
      orc.itens = dados.itens.map((it,i)=>({
        id: uuidv4(), fichaId: it.fichaId,
        quantidade: Number(it.quantidade)||0, precoUnitario: Number(it.precoUnitario)||0,
        tamanho: it.tamanho!=null && it.tamanho!=='' ? String(it.tamanho) : null,
        corId: it.corId || null, corNome: it.corNome || null,
        descricao: it.descricao!=null && String(it.descricao).trim()!=='' ? String(it.descricao).trim() : null,
        ordem: i
      }));
    }
    const companyId = this._companyId;
    let escrita = _sb().from('orcamentos').update({
      cliente_id: orc.clienteId, data_validade: orc.dataValidade, data_entrega_prevista: orc.dataEntregaPrevista,
      frete: orc.frete, observacoes: orc.observacoes || null
    }).eq('id', id);
    if(temNovosItens){
      const itensAtuais = orc.itens;
      escrita = escrita.then(async r=>{
        if(r.error) return r;
        const del = await _sb().from('orcamentos_itens').delete().eq('orcamento_id', id);
        if(del.error) return del;
        if(itensAtuais.length===0) return del;
        return _sb().from('orcamentos_itens').insert(itensAtuais.map(it=>({
          id: it.id, company_id: companyId, orcamento_id: id, ficha_id: it.fichaId,
          quantidade: it.quantidade, preco_unitario: it.precoUnitario, tamanho: it.tamanho,
          cor_id: it.corId, cor_nome: it.corNome, descricao: it.descricao, ordem: it.ordem
        })));
      });
    }
    _persistir(escrita, 'orçamento');
    return {ok:true, orcamento:orc};
  },
  /** Interno — troca de status com lista de status de origem permitidos (evita repetir a mesma validação 3x). */
  _mudarStatusOrcamento(id, novoStatus, statusPermitidos){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    if(!statusPermitidos.includes(orc.status)) return {erro:`Não é possível mudar este orçamento de "${orc.status}" para "${novoStatus}".`};
    orc.status = novoStatus;
    _persistir(_sb().from('orcamentos').update({ status: novoStatus }).eq('id', id), 'orçamento (status)');
    return {ok:true, orcamento:orc};
  },
  /** Rascunho → Enviado (marca que já foi mandado pro cliente, aguardando resposta). */
  marcarOrcamentoEnviado(id){
    return this._mudarStatusOrcamento(id, 'enviado', ['rascunho']);
  },
  /** Enviado (ou Rascunho) → Recusado — cliente não fechou. */
  marcarOrcamentoRecusado(id){
    return this._mudarStatusOrcamento(id, 'recusado', ['rascunho','enviado']);
  },
  /** Enviado/Recusado → Rascunho de novo — pra poder editar e remandar. Nunca a partir de "aprovado" (definitivo). */
  voltarOrcamentoParaRascunho(id){
    return this._mudarStatusOrcamento(id, 'rascunho', ['enviado','recusado']);
  },
  /**
   * Aprova o orçamento e gera a venda de verdade com 1 clique — pedido
   * explícito da Mayara. Reaproveita Store.addVenda tal como já existe
   * (desconta estoque dos produtos, gera a Entrada financeira quando
   * status='pago', tudo igual a uma venda lançada manualmente) — nenhuma
   * lógica de estoque/caixa é duplicada aqui.
   * dadosVenda: { data, formaPagamento, status:'pago'|'fiado', categoriaId }
   * — campos que o orçamento em si não carrega (são decisão do momento da
   * venda, não do documento/proposta). categoriaId (Fase 4, parte 88 —
   * pedido da Mayara: a Entrada gerada "vai incompleta... quero que já vá
   * com todas essas informações") é opcional, escolhida na hora de aprovar.
   */
  aprovarOrcamento(id, dadosVenda){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    if(orc.status==='aprovado') return {erro:'Este orçamento já foi aprovado.'};
    if(!orc.itens || orc.itens.length===0) return {erro:'Adicione ao menos um produto ao orçamento antes de aprovar.'};
    const cliente = orc.clienteId ? this.getCliente(orc.clienteId) : null;
    const venda = this.addVenda({
      data: (dadosVenda && dadosVenda.data) || new Date().toISOString().substring(0,10),
      clienteId: orc.clienteId,
      clienteNome: cliente ? cliente.nome : '',
      formaPagamento: (dadosVenda && dadosVenda.formaPagamento) || '',
      formasPagamento: (dadosVenda && dadosVenda.formasPagamento) || null,
      status: (dadosVenda && dadosVenda.status) || 'pago',
      categoriaId: (dadosVenda && dadosVenda.categoriaId) || null,
      dataPrevistaPagamento: (dadosVenda && dadosVenda.dataPrevistaPagamento) || null,
      statusEntrega: (dadosVenda && dadosVenda.statusEntrega) || 'programada',
      frete: orc.frete,
      descricao: `Venda gerada do orçamento nº ${orc.numero}`,
      itens: orc.itens.map(it=>({
        tipo:'produto', fichaId: it.fichaId, quantidade: it.quantidade, precoUnitario: it.precoUnitario,
        tamanho: it.tamanho, corId: it.corId, corNome: it.corNome,
        // Correção encontrada ao investigar "não aparece a caixa de
        // descrição do produto" (pedido da Mayara) — até aqui, a
        // descrição digitada no item do ORÇAMENTO (sql/052) nunca era
        // levada pra VENDA gerada na aprovação: a pessoa digitava, via,
        // aprovava, e a descrição simplesmente desaparecia (nem no
        // modal "Ver venda" nem no PDF da venda). Agora é levada de
        // carona, igual aos outros campos do item.
        descricao: it.descricao || null
      }))
    });
    orc.status = 'aprovado';
    orc.vendaId = venda.id;
    _persistir(_sb().from('orcamentos').update({ status:'aprovado', venda_id: venda.id }).eq('id', id), 'orçamento (aprovação)');
    return {ok:true, orcamento:orc, venda};
  },
  /**
   * Exclui o orçamento (e seus itens, em cascata no banco).
   *
   * Fase 4, parte 88 — pedido da Mayara ("...a opção de excluir os
   * orçamento mesmo que ja aprovado"): um orçamento já aprovado AGORA
   * também pode ser excluído. Isso remove só o documento/proposta — a
   * VENDA já gerada (estoque descontado, Entrada lançada) nunca é
   * desfeita por aqui (ela é um registro financeiro à parte; pra desfazer
   * a venda em si, use Store.removeVenda na tela de Vendas/Entradas). Se
   * quiser manter o documento mas só tirá-lo da lista principal, prefira
   * Store.arquivarOrcamento — ele não apaga nada.
   */
  removeOrcamento(id){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    this._state.orcamentos = this._state.orcamentos.filter(o=>o.id!==id);
    _persistir(_sb().from('orcamentos').delete().eq('id', id), `remoção do orçamento nº ${orc.numero}`);
    return {ok:true};
  },
  /**
   * "Arquivar" (Fase 4, parte 88) — mesmo princípio de Produtos (ver
   * Store.arquivarFicha): some da lista principal de Vendas sem apagar
   * nada. Funciona em QUALQUER status, inclusive aprovado — é exatamente
   * o caso de uso principal (orçamento antigo que já virou venda, mas
   * continua poluindo a lista ativa).
   */
  arquivarOrcamento(id){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    orc.arquivado = true;
    _persistir(_sb().from('orcamentos').update({ arquivado:true }).eq('id', id), `orçamento nº ${orc.numero} (arquivar)`);
    return {ok:true, orcamento:orc};
  },
  desarquivarOrcamento(id){
    const orc = this.getOrcamento(id);
    if(!orc) return {erro:'Orçamento não encontrado.'};
    orc.arquivado = false;
    _persistir(_sb().from('orcamentos').update({ arquivado:false }).eq('id', id), `orçamento nº ${orc.numero} (desarquivar)`);
    return {ok:true, orcamento:orc};
  },

  /* ---------------- ETAPA 4: SERVIÇOS ---------------- */
  addServico(dados){
    const id = uuidv4();
    const item = {
      id, nome: dados.nome, valor: Number(dados.valor)||0, criadoEm: new Date().toISOString(),
      itens: [],
      // Ajuste de metodologia — Precificação de Serviços (ver sql/020).
      tempoEstimadoHoras: dados.tempoEstimadoHoras ?? null,
      valorHora: dados.valorHora ?? null,
      custoDeslocamento: Number(dados.custoDeslocamento)||0,
      volumeVendidoMensal: dados.volumeVendidoMensal ?? null,
      custoFixoRateado: dados.custoFixoRateado ?? null,
      margemDesejadaPct: dados.margemDesejadaPct ?? 30,
      posicionamentoPct: dados.posicionamentoPct ?? 0,
      precoMercadoMin: dados.precoMercadoMin ?? null,
      precoMercadoMax: dados.precoMercadoMax ?? null
    };
    this._state.servicos.push(item);
    _persistir(_sb().from('servicos').insert({
      id, company_id: this._companyId, nome: item.nome, valor: item.valor,
      tempo_estimado_horas: item.tempoEstimadoHoras, valor_hora: item.valorHora,
      custo_deslocamento: item.custoDeslocamento, volume_vendido_mensal: item.volumeVendidoMensal,
      custo_fixo_rateado: item.custoFixoRateado, margem_desejada_pct: item.margemDesejadaPct,
      posicionamento_pct: item.posicionamentoPct,
      preco_mercado_min: item.precoMercadoMin, preco_mercado_max: item.precoMercadoMax
    }), `serviço "${item.nome}"`);
    return item;
  },
  getServico(id){
    return this._state.servicos.find(s=>s.id===id) || null;
  },
  updateServico(id, dados){
    const item = this.getServico(id);
    if(!item) return null;
    Object.assign(item, dados);
    if('valor' in dados) item.valor = Number(item.valor)||0;
    if('custoDeslocamento' in dados) item.custoDeslocamento = Number(item.custoDeslocamento)||0;
    const patch = { nome: item.nome, valor: item.valor };
    if('tempoEstimadoHoras' in dados) patch.tempo_estimado_horas = item.tempoEstimadoHoras;
    if('valorHora' in dados) patch.valor_hora = item.valorHora;
    if('custoDeslocamento' in dados) patch.custo_deslocamento = item.custoDeslocamento;
    if('volumeVendidoMensal' in dados) patch.volume_vendido_mensal = item.volumeVendidoMensal;
    if('custoFixoRateado' in dados) patch.custo_fixo_rateado = item.custoFixoRateado;
    if('margemDesejadaPct' in dados) patch.margem_desejada_pct = item.margemDesejadaPct;
    if('posicionamentoPct' in dados) patch.posicionamento_pct = item.posicionamentoPct;
    if('precoMercadoMin' in dados) patch.preco_mercado_min = item.precoMercadoMin;
    if('precoMercadoMax' in dados) patch.preco_mercado_max = item.precoMercadoMax;
    _persistir(_sb().from('servicos').update(patch).eq('id', id), `serviço "${item.nome}"`);
    return item;
  },
  /** Remove um serviço. Bloqueada se já foi vendido, pelo mesmo motivo de removeFicha. */
  removeServico(id){
    const emUso = this._state.vendas.some(v=>v.itens.some(it=>it.servicoId===id));
    if(emUso) return {erro:'Este serviço já foi vendido (existe em uma ou mais vendas registradas) e não pode ser excluído, para não perder o histórico.'};
    const item = this.getServico(id);
    this._state.servicos = this._state.servicos.filter(s=>s.id!==id);
    _persistir(_sb().from('servicos').delete().eq('id', id), `remoção do serviço "${item ? item.nome : ''}"`);
    return {ok:true};
  },

  /** Insumos usados num serviço — mesmo fluxo de addItemFicha/removeItemFicha
   * (ver sql/020), reaproveitando a mesma interface de "Adicionar insumo". */
  addItemServico(servicoId, item){
    const servico = this.getServico(servicoId);
    if(!servico) return null;
    const id = uuidv4();
    servico.itens.push({ id, insumoId: item.insumoId, qtdUtilizada: item.qtdUtilizada, unidadeUso: item.unidadeUso });
    _persistir(_sb().from('servicos_itens').insert({
      id, company_id: this._companyId, servico_id: servicoId, insumo_id: item.insumoId,
      quantidade: item.qtdUtilizada, unidade_uso: item.unidadeUso
    }), `item do serviço "${servico.nome}"`);
    return servico;
  },
  removeItemServico(servicoId, itemId){
    const servico = this.getServico(servicoId);
    if(!servico) return null;
    servico.itens = servico.itens.filter(it=>it.id!==itemId);
    _persistir(_sb().from('servicos_itens').delete().eq('id', itemId), `remoção de item do serviço "${servico.nome}"`);
    return servico;
  },

  /* ---------------------------------------------------------------
     MONTAR COMBOS (Produtos) — pacotes de produtos já cadastrados (ex:
     coffee break da Surreal Doces), salvos como cadastro reutilizável
     (ver sql/021). Custo e preço NUNCA são congelados aqui — cada tela
     recalcula ao vivo a partir do preço/custo ATUAL de cada produto do
     combo (mesma filosofia de fichas técnicas), então o Store só guarda
     o cadastro (nome, pessoas, preço de venda do combo, itens com
     quantidade) — nunca um custo ou lucro calculado.
  --------------------------------------------------------------- */
  addCombo(dados){
    const id = uuidv4();
    const item = {
      id, nome: dados.nome, pessoas: dados.pessoas ?? null, precoVenda: dados.precoVenda ?? null,
      observacoes: dados.observacoes || '', criadoPor: (Auth.state && Auth.state.userId) || null,
      criadoEm: new Date().toISOString(), itens: []
    };
    this._state.combos.push(item);
    _persistir(_sb().from('combos').insert({
      id, company_id: this._companyId, nome: item.nome, pessoas: item.pessoas,
      preco_venda: item.precoVenda, observacoes: item.observacoes, criado_por: item.criadoPor,
      criado_em: item.criadoEm
    }), `combo "${item.nome}"`);
    return item;
  },
  getCombo(id){
    return this._state.combos.find(c=>c.id===id) || null;
  },
  updateCombo(id, dados){
    const item = this.getCombo(id);
    if(!item) return null;
    Object.assign(item, dados);
    const patch = {};
    if('nome' in dados) patch.nome = item.nome;
    if('pessoas' in dados) patch.pessoas = item.pessoas;
    if('precoVenda' in dados) patch.preco_venda = item.precoVenda;
    if('observacoes' in dados) patch.observacoes = item.observacoes;
    if(Object.keys(patch).length){
      _persistir(_sb().from('combos').update(patch).eq('id', id), `combo "${item.nome}"`);
    }
    return item;
  },
  /** Sem restrição de "já usado" — um combo é só uma proposta/cadastro, não um lançamento financeiro. */
  removeCombo(id){
    const item = this.getCombo(id);
    this._state.combos = this._state.combos.filter(c=>c.id!==id);
    _persistir(_sb().from('combos').delete().eq('id', id), `remoção do combo "${item ? item.nome : ''}"`);
    return {ok:true};
  },
  addItemCombo(comboId, item){
    const combo = this.getCombo(comboId);
    if(!combo) return null;
    const id = uuidv4();
    const quantidade = Number(item.quantidade)||0;
    combo.itens.push({ id, fichaId: item.fichaId, quantidade });
    _persistir(_sb().from('combos_itens').insert({
      id, company_id: this._companyId, combo_id: comboId, ficha_id: item.fichaId, quantidade
    }), `item do combo "${combo.nome}"`);
    return combo;
  },
  /** Só a quantidade é editável depois de adicionado (o produto em si — remove e adiciona de novo). */
  updateItemCombo(comboId, itemId, quantidade){
    const combo = this.getCombo(comboId);
    if(!combo) return null;
    const it = combo.itens.find(i=>i.id===itemId);
    if(!it) return null;
    it.quantidade = Number(quantidade)||0;
    _persistir(_sb().from('combos_itens').update({ quantidade: it.quantidade }).eq('id', itemId), `quantidade de item do combo "${combo.nome}"`);
    return combo;
  },
  removeItemCombo(comboId, itemId){
    const combo = this.getCombo(comboId);
    if(!combo) return null;
    combo.itens = combo.itens.filter(it=>it.id!==itemId);
    _persistir(_sb().from('combos_itens').delete().eq('id', itemId), `remoção de item do combo "${combo.nome}"`);
    return combo;
  },

  /* ---------------- ETAPA 4: METAS DE FATURAMENTO ---------------- */
  getMeta(mes, ano){
    return this._state.metas.find(m=>m.mes===mes && m.ano===ano) || null;
  },
  /** Cria ou atualiza (upsert) a meta de faturamento de um mês/ano. Valor sempre digitado pelo usuário, nunca calculado. */
  definirMeta(mes, ano, valor){
    let item = this.getMeta(mes, ano);
    if(item){
      item.valor = valor;
    }else{
      item = { id: uuidv4(), mes, ano, valor };
      this._state.metas.push(item);
    }
    _persistir(
      _sb().from('metas').upsert({
        id: item.id, company_id: this._companyId, mes, ano, valor
      }, { onConflict: 'company_id,mes,ano' }),
      'meta de faturamento'
    );
    return item;
  },

  /* ---------------- ETAPA 4: RESERVAS ---------------- */
  getReserva(mes, ano){
    return this._state.reservas.find(r=>r.mes===mes && r.ano===ano) || null;
  },
  /** Cria ou atualiza (upsert) o valor reservado de um mês/ano. Sempre digitado pelo usuário. */
  definirReserva(mes, ano, valor){
    let item = this.getReserva(mes, ano);
    if(item){
      item.valor = valor;
    }else{
      item = { id: uuidv4(), mes, ano, valor };
      this._state.reservas.push(item);
    }
    _persistir(
      _sb().from('reservas').upsert({
        id: item.id, company_id: this._companyId, mes, ano, valor
      }, { onConflict: 'company_id,mes,ano' }),
      'reserva'
    );
    return item;
  },

  /* ---------------- ETAPA 5: CONTRATOS ---------------- */
  /**
   * Registra um contrato com uma ou mais parcelas. O "valor" do contrato
   * nunca é digitado — é sempre a SOMA das parcelas (mesmo princípio do
   * valorTotal de uma venda, calculado a partir dos itens). Cada parcela
   * marcada como recebida (marcarParcelaRecebida) gera automaticamente
   * uma Entrada financeira vinculada — mesmo padrão de Vendas → Entradas.
   * dados: { data, clienteId, status, dataInicio, dataFim, observacoes,
   *          parcelas:[{numero, valor, dataPrevista}] }
   */
  addContrato(dados){
    const id = uuidv4();
    const parcelas = (dados.parcelas||[]).map((p,idx)=>({
      id: uuidv4(), numero: p.numero || (idx+1), valor: Number(p.valor)||0,
      dataPrevista: p.dataPrevista || null, status: 'pendente', dataRecebimento: null
    }));
    const valor = parcelas.reduce((s,p)=>s+p.valor, 0);
    const contrato = {
      id, data: dados.data, clienteId: dados.clienteId || null,
      status: dados.status || 'ativo', dataInicio: dados.dataInicio || null, dataFim: dados.dataFim || null,
      observacoes: dados.observacoes || '', valor, parcelas, criadoEm: new Date().toISOString()
    };
    this._state.contratos.unshift(contrato);

    const companyId = this._companyId;
    let escrita = _sb().from('contratos').insert({
      id, company_id: companyId, data: contrato.data, cliente_id: contrato.clienteId,
      status: contrato.status, data_inicio: contrato.dataInicio, data_fim: contrato.dataFim,
      observacoes: contrato.observacoes, valor: contrato.valor
    }).then(async r=>{
      if(r.error || parcelas.length===0) return r;
      return _sb().from('contratos_parcelas').insert(parcelas.map(p=>({
        id: p.id, company_id: companyId, contrato_id: id, numero: p.numero, valor: p.valor,
        data_prevista: p.dataPrevista, status: p.status, data_recebimento: p.dataRecebimento
      })));
    });
    _persistir(escrita, 'contrato');
    return contrato;
  },
  getContrato(id){
    return this._state.contratos.find(c=>c.id===id) || null;
  },
  /** Atualiza só os dados de CABEÇALHO do contrato — as parcelas são geridas pelos métodos abaixo. */
  updateContrato(id, dados){
    const contrato = this.getContrato(id);
    if(!contrato) return null;
    ['data','clienteId','status','dataInicio','dataFim','observacoes'].forEach(campo=>{
      if(campo in dados) contrato[campo] = dados[campo];
    });
    _persistir(_sb().from('contratos').update({
      data: contrato.data, cliente_id: contrato.clienteId, status: contrato.status,
      data_inicio: contrato.dataInicio, data_fim: contrato.dataFim, observacoes: contrato.observacoes
    }).eq('id', id), 'contrato');
    return contrato;
  },
  /** Adiciona uma nova parcela a um contrato já existente; o valor do contrato é sempre recalculado a partir da soma das parcelas. */
  addParcelaContrato(contratoId, dados){
    const contrato = this.getContrato(contratoId);
    if(!contrato) return null;
    const parcela = {
      id: uuidv4(), numero: dados.numero || (contrato.parcelas.length+1), valor: Number(dados.valor)||0,
      dataPrevista: dados.dataPrevista || null, status: 'pendente', dataRecebimento: null
    };
    contrato.parcelas.push(parcela);
    contrato.valor = contrato.parcelas.reduce((s,p)=>s+p.valor, 0);
    const companyId = this._companyId;
    let escrita = _sb().from('contratos_parcelas').insert({
      id: parcela.id, company_id: companyId, contrato_id: contratoId, numero: parcela.numero,
      valor: parcela.valor, data_prevista: parcela.dataPrevista, status: parcela.status, data_recebimento: null
    }).then(async r=>{
      if(r.error) return r;
      return _sb().from('contratos').update({ valor: contrato.valor }).eq('id', contratoId);
    });
    _persistir(escrita, 'parcela do contrato');
    return contrato;
  },
  /**
   * Edita valor e/ou data de uma parcela — pedido da usuária (corrigir um
   * valor ou uma data digitada errada, sem precisar excluir e recriar a
   * parcela). Para uma parcela ainda pendente, edita valor/dataPrevista.
   * Para uma parcela JÁ RECEBIDA (status='pago') — pedido explícito da
   * usuária depois de reconsiderar a regra original —, edita
   * valor/dataRecebimento, e também corrige a Entrada financeira que foi
   * gerada automaticamente por ela (mesmo valor/data), pra nunca deixar o
   * histórico financeiro desalinhado do contrato. O valor do contrato é
   * sempre recalculado a partir da soma das parcelas, como em todo o resto
   * deste módulo. (Excluir também é permitido — ver removeParcelaContrato,
   * mesma lógica de sincronizar a Entrada vinculada, mas apagando-a.)
   */
  updateParcelaContrato(contratoId, parcelaId, dados){
    const contrato = this.getContrato(contratoId);
    if(!contrato) return {erro:'Contrato não encontrado.'};
    const parcela = contrato.parcelas.find(p=>p.id===parcelaId);
    if(!parcela) return {erro:'Parcela não encontrada.'};
    const eraPago = parcela.status === 'pago';
    if('valor' in dados) parcela.valor = Number(dados.valor)||0;
    if('dataPrevista' in dados) parcela.dataPrevista = dados.dataPrevista || null;
    if(eraPago && 'dataRecebimento' in dados) parcela.dataRecebimento = dados.dataRecebimento || null;
    contrato.valor = contrato.parcelas.reduce((s,p)=>s+p.valor, 0);
    let escrita = _sb().from('contratos_parcelas').update({
      valor: parcela.valor, data_prevista: parcela.dataPrevista, data_recebimento: parcela.dataRecebimento
    }).eq('id', parcelaId).then(async r=>{
      if(r.error) return r;
      return _sb().from('contratos').update({ valor: contrato.valor }).eq('id', contratoId);
    });
    _persistir(escrita, 'edição de parcela do contrato');

    // Corrige a Entrada vinculada, se houver — só existe esse vínculo
    // (parcelaContratoId) pra parcelas marcadas como recebidas a partir desta
    // atualização; uma parcela recebida ANTES disso não tem como ser
    // encontrada aqui (a entrada gerada na época não guardou esse vínculo),
    // então o chamador (tela) avisa a usuária pra corrigir a entrada à mão
    // nesse caso, usando o retorno "entradaAtualizada" abaixo.
    let entradaAtualizada = false;
    if(eraPago){
      const entradaVinculada = this._state.entradas.find(e=>e.parcelaContratoId===parcelaId);
      if(entradaVinculada){
        if('valor' in dados) entradaVinculada.valor = parcela.valor;
        if('dataRecebimento' in dados) entradaVinculada.data = parcela.dataRecebimento;
        _persistir(_sb().from('entradas').update({
          valor: entradaVinculada.valor, data: entradaVinculada.data
        }).eq('id', entradaVinculada.id), 'entrada vinculada à parcela editada');
        entradaAtualizada = true;
      }
    }
    return {ok:true, contrato, entradaAtualizada, eraPago};
  },
  /**
   * Remove uma parcela do contrato. Pedido da usuária: excluir também tem
   * que funcionar numa parcela já recebida (antes só a edição tinha sido
   * liberada, remoção continuava bloqueada) — ex: parcela lançada errada,
   * contrato cancelado depois de já ter recebido alguma parcela. Se essa
   * parcela já tinha gerado uma Entrada financeira automaticamente (só
   * existe esse vínculo — parcelaContratoId — pra parcelas recebidas a
   * partir do ajuste anterior, ver sql/024), essa Entrada é excluída junto
   * (via removeEntrada), pra não sobrar um lançamento financeiro solto sem
   * a parcela que o originou. Se não achar a Entrada vinculada (parcela
   * recebida antes desse ajuste), a parcela é removida mesmo assim e o
   * retorno avisa a tela pra alertar a usuária a apagar a entrada à mão em
   * Entradas, se for o caso.
   */
  removeParcelaContrato(contratoId, parcelaId){
    const contrato = this.getContrato(contratoId);
    if(!contrato) return {erro:'Contrato não encontrado.'};
    const parcela = contrato.parcelas.find(p=>p.id===parcelaId);
    if(!parcela) return {erro:'Parcela não encontrada.'};
    const eraPago = parcela.status === 'pago';
    contrato.parcelas = contrato.parcelas.filter(p=>p.id!==parcelaId);
    contrato.valor = contrato.parcelas.reduce((s,p)=>s+p.valor, 0);
    let escrita = _sb().from('contratos_parcelas').delete().eq('id', parcelaId).then(async r=>{
      if(r.error) return r;
      return _sb().from('contratos').update({ valor: contrato.valor }).eq('id', contratoId);
    });
    _persistir(escrita, 'remoção de parcela do contrato');

    // Exclui também a Entrada financeira gerada por essa parcela, se houver
    // (mesma busca por vínculo usada em updateParcelaContrato).
    let entradaRemovida = false;
    if(eraPago){
      const entradaVinculada = this._state.entradas.find(e=>e.parcelaContratoId===parcelaId);
      if(entradaVinculada){
        this.removeEntrada(entradaVinculada.id);
        entradaRemovida = true;
      }
    }
    return {ok:true, entradaRemovida, eraPago};
  },
  /** Marca uma parcela como recebida — gera automaticamente uma Entrada financeira vinculada (mesmo padrão de marcarVendaRecebida). */
  marcarParcelaRecebida(contratoId, parcelaId, dataRecebimento){
    const contrato = this.getContrato(contratoId);
    if(!contrato) return null;
    const parcela = contrato.parcelas.find(p=>p.id===parcelaId);
    if(!parcela || parcela.status==='pago') return null;
    const data = dataRecebimento || new Date().toISOString().substring(0,10);
    parcela.status = 'pago';
    parcela.dataRecebimento = data;
    _persistir(_sb().from('contratos_parcelas').update({ status:'pago', data_recebimento: data }).eq('id', parcelaId), 'parcela do contrato (recebimento)');
    const cliente = contrato.clienteId ? this.getCliente(contrato.clienteId) : null;
    this.addEntrada({
      data, valor: parcela.valor, formaPagamento: '',
      clienteNome: cliente ? cliente.nome : '',
      descricao: `Parcela ${parcela.numero} de contrato`,
      contratoId: contratoId,
      // Pedido da usuária — guarda o vínculo com esta parcela específica, pra
      // dar pra corrigir esta mesma entrada depois, se a parcela (já
      // recebida) precisar ser editada (ver Store.updateParcelaContrato).
      parcelaContratoId: parcelaId
    });
    return contrato;
  },
  removeContrato(id){
    const contrato = this.getContrato(id);
    if(!contrato) return null;
    this._state.contratos = this._state.contratos.filter(c=>c.id!==id);
    // As entradas já geradas pelas parcelas pagas desse contrato NÃO são apagadas —
    // só perdem a referência ("on delete set null" no banco), mesmo padrão de removeVenda.
    this._state.entradas.forEach(e=>{ if(e.contratoId===id) e.contratoId = null; });
    _persistir(_sb().from('contratos').delete().eq('id', id), 'remoção do contrato');
    return contrato;
  },

  /* =====================================================================
     ETAPA 5 (AJUSTE 6) — 4 CAIXINHAS
     ---------------------------------------------------------------------
     Regra explícita da metodologia FLYNOW (Documento 03 / Metodologia de
     Crescimento): "o assistente não deve inventar percentuais ou regras
     para as quatro caixinhas". Por isso:
       - Os 4 nomes (Operacional, Investimento, Reserva de Emergência,
         Pró-labore) e os percentuais de cada um são sempre escolhidos e
         digitados pelo usuário — nunca há valor padrão ou sugestão.
       - salvarPercentuaisCaixinhas() só é chamado pela tela depois de
         validar (no próprio render-caixinhas.js) que os 4 somam 100%.
       - O "valor da semana" a dividir nunca é digitado — vem sempre de
         Calc.resumoSemana() somando as Entradas reais já cadastradas.
       - Os lançamentos abaixo são um controle interno de ALOCAÇÃO do que
         já entrou — nunca criam nem duplicam Entradas/Saídas reais.
     ===================================================================== */
  getCaixinha(tipo){
    return this._state.caixinhas.find(c=>c.tipo===tipo) || null;
  },
  /** Salva os 4 percentuais de uma vez (upsert). Quem chama já deve ter validado que somam 100%. */
  salvarPercentuaisCaixinhas(percentuais){
    const companyId = this._companyId;
    const linhas = Object.keys(percentuais).map(tipo=>{
      const percentual = percentuais[tipo]==null ? null : Number(percentuais[tipo]);
      let item = this.getCaixinha(tipo);
      if(item){ item.percentual = percentual; }
      else{ item = { tipo, percentual }; this._state.caixinhas.push(item); }
      return { company_id: companyId, tipo, percentual };
    });
    _persistir(
      _sb().from('caixinhas').upsert(linhas, { onConflict: 'company_id,tipo' }),
      'percentuais das caixinhas'
    );
    return this._state.caixinhas;
  },
  /**
   * Registra um lançamento (entrada ou saída) numa caixinha. `semanaOrigem`
   * (opcional) marca lançamentos criados por uma divisão automática de
   * semana. `caixinhaNome` (opcional) é só o rótulo (ex: "Operacional")
   * usado na descrição da Saída real gerada abaixo — a tela é quem sabe
   * esse nome (CAIXINHAS_DEF), o Store não precisa conhecê-lo.
   *
   * Ajuste pós-7.3, ponto 6 — pedido direto da usuária: "quando eu
   * registrar qualquer saída nas minhas caixinhas eu quero que
   * automaticamente registre uma saída". Antes (Etapa 5, Ajuste 6), os
   * lançamentos de caixinha eram só um controle interno de alocação e
   * NUNCA tocavam nas Entradas/Saídas reais — isso muda agora, mas só
   * para SAÍDA (retirada): a "entrada" da divisão semanal continua sendo
   * só alocação do dinheiro que já entrou (senão contaria em dobro).
   */
  addLancamentoCaixinha(dados){
    const item = {
      id: uuidv4(),
      caixinhaTipo: dados.caixinhaTipo,
      tipo: dados.tipo,
      valor: Number(dados.valor) || 0,
      data: dados.data,
      descricao: dados.descricao || '',
      semanaOrigem: dados.semanaOrigem || null,
      criadoEm: new Date().toISOString()
    };
    this._state.caixinhasLancamentos.unshift(item);
    _persistir(_sb().from('caixinhas_lancamentos').insert({
      id: item.id, company_id: this._companyId, caixinha_tipo: item.caixinhaTipo,
      tipo: item.tipo, valor: item.valor, data: item.data, descricao: item.descricao,
      semana_origem: item.semanaOrigem
    }), 'lançamento de caixinha');

    if(item.tipo==='saida'){
      const nomeCaixinha = dados.caixinhaNome || item.caixinhaTipo;
      this.addSaida({
        data: item.data, valor: item.valor,
        descricao: `Retirada da caixinha ${nomeCaixinha}${item.descricao?' — '+item.descricao:''}`,
        caixinhaLancamentoId: item.id
      });
    }
    return item;
  },
  removeLancamentoCaixinha(id){
    const item = this._state.caixinhasLancamentos.find(l=>l.id===id);
    if(!item) return null;
    this._state.caixinhasLancamentos = this._state.caixinhasLancamentos.filter(l=>l.id!==id);
    _persistir(_sb().from('caixinhas_lancamentos').delete().eq('id', id), 'remoção de lançamento de caixinha');
    // A Saída real gerada (se houver) fica órfã (caixinha_lancamento_id vira nulo
    // via "on delete set null") — não é apagada automaticamente, mesmo princípio
    // já usado em vendas/contratos: dinheiro que já saiu não some do controle de
    // caixa sem o usuário decidir isso explicitamente.
    this._state.saidas.forEach(s=>{ if(s.caixinhaLancamentoId===id) s.caixinhaLancamentoId = null; });
    return item;
  },
  /** Já existe alguma divisão registrada para esta semana (em qualquer caixinha)? Usado para avisar antes de dividir de novo. */
  semanaJaDividida(semanaOrigem){
    return this._state.caixinhasLancamentos.some(l=>l.semanaOrigem===semanaOrigem);
  },

  /* =====================================================================
     ETAPA 6.2 — USUÁRIOS DA PRÓPRIA EMPRESA (Gerente + Atendente de caixa)
     ===================================================================== */
  /** Nome de quem lançou um registro (usado nas colunas "Lançado por" de Entradas/Saídas/Produtos). '—' se não houver (lançamento anterior à Etapa 6.2) ou se o usuário já não existir mais na empresa. */
  nomeUsuario(userId){
    if(!userId) return '—';
    const u = this._state.usuariosEmpresa.find(u=>u.id===userId);
    return u ? u.nome : '—';
  },
  /**
   * Cria um novo Atendente de caixa na PRÓPRIA empresa do Gerente logado
   * — chama a função de servidor (api/criar-usuario.js), que valida a
   * permissão de novo no lado do servidor antes de criar o login de
   * verdade. Diferente do resto do Store, é assíncrona de propósito:
   * quem chamar precisa usar await e mostrar o próprio erro, se houver
   * (ver render-usuarios.js).
   */
  async criarAtendente(dados){
    const resultado = await chamarApiCriarUsuario({
      nome: dados.nome, email: dados.email, senha: dados.senha,
      companyId: this._companyId, papel: 'company_user'
    });
    this._state.usuariosEmpresa.push({
      id: resultado.userId, nome: dados.nome, email: dados.email, papel: 'company_user',
      criadoEm: new Date().toISOString(), ultimoAcesso: null, funcao: ''
    });
    return resultado;
  },

  /**
   * Etapa 7.2 — atualiza a "Função" (organizacional, ex: "Caixa",
   * "Cozinha") de um Colaborador da própria empresa. Diferente de
   * criarAtendente, esta chamada NÃO passa pela função de servidor —
   * é uma atualização direta, coberta pela policy de RLS
   * "users_update_gerente" (sql/011_...), que só deixa o Gerente editar
   * um Colaborador da própria empresa, e nunca muda papel/empresa de
   * ninguém (ver comentário na migration). Síncrona/otimista, como o
   * resto do Store — mas ainda assim retorna a Promise, para quem
   * chamar poder mostrar um erro se o banco recusar por algum motivo.
   */
  atualizarFuncaoColaborador(userId, funcao){
    const usuario = this._state.usuariosEmpresa.find(u=>u.id===userId);
    if(!usuario) return Promise.resolve({error:{message:'Usuário não encontrado.'}});
    usuario.funcao = funcao || '';
    return _sb().from('users').update({ funcao: usuario.funcao }).eq('id', userId).then(r=>{
      if(r.error) console.error('[Store.atualizarFuncaoColaborador]', r.error);
      return r;
    });
  },

  /**
   * Ajuste pós-7.3 — exclui um usuário da empresa (pedido: "gerente e
   * admin tenha a opção de excluir usuarios"). Passa pela função de
   * servidor api/excluir-usuario.js (mesmo motivo de criarAtendente:
   * excluir um login de verdade em auth.users exige a service role key,
   * que só existe no servidor) — ela também confere a permissão de novo
   * (Gerente só exclui Colaborador da própria empresa; Admin FLYNOW
   * exclui qualquer um). Assíncrona de propósito, como criarAtendente.
   */
  async excluirUsuarioEmpresa(userId){
    await chamarApiExcluirUsuario({ userId });
    this._state.usuariosEmpresa = this._state.usuariosEmpresa.filter(u=>u.id!==userId);
    return {ok:true};
  },

  /* =====================================================================
     AJUSTE PÓS-7.2, PARTE 3 — ESTOQUE SEPARADO DA PRECIFICAÇÃO
     (Lojas + Movimentações do Estoque)
     ---------------------------------------------------------------------
     "Lojas" é só um cadastro simples de nomes — rótulo de rastreio usado
     nas Movimentações (de onde saiu / para onde foi uma transferência).
     NÃO separa o saldo de estoque por loja: o saldo (estoqueQtd de cada
     ficha técnica/insumo) continua sendo um número só por empresa, como
     já era antes — decisão confirmada pela usuária ("um número só, mas
     rastreio a transferência").
     ===================================================================== */
  addLoja(dados){
    const id = uuidv4();
    const item = { id, nome: dados.nome, criadoEm: new Date().toISOString() };
    // Defensivo: um estado montado à mão (testes, ou uma tela antiga que
    // ainda não conhecia este campo) pode não ter "lojas" — nunca deixamos
    // isso quebrar a gravação.
    this._state.lojas = this._state.lojas || [];
    this._state.lojas.push(item);
    _persistir(_sb().from('lojas').insert({ id, company_id: this._companyId, nome: item.nome }), `loja "${item.nome}"`);
    return item;
  },
  getLoja(id){
    return this._state.lojas.find(l=>l.id===id) || null;
  },
  removeLoja(id){
    this._state.lojas = this._state.lojas.filter(l=>l.id!==id);
    _persistir(_sb().from('lojas').delete().eq('id', id), 'remoção de loja');
  },

  /**
   * Registra um movimento de estoque (entrada, saída, ajuste de contagem
   * ou transferência entre lojas) de um produto (fichaId) OU insumo
   * (insumoId) — nunca os dois. Atualiza o saldo (estoqueQtd) do item na
   * hora, e grava a linha no histórico (movimentos_estoque), que nunca é
   * editado nem apagado depois — uma contagem errada se corrige com um
   * novo movimento tipo "ajuste", nunca reescrevendo o passado.
   *
   * dados: { data, tipoMovimento:'entrada'|'saida'|'ajuste'|'transferencia',
   *          origem, fichaId|insumoId, quantidade (para ajuste, é
   *          calculada a partir de novoValor — ver abaixo), novoValor
   *          (só para ajuste — a nova contagem física, absoluta),
   *          lojaId, lojaDestinoId (só para transferencia), motivo,
   *          observacao, origemVendaId, precoUnitario, valorTotal,
   *          fornecedor }
   *
   * "transferencia" NÃO muda o saldo total da empresa (saiu de uma loja,
   * entrou em outra — o total continua o mesmo) — só fica registrada
   * para rastreio.
   */
  addMovimentoEstoque(dados){
    const ficha = dados.fichaId ? this.getFicha(dados.fichaId) : null;
    const insumo = dados.insumoId ? this.getInsumo(dados.insumoId) : null;
    const item = ficha || insumo;
    if(!item) return null;

    // Catálogo Online — Etapa B: produto com variação de
    // tamanho tem um caminho próprio, porque a movimentação afeta o
    // estoque de UM tamanho específico (nunca o "estoqueQtd" da ficha
    // direto, que é sempre a soma dos tamanhos — ver sql/025).
    if(ficha && ficha.temVariacao){
      return this._addMovimentoEstoqueVariacao(ficha, dados);
    }

    const estoqueAntes = item.estoqueQtd == null ? 0 : Number(item.estoqueQtd);
    let estoqueDepois = estoqueAntes;
    let quantidade = Number(dados.quantidade) || 0;

    if(dados.tipoMovimento==='entrada'){
      estoqueDepois = estoqueAntes + quantidade;
    }else if(dados.tipoMovimento==='saida'){
      estoqueDepois = estoqueAntes - quantidade;
    }else if(dados.tipoMovimento==='ajuste'){
      const novoValor = Number(dados.novoValor);
      estoqueDepois = novoValor;
      quantidade = Math.abs(novoValor - estoqueAntes);
    }else if(dados.tipoMovimento==='transferencia'){
      estoqueDepois = estoqueAntes; // não muda o total da empresa — só rastreio.
    }

    if(dados.tipoMovimento!=='transferencia'){
      // Ajuste 19, ponto 3 — "acho que isso se encaixa melhor na
      // movimentação do estoque": ao registrar uma ENTRADA de estoque com
      // data de vencimento informada, essa data já atualiza o cadastro do
      // produto/insumo na mesma hora (versão simples, sem lote: sobrepõe
      // a validade anterior — a mesma lógica de "sobrepor" já usada em
      // outras importações deste sistema).
      const patchEstoque = { estoqueQtd: estoqueDepois };
      if(dados.tipoMovimento==='entrada' && dados.dataVencimento) patchEstoque.dataVencimento = dados.dataVencimento;
      if(ficha) this.updateFicha(ficha.id, patchEstoque);
      else this.updateInsumo(insumo.id, patchEstoque);
    }

    const id = uuidv4();
    const movimento = {
      id, data: dados.data, fichaId: dados.fichaId || null, insumoId: dados.insumoId || null,
      tipoMovimento: dados.tipoMovimento, origem: dados.origem || 'outros',
      origemVendaId: dados.origemVendaId || null,
      quantidade, estoqueAntes, estoqueDepois, tamanho: null,
      lojaId: dados.lojaId || null, lojaDestinoId: dados.lojaDestinoId || null,
      motivo: dados.motivo || '', observacao: dados.observacao || '',
      criadoPor: null, criadoEm: new Date().toISOString()
    };
    // Defensivo: mesmo motivo do comentário em addLoja acima — um estado
    // montado à mão (testes, telas antigas) pode não ter "movimentosEstoque".
    this._state.movimentosEstoque = this._state.movimentosEstoque || [];
    this._state.movimentosEstoque.unshift(movimento);
    _persistir(_sb().from('movimentos_estoque').insert({
      id, company_id: this._companyId, data: movimento.data,
      ficha_id: movimento.fichaId, insumo_id: movimento.insumoId,
      tipo_movimento: movimento.tipoMovimento, origem: movimento.origem,
      origem_venda_id: movimento.origemVendaId, quantidade: movimento.quantidade,
      estoque_antes: movimento.estoqueAntes, estoque_depois: movimento.estoqueDepois,
      loja_id: movimento.lojaId, loja_destino_id: movimento.lojaDestinoId,
      motivo: movimento.motivo, observacao: movimento.observacao
    }), 'movimento de estoque');
    return movimento;
  },

  /**
   * Catálogo Online — Etapa B: versão de
   * addMovimentoEstoque() para produtos com variação de tamanho
   * (ficha.temVariacao=true). Desconta/soma no TAMANHO específico
   * (dados.tamanho) em vez do "estoqueQtd" da ficha, e recalcula
   * estoqueQtd como a soma de todos os tamanhos — mesma regra usada em
   * updateEstoqueVariacao(). Sem um tamanho válido (a tela sempre manda
   * um — ver js/render-vendas.js), não há o que fazer, então não grava
   * nenhum movimento.
   */
  _addMovimentoEstoqueVariacao(ficha, dados){
    // Texto livre desde a parte 39 (sql/031) — nunca mais Number().
    const tamanho = dados.tamanho!=null ? String(dados.tamanho) : null;
    // Catálogo Online — cores por produto (Fase 4, parte 76, ver sql/039).
    // Nulo por padrão (produto sem cor) — escopa a busca do tamanho à
    // grade daquela cor específica, já que o mesmo rótulo "38" pode
    // existir em mais de uma cor do mesmo produto.
    const corId = dados.corId || null;
    const cor = corId ? (ficha.cores||[]).find(c=>c.id===corId) : null;
    const variacao = tamanho!=null ? (ficha.variacoes||[]).find(v=>v.tamanho===tamanho && (v.corId||null)===corId) : null;
    if(!variacao) return null;

    const estoqueAntes = Number(variacao.estoqueQtd) || 0;
    let estoqueDepois = estoqueAntes;
    let quantidade = Number(dados.quantidade) || 0;

    if(dados.tipoMovimento==='entrada'){
      estoqueDepois = estoqueAntes + quantidade;
    }else if(dados.tipoMovimento==='saida'){
      estoqueDepois = estoqueAntes - quantidade;
    }else if(dados.tipoMovimento==='ajuste'){
      const novoValor = Number(dados.novoValor);
      estoqueDepois = novoValor;
      quantidade = Math.abs(novoValor - estoqueAntes);
    }else{
      estoqueDepois = estoqueAntes; // transferência entre lojas não é suportada para produto com variação nesta etapa.
    }

    variacao.estoqueQtd = estoqueDepois;
    ficha.estoqueQtd = (ficha.variacoes||[]).reduce((s,v)=>s+(Number(v.estoqueQtd)||0), 0);
    _persistir(_sb().from('fichas_tecnicas_variacoes').update({ estoque_qtd: estoqueDepois }).eq('id', variacao.id), `estoque do tamanho ${tamanho} de "${ficha.nome}"`);
    _persistir(_sb().from('fichas_tecnicas').update({ estoque_qtd: ficha.estoqueQtd }).eq('id', ficha.id), `estoque total de "${ficha.nome}"`);

    const id = uuidv4();
    const movimento = {
      id, data: dados.data, fichaId: ficha.id, insumoId: null,
      tipoMovimento: dados.tipoMovimento, origem: dados.origem || 'outros',
      origemVendaId: dados.origemVendaId || null,
      quantidade, estoqueAntes, estoqueDepois, tamanho,
      corId, corNome: cor ? cor.nome : null,
      lojaId: null, lojaDestinoId: null,
      motivo: dados.motivo || '', observacao: dados.observacao || '',
      criadoPor: null, criadoEm: new Date().toISOString()
    };
    this._state.movimentosEstoque = this._state.movimentosEstoque || [];
    this._state.movimentosEstoque.unshift(movimento);
    _persistir(_sb().from('movimentos_estoque').insert({
      id, company_id: this._companyId, data: movimento.data,
      ficha_id: movimento.fichaId, insumo_id: null,
      tipo_movimento: movimento.tipoMovimento, origem: movimento.origem,
      origem_venda_id: movimento.origemVendaId, quantidade: movimento.quantidade,
      estoque_antes: movimento.estoqueAntes, estoque_depois: movimento.estoqueDepois,
      tamanho: movimento.tamanho, cor_id: movimento.corId, cor_nome: movimento.corNome,
      loja_id: null, loja_destino_id: null,
      motivo: movimento.motivo, observacao: movimento.observacao
    }), 'movimento de estoque (tamanho)');
    return movimento;
  }
};
