/* =====================================================================
   FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes)
   Etapa C (vitrine pública, só leitura) + Etapa D (carrinho + pedido via
   WhatsApp), da análise técnica salva no projeto.

   Página independente (catalogo.html), sem login — não usa Store nem
   Auth. Lê os produtos direto da view pública "vw_catalogo_publico"
   (ver sql/028), que já filtra sozinha por catalogo_ativo/visivel_catalogo
   e nunca expõe estoque exato, custo ou dado interno.

   O carrinho vive só na memória da própria aba (nenhum "localStorage",
   nenhuma tabela nova no banco) — decisão já tomada com a Mayara: nesta
   fase não existe pagamento/checkout online, só uma mensagem pronta pro
   WhatsApp da loja.
   ===================================================================== */

let CATALOGO = { slug: null, empresaNome: '', whatsapp: '', logoUrl: null, corPrimaria: null, corSecundaria: null, produtos: [] };
let _catFiltroCategoria = null;
let _catFiltroTamanho = null;
let _catSelecaoTamanho = {}; // { [fichaId]: tamanho escolhido no card, antes de adicionar ao carrinho }
let _catDetalheAberto = null; // fichaId do produto com o modal de detalhes aberto agora (ou null)
let _catFotoAtivaIndex = 0; // índice da foto em destaque na galeria do modal de detalhes
let carrinho = []; // [{ chave, fichaId, nome, preco, tamanho, qtd, fotoUrl }]

function catToast(msg){
  const el = document.getElementById('catToast');
  if(!el) return;
  el.textContent = msg;
  el.classList.add('mostrar');
  clearTimeout(el._catToastTimer);
  el._catToastTimer = setTimeout(()=>el.classList.remove('mostrar'), 2400);
}

function _catQueryParam(nome){
  return new URLSearchParams(location.search).get(nome);
}

/* _catSb/_catConfigurado existem só pra dar um ponto de indireção testável —
   supabaseClient/SUPABASE_CONFIGURADO (js/supabase-config.js) são "const" no
   escopo global, então não dá pra sobrescrever direto num teste; funções
   (como esta) viram propriedade de "window" e podem ser trocadas por um
   mock, mesmo padrão já usado em js/store.js com "_sb()". */
function _catSb(){
  return (typeof supabaseClient !== 'undefined') ? supabaseClient : null;
}
function _catConfigurado(){
  return typeof SUPABASE_CONFIGURADO !== 'undefined' && !!SUPABASE_CONFIGURADO;
}

function _catFotoCapa(produto){
  const fotos = produto.fotos || [];
  const capa = fotos.find(f=>f.capa) || fotos[0];
  return capa ? capa.url : null;
}

async function iniciarCatalogo(){
  const root = document.getElementById('catRoot');
  const slug = (_catQueryParam('empresa') || '').trim();

  if(!_catConfigurado()){
    root.innerHTML = `<p class="cat-msg cat-msg-erro">Catálogo indisponível no momento. Tente novamente mais tarde.</p>`;
    return;
  }
  if(!slug){
    root.innerHTML = `<p class="cat-msg cat-msg-erro">Link inválido — peça para a loja te enviar o link correto do catálogo.</p>`;
    return;
  }

  const { data, error } = await _catSb().from('vw_catalogo_publico').select('*').eq('slug', slug);

  if(error){
    console.error('[Catálogo] erro ao carregar', error);
    root.innerHTML = `<p class="cat-msg cat-msg-erro">Não foi possível carregar o catálogo agora. Tente novamente em instantes.</p>`;
    return;
  }
  if(!data || data.length===0){
    root.innerHTML = `<p class="cat-msg cat-msg-erro">Catálogo não encontrado ou não está ativo no momento.</p>`;
    return;
  }

  CATALOGO.slug = slug;
  CATALOGO.empresaNome = data[0].empresa_nome || '';
  CATALOGO.whatsapp = (data[0].whatsapp || '').replace(/\D+/g,'');
  CATALOGO.logoUrl = data[0].logo_url || null;
  CATALOGO.corPrimaria = data[0].cor_primaria || null;
  CATALOGO.corSecundaria = data[0].cor_secundaria || null;
  CATALOGO.produtos = data.map(p=>({
    id: p.produto_id,
    nome: p.produto_nome,
    categoria: p.categoria || 'Outros',
    descricao: p.descricao || '',
    preco: Number(p.preco)||0,
    temVariacao: !!p.tem_variacao,
    disponivel: p.disponivel,
    tamanhos: p.tamanhos || [],
    fotos: p.fotos || []
  }));

  document.title = `${CATALOGO.empresaNome} — Catálogo Online`;
  document.getElementById('catEmpresaNome').textContent = CATALOGO.empresaNome;
  _catAplicarBranding();

  renderCatalogoRaiz();
}

