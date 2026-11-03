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
          <input type="text" id="cfg_empresa" value="${escapeHtml(state.meta.empresa)}" placeholder="Ex: Donana Lanchonete e Espetaria" onchange="Store.updateMeta({empresa:this.value});App.atualizarMarcaSidebar();showToast('Salvo.');">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Aparece também na barra lateral do sistema, como título — no lugar de "FLYNOW GESTÃO".</span></span>
        </div>

        <!-- Fase 4, parte 79 — pedido da Mayara: "no lugar da logo da flynow
             fique a logo do cliente, que ele coloque nas configurações".
             Diferente da logo da vitrine pública (Cadastros → Catálogo):
             esta é a marca do sistema em si (barra lateral), aparece pra
             qualquer empresa, use ela o Catálogo Online ou não. -->
        <div class="field" style="grid-column:1/-1;">
          <label>Logo da empresa na barra lateral <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            ${state.meta.logoSistemaUrl
              ? `<img src="${escapeHtml(state.meta.logoSistemaUrl)}" alt="Logo atual" style="height:40px;max-width:160px;object-fit:contain;border-radius:8px;background:#fff;border:1px solid var(--borda);padding:4px 8px;">`
              : `<div style="display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:8px;background:var(--acento-100);font-size:18px;">🖼️</div>`}
            <input type="file" id="cfg_uploadLogoSistema" accept="image/*" onchange="_config_subirLogoSistema(this)" style="max-width:240px;">
            ${state.meta.logoSistemaUrl ? `<button type="button" class="btn btn-ghost btn-sm" onclick="_config_removerLogoSistema()">Remover logo</button>` : ''}
          </div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Substitui a logo da FLYNOW no topo da barra lateral pela logo do seu negócio. Sem logo cadastrada, continua mostrando a logo padrão da FLYNOW. JPG ou PNG, de preferência com fundo transparente.</span></span>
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
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cfg_saldoInicialCaixa" value="${state.meta.saldoInicialCaixa??''}" placeholder="0,00" onchange="_cfgAtualizarSaldoInicialCaixa(this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Quanto você tem em caixa na data ao lado — vira o "ponto de partida" do card "Valor em caixa" do Dashboard. Entradas e Saídas lançadas DEPOIS desse dia sempre atualizam o número sozinhas. As de ANTES desse dia não entram (já estavam contadas no valor digitado aqui). No PRÓPRIO dia: as que você lançar depois de salvar aqui entram normalmente; as que já existiam antes de você salvar não entram.</span></span>
        </div>
        <div class="field">
          <label>Data do valor em caixa</label>
          <input type="date" id="cfg_saldoInicialData" value="${state.meta.saldoInicialData||''}" onchange="Store.updateMeta({saldoInicialData: this.value||null, saldoInicialAtualizadoEm:null});showToast('Salvo.');App.rerender();">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">A partir de quando esse valor vale. O "Valor em caixa" do Dashboard soma a essa base as Entradas/Saídas lançadas DEPOIS dessa data — então, se você atualizar o valor hoje, deixe a data de hoje (ou a data em que você de fato conferiu o caixa). Editar a data aqui manualmente (sem reeditar o valor) volta a excluir tudo do mesmo dia, pra ficar seguro.</span></span>
        </div>

        <!-- Fase 4, parte 87 — pedido da Mayara (redesign do PDF de orçamento):
             "que venha com os dados da empresa (nome, CNPJ, endereço,
             vendedor). esses dados podem ficar nas configurações nos dados
             da empresa." CNPJ + endereço só aparecem no cabeçalho do PDF de
             orçamento (ver js/export-pdf.js) — nada obrigatório aqui, tudo
             opcional. -->
        <div class="field" style="grid-column:1/-1;">
          <label>CNPJ <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <input type="text" id="cfg_cnpj" value="${escapeHtml(state.meta.cnpj)}" placeholder="00.000.000/0000-00" onchange="Store.updateMeta({cnpj:this.value});showToast('Salvo.');">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Aparece no cabeçalho do PDF de orçamento (Vendas), junto com o endereço da empresa.</span></span>
        </div>
        <div class="field" style="grid-column:1/-1;">
          <label>Endereço da empresa <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        </div>
        <div class="field" style="grid-column:1/-1;">
          <input type="text" id="cfg_enderecoRua" value="${escapeHtml(state.meta.enderecoRua)}" placeholder="Rua / Logradouro" onchange="Store.updateMeta({enderecoRua:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoNumero" value="${escapeHtml(state.meta.enderecoNumero)}" placeholder="Número" onchange="Store.updateMeta({enderecoNumero:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoComplemento" value="${escapeHtml(state.meta.enderecoComplemento)}" placeholder="Complemento" onchange="Store.updateMeta({enderecoComplemento:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoBairro" value="${escapeHtml(state.meta.enderecoBairro)}" placeholder="Bairro" onchange="Store.updateMeta({enderecoBairro:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoCidade" value="${escapeHtml(state.meta.enderecoCidade)}" placeholder="Cidade" onchange="Store.updateMeta({enderecoCidade:this.value});showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoEstado" maxlength="2" style="text-transform:uppercase;" value="${escapeHtml(state.meta.enderecoEstado)}" placeholder="UF" onchange="Store.updateMeta({enderecoEstado:this.value.toUpperCase()});this.value=this.value.toUpperCase();showToast('Salvo.');">
        </div>
        <div class="field">
          <input type="text" id="cfg_enderecoCep" value="${escapeHtml(state.meta.enderecoCep)}" placeholder="CEP" onchange="Store.updateMeta({enderecoCep:this.value});showToast('Salvo.');">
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

