/* =====================================================================
   FLYNOW GESTÃO — Tela: Usuários da empresa (Etapa 6.2)
   ---------------------------------------------------------------------
   Visível só para o Gerente (papel company_admin) — bloqueada tanto na
   tela (App._entrarAreaGerente, ver js/app.js) quanto no banco (RLS:
   só company_admin/flynow_admin conseguem inserir um usuário novo,
   sql/009_etapa6_usuarios_papeis.sql).

   Lista os usuários da própria empresa e permite criar um Atendente de
   caixa novo — acesso restrito a Entradas, Saídas e Produtos (ver
   ADMIN_NAV_GROUP/NAV_GROUPS em js/app.js para o que cada papel enxerga).
   ===================================================================== */
function renderUsuarios(root){
  const usuarios = Store.get().usuariosEmpresa;
  const papelInfo = {
    company_admin: { label: 'Gerente', cls: 'badge-verde' },
    // Etapa 7: rótulo trocado de "Atendente de caixa" para "Colaborador" —
    // o valor gravado no banco continua "company_user" (mesmo princípio já
    // usado desde a Etapa 6.2, para não mexer em login existente).
    company_user: { label: 'Colaborador', cls: 'badge-neutro' },
    flynow_admin: { label: 'Admin FLYNOW', cls: 'badge-alerta' }
  };
  const badgePapel = (papel)=>{
    const info = papelInfo[papel] || { label: papel, cls: 'badge-neutro' };
    return `<span class="badge ${info.cls}">${escapeHtml(info.label)}</span>`;
  };

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted">Usuários com acesso a ${escapeHtml(Auth.state.empresaNome || 'esta empresa')} (${usuarios.length}).</p>
      <button class="btn btn-primary btn-sm" onclick="abrirFormNovoAtendente()">+ Novo colaborador</button>
    </div>

    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span><b>Gerente</b> vê e usa tudo no sistema, inclusive esta tela. <b>Colaborador</b> só acessa Entradas, Saídas e Produtos — sem ver Dashboard, Financeiro nem Configurações. O campo "Função" é só organizacional (ex: "Caixa", "Cozinha") e não muda o que a pessoa pode acessar.</span>
    </div>

    <div class="card">
      ${usuarios.length===0 ? `
        <div class="empty-state"><div class="ic">👥</div><h3>Nenhum usuário encontrado</h3></div>
      ` : `
        <table class="data-table">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Função</th><th>Cadastrado em</th><th>Último acesso</th><th></th></tr></thead>
          <tbody>
            ${usuarios.map(u=>`
              <tr>
                <td data-label="Nome">${escapeHtml(u.nome)}${u.id===Auth.state.userId ? ' <span class="small-muted">(você)</span>' : ''}</td>
                <td data-label="E-mail">${escapeHtml(u.email)}</td>
                <td data-label="Papel">${badgePapel(u.papel)}</td>
                <td data-label="Função">${escapeHtml(u.funcao)||'<span class="small-muted">—</span>'}</td>
                <td data-label="Cadastrado em">${fmtData(u.criadoEm)}</td>
                <td data-label="Último acesso">${u.ultimoAcesso ? fmtData(u.ultimoAcesso) : '—'}</td>
                <td data-label="" style="text-align:right;">${u.papel==='company_user' ? `<button class="btn-icon" title="Editar função" onclick="abrirEditarFuncaoColaborador('${u.id}')">✏️</button><button class="btn-icon" title="Excluir usuário" onclick="excluirUsuarioEmpresa('${u.id}','${escapeHtml(u.nome)}')">🗑️</button>` : ''}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    </div>
  `;
}

function abrirFormNovoAtendente(){
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Novo colaborador</h3>
    <p class="small-muted">Ele(a) vai conseguir acessar só Entradas, Saídas e Produtos — nada de Dashboard, Financeiro ou Configurações.</p>
    <div class="form-grid">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="atd_nome" placeholder="Nome de quem vai usar o caixa"></div>
      <div class="field"><label>E-mail <span class="req">*</span></label><input type="email" id="atd_email" placeholder="email@exemplo.com"></div>
    </div>
    <div class="form-grid single">
      <div class="field"><label>Senha inicial <span class="req">*</span></label><input type="text" id="atd_senha" placeholder="Mínimo 6 caracteres — combine com a pessoa"></div>
      <div class="field"><label>Função <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="atd_funcao" placeholder="Ex: Caixa, Cozinha, Estoque"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" id="atd_btnSalvar" onclick="salvarNovoAtendente()">Criar acesso</button>
    </div>
  `;
  Modal.openCustom(html);
}

async function salvarNovoAtendente(){
  const nome = txtInput('atd_nome');
  const email = txtInput('atd_email');
  const senha = txtInput('atd_senha');
  const funcao = txtInput('atd_funcao');
  if(!nome || !email || !senha){ showToast('Preencha nome, e-mail e senha.', 'erro'); return; }
  if(senha.length < 6){ showToast('A senha precisa ter pelo menos 6 caracteres.', 'erro'); return; }

  const btn = document.getElementById('atd_btnSalvar');
  btn.disabled = true; btn.textContent = 'Criando…';
  try{
    const resultado = await Store.criarAtendente({ nome, email, senha });
    if(funcao) await Store.atualizarFuncaoColaborador(resultado.userId, funcao);
    Modal.closeCustom();
    App.rerender();
    showToast(`Acesso de "${nome}" criado com sucesso.`);
  }catch(e){
    showToast(e.message || 'Não foi possível criar o acesso agora.', 'erro');
    btn.disabled = false; btn.textContent = 'Criar acesso';
  }
}

function abrirEditarFuncaoColaborador(userId){
  const usuario = Store.get().usuariosEmpresa.find(u=>u.id===userId);
  if(!usuario) return;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Função de ${escapeHtml(usuario.nome)}</h3>
    <p class="small-muted">Só organizacional — não muda o que essa pessoa pode acessar no sistema.</p>
    <div class="form-grid single">
      <div class="field"><label>Função</label><input type="text" id="ef_funcao" value="${escapeHtml(usuario.funcao||'')}" placeholder="Ex: Caixa, Cozinha, Estoque"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarFuncaoColaborador('${userId}')">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}

async function salvarFuncaoColaborador(userId){
  const funcao = txtInput('ef_funcao');
  const r = await Store.atualizarFuncaoColaborador(userId, funcao);
  if(r && r.error){ showToast('Não foi possível salvar a função agora.', 'erro'); return; }
  Modal.closeCustom();
  App.rerender();
  showToast('Função atualizada.');
}

/**
 * Ajuste pós-7.3 — exclui um Colaborador da empresa (pedido: "gerente e
 * admin tenha a opção de excluir usuarios"). Só aparece para Colaborador
 * (company_user) nesta tela — o servidor (api/excluir-usuario.js) confere
 * de novo essa mesma regra, então nem uma chamada manual burlaria isso.
 */
async function excluirUsuarioEmpresa(userId, nome){
  if(!confirmar(`Excluir o acesso de "${nome}"? A pessoa deixa de conseguir entrar no sistema. Os lançamentos que ela já fez (entradas, saídas, produtos cadastrados) continuam existindo normalmente, só deixam de mostrar o nome dela como responsável.`)) return;
  try{
    await Store.excluirUsuarioEmpresa(userId);
    App.rerender();
    showToast(`Acesso de "${nome}" excluído.`);
  }catch(e){
    showToast(e.message || 'Não foi possível excluir este usuário agora.', 'erro');
  }
}