/** Aplica a logo e as cores personalizadas da empresa (Fase 4, parte 37) — se
 * ela não configurou nada em Configurações, fica tudo no padrão visual da
 * FLYNOW definido em css/catalogo-publico.css. */
function _catAplicarBranding(){
  const logo = document.getElementById('catLogo');
  if(CATALOGO.logoUrl){
    logo.src = CATALOGO.logoUrl;
    logo.style.display = '';
  }
  const raiz = document.documentElement;
  if(CATALOGO.corPrimaria) raiz.style.setProperty('--cat-azul-900', CATALOGO.corPrimaria);
  if(CATALOGO.corSecundaria){
    raiz.style.setProperty('--cat-acento-600', CATALOGO.corSecundaria);
    raiz.style.setProperty('--cat-acento-500', CATALOGO.corSecundaria);
  }
}

function renderCatalogoRaiz(){
  const root = document.getElementById('catRoot');
  const categorias = [...new Set(CATALOGO.produtos.map(p=>p.categoria))];
  // Tamanhos com pelo menos um produto disponível naquele tamanho — só esses
  // entram no filtro (filtrar por um tamanho 100% esgotado não ajudaria ninguém).
  const tamanhos = [...new Set(CATALOGO.produtos.flatMap(p=>(p.tamanhos||[]).filter(t=>t.disponivel).map(t=>t.tamanho)))].sort((a,b)=>a-b);

  const filtroCategoriaHtml = categorias.length>1 ? `
    <div class="cat-filtros" id="catFiltrosCategoria">
      <button class="cat-filtro-pill ${_catFiltroCategoria===null?'ativo':''}" onclick="_catFiltrarCategoria(null)">Todos</button>
      ${categorias.map(c=>`<button class="cat-filtro-pill ${_catFiltroCategoria===c?'ativo':''}" onclick="_catFiltrarCategoria('${escapeHtml(c).replace(/'/g,"\\'")}')">${escapeHtml(c)}</button>`).join('')}
    </div>` : '';

  // Fase 4, parte 37 (ajuste pós-entrega): a usuária pediu pra virar uma
  // lista suspensa — com a fileira de "pills" antiga, muitos tamanhos
  // quebravam em 2 linhas e ficavam feios/apertados (e, combinado com o
  // bug do cabeçalho corrigido acima, ficavam parcialmente escondidos).
  // Um <select> não quebra linha nunca, seja qual for a quantidade de
  // tamanhos cadastrados.
  const filtroTamanhoHtml = tamanhos.length>1 ? `
    <div class="cat-filtro-select-wrap" id="catFiltrosTamanho">
      <label for="catSelectTamanho">Tamanho</label>
      <select id="catSelectTamanho" onchange="_catFiltrarTamanho(this.value===''?null:Number(this.value))">
        <option value="" ${_catFiltroTamanho===null?'selected':''}>Todos os tamanhos</option>
        ${tamanhos.map(t=>`<option value="${t}" ${_catFiltroTamanho===t?'selected':''}>Tam. ${t}</option>`).join('')}
      </select>
    </div>` : '';

  root.innerHTML = `
    ${filtroCategoriaHtml}
    ${filtroTamanhoHtml}
    <div class="cat-grid" id="catGrid"></div>
  `;
  renderGrid();
}

function _catFiltrarCategoria(categoria){
  _catFiltroCategoria = categoria;
  renderCatalogoRaiz();
}

function _catFiltrarTamanho(tamanho){
  _catFiltroTamanho = tamanho;
  renderCatalogoRaiz();
}

function renderGrid(){
  const grid = document.getElementById('catGrid');
  let lista = CATALOGO.produtos;
  if(_catFiltroCategoria) lista = lista.filter(p=>p.categoria===_catFiltroCategoria);
  if(_catFiltroTamanho!=null) lista = lista.filter(p=>p.temVariacao && (p.tamanhos||[]).some(t=>t.tamanho===_catFiltroTamanho && t.disponivel));

  if(lista.length===0){
    grid.innerHTML = `<p class="cat-msg">Nenhum produto encontrado com esse filtro.</p>`;
    return;
  }

  grid.innerHTML = lista.map(p=>_catCardHtml(p)).join('');
}

/** Chips de tamanho reaproveitados no card E no modal de detalhes — só muda o prefixo do id (pra não colidir quando os dois estão na tela ao mesmo tempo). */
function _catTamanhosHtml(p, prefixoId){
  const selecionado = _catSelecaoTamanho[p.id];
  const temAlgumDisponivel = (p.tamanhos||[]).some(t=>t.disponivel);
  return `
    <div class="cat-tamanhos" data-ficha="${p.id}">
      ${(p.tamanhos||[]).map(t=>`
        <button type="button"
          class="cat-tamanho-chip ${t.disponivel?'':'esgotado'} ${selecionado===t.tamanho?'selecionado':''}"
          ${t.disponivel?'':'disabled'}
          onclick="event.stopPropagation();_catSelecionarTamanho('${p.id}', ${t.tamanho})"
          id="${prefixoId}-${p.id}-${t.tamanho}">${t.tamanho}</button>
      `).join('')}
    </div>
    ${!temAlgumDisponivel ? '<p class="cat-esgotado-msg">Esgotado em todos os tamanhos</p>' : ''}
  `;
}

function _catBotaoAddHtml(p, idPrefixo){
  if(p.temVariacao){
    const selecionado = _catSelecaoTamanho[p.id];
    const temAlgumDisponivel = (p.tamanhos||[]).some(t=>t.disponivel);
    const podeAdicionar = selecionado!=null;
    return `<button type="button" class="cat-btn-add" id="${idPrefixo}-${p.id}" ${podeAdicionar?'':'disabled'} onclick="event.stopPropagation();adicionarAoCarrinho('${p.id}')">${temAlgumDisponivel ? 'Adicionar ao carrinho' : 'Esgotado'}</button>`;
  }
  return `<button type="button" class="cat-btn-add" id="${idPrefixo}-${p.id}" ${p.disponivel?'':'disabled'} onclick="event.stopPropagation();adicionarAoCarrinho('${p.id}')">${p.disponivel ? 'Adicionar ao carrinho' : 'Esgotado'}</button>`;
}

function _catCardHtml(p){
  const foto = _catFotoCapa(p);
  const fotoHtml = foto
    ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(p.nome)}" class="cat-card-foto" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'cat-card-foto cat-card-foto-vazia',textContent:'📦'}))">`
    : `<div class="cat-card-foto cat-card-foto-vazia">📦</div>`;

  const disponibilidadeHtml = p.temVariacao ? _catTamanhosHtml(p, 'cat-tamanho') : (p.disponivel ? '' : `<p class="cat-esgotado-msg">Esgotado</p>`);
  const botaoHtml = _catBotaoAddHtml(p, 'cat-add');

  // O card inteiro abre o modal de detalhes (galeria de fotos + descrição
  // completa) — pedido da usuária ("cada card poder clicar e abrir mais
  // detalhes"). Os controles de tamanho/adicionar usam stopPropagation
  // (acima) pra não abrir o modal quando o clique é neles.
  return `
    <div class="cat-card" id="cat-produto-${p.id}" onclick="_catAbrirDetalhe('${p.id}')">
      ${fotoHtml}
      <div class="cat-card-corpo">
        <div class="cat-card-nome">${escapeHtml(p.nome)}</div>
        ${p.descricao ? `<div class="cat-card-desc">${escapeHtml(p.descricao)}</div>` : ''}
        <div class="cat-card-preco">R$ ${fmtNum(p.preco,2)}</div>
        ${disponibilidadeHtml}
        ${botaoHtml}
      </div>
    </div>
  `;
}

