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
