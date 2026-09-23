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

    <div class="card catalogo-config-card">
      <div class="card-header card-header-colapsavel" onclick="toggleConfigCatalogoColapsado()">
        <h2>Catálogo Online <span class="card-header-chevron">${_configCatalogoColapsado() ? '▸' : '▾'}</span></h2>
        <p>Uma vitrine pública (sem login) com os produtos marcados como "Visível no catálogo" em Fichas Técnicas. O cliente escolhe os itens e o tamanho, e o pedido é enviado pronto pelo WhatsApp — não há pagamento nem checkout dentro do sistema.</p>
      </div>
      ${_configCatalogoColapsado() ? '' : `
      <div class="form-grid">
        <div class="field" style="display:flex;align-items:center;gap:8px;">
          <input type="checkbox" id="cfg_catalogoAtivo" style="width:18px;height:18px;" ${state.meta.catalogoAtivo?'checked':''} onchange="Store.updateMeta({catalogoAtivo:this.checked});showToast(this.checked?'Catálogo ativado.':'Catálogo desativado.');App.rerender();">
          <label for="cfg_catalogoAtivo" style="margin:0;">Ativar catálogo online</label>
        </div>
        <div class="field">
          <label>Identificador da loja (slug)</label>
          <input type="text" id="cfg_catalogoSlug" value="${escapeHtml(state.meta.catalogoSlug||'')}" placeholder="Ex: minha-loja" onchange="_catalogo_salvarSlug(this)">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Usado no link do catálogo. Só letras minúsculas, números e hífen — sem espaço ou acento.</span></span>
        </div>
        <div class="field">
          <label>WhatsApp para receber os pedidos</label>
          <input type="text" id="cfg_whatsappCatalogo" value="${escapeHtml(state.meta.whatsappCatalogo||'')}" placeholder="Ex: 5585999999999 (DDI + DDD + número)" onchange="_catalogo_salvarWhatsapp(this)">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Só números, com o 55 do Brasil na frente. É pra este número que o botão "Fazer pedido" da vitrine envia a mensagem.</span></span>
        </div>

        <div class="field" style="grid-column:1/-1;">
          <label>Logo da loja <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            ${state.meta.catalogoLogoUrl
              ? `<img src="${escapeHtml(state.meta.catalogoLogoUrl)}" class="catalogo-logo-preview" alt="Logo atual">`
              : `<div class="catalogo-logo-preview" style="display:flex;align-items:center;justify-content:center;font-size:22px;">🖼️</div>`}
            <input type="file" id="cfg_uploadLogo" accept="image/*" onchange="_catalogo_subirLogo(this)" style="max-width:240px;">
            ${state.meta.catalogoLogoUrl ? `<button type="button" class="btn btn-ghost btn-sm" onclick="_catalogo_removerLogo()">Remover logo</button>` : ''}
          </div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">JPG ou PNG, de preferência com fundo transparente. Aparece no topo da vitrine pública. Requer o bucket "produtos-fotos" configurado no Supabase (ver sql/025) — o mesmo já usado pelas fotos dos produtos.</span></span>
        </div>

        <div class="field">
          <label>Cor principal da vitrine</label>
          <div class="catalogo-cor-campo">
            <input type="color" id="cfg_corPrimaria" value="${state.meta.catalogoCorPrimaria || '#211F33'}" onchange="_catalogo_salvarCor('catalogoCorPrimaria', this.value)">
            <span class="small-muted">${state.meta.catalogoCorPrimaria ? escapeHtml(state.meta.catalogoCorPrimaria) : 'padrão FLYNOW'}</span>
            ${state.meta.catalogoCorPrimaria ? `<button type="button" class="btn-icon" title="Usar cor padrão" onclick="_catalogo_resetarCor('catalogoCorPrimaria')">↺</button>` : ''}
          </div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Cor do fundo do cabeçalho da vitrine.</span></span>
        </div>
        <div class="field">
          <label>Cor de destaque da vitrine</label>
          <div class="catalogo-cor-campo">
            <input type="color" id="cfg_corSecundaria" value="${state.meta.catalogoCorSecundaria || '#6E74B0'}" onchange="_catalogo_salvarCor('catalogoCorSecundaria', this.value)">
            <span class="small-muted">${state.meta.catalogoCorSecundaria ? escapeHtml(state.meta.catalogoCorSecundaria) : 'padrão FLYNOW'}</span>
            ${state.meta.catalogoCorSecundaria ? `<button type="button" class="btn-icon" title="Usar cor padrão" onclick="_catalogo_resetarCor('catalogoCorSecundaria')">↺</button>` : ''}
          </div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Cor dos botões, preços e tamanhos selecionados na vitrine.</span></span>
        </div>

        ${state.meta.catalogoAtivo && state.meta.catalogoSlug ? `
        <div class="field" style="grid-column:1/-1;">
          <label>Link do catálogo (compartilhe no Instagram, WhatsApp etc.)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="cfg_linkCatalogo" readonly value="${escapeHtml(_catalogo_urlPublica(state.meta.catalogoSlug))}" style="flex:1;min-width:220px;background:var(--acento-100);">
            <button type="button" class="btn btn-secondary btn-sm" onclick="_catalogo_copiarLink()">🔗 Copiar link</button>
            <a class="btn btn-secondary btn-sm" href="${escapeHtml(_catalogo_urlPublica(state.meta.catalogoSlug))}" target="_blank" rel="noopener">Abrir catálogo</a>
          </div>
        </div>` : `
        <div class="field" style="grid-column:1/-1;">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">${!state.meta.catalogoAtivo ? 'Ative o catálogo acima' : 'Defina um identificador (slug) acima'} para gerar o link público.</span></span>
        </div>`}
      </div>`}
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