function _catSelecionarTamanho(fichaId, tamanho){
  _catSelecaoTamanho[fichaId] = tamanho;
  renderGrid();
  if(_catDetalheAberto===fichaId) _catRenderDetalheConteudo(fichaId);
}

/* ---------------- Modal de detalhes do produto (Fase 4, parte 37) ---------------- */

function _catAbrirDetalhe(fichaId){
  _catDetalheAberto = fichaId;
  _catFotoAtivaIndex = 0;
  _catRenderDetalheConteudo(fichaId);
  document.getElementById('catDetalheOverlay').style.display = 'flex';
}

function _catFecharDetalhe(){
  _catDetalheAberto = null;
  document.getElementById('catDetalheOverlay').style.display = 'none';
}

function _catTrocarFotoDetalhe(indice){
  _catFotoAtivaIndex = indice;
  if(_catDetalheAberto) _catRenderDetalheConteudo(_catDetalheAberto);
}

function _catRenderDetalheConteudo(fichaId){
  const p = CATALOGO.produtos.find(pr=>pr.id===fichaId);
  const conteudo = document.getElementById('catDetalheConteudo');
  if(!p || !conteudo) return;

  const fotos = p.fotos && p.fotos.length ? p.fotos : [];
  const fotoAtiva = fotos[_catFotoAtivaIndex] || fotos[0];
  const fotoPrincipalHtml = fotoAtiva
    ? `<img src="${escapeHtml(fotoAtiva.url)}" alt="${escapeHtml(p.nome)}" class="cat-detalhe-foto-principal">`
    : `<div class="cat-detalhe-foto-principal cat-card-foto-vazia">📦</div>`;
  const miniaturasHtml = fotos.length>1 ? `
    <div class="cat-detalhe-miniaturas">
      ${fotos.map((f,i)=>`<img src="${escapeHtml(f.url)}" alt="" class="cat-detalhe-miniatura ${i===_catFotoAtivaIndex?'ativa':''}" onclick="_catTrocarFotoDetalhe(${i})">`).join('')}
    </div>` : '';

  const disponibilidadeHtml = p.temVariacao ? _catTamanhosHtml(p, 'cat-modal-tamanho') : (p.disponivel ? '' : `<p class="cat-esgotado-msg">Esgotado</p>`);
  const botaoHtml = _catBotaoAddHtml(p, 'cat-modal-add');

  conteudo.innerHTML = `
    ${fotoPrincipalHtml}
    ${miniaturasHtml}
    <div class="cat-detalhe-info">
      <div class="cat-detalhe-nome">${escapeHtml(p.nome)}</div>
      ${p.descricao ? `<p class="cat-detalhe-desc">${escapeHtml(p.descricao)}</p>` : ''}
      <div class="cat-card-preco">R$ ${fmtNum(p.preco,2)}</div>
      ${disponibilidadeHtml}
      ${botaoHtml}
    </div>
  `;
}

