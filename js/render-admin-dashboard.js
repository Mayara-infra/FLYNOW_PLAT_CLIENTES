/* =====================================================================
   FLYNOW GESTÃO — Tela: Admin Flynow · Painel (Etapa 6.1)
   ---------------------------------------------------------------------
   KPIs básicos, calculados só a partir de companies.status — nada de
   MRR, churn, ticket médio, inadimplência ou trial aqui: esses dependem
   da tabela de assinaturas (subscriptions), que é escopo da Etapa 6.2.
   Mostrar esses números agora seria inventar dado que ainda não existe.
   ===================================================================== */
function renderAdminDashboard(root){
  const admin = AdminStore.get();
  const kpis = AdminStore.kpisBasicos();
  const semPlano = admin.companies.filter(c=>!c.planId).length;

  root.innerHTML = `
    <div class="note-box info">
      <span class="icon">🛡️</span>
      <span>Painel exclusivo da equipe FLYNOW Consultoria. Os indicadores abaixo são os que já dá para calcular nesta etapa (6.1). MRR, churn, inadimplência e trial dependem da camada de assinaturas — entram na próxima sub-etapa (6.2) e não aparecem aqui para não apresentar números que ainda não existem de verdade.</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-tile highlight">
        <div class="lbl">Empresas cadastradas</div>
        <div class="val">${fmtNum(kpis.totalEmpresas)}</div>
      </div>
      <div class="kpi-tile">
        <div class="lbl">Ativas</div>
        <div class="val">${fmtNum(kpis.porStatus.ativa||0)}</div>
      </div>
      <div class="kpi-tile warn">
        <div class="lbl">Em teste</div>
        <div class="val">${fmtNum(kpis.porStatus.teste||0)}</div>
        <div class="sub">status = "teste"</div>
      </div>
      <div class="kpi-tile">
        <div class="lbl">Inativas</div>
        <div class="val">${fmtNum(kpis.porStatus.inativa||0)}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Empresas por plano</h2>
        <p>Quantas empresas estão atribuídas a cada plano comercial hoje.</p>
      </div>
      <table class="data-table">
        <thead><tr><th>Plano</th><th class="num">Valor mensal</th><th class="num">Empresas</th></tr></thead>
        <tbody>
          ${admin.plans.map(p=>{
            const qtd = admin.companies.filter(c=>c.planId===p.id).length;
            return `<tr>
              <td data-label="Plano">${escapeHtml(p.nome)}${!p.ativo?' <span class="badge badge-neutro">inativo</span>':''}</td>
              <td data-label="Valor mensal" class="num">${fmtBRL(p.valorMensal)}</td>
              <td data-label="Empresas" class="num">${qtd}</td>
            </tr>`;
          }).join('')}
          <tr>
            <td data-label="Plano"><i>Sem plano atribuído</i></td>
            <td data-label="Valor mensal" class="num">—</td>
            <td data-label="Empresas" class="num">${semPlano}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Total de usuários cadastrados (todas as empresas): <b>${fmtNum(kpis.totalUsuarios)}</b></p>
      <div class="actions">
        <button class="btn btn-secondary" onclick="App.navigate('admin-empresas')">Ver empresas</button>
        <button class="btn btn-secondary" onclick="App.navigate('admin-planos')">Gerenciar planos</button>
      </div>
    </div>
  `;
}
