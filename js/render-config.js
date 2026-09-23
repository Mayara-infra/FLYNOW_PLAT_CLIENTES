/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Configurações
   ===================================================================== */
function renderConfig(root){
  const state = Store.get();
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Dados da empresa</h2></div>
      <div class="form-grid">
        <div class="field">
          <label>Nome da empresa</label>
          <input type="text" id="cfg_empresa" value="${escapeHtml(state.meta.empresa)}" placeholder="Ex: Donana Lanchonete e Espetaria" onchange="Store.updateMeta({empresa:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <label>Faturamento médio mensal <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cfg_faturamento" value="${state.meta.faturamentoMedioMensal??''}" placeholder="0,00" onchange="Store.updateMeta({faturamentoMedioMensal: this.value===''?null:parseFloat(this.value)});showToast('Salvo.');App.atualizarBadges();"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Usado apenas no card do Dashboard, como referência.</span></span>
        </div>
        <div class="field">
          <label>Segmento do negócio <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <select id="cfg_segmento" onchange="Store.updateMeta({segmentoNegocio: this.value||null});showToast('Salvo.');App.rerender();">
            <option value="">Não informado</option>
            ${SEGMENTOS_NEGOCIO.map(s=>`<option value="${s.id}" ${state.meta.segmentoNegocio===s.id?'selected':''}>${escapeHtml(s.nome)}</option>`).join('')}
          </select>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Usado pela Análise FLYNOW (no Dashboard) para acrescentar dicas gerais do segmento — nunca muda nenhum cálculo financeiro.</span></span>
        </div>
        <div class="field">
          <label>Valor em caixa <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cfg_saldoInicialCaixa" value="${state.meta.saldoInicialCaixa??''}" placeholder="0,00" onchange="Store.updateMeta({saldoInicialCaixa: this.value===''?null:parseFloat(this.value)});showToast('Salvo.');App.rerender();"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">O valor que a empresa já tinha em caixa na data em que começou a usar o sistema. Informe uma única vez — a partir da data ao lado, o card "Valor em caixa" do Dashboard passa a somar este valor a tudo que entrou e saiu desde então, sempre atualizado para hoje (esse card não muda com o filtro de mês/ano do Dashboard, diferente de Faturamento e Gastos).</span></span>
        </div>
        <div class="field">
          <label>Data do valor em caixa</label>
          <input type="date" id="cfg_saldoInicialData" value="${state.meta.saldoInicialData||''}" onchange="Store.updateMeta({saldoInicialData: this.value||null});showToast('Salvo.');App.rerender();">
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Personalizar menu</h2><p>Oculte da barra lateral as abas que você não usa — pode reexibir qualquer uma a qualquer momento, aqui mesmo. Vale só para o seu menu completo; o menu do Atendente de caixa não muda.</p>${(state.meta.abasOcultas||[]).length>0 ? `<div class="actions"><button class="btn btn-secondary btn-sm" onclick="reexibirTodasAbasMenu()">Reexibir todas (${state.meta.abasOcultas.length})</button></div>` : ''}</div>
      <div class="form-grid cols-3" style="row-gap:6px;">
        ${_config_itensMenuHideable().map(item=>{
          const oculta = (state.meta.abasOcultas||[]).includes(item.rota);
          return `
          <label style="display:flex;align-items:center;gap:8px;font-weight:400;">
            <input type="checkbox" id="cfg_aba_${item.rota}" ${oculta?'':'checked'} onchange="alternarAbaMenu('${item.rota}', this.checked)">
            <span>${item.ic} ${escapeHtml(item.label)}</span>
          </label>
        `;}).join('')}
      </div>
      <p class="small-muted" style="margin-top:10px;">"Dashboard" e "Configurações Gerais" sempre ficam visíveis — é por aqui que você reabre qualquer aba escondida.</p>
    </div>

    <div class="card">
      <div class="card-header"><h2>Sobre o cálculo</h2></div>
      <p class="small-muted">A fórmula de precificação usada nesta versão é provisória. Veja os detalhes e onde ela está no código.</p>
      <button class="btn btn-secondary" onclick="Modal.open('modalFormula')">Ver detalhes da fórmula</button>
    </div>

    <div class="card">
      <div class="card-header"><h2>Backup dos dados</h2><p>Seus dados agora ficam salvos no banco de dados da FLYNOW (não apenas neste navegador). Ainda assim, é uma boa prática baixar um backup local de vez em quando.</p></div>
      <div class="actions" style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-secondary" onclick="baixarBackupJSON()">⬇️ Baixar backup (.json)</button>
      </div>
      <p class="small-muted" style="margin-top:10px;">A restauração de backup a partir de um arquivo .json está temporariamente indisponível nesta etapa — como os dados agora vivem no banco (não só no navegador), restaurar um backup exige um fluxo próprio para não sobrescrever dados de forma silenciosa. Isso será adicionado em uma etapa futura.</p>
    </div>

    <div class="card">
      <div class="card-header"><h2>Importar dados de uma planilha</h2><p>Já usava a planilha padrão da FLYNOW (Cadastros, Entradas/Saídas por mês, Clientes, Caixinhas) antes de vir pro sistema? Suba o arquivo aqui e o FLYNOW GESTÃO reconhece o modelo e traz os dados de uma vez, com uma conferência antes de confirmar.</p></div>
      <button class="btn btn-secondary" onclick="abrirImportarPlanilhaFlynow()">⬆️ Importar planilha</button>
    </div>

    <div class="card">
      <div class="card-header"><h2>Zona de risco</h2></div>
      <p class="small-muted">Isso apaga todos os insumos, fichas técnicas, custos fixos, taxas e notificações desta empresa no banco de dados. Não pode ser desfeito — faça um backup antes.</p>
      <button class="btn btn-ghost" onclick="resetarSistema()">Apagar todos os dados desta empresa</button>
    </div>

    <div class="card">
      <div class="card-header"><h2>Sobre esta versão</h2></div>
      <p class="small-muted">FLYNOW GESTÃO — Etapa 1 (login + empresa + banco de dados). Seus dados agora ficam salvos com segurança em um banco de dados, vinculados à sua empresa, protegidos por login — e não se perdem ao fechar o navegador. O módulo de precificação usado aqui é o mesmo de antes; os próximos módulos (entradas, saídas, clientes, vendas, metas...) serão adicionados nas próximas etapas.</p>
    </div>
  `;
}

/* ---------------- Personalizar menu (Fase 4, parte 48) ---------------- */

/**
 * Monta a lista de itens do menu que podem ser ocultados: um por ROTA
 * única (não por item de menu) — "fichas", por exemplo, aparece duas
 * vezes em NAV_GROUPS (como "Produtos" em Estoque e como "Fichas
 * Técnicas" em Precificação, ver comentário em js/app.js), então ocultar
 * essa rota aqui esconde os dois atalhos de uma vez, não só um. Usa o
 * rótulo/ícone da PRIMEIRA vez que a rota aparece em NAV_GROUPS (a ordem
 * do array já é a ordem "oficial" pedida pela usuária pro menu). Nunca
 * inclui "dashboard" nem "config" — ver Store.alternarAbaOculta.
 */
function _config_itensMenuHideable(){
  const vistos = new Set(['dashboard','config']);
  const itens = [];
  NAV_GROUPS.forEach(grupo=>{
    grupo.items.forEach(item=>{
      if(vistos.has(item.rota)) return;
      vistos.add(item.rota);
      itens.push(item);
    });
  });
  return itens;
}

/** Checkbox marcado = aba visível; desmarcado = aba oculta. */
function alternarAbaMenu(rota, visivel){
  Store.alternarAbaOculta(rota, !visivel);
  App.montarMenu();
  App.rerender();
  showToast(visivel ? 'Aba reexibida no menu.' : 'Aba ocultada do menu.');
}

function reexibirTodasAbasMenu(){
  Store.reexibirTodasAbas();
  App.montarMenu();
  App.rerender();
  showToast('Todas as abas foram reexibidas.');
}

function baixarBackupJSON(){
  const dados = Store.exportarJSON();
  const blob = new Blob([dados], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dataStr = new Date().toISOString().substring(0,10);
  a.href = url; a.download = `flynow-gestao-backup-${dataStr}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Backup baixado.');
}

function resetarSistema(){
  if(!confirmar('Tem certeza? Todos os dados cadastrados desta empresa serão apagados permanentemente do banco de dados.')) return;
  if(!confirmar('Última confirmação: apagar tudo mesmo?')) return;
  Store.resetarTudo();
  showToast('Todos os dados desta empresa foram apagados.');
  App.navigate('dashboard');
}
