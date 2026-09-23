/* =====================================================================
   FLYNOW GESTÃO — Tela: Admin Flynow · Empresas (Etapa 6.1)
   ---------------------------------------------------------------------
   Listagem + detalhe de TODAS as empresas clientes (cross-tenant) — só
   visível para flynow_admin, liberado pelas policies novas de RLS.
   Nesta etapa: dados cadastrais, usuários e plano atual. Histórico de
   assinatura/pagamento ainda não existe (Etapa 6.2/6.3).
   ===================================================================== */
function renderAdminEmpresas(root){
  const admin = AdminStore.get();
  const nomePlano = (planId)=>{
    if(!planId) return '<span class="badge badge-neutro">Sem plano</span>';
    const p = admin.plans.find(pl=>pl.id===planId);
    return p ? escapeHtml(p.nome) : '<span class="badge badge-neutro">Plano removido</span>';
  };
  const badgeStatus = (status)=>{
    const cls = {ativa:'badge-verde', inativa:'badge-erro', teste:'badge-alerta'}[status] || 'badge-neutro';
    const label = {ativa:'Ativa', inativa:'Inativa', teste:'Em teste'}[status] || status;
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
  };

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted">Todas as empresas clientes cadastradas no FLYNOW GESTÃO (${admin.companies.length}).</p>
      <button class="btn btn-primary btn-sm" onclick="abrirFormNovaEmpresaAdmin()">+ Nova empresa</button>
    </div>
    <div class="card">
      ${admin.companies.length===0 ? `
        <div class="empty-state"><div class="ic">🏢</div><h3>Nenhuma empresa cadastrada ainda</h3></div>
      ` : `
        <table class="data-table">
          <thead><tr><th>Empresa</th><th>Status</th><th>Plano</th><th class="num">Usuários</th><th>Cadastrada em</th><th></th></tr></thead>
          <tbody>
            ${admin.companies.map(c=>{
              const qtdUsuarios = AdminStore.usuariosDaEmpresa(c.id).length;
              return `
              <tr>
                <td data-label="Empresa"><b>${escapeHtml(c.nome)}</b></td>
                <td data-label="Status">${badgeStatus(c.status)}</td>
                <td data-label="Plano">${nomePlano(c.planId)}</td>
                <td data-label="Usuários" class="num">${qtdUsuarios}</td>
                <td data-label="Cadastrada em">${fmtData(c.criadoEm)}</td>
                <td data-label="" style="text-align:right;white-space:nowrap;">
                  <button class="btn btn-secondary btn-sm" onclick="App.navigate('admin-empresas','${c.id}')">Ver detalhe</button>
                  <button class="btn-icon" title="${qtdUsuarios>0 ? 'Esta empresa ainda tem usuário(s) — exclua-os primeiro (na tela de detalhe) para poder excluir a empresa' : 'Excluir empresa'}" ${qtdUsuarios>0?'disabled':''} onclick="excluirEmpresaAdmin('${c.id}','${escapeHtml(c.nome)}',${qtdUsuarios})">🗑️</button>
                </td>
              </tr>
            `;}).join('')}
          </tbody>
        </table>
      `}
    </div>
  `;
}

function renderAdminEmpresaDetalhe(root, id){
  const admin = AdminStore.get();
  const empresa = AdminStore.getEmpresa(id);
  if(!empresa){
    root.innerHTML = `
      <div class="toolbar-row"><button class="btn btn-secondary btn-sm" onclick="App.navigate('admin-empresas')">← Voltar para Empresas</button></div>
      <div class="note-box error"><span class="icon">⚠️</span><span>Empresa não encontrada.</span></div>
    `;
    return;
  }
  const usuarios = AdminStore.usuariosDaEmpresa(id);
  const papelLabel = {flynow_admin:'Admin FLYNOW', company_admin:'Gerente', company_user:'Colaborador'};

  root.innerHTML = `
    <div class="toolbar-row">
      <button class="btn btn-secondary btn-sm" onclick="App.navigate('admin-empresas')">← Voltar para Empresas</button>
    </div>

    <div class="card">
      <div class="card-header"><h2>${escapeHtml(empresa.nome)}</h2><p>Cadastrada em ${fmtData(empresa.criadoEm)}</p></div>
      <div class="form-grid">
        <div class="field"><label>Status</label><div>${escapeHtml(empresa.status)}</div></div>
        <div class="field"><label>Segmento de negócio</label><div>${escapeHtml(empresa.segmentoNegocio || '—')}</div></div>
        <div class="field"><label>Faturamento médio mensal informado</label><div>${empresa.faturamentoMedioMensal!=null ? fmtBRL(empresa.faturamentoMedioMensal) : '—'}</div></div>
        <div class="field">
          <label>Plano atribuído</label>
          <select id="admEmpPlano">
            <option value="">Sem plano</option>
            ${admin.plans.map(p=>`<option value="${p.id}" ${empresa.planId===p.id?'selected':''}>${escapeHtml(p.nome)} — ${fmtBRL(p.valorMensal)}/mês</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="modal-actions" style="justify-content:flex-start;">
        <button class="btn btn-primary" onclick="salvarPlanoEmpresaAdmin('${empresa.id}')">Salvar plano</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Usuários (${usuarios.length})</h2></div>
      ${usuarios.length===0 ? `<p class="small-muted">Nenhum usuário cadastrado nesta empresa.</p>` : `
        <table class="data-table">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Último acesso</th><th></th></tr></thead>
          <tbody>
            ${usuarios.map(u=>`
              <tr>
                <td data-label="Nome">${escapeHtml(u.nome)}${u.id===Auth.state.userId ? ' <span class="small-muted">(você)</span>' : ''}</td>
                <td data-label="E-mail">${escapeHtml(u.email)}</td>
                <td data-label="Papel">${papelLabel[u.papel] || escapeHtml(u.papel)}</td>
                <td data-label="Último acesso">${u.ultimoAcesso ? fmtData(u.ultimoAcesso) : '—'}</td>
                <td data-label="" style="text-align:right;">${u.id===Auth.state.userId ? '' : `<button class="btn-icon" title="Excluir usuário" onclick="excluirUsuarioEmpresaAdmin('${u.id}','${escapeHtml(u.nome)}')">🗑️</button>`}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    </div>

    <div class="note-box info"><span class="icon">ℹ️</span><span>Histórico de assinatura, pagamento e trial ainda não existe nesta versão — entra nas próximas sub-etapas (6.2/6.3).</span></div>

    <div class="card">
      <div class="card-header"><h2>Zona de risco</h2></div>
      ${usuarios.length>0 ? `
        <p class="small-muted">Esta empresa ainda tem ${usuarios.length} usuário(s) vinculado(s). Exclua todos os usuários dela (na lista acima) antes de poder excluir a empresa.</p>
        <button class="btn btn-ghost" disabled>Excluir esta empresa</button>
      ` : `
        <p class="small-muted">Exclui a empresa e TODOS os dados dela (entradas, saídas, fichas técnicas, vendas, clientes, contratos, caixinhas etc.) permanentemente do banco de dados. Não pode ser desfeito.</p>
        <button class="btn btn-ghost" onclick="excluirEmpresaAdmin('${empresa.id}','${escapeHtml(empresa.nome)}',0)">Excluir esta empresa</button>
      `}
    </div>
  `;
}

/**
 * Fase 4, parte 53 — pedido: "quero conseguir excluir contas inativas".
 * Usada tanto pelo botão 🗑️ da lista quanto pelo "Zona de risco" da tela
 * de detalhe — mesma função, mesma regra. qtdUsuarios é só pra dar a
 * mensagem certa sem precisar recalcular (a permissão de verdade é
 * sempre reconferida no servidor, ver api/excluir-empresa.js).
 */
async function excluirEmpresaAdmin(companyId, nome, qtdUsuarios){
  if(qtdUsuarios>0){
    showToast(`"${nome}" ainda tem ${qtdUsuarios} usuário(s) vinculado(s). Exclua os usuários dela primeiro.`, 'erro');
    return;
  }
  if(!confirmar(`Excluir "${nome}"? Isso apaga PERMANENTEMENTE todos os dados desta empresa (entradas, saídas, fichas técnicas, vendas, clientes, contratos, caixinhas etc.) do banco de dados.`)) return;
  if(!confirmar('Última confirmação: excluir esta empresa mesmo? Não é possível desfazer.')) return;
  try{
    await AdminStore.excluirEmpresa(companyId);
    // App.navigate só troca location.hash — se a exclusão foi feita a
    // partir da própria listagem (hash já é "#/admin-empresas"), o hash
    // não muda, então o evento "hashchange" nunca dispara e a tela não
    // atualizaria sozinha. App.rerender() força o re-render sempre, tanto
    // vindo da listagem (mostra a lista sem a empresa excluída) quanto
    // vindo do detalhe (o hash muda e cai de volta na listagem).
    App.navigate('admin-empresas');
    App.rerender();
    showToast(`Empresa "${nome}" excluída.`);
  }catch(e){
    showToast(e.message || 'Não foi possível excluir esta empresa agora.', 'erro');
  }
}

/**
 * Ajuste pós-7.3 — Admin FLYNOW exclui um usuário de qualquer empresa
 * (pedido: "gerente e admin tenha a opção de excluir usuarios").
 */
async function excluirUsuarioEmpresaAdmin(userId, nome){
  if(!confirmar(`Excluir o acesso de "${nome}"? A pessoa deixa de conseguir entrar no sistema. Os lançamentos que ela já fez continuam existindo normalmente, só deixam de mostrar o nome dela como responsável.`)) return;
  try{
    await AdminStore.excluirUsuarioEmpresa(userId);
    App.rerender();
    showToast(`Acesso de "${nome}" excluído.`);
  }catch(e){
    showToast(e.message || 'Não foi possível excluir este usuário agora.', 'erro');
  }
}

function salvarPlanoEmpresaAdmin(empresaId){
  const select = document.getElementById('admEmpPlano');
  const planId = select ? (select.value || null) : null;
  AdminStore.atribuirPlanoEmpresa(empresaId, planId);
  showToast('Plano da empresa atualizado.');
  App.rerender();
}

/* ---------------- Etapa 6.2 — Nova empresa + primeiro usuário (Gerente) ---------------- */
function abrirFormNovaEmpresaAdmin(){
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Nova empresa</h3>
    <p class="small-muted">Cadastra a empresa e já cria o primeiro login dela (papel Gerente) numa única etapa.</p>
    <div class="form-grid single">
      <div class="field"><label>Nome da empresa <span class="req">*</span></label><input type="text" id="nvEmp_nome" placeholder="Ex: Donana Lanchonete e Espetaria"></div>
    </div>
    <div class="form-grid">
      <div class="field"><label>Segmento de negócio</label><input type="text" id="nvEmp_segmento" placeholder="Ex: Alimentação"></div>
      <div class="field"><label>Faturamento médio mensal (opcional)</label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="nvEmp_faturamento"></div></div>
    </div>
    <h3 style="margin-top:18px;">Primeiro usuário (Gerente)</h3>
    <div class="form-grid">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="nvEmp_gerNome" placeholder="Nome de quem vai acessar"></div>
      <div class="field"><label>E-mail <span class="req">*</span></label><input type="email" id="nvEmp_gerEmail" placeholder="email@empresa.com"></div>
    </div>
    <div class="form-grid single">
      <div class="field"><label>Senha inicial <span class="req">*</span></label><input type="text" id="nvEmp_gerSenha" placeholder="Mínimo 6 caracteres — combine com o cliente"></div>
    </div>
    <div class="note-box info"><span class="icon">ℹ️</span><span>Compartilhe essa senha com a empresa por um canal seguro. Ela pode ser trocada a qualquer momento pelo próprio usuário (\"Esqueci minha senha\" na tela de login).</span></div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" id="nvEmp_btnSalvar" onclick="salvarNovaEmpresaAdmin()">Criar empresa</button>
    </div>
  `;
  Modal.openCustom(html);
}

async function salvarNovaEmpresaAdmin(){
  const nome = txtInput('nvEmp_nome');
  const gerNome = txtInput('nvEmp_gerNome');
  const gerEmail = txtInput('nvEmp_gerEmail');
  const gerSenha = txtInput('nvEmp_gerSenha');
  if(!nome){ showToast('Informe o nome da empresa.', 'erro'); return; }
  if(!gerNome || !gerEmail || !gerSenha){ showToast('Preencha nome, e-mail e senha do primeiro usuário.', 'erro'); return; }
  if(gerSenha.length < 6){ showToast('A senha precisa ter pelo menos 6 caracteres.', 'erro'); return; }

  const btn = document.getElementById('nvEmp_btnSalvar');
  btn.disabled = true; btn.textContent = 'Criando…';
  try{
    await AdminStore.criarEmpresaComGerente(
      { nome, segmentoNegocio: txtInput('nvEmp_segmento') || null, faturamentoMedioMensal: numInput('nvEmp_faturamento') || null },
      { nome: gerNome, email: gerEmail, senha: gerSenha }
    );
    Modal.closeCustom();
    App.rerender();
    showToast(`Empresa "${nome}" criada com sucesso.`);
  }catch(e){
    showToast(e.message || 'Não foi possível criar a empresa agora.', 'erro');
    btn.disabled = false; btn.textContent = 'Criar empresa';
  }
}
