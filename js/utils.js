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