/* ---------------- Logo da empresa na barra lateral (Fase 4, parte 79) ----------------
   Pedido da Mayara: "no lugar da logo da flynow fique a logo do cliente,
   que ele coloque nas configurações. Onde tem FLYNOW GESTÃO fique o nome
   do cliente e o onde tem o nome do cliente fique flynow gestão." A troca
   de textos é feita direto no HTML (ver index.html) + App.atualizarMarcaSidebar
   (chamada no login e sempre que a logo/nome mudam aqui); esta logo é
   separada da logo da vitrine pública (Cadastros → Catálogo). */
/* Fase 4, parte 96 — pedido da Mayara: o "Valor em caixa" virou um "ponto
   de partida" (ver Calc.valorEmCaixaAtual) — a data cadastrada ao lado
   agora DEFINE a partir de quando novos lançamentos entram na conta. Se a
   usuária atualizasse o valor mas esquecesse de também atualizar a data,
   o sistema reintroduziria o bug original (contaria de novo lançamentos
   que ela já tinha somado na cabeça ao digitar o novo valor). Por isso,
   sempre que ela digita um novo "Valor em caixa", a data é carimbada
   automaticamente com hoje — ela ainda pode editar a data manualmente
   depois, se quiser um ponto de partida diferente de hoje.

   Fase 4, parte 98 — ela reportou de volta: "dei uma saida e nao atualizou
   o caixa" — tanto o ponto de partida quanto a saída foram no MESMO dia.
   Pra resolver isso sem reabrir o bug original, também carimbamos o
   HORÁRIO exato (`saldoInicialAtualizadoEm`), não só a data — ver
   Calc.valorEmCaixaAtual: lançamentos do mesmo dia só entram se foram
   criados DEPOIS desse horário salvo aqui. */
function _cfgAtualizarSaldoInicialCaixa(valorDigitado){
  const vazio = valorDigitado === '';
  const agora = new Date();
  const hojeISO = `${agora.getFullYear()}-${String(agora.getMonth()+1).padStart(2,'0')}-${String(agora.getDate()).padStart(2,'0')}`;
  Store.updateMeta({
    saldoInicialCaixa: vazio ? null : parseFloat(valorDigitado),
    saldoInicialData: vazio ? null : hojeISO,
    saldoInicialAtualizadoEm: vazio ? null : agora.toISOString()
  });
  showToast('Salvo.');
  App.rerender();
}

async function _config_subirLogoSistema(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const r = await Store.uploadLogoSistema(file);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender(); // App.render() chama atualizarMarcaSidebar() sozinho.
  showToast('Logo enviada.');
}

function _config_removerLogoSistema(){
  if(!confirmar('Remover a logo da barra lateral? Volta a mostrar a logo padrão da FLYNOW.')) return;
  Store.removerLogoSistema();
  App.rerender(); // App.render() chama atualizarMarcaSidebar() sozinho.
  showToast('Logo removida.');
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
