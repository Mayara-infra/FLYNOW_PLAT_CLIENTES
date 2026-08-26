/* =====================================================================
   FLYNOW GESTÃO — Tela: Admin Flynow · Planos (Etapa 6.1)
   ---------------------------------------------------------------------
   CRUD do catálogo de planos comerciais (plans) e das features
   incluídas em cada um (plan_features). Permite à FLYNOW mudar preço e
   o que cada plano inclui sem depender de código.

   IMPORTANTE: nesta etapa (6.1), ligar/desligar uma feature aqui só
   atualiza o CADASTRO em plan_features — nenhuma tela do sistema ainda
   valida essas flags para bloquear acesso (isso é a Etapa 6.4). Este
   catálogo é a fonte da verdade que a 6.4 vai passar a consultar.
   ===================================================================== */

/** Catálogo de feature_key possíveis — mesma lista usada no seed da migration 008. */
const FEATURES_CATALOGO_ADMIN = [
  {chave:'dashboard', label:'Dashboard'},
  {chave:'entradas', label:'Entradas'},
  {chave:'saidas', label:'Saídas'},
  {chave:'categorias', label:'Categorias'},
  {chave:'clientes', label:'Clientes'},
  {chave:'vendas', label:'Vendas'},
  {chave:'metas', label:'Metas'},
  {chave:'caixinhas', label:'4 Caixinhas'},
  {chave:'precificacao', label:'Precificação'},
  {chave:'fichas_tecnicas', label:'Fichas Técnicas'},
  {chave:'insumos', label:'Insumos'},
  {chave:'estoque', label:'Estoque'},
  {chave:'servicos', label:'Serviços'},
  {chave:'contratos', label:'Contratos'},
  {chave:'analise_gerencial', label:'Análise Gerencial'},
  {chave:'relatorios', label:'Relatórios'},
  {chave:'analise_flynow', label:'Análise FLYNOW'},
  {chave:'indicadores_avancados', label:'Indicadores avançados'},
  {chave:'relatorios_avancados', label:'Relatórios avançados'},
  {chave:'suporte_prioritario', label:'Suporte prioritário'},
  {chave:'recursos_exclusivos', label:'Recursos exclusivos'}
];