function adicionarAoCarrinho(fichaId){
  const produto = CATALOGO.produtos.find(p=>p.id===fichaId);
  if(!produto) return;

  let tamanho = null;
  if(produto.temVariacao){
    tamanho = _catSelecaoTamanho[fichaId];
    if(tamanho==null){ catToast('Escolha o tamanho antes de adicionar.'); return; }
    const infoTamanho = (produto.tamanhos||[]).find(t=>t.tamanho===tamanho);
    if(!infoTamanho || !infoTamanho.disponivel){ catToast('Esse tamanho está esgotado.'); return; }
  }else if(!produto.disponivel){
    catToast('Este produto está esgotado.'); return;
  }

  const chave = fichaId + '|' + (tamanho!=null ? tamanho : '');
  const existente = carrinho.find(it=>it.chave===chave);
  if(existente){
    existente.qtd += 1;
  }else{
    carrinho.push({ chave, fichaId, nome: produto.nome, preco: produto.preco, tamanho, qtd: 1, fotoUrl: _catFotoCapa(produto) });
  }

  catToast('Adicionado ao carrinho.');
  Carrinho.atualizarBadge();
  if(document.getElementById('catCarrinhoOverlay').style.display !== 'none'){
    Carrinho.renderItens();
  }
}

const Carrinho = {
  abrir(){
    document.getElementById('catCarrinhoOverlay').style.display = 'flex';
    this.renderItens();
  },
  fechar(){
    document.getElementById('catCarrinhoOverlay').style.display = 'none';
  },
  atualizarBadge(){
    const total = carrinho.reduce((s,it)=>s+it.qtd, 0);
    const btn = document.getElementById('catCarrinhoBtn');
    const qtdEl = document.getElementById('catCarrinhoQtd');
    qtdEl.textContent = total;
    btn.style.display = total>0 ? 'flex' : 'none';
  },
  alterarQtd(chave, delta){
    const item = carrinho.find(it=>it.chave===chave);
    if(!item) return;
    item.qtd += delta;
    if(item.qtd<=0) carrinho = carrinho.filter(it=>it.chave!==chave);
    this.atualizarBadge();
    this.renderItens();
  },
  remover(chave){
    carrinho = carrinho.filter(it=>it.chave!==chave);
    this.atualizarBadge();
    this.renderItens();
  },
  renderItens(){
    const wrap = document.getElementById('catCarrinhoItens');
    if(carrinho.length===0){
      wrap.innerHTML = `<p class="cat-msg">Seu carrinho está vazio.</p>`;
    }else{
      wrap.innerHTML = carrinho.map(it=>`
        <div class="cat-carrinho-item" id="cat-carrinho-item-${it.chave}">
          <div class="cat-carrinho-item-info">
            <div class="cat-carrinho-item-nome">${escapeHtml(it.nome)}${it.tamanho!=null?` <span class="cat-carrinho-item-tam">tam. ${it.tamanho}</span>`:''}</div>
            <div class="cat-carrinho-item-preco">R$ ${fmtNum(it.preco*it.qtd,2)}</div>
          </div>
          <div class="cat-carrinho-item-qtd">
            <button type="button" onclick="Carrinho.alterarQtd('${it.chave}', -1)" aria-label="Diminuir">−</button>
            <span>${it.qtd}</span>
            <button type="button" onclick="Carrinho.alterarQtd('${it.chave}', 1)" aria-label="Aumentar">+</button>
          </div>
          <button type="button" class="cat-carrinho-item-remover" onclick="Carrinho.remover('${it.chave}')" aria-label="Remover">🗑️</button>
        </div>
      `).join('');
    }
    const total = carrinho.reduce((s,it)=>s+it.preco*it.qtd, 0);
    document.getElementById('catCarrinhoTotal').textContent = `R$ ${fmtNum(total,2)}`;
    document.getElementById('catBtnPedido').disabled = carrinho.length===0;
  },
  montarMensagem(){
    const linhas = carrinho.map(it=>{
      const tam = it.tamanho!=null ? ` (tam. ${it.tamanho})` : '';
      return `• ${it.qtd}x ${it.nome}${tam} — R$ ${fmtNum(it.preco*it.qtd,2)}`;
    });
    const total = carrinho.reduce((s,it)=>s+it.preco*it.qtd, 0);
    return `Olá! Vim pelo catálogo online${CATALOGO.empresaNome?` da ${CATALOGO.empresaNome}`:''} e gostaria de fazer este pedido:\n\n${linhas.join('\n')}\n\nTotal: R$ ${fmtNum(total,2)}`;
  },
  fazerPedido(){
    if(carrinho.length===0) return;
    const aviso = document.getElementById('catAvisoWhatsapp');
    if(!CATALOGO.whatsapp){
      aviso.textContent = 'Este catálogo ainda não tem um WhatsApp configurado para receber pedidos.';
      aviso.style.display = 'block';
      return;
    }
    aviso.style.display = 'none';
    const texto = this.montarMensagem();
    const url = `https://wa.me/${CATALOGO.whatsapp}?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank');
  }
};

document.addEventListener('DOMContentLoaded', iniciarCatalogo);