/* Fase 4, parte 50 — pedido da usuária: o card "Catálogo Online" (muitos
 * campos: ativar, slug, WhatsApp, logo, cores, link) virou uma seção
 * retrátil, igual à setinha que já existe nos grupos do menu lateral
 * (App._grupoColapsado/toggleNavGrupo) — mesmo padrão: guardado no
 * localStorage do navegador (preferência de tela, não dado da empresa),
 * começa RECOLHIDO por padrão (deixa a tela de Configurações mais limpa
 * pra quem não mexe nisso todo dia) e lembra a escolha entre visitas. */
function _configCatalogoColapsado(){
  try{ return localStorage.getItem('flynow_config_catalogo_colapsado') !== '0'; }
  catch(e){ return true; }
}

function toggleConfigCatalogoColapsado(){
  const novoColapsado = !_configCatalogoColapsado();
  try{ localStorage.setItem('flynow_config_catalogo_colapsado', novoColapsado ? '1' : '0'); }
  catch(e){ /* ignora — só não lembra na próxima visita */ }
  App.rerender();
}

/* ---------------- Catálogo Online — Etapa C/D ---------------- */

/** Monta a URL pública da vitrine a partir do slug — usada só pra exibir/copiar
 * (a página catalogo.html lê o slug direto da URL). Usa location.pathname (nunca
 * location.hash) de propósito: o app usa rotas com "#/..." (ex: "#/config") pra
 * navegar por dentro da tela de login — se essa função usasse location.href
 * direto, o link ficaria ".../#/catalogo.html?empresa=..." (dentro do roteador
 * da própria SPA, que não conhece essa rota) em vez de um link pra a página
 * catalogo.html de verdade. */
function _catalogo_urlPublica(slug){
  const dir = location.pathname.replace(/[^/]*$/, ''); // mantém só até a última "/", tira "index.html" (se houver) e qualquer rota
  return `${location.origin}${dir}catalogo.html?empresa=${encodeURIComponent(slug)}`;
}

/** "Doce & Cia 2" -> "doce-cia-2": só letras minúsculas, números e hífen, sem espaço/acento. */
function _catalogo_normalizarSlug(valor){
  return (valor||'')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // remove acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function _catalogo_salvarSlug(input){
  const slug = _catalogo_normalizarSlug(input.value);
  input.value = slug;
  Store.updateMeta({catalogoSlug: slug || null});
  showToast(slug ? 'Salvo.' : 'Identificador removido.');
  App.rerender();
}

/** Guarda só dígitos (com DDI) — é o formato que o link wa.me exige. */
function _catalogo_salvarWhatsapp(input){
  const numero = (input.value||'').replace(/\D+/g, '');
  input.value = numero;
  Store.updateMeta({whatsappCatalogo: numero});
  showToast('Salvo.');
}

async function _catalogo_copiarLink(){
  const input = document.getElementById('cfg_linkCatalogo');
  if(!input) return;
  try{
    await navigator.clipboard.writeText(input.value);
  }catch(e){
    input.select();
    document.execCommand('copy');
  }
  showToast('Link copiado.');
}

/** Envia a logo escolhida pra vitrine pública (bucket "produtos-fotos", ver Store.uploadLogoEmpresa). */
async function _catalogo_subirLogo(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const r = await Store.uploadLogoEmpresa(file);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  showToast('Logo enviada.');
}

function _catalogo_removerLogo(){
  if(!confirmar('Remover a logo da vitrine?')) return;
  Store.removerLogoEmpresa();
  App.rerender();
  showToast('Logo removida.');
}

/** Salva a cor escolhida (hex, do <input type="color">) — campo é "catalogoCorPrimaria" ou "catalogoCorSecundaria". */
function _catalogo_salvarCor(campo, valorHex){
  Store.updateMeta({[campo]: valorHex});
  App.rerender();
  showToast('Salvo.');
}

/** Volta o campo de cor pro padrão da FLYNOW (grava null — a vitrine então usa o gradiente padrão). */
function _catalogo_resetarCor(campo){
  Store.updateMeta({[campo]: null});
  App.rerender();
  showToast('Cor padrão restaurada.');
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