function renderAdminPlanos(root){
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Planos comerciais do FLYNOW GESTÃO — preço e funcionalidades incluídas, editáveis aqui sem depender de código.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormPlanoAdmin()">+ Novo plano</button></div>
    </div>
    <div id="listaPlanosAdmin"></div>
  `;
  renderListaPlanosAdmin();
}

function renderListaPlanosAdmin(){
  const admin = AdminStore.get();
  const wrap = document.getElementById('listaPlanosAdmin');
  if(!wrap) return;
  const planos = admin.plans.slice().sort((a,b)=>a.ordem-b.ordem);
  if(planos.length===0){
    wrap.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">🗂️</div><h3>Nenhum plano cadastrado</h3><button class="btn btn-primary" onclick="abrirFormPlanoAdmin()">+ Novo plano</button></div></div>`;
    return;
  }
  wrap.innerHTML = planos.map(p=>{
    const features = AdminStore.featuresDoPlano(p.id);
    const qtdEmpresas = admin.companies.filter(c=>c.planId===p.id).length;
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>${escapeHtml(p.nome)} ${!p.ativo?'<span class="badge badge-neutro">inativo</span>':''}</h2>
            <p>${escapeHtml(p.descricao||'')} · <span class="small-muted">chave: <code>${escapeHtml(p.chave)}</code> · ${qtdEmpresas} empresa(s) neste plano${p.limiteUsuarios!=null?` · limite de ${p.limiteUsuarios} usuário(s) (ainda não aplicado no sistema)`:''}</span></p>
          </div>
          <div style="text-align:right;white-space:nowrap;">
            <div style="font-family:'Poppins',sans-serif;font-size:20px;font-weight:700;color:var(--azul-900);">${fmtBRL(p.valorMensal)}<span style="font-size:12px;color:var(--texto-suave);">/mês</span></div>
            <div style="margin-top:6px;">
              <button class="btn-icon" onclick="abrirFormPlanoAdmin('${p.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirPlanoAdmin('${p.id}')">🗑️</button>
            </div>
          </div>
        </div>
        <p style="font-size:12px;color:var(--texto-suave);margin-bottom:8px;">Funcionalidades incluídas (clique para ligar/desligar):</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${FEATURES_CATALOGO_ADMIN.map(fc=>{
            const f = features.find(x=>x.featureKey===fc.chave);
            const ativo = f ? f.enabled : false;
            return `<span class="badge ${ativo?'badge-verde':'badge-neutro'}" style="cursor:pointer;" title="Clique para ${ativo?'desativar':'ativar'} esta feature" onclick="alternarFeaturePlanoAdmin('${p.id}','${fc.chave}',${!ativo})">${ativo?'✓ ':''}${escapeHtml(fc.label)}</span>`;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function alternarFeaturePlanoAdmin(planId, featureKey, novoValor){
  AdminStore.definirFeaturePlano(planId, featureKey, novoValor);
  renderListaPlanosAdmin();
  showToast('Feature atualizada.');
}

function abrirFormPlanoAdmin(id){
  const item = id ? AdminStore.getPlano(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} plano</h3>
    <div class="form-grid">
      <div class="field"><label>Chave (identificador único) <span class="req">*</span></label><input type="text" id="pl_chave" value="${item?escapeHtml(item.chave):''}" placeholder="ex: start" ${item?'disabled':''}></div>
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="pl_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: FLYNOW START"></div>
      <div class="field"><label>Valor mensal <span class="req">*</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pl_valor" value="${item?item.valorMensal:''}"></div></div>
      <div class="field"><label>Limite de usuários (opcional)</label><input type="number" min="1" step="1" id="pl_limite" value="${item&&item.limiteUsuarios!=null?item.limiteUsuarios:''}" placeholder="Sem limite"></div>
    </div>
    <div class="form-grid single">
      <div class="field"><label>Descrição</label><textarea id="pl_descricao" rows="2" placeholder="Uma frase curta sobre o plano">${item?escapeHtml(item.descricao):''}</textarea></div>
    </div>
    <div class="field" style="margin-top:2px;">
      <label style="display:flex;align-items:center;gap:8px;font-weight:500;"><input type="checkbox" id="pl_ativo" ${(!item || item.ativo) ? 'checked':''} style="width:auto;"> Plano ativo (disponível para novas empresas)</label>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarPlanoAdmin(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}

function salvarPlanoAdmin(id){
  const chave = txtInput('pl_chave');
  const nome = txtInput('pl_nome');
  if(!nome){ setErro('pl_nome', true); showToast('Informe o nome do plano.', 'erro'); return; }
  if(!id && !chave){ setErro('pl_chave', true); showToast('Informe a chave (identificador) do plano.', 'erro'); return; }
  const valorMensal = numInput('pl_valor');
  const limiteEl = document.getElementById('pl_limite');
  const limiteUsuarios = (limiteEl && limiteEl.value) ? parseInt(limiteEl.value, 10) : null;
  const descricao = txtInput('pl_descricao');
  const ativo = document.getElementById('pl_ativo').checked;
  if(id){
    AdminStore.updatePlano(id, { nome, valorMensal, limiteUsuarios, descricao, ativo });
  }else{
    AdminStore.addPlano({ chave, nome, valorMensal, limiteUsuarios, descricao, ativo });
  }
  Modal.closeCustom();
  App.rerender();
  showToast('Plano salvo.');
}

function excluirPlanoAdmin(id){
  if(!confirmar('Excluir este plano? Empresas atribuídas a ele ficarão sem plano.')) return;
  const r = AdminStore.removePlano(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}
