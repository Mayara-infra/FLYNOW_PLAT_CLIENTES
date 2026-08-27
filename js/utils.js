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
function escapeHtml(str){
  if(str==null) return '';
  return String(str).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
