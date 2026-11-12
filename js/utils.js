/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Utilidades compartilhadas (formatação, toast)
   ===================================================================== */

function fmtBRL(v){
  const n = Number(v);
  return (isFinite(n) ? n : 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
}
function fmtPct(v, casas=1){
  const n = Number(v);
  return (isFinite(n) ? n : 0).toLocaleString('pt-BR', {minimumFractionDigits:casas, maximumFractionDigits:casas}) + '%';
}
function fmtData(iso){
  if(!iso) return '—';
  try{ return new Date(iso).toLocaleDateString('pt-BR'); }catch(e){ return '—'; }
}
function fmtNum(v, casas=0){
  const n = Number(v);
  return (isFinite(n) ? n : 0).toLocaleString('pt-BR', {minimumFractionDigits:casas, maximumFractionDigits:casas});
}
/* Fase 4, parte 86 — endereço completo do cliente (cadastro de Clientes),
   usado na tela do orçamento e no PDF gerado pra enviar ao cliente. Todos os
   campos são opcionais; monta só com o que existir e devolve '' se não tiver
   nenhum (pra quem chama poder decidir se esconde a linha toda). */
function formatarEnderecoCliente(cliente){
  if(!cliente) return '';
  const rua = (cliente.enderecoRua||'').trim();
  const numero = (cliente.enderecoNumero||'').trim();
  const complemento = (cliente.enderecoComplemento||'').trim();
  const bairro = (cliente.enderecoBairro||'').trim();
  const cidade = (cliente.enderecoCidade||'').trim();
  const estado = (cliente.enderecoEstado||'').trim();
  const cep = (cliente.enderecoCep||'').trim();

  const linha1Partes = [];
  if(rua) linha1Partes.push(numero ? `${rua}, ${numero}` : rua);
  else if(numero) linha1Partes.push(numero);
  if(complemento) linha1Partes.push(complemento);
  const linha1 = linha1Partes.join(' - ');

  const linha2Partes = [];
  if(bairro) linha2Partes.push(bairro);
  if(cidade || estado) linha2Partes.push([cidade, estado].filter(Boolean).join(' - '));
  const linha2 = linha2Partes.join(', ');

  const partesFinais = [linha1, linha2, cep ? `CEP ${cep}` : ''].filter(Boolean);
  return partesFinais.join(', ');
}
function escapeHtml(str){
  if(str==null) return '';
  return String(str).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
/**
 * Paleta de cores clarinhas para diferenciar categorias visualmente (pedido
 * da usuária: "cada categoria fique em uma cor diferente, tons claros").
 * A cor é escolhida por um hash determinístico do nome da categoria — a
 * mesma categoria sempre cai na mesma cor, em qualquer tela, sem precisar
 * guardar/cadastrar cor nenhuma.
 */
const _PALETA_CORES_CATEGORIA = [
  {bg:'#FDEDED', tx:'#8A2323'},
  {bg:'#E9F2FD', tx:'#1D5FA8'},
  {bg:'#E9F9EF', tx:'#1B7A43'},
  {bg:'#FDF3E3', tx:'#8A5A0E'},
  {bg:'#F3EAFB', tx:'#6B3FA0'},
  {bg:'#FFF6E0', tx:'#8A6D00'},
  {bg:'#E4F7F7', tx:'#0F6E6E'},
  {bg:'#FDEAF3', tx:'#9C2A63'},
  {bg:'#EFF3E0', tx:'#5A6B0E'},
  {bg:'#EAEFFB', tx:'#37448A'}
];
function corCategoria(nome){
  const s = String(nome==null?'':nome);
  let hash = 0;
  for(let i=0;i<s.length;i++){ hash = (hash*31 + s.charCodeAt(i)) >>> 0; }
  return _PALETA_CORES_CATEGORIA[hash % _PALETA_CORES_CATEGORIA.length];
}
function showToast(msg, tipo){
  const t = document.getElementById('toast');
  if(!t) return;
  t.textContent = msg;
  t.className = 'toast show' + (tipo==='erro' ? ' toast-erro' : '');
  clearTimeout(t._timer);
  t._timer = setTimeout(()=>{ t.className='toast'; }, 3200);
}
function confirmar(msg){
  return window.confirm(msg);
}
/** Pequeno helper para ler valores numéricos de inputs com segurança. */
function numInput(id){
  const el = document.getElementById(id);
  if(!el) return 0;
  const v = parseFloat(el.value);
  return isNaN(v) ? 0 : v;
}
function txtInput(id){
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

/**
 * Ajuste — pedido da usuária: "todas as abas que tenham uma lista grande
 * tenham a opção de pesquisar e que todas fiquem em ordem alfabética."
 * Produtos e Insumos já tinham esse padrão (busca ignorando acentos +
 * ordenação alfabética pt-BR), cada um com sua própria cópia da lógica
 * (ver render-fichas.js/render-insumos.js) — mantidas como estão, sem
 * mexer em código já funcionando e testado. Estas duas funções
 * generalizam o MESMO padrão para as demais telas novas, evitando
 * reescrever a lógica em cada arquivo.
 */
function semAcento(t){
  return (t==null ? '' : String(t)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
}
/**
 * Filtra `lista` pelo texto de `busca` (ignorando acentos/maiúsculas) e
 * ordena alfabeticamente (pt-BR). `campo` pode ser o nome de uma
 * propriedade do item (ex: 'nome') ou uma função (item)=>string, para
 * telas sem um único campo "nome" (ex: Custos Fixos, que usa categoria +
 * descrição juntos).
 */
function filtrarOrdenarPorNome(lista, busca, campo){
  const chave = campo || 'nome';
  const valorDe = typeof chave === 'function' ? chave : (item)=> item ? item[chave] : '';
  const b = semAcento(busca);
  return (lista||[])
    .filter(item => !b || semAcento(valorDe(item)).includes(b))
    .sort((a, b2) => (valorDe(a)||'').localeCompare(valorDe(b2)||'', 'pt-BR', {sensitivity:'base'}));
}

/**
 * Etapa 7.2 — busca simples para listas de seleção (Vendas, Insumo em
 * Ficha Técnica): filtra as <option> de um <select> pelo texto digitado,
 * escondendo (não removendo) as que não batem — mesma técnica já usada
 * desde a Etapa 4 no seletor de insumo dentro da Ficha Técnica, só
 * generalizada aqui para reaproveitar em qualquer tela. Cada <option>
 * precisa de um atributo data-busca com o texto já em minúsculas.
 */
function filtrarSelectPorTexto(inputEl, selectId){
  const termo = (inputEl.value || '').toLowerCase();
  const select = document.getElementById(selectId);
  if(!select) return;
  Array.from(select.options).forEach(op=>{
    const texto = op.dataset.busca || op.textContent.toLowerCase();
    op.style.display = texto.includes(termo) ? '' : 'none';
  });
}
/** Formas de pagamento — usadas em Entradas e Saídas (Etapa 2). Lista fixa,
 * baseada nos indicadores de "formas de pagamento" da metodologia FLYNOW. */
const FORMAS_PAGAMENTO = ['Dinheiro','PIX','Cartão de débito','Cartão de crédito','Boleto','Transferência','Fiado / a prazo','Outra'];

/* =====================================================================
   PAGAMENTO DIVIDIDO EM MAIS DE UMA FORMA — pedido da Mayara: "Nas
   entradas, as vezes o cliente paga em duas ou mais formas de pagamento,
   adiciona um campos para caso isso ocorra." Confirmado com ela (duas
   perguntas): (1) o VALOR é dividido entre as formas (não é só marcar
   várias formas sem valor — ver README 108); (2) vale nas três telas que
   criam uma venda/entrada: "Nova entrada" (abrirFormLancamento, em
   render-vendas.js), "Nova venda" (abrirFormNovaVenda) e "Aprovar
   orçamento" (abrirAprovarOrcamento), as duas últimas em
   render-orcamentos.js.
   ---------------------------------------------------------------------
   Em vez de duplicar a UI três vezes, este bloco é compartilhado pelas
   três telas — cada uma só chama pagamentoDivididoHtml(prefixo) dentro
   do form (prefixo = 'lc'/'vd'/'oap', o mesmo prefixo usado no id do
   <select> único "Forma de pagamento" daquela tela, ex: lc_formaPagamento)
   e, ao salvar, chama _pagDividido_lerEValidar(prefixo, valorEsperado)
   pra pegar as linhas digitadas já validadas (ou null se a pessoa não
   marcou a opção, ou false se algo não bateu — nesses dois casos quem
   chamou já recebeu o toast de erro, se houver).
   O estado de cada formulário fica em window._pagDividido[prefixo]
   (array de {forma, valor}) — nunca é persistido direto; cada tela só lê
   esse array no momento de salvar.
   ===================================================================== */
window._pagDividido = window._pagDividido || {};

/** HTML do checkbox "pagou em mais de uma forma" + a área (escondida até marcar) com as linhas forma/valor. Chamar dentro do form, logo depois do campo <select id="${prefixo}_formaPagamento">. */
function pagamentoDivididoHtml(prefixo){
  return `
    <div class="field" style="grid-column:1/-1;margin-top:-4px;">
      <label style="display:flex;align-items:center;gap:6px;font-weight:400;cursor:pointer;">
        <input type="checkbox" id="${prefixo}_pagDivididoChk" onchange="_pagDividido_toggle('${prefixo}')" style="width:auto;">
        O cliente pagou em mais de uma forma de pagamento
      </label>
      <div id="${prefixo}_pagDivididoArea" style="display:none;margin-top:8px;"></div>
    </div>
  `;
}
/** Liga/desliga a área de linhas — some com o <select> único (marcado pelo mesmo prefixo) enquanto a divisão estiver ativa, porque nesse caso a forma de pagamento "oficial" vira o resumo das linhas, não uma escolha única. */
function _pagDividido_toggle(prefixo){
  const chk = document.getElementById(prefixo+'_pagDivididoChk');
  const area = document.getElementById(prefixo+'_pagDivididoArea');
  if(!chk || !area) return;
  const selectUnico = document.getElementById(prefixo+'_formaPagamento');
  const campoUnico = selectUnico ? selectUnico.closest('.field') : null;
  if(chk.checked){
    area.style.display = '';
    if(campoUnico) campoUnico.style.display = 'none';
    if(!window._pagDividido[prefixo] || window._pagDividido[prefixo].length===0){
      window._pagDividido[prefixo] = [{forma:'', valor:null},{forma:'', valor:null}];
    }
  }else{
    area.style.display = 'none';
    if(campoUnico) campoUnico.style.display = '';
    window._pagDividido[prefixo] = [];
  }
  _pagDividido_render(prefixo);
}
function _pagDividido_render(prefixo){
  const area = document.getElementById(prefixo+'_pagDivididoArea');
  if(!area) return;
  const linhas = window._pagDividido[prefixo] || [];
  const soma = linhas.reduce((s,l)=>s+(Number(l.valor)||0), 0);
  area.innerHTML = `
    ${linhas.map((l,idx)=>`
      <div style="display:flex;gap:8px;margin-bottom:6px;align-items:center;">
        <select style="flex:1;" onchange="_pagDividido_atualizar('${prefixo}',${idx},'forma',this.value)">
          <option value="">Escolha a forma...</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}" ${l.forma===f?'selected':''}>${f}</option>`).join('')}
        </select>
        <div class="prefix-wrap" style="width:130px;"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${l.valor!=null?l.valor:''}" placeholder="0,00" oninput="_pagDividido_atualizar('${prefixo}',${idx},'valor',this.value)"></div>
        <button type="button" class="btn-icon" title="Remover esta forma" onclick="_pagDividido_removerLinha('${prefixo}',${idx})">🗑️</button>
      </div>
    `).join('')}
    <button type="button" class="btn btn-secondary btn-sm" onclick="_pagDividido_addLinha('${prefixo}')">+ Adicionar forma</button>
    <div class="small-muted" id="${prefixo}_pagDivididoSoma" style="margin-top:6px;">Soma das formas: ${fmtBRL(soma)}</div>
  `;
}
function _pagDividido_addLinha(prefixo){
  (window._pagDividido[prefixo] ||= []).push({forma:'', valor:null});
  _pagDividido_render(prefixo);
}
function _pagDividido_removerLinha(prefixo, idx){
  window._pagDividido[prefixo].splice(idx, 1);
  _pagDividido_render(prefixo);
}
function _pagDividido_atualizar(prefixo, idx, campo, valor){
  const linha = window._pagDividido[prefixo] && window._pagDividido[prefixo][idx];
  if(!linha) return;
  linha[campo] = campo==='valor' ? (valor===''? null : Number(valor)) : valor;
  if(campo==='valor'){
    const somaEl = document.getElementById(prefixo+'_pagDivididoSoma');
    if(somaEl){
      const soma = window._pagDividido[prefixo].reduce((s,l)=>s+(Number(l.valor)||0), 0);
      somaEl.textContent = `Soma das formas: ${fmtBRL(soma)}`;
    }
  }
}
/** Zera o estado de pagamento dividido de um formulário — chamar sempre que a tela é aberta do zero, pra não arrastar linhas de uma abertura anterior do mesmo modal. */
function _pagDividido_reset(prefixo){
  window._pagDividido[prefixo] = [];
}
/**
 * Lê e valida o que foi digitado nas linhas de pagamento dividido de um
 * formulário, no momento de salvar.
 * Devolve:
 *  - null se a pessoa não marcou a opção (comportamento de sempre, com o
 *    <select> único) — quem chamou deve seguir usando a forma de
 *    pagamento única normalmente.
 *  - false se marcou mas algo não é válido (já mostrou o toast de erro,
 *    quem chamou deve só `return` sem salvar nada).
 *  - { formasPagamento, formaPagamentoResumo } quando está tudo certo —
 *    formasPagamento é o array [{forma, valor}] pra persistir junto da
 *    venda/entrada, e formaPagamentoResumo é um texto curto ("Dinheiro +
 *    Cartão de crédito") pra continuar preenchendo o campo de sempre
 *    (forma_pagamento), que nunca deixa de existir — assim toda tela que
 *    já mostra esse campo (lista de Entradas, PDF da venda, etc.) continua
 *    funcionando sem precisar saber que a venda foi dividida.
 */
function _pagDividido_lerEValidar(prefixo, valorEsperado){
  const chk = document.getElementById(prefixo+'_pagDivididoChk');
  if(!chk || !chk.checked) return null;
  const linhas = (window._pagDividido[prefixo] || []).filter(l=>l.forma || l.valor!=null);
  if(linhas.length < 2){
    showToast('Informe ao menos duas formas de pagamento, ou desmarque a opção.', 'erro');
    return false;
  }
  for(const l of linhas){
    if(!l.forma){ showToast('Escolha a forma de pagamento em todas as linhas.', 'erro'); return false; }
    if(l.valor==null || l.valor<=0){ showToast('Informe um valor maior que zero em todas as formas de pagamento.', 'erro'); return false; }
  }
  const soma = linhas.reduce((s,l)=>s+Number(l.valor), 0);
  if(Math.abs(soma - (Number(valorEsperado)||0)) > 0.01){
    showToast(`A soma das formas de pagamento (${fmtBRL(soma)}) precisa ser igual ao valor total (${fmtBRL(valorEsperado)}).`, 'erro');
    return false;
  }
  return {
    formasPagamento: linhas.map(l=>({ forma: l.forma, valor: Number(l.valor) })),
    formaPagamentoResumo: linhas.map(l=>l.forma).join(' + ')
  };
}

/** Nomes dos meses em português, para os seletores de mês (Etapa 2). */
const NOMES_MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

/** Status de ENTREGA da venda (pedido da Mayara — ver sql/051) — separado
 * do status de PAGAMENTO (pago/fiado, que já existia). Usado em
 * render-vendas.js, render-orcamentos.js e render-entradas.js (badge no
 * detalhe/histórico da venda).
 *
 * Ajuste: a Mayara pediu pra trocar "Concluída" por "Finalizada" ("eu
 * preciso da VENDA FINALIZADA, RETIRA O CONCLUIDO") — só o RÓTULO mudou
 * (o valor salvo no banco continua 'concluida', sem precisar de migração
 * nem arriscar dado já gravado; é só o texto que aparece pra ela). */
const VENDA_STATUS_ENTREGA_OPCOES = ['programada','entregue','concluida'];
const VENDA_STATUS_ENTREGA_LABEL = { programada: 'Programada', entregue: 'Entregue', concluida: 'Finalizada' };
const VENDA_STATUS_ENTREGA_BADGE_CLASSE = { programada: 'badge-neutro', entregue: 'badge-info', concluida: 'badge-verde' };
function badgeStatusEntregaVendaHtml(statusEntrega){
  const classe = VENDA_STATUS_ENTREGA_BADGE_CLASSE[statusEntrega] || 'badge-neutro';
  const label = VENDA_STATUS_ENTREGA_LABEL[statusEntrega] || 'Programada';
  return `<span class="badge ${classe}">${escapeHtml(label)}</span>`;
}
/**
 * <select> EDITÁVEL de status de entrega — pedido da Mayara: antes só dava
 * pra escolher na hora de criar a venda, sem jeito de mudar depois; agora
 * ela quer ver e trocar direto nas listas de Vendas e Entradas. Mesmo
 * princípio de _orcamentoStatusSelectHtml (js/render-orcamentos.js): cada
 * tela que usa decide, em `onchangeExpr`, como persistir (sempre via
 * Store.mudarStatusEntregaVenda) e como se re-renderizar depois.
 */
function selectStatusEntregaVendaHtml(statusAtual, onchangeExpr){
  return `<select style="width:auto;" onchange="${onchangeExpr}">
    ${VENDA_STATUS_ENTREGA_OPCOES.map(s=>
      `<option value="${s}" ${statusAtual===s?'selected':''}>${escapeHtml(VENDA_STATUS_ENTREGA_LABEL[s])}</option>`
    ).join('')}
  </select>`;
}

/**
 * Gera um UUID v4 no navegador. Usamos crypto.randomUUID quando disponível
 * (contexto seguro: https/localhost) e um gerador manual como fallback —
 * assim o Store consegue criar o id do registro no momento do cadastro,
 * sem precisar esperar a resposta do banco (mantém a interface síncrona
 * que as telas já usam).
 */
function uuidv4(){
  if(window.crypto && typeof window.crypto.randomUUID === 'function'){
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c=>{
    const r = Math.random()*16|0;
    const v = c==='x' ? r : (r&0x3|0x8);
    return v.toString(16);
  });
}

/**
 * Chama a função de servidor api/criar-usuario.js (Etapa 6.2) — usada
 * tanto pelo Admin Flynow (criar empresa + primeiro usuário) quanto por
 * um Gerente criando um Atendente de caixa na própria empresa.
 *
 * Diferente do resto do Store (que grava otimista e devolve na hora),
 * esta chamada precisa mesmo esperar a resposta do servidor — só ele
 * sabe se o login foi criado com sucesso, então quem chama precisa
 * usar await e tratar o erro (ver render-usuarios.js / render-admin-
 * empresas.js para o padrão de uso).
 *
 * payload: { nome, email, senha, companyId?, papel?, novaEmpresa?:{...} }
 * Retorna { ok:true, userId, companyId, papel } ou lança um Error com
 * a mensagem já pronta para mostrar ao usuário (nunca escondida).
 */
async function chamarApiCriarUsuario(payload){
  const sessao = (await supabaseClient.auth.getSession()).data.session;
  if(!sessao){
    throw new Error('Sua sessão expirou. Recarregue a página e faça login novamente.');
  }
  let resp;
  try{
    resp = await fetch('/api/criar-usuario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessao.access_token}` },
      body: JSON.stringify(payload)
    });
  }catch(e){
    throw new Error('Não foi possível conectar ao servidor agora. Verifique sua internet e tente novamente.');
  }
  let json = {};
  try{ json = await resp.json(); }catch(e){ /* resposta sem corpo — segue com json vazio */ }
  if(!resp.ok){
    throw new Error(json.error || 'Não foi possível concluir o cadastro. Tente novamente.');
  }
  return json;
}

/**
 * Chama a função de servidor api/excluir-usuario.js — irmã de
 * chamarApiCriarUsuario, usada por render-usuarios.js quando o Gerente
 * ou o Admin FLYNOW exclui um usuário (ver comentários em
 * api/excluir-usuario.js para as regras de permissão).
 * payload: { userId }
 */
async function chamarApiExcluirUsuario(payload){
  const sessao = (await supabaseClient.auth.getSession()).data.session;
  if(!sessao){
    throw new Error('Sua sessão expirou. Recarregue a página e faça login novamente.');
  }
  let resp;
  try{
    resp = await fetch('/api/excluir-usuario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessao.access_token}` },
      body: JSON.stringify(payload)
    });
  }catch(e){
    throw new Error('Não foi possível conectar ao servidor agora. Verifique sua internet e tente novamente.');
  }
  let json = {};
  try{ json = await resp.json(); }catch(e){ /* resposta sem corpo — segue com json vazio */ }
  if(!resp.ok){
    throw new Error(json.error || 'Não foi possível excluir o usuário. Tente novamente.');
  }
  return json;
}

/**
 * Chama a função de servidor api/excluir-empresa.js (Fase 4, parte 53) —
 * irmã de chamarApiExcluirUsuario, usada por render-admin-empresas.js
 * quando o Admin FLYNOW exclui uma empresa inteira (só flynow_admin pode;
 * ver comentários em api/excluir-empresa.js para as regras/pré-requisitos
 * — a empresa precisa estar sem nenhum usuário vinculado).
 * payload: { companyId }
 */
async function chamarApiExcluirEmpresa(payload){
  const sessao = (await supabaseClient.auth.getSession()).data.session;
  if(!sessao){
    throw new Error('Sua sessão expirou. Recarregue a página e faça login novamente.');
  }
  let resp;
  try{
    resp = await fetch('/api/excluir-empresa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessao.access_token}` },
      body: JSON.stringify(payload)
    });
  }catch(e){
    throw new Error('Não foi possível conectar ao servidor agora. Verifique sua internet e tente novamente.');
  }
  let json = {};
  try{ json = await resp.json(); }catch(e){ /* resposta sem corpo — segue com json vazio */ }
  if(!resp.ok){
    throw new Error(json.error || 'Não foi possível excluir a empresa. Tente novamente.');
  }
  return json;
}
