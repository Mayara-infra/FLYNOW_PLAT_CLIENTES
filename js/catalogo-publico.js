/* =====================================================================
   FLYNOW GESTÃO — Catálogo Online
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

let CATALOGO = { slug: null, empresaNome: '', slogan: '', whatsapp: '', logoUrl: null, logoPosX: 50, logoPosY: 50, logoEscala: 1, corPrimaria: null, corSecundaria: null, produtos: [], fretes: [], permiteRetirada: true };
// Fase 4, parte 75 — escolha de localidade/frete do cliente. Vive só na
// memória da própria aba, mesmo princípio do carrinho (ver comentário no
// topo do arquivo): nada é gravado no banco nem em localStorage.
// { tipo: 'entrega'|'retirada', localidade: string|null, valor: number } ou null (ainda não escolheu).
let _catFreteEscolhido = null;
// true depois que o cliente clica no "✕" do aviso flutuante sem escolher
// nada — impede o aviso de reaparecer sozinho a cada render; o cliente
// ainda pode abrir de novo pelo link "escolher localidade" no carrinho.
let _catFreteWidgetDispensado = false;
let _catFiltroCategoria = null;
let _catFiltroTamanho = null;
// Fase 4, parte 46 — redesenho da vitrine (busca, ordenação, sidebar de
// categorias com menu hambúrguer no celular). _catFiltroBusca/_catOrdenacao
// só afetam a grade principal (renderGrid) — a faixa de Destaques
// (renderDestaques) sempre mostra todos os produtos marcados, sem filtro.
let _catFiltroBusca = '';
let _catOrdenacao = 'padrao'; // 'padrao' | 'menor-preco' | 'maior-preco' | 'nome-az'
let _catSidebarAberta = false;
let _catSelecaoTamanho = {}; // { [fichaId]: tamanho escolhido no card, antes de adicionar ao carrinho }
// Cores por produto (Fase 4, parte 76, ver sql/039) — { [fichaId]: corId
// escolhida no card, antes de escolher o tamanho daquela cor (cada cor tem
// sua própria grade de tamanhos/estoque, totalmente independente).
let _catSelecaoCor = {};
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

/**
 * Pedido da usuária: "MESMO COM O TAMANHO NO CATALAGO, ELE DIZ QUE ESTA
 * ESGOTADO E NÇAO COLOCA NO CARRINHO." Investigando: um tamanho aparecia
 * na vitrine como disponível (chip habilitado, sem risco) — dava pra
 * escolher — mas ao clicar em "Adicionar ao carrinho" a checagem de
 * disponibilidade não achava aquele tamanho na lista e mostrava "Esse
 * tamanho está esgotado", sem adicionar nada.
 *
 * Causa: em `adicionarAoCarrinho`, `tamanho` vem do clique no chip —
 * sempre uma STRING, porque o valor é escrito como literal de texto
 * dentro do "onclick" gerado em `_catTamanhosHtml` (`'${...}'`) — mas
 * `t.tamanho`, vindo direto do JSON da view `vw_catalogo_publico`
 * (coluna `fichas_tecnicas_variacoes.tamanho`), pode chegar como NÚMERO
 * se aquele produto foi cadastrado antes da migração que tornou o
 * tamanho um texto livre (`sql/031_catalogo_online_tamanho_flexivel.sql`
 * — "PP"/"P"/"M" etc., não só números de calçado). "41" (string) !== 41
 * (number) numa comparação estrita (===) — o item nunca era encontrado,
 * mesmo estando genuinamente disponível, e a mensagem de erro (pensada
 * pra tamanho REALMENTE esgotado) confundia, porque o tamanho aparecia
 * habilitado na tela. O mesmo tipo de comparação estrita também existia
 * no filtro de tamanho do topo da vitrine (`renderGrid`/`renderCatalogoRaiz`)
 * e na marcação visual do chip selecionado (`_catTamanhosHtml`) — os três
 * pontos tinham o mesmo risco.
 *
 * Correção: todo lugar que compara um "tamanho" (rótulo de variação)
 * passa a usar esta função — compara sempre como texto, nunca supondo
 * que os dois lados já chegaram no mesmo tipo. `null`/`undefined` só são
 * iguais a si mesmos (nunca viram a string "null"), pra "nenhum tamanho
 * escolhido ainda" continuar se comportando exatamente como antes.
 */
function _catTamanhoEq(a, b){
  if(a==null || b==null) return a===b;
  return String(a)===String(b);
}

function _catFotoCapa(produto){
  const fotos = produto.fotos || [];
  const capa = fotos.find(f=>f.capa) || fotos[0];
  return capa ? capa.url : null;
}

/** Mostra um aviso de erro em tela cheia (link inválido, catálogo não
 * encontrado etc.) — junto esconde a sidebar de categorias e a barra de
 * busca do cabeçalho, que não fazem sentido sem nenhum produto carregado
 * (Fase 4, parte 46). */
function _catMostrarErro(msg){
  const root = document.getElementById('catRoot');
  if(root) root.innerHTML = `<p class="cat-msg cat-msg-erro">${msg}</p>`;
  const sidebar = document.getElementById('catSidebar');
  if(sidebar) sidebar.style.display = 'none';
  const busca = document.querySelector('.cat-header-busca');
  if(busca) busca.style.display = 'none';
}

async function iniciarCatalogo(){
  const slug = (_catQueryParam('empresa') || '').trim();
  // Fase 4, parte 75 — cada carregamento do catálogo começa "zerado": sem
  // localidade escolhida e sem o aviso ter sido dispensado ainda.
  _catFreteEscolhido = null;
  _catFreteWidgetDispensado = false;

  if(!_catConfigurado()){
    _catMostrarErro('Catálogo indisponível no momento. Tente novamente mais tarde.');
    return;
  }
  if(!slug){
    _catMostrarErro('Link inválido — peça para a loja te enviar o link correto do catálogo.');
    return;
  }

  const { data, error } = await _catSb().from('vw_catalogo_publico').select('*').eq('slug', slug);

  if(error){
    console.error('[Catálogo] erro ao carregar', error);
    _catMostrarErro('Não foi possível carregar o catálogo agora. Tente novamente em instantes.');
    return;
  }
  if(!data || data.length===0){
    _catMostrarErro('Catálogo não encontrado ou não está ativo no momento.');
    return;
  }

  CATALOGO.slug = slug;
  CATALOGO.empresaNome = data[0].empresa_nome || '';
  CATALOGO.slogan = data[0].slogan || '';
  CATALOGO.whatsapp = (data[0].whatsapp || '').replace(/\D+/g,'');
  CATALOGO.logoUrl = data[0].logo_url || null;
  CATALOGO.logoPosX = data[0].logo_pos_x!=null ? Number(data[0].logo_pos_x) : 50;
  CATALOGO.logoPosY = data[0].logo_pos_y!=null ? Number(data[0].logo_pos_y) : 50;
  CATALOGO.logoEscala = data[0].logo_escala!=null ? Number(data[0].logo_escala) : 1;
  CATALOGO.corPrimaria = data[0].cor_primaria || null;
  CATALOGO.corSecundaria = data[0].cor_secundaria || null;
  // Fase 4, parte 75 — se a empresa nunca configurou essa coluna (catálogo
  // criado antes da migração), assume o padrão (permite retirada), nunca
  // esconde a opção por engano.
  CATALOGO.permiteRetirada = data[0].permite_retirada==null ? true : !!data[0].permite_retirada;
  CATALOGO.produtos = data.map(p=>({
    id: p.produto_id,
    nome: p.produto_nome,
    categoria: p.categoria || 'Outros',
    descricao: p.descricao || '',
    preco: Number(p.preco)||0,
    temVariacao: !!p.tem_variacao,
    // Cores por produto (Fase 4, parte 76, ver sql/039): quando temCor=true,
    // "tamanhos" (acima) vem null da view — a grade de tamanho fica sempre
    // dentro de cada cor (c.tamanhos), nunca uma grade "sem cor" ao mesmo
    // tempo (mesmo princípio já usado entre tem_variacao true/false).
    temCor: !!p.tem_cor,
    disponivel: p.disponivel,
    tamanhos: p.tamanhos || [],
    cores: (p.cores || []).map(c=>({ id: c.id, nome: c.nome, hex: c.hex || '#CCCCCC', tamanhos: c.tamanhos || [] })),
    fotos: p.fotos || [],
    // Fase 4, parte 46 — ver sql/035. Controla só a faixa de "Destaques".
    destaque: !!p.destaque,
    // Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040) —
    // independente de disponivel/tamanhos/cores (acima): um produto pode
    // estar disponível AGORA (estoque > 0) e, ao mesmo tempo, aceitar
    // encomenda. Quando aceitaEncomenda=true, este produto NUNCA aparece
    // "Esgotado" na vitrine — ver _catDisponibilidadeTag/adicionarAoCarrinho.
    aceitaEncomenda: !!p.aceita_encomenda,
    prazoEncomenda: p.prazo_encomenda || null
  }));

  document.title = `${CATALOGO.empresaNome} — Catálogo Online`;
  document.getElementById('catEmpresaNome').textContent = CATALOGO.empresaNome;
  const sloganEl = document.getElementById('catSlogan');
  if(sloganEl){
    if(CATALOGO.slogan){ sloganEl.textContent = CATALOGO.slogan; sloganEl.style.display = ''; }
    else { sloganEl.style.display = 'none'; }
  }
  _catAplicarBranding();

  renderCatalogoRaiz();
  await _catCarregarFretes();
}

/** Fase 4, parte 75 — carrega as localidades/valores de frete cadastrados
 * pela empresa (view separada dos produtos, ver sql/038) e, se houver
 * algo pra o cliente escolher (frete cadastrado ou retirada habilitada),
 * mostra o aviso flutuante. Uma falha aqui nunca trava o catálogo — o
 * cliente já está vendo os produtos normalmente; frete é um extra. */
async function _catCarregarFretes(){
  try{
    const { data, error } = await _catSb().from('vw_catalogo_fretes_publico').select('*').eq('slug', CATALOGO.slug);
    if(error){ console.error('[Catálogo] erro ao carregar fretes', error); return; }
    CATALOGO.fretes = (data||[]).map(f=>({ id: f.frete_id, localidade: f.localidade, valor: Number(f.valor)||0 }));
  }catch(e){
    console.error('[Catálogo] erro ao carregar fretes', e);
  }
  _catMostrarFreteWidgetSeNecessario();
}

/** Verdadeiro se há algo pra o cliente escolher (ao menos um frete
 * cadastrado, ou a opção de retirar na loja ligada) — se a empresa não
 * configurou nada disso ainda, nem o aviso flutuante nem a linha de
 * frete no carrinho aparecem (nunca mostra uma escolha vazia). */
function _catFreteDisponivel(){
  return (CATALOGO.fretes && CATALOGO.fretes.length>0) || !!CATALOGO.permiteRetirada;
}

function _catPopularFreteSelect(){
  const select = document.getElementById('catFreteSelect');
  if(!select) return;
  const opcoes = [`<option value="">Selecione...</option>`];
  if(CATALOGO.permiteRetirada) opcoes.push(`<option value="retirada">Retirar na loja (sem custo)</option>`);
  (CATALOGO.fretes||[]).forEach(f=>{
    opcoes.push(`<option value="frete:${escapeHtml(f.id)}">${escapeHtml(f.localidade)} — R$ ${fmtNum(f.valor,2)}</option>`);
  });
  select.innerHTML = opcoes.join('');
}

/** Mostra o aviso flutuante sozinho, uma vez, quando a página carrega —
 * só se houver algo pra escolher e o cliente ainda não tiver respondido
 * nem fechado o aviso nesta visita (pedido da usuária: "flutuante, mas
 * dá pra fechar/ignorar"). */
function _catMostrarFreteWidgetSeNecessario(){
  if(!_catFreteDisponivel() || _catFreteEscolhido || _catFreteWidgetDispensado) return;
  _catAbrirFreteWidget();
}

/** Abre o aviso flutuante — tanto na primeira vez (automático) quanto
 * quando o cliente clica em "escolher localidade"/"alterar" no carrinho. */
function _catAbrirFreteWidget(){
  if(!_catFreteDisponivel()) return;
  _catPopularFreteSelect();
  const select = document.getElementById('catFreteSelect');
  if(select && _catFreteEscolhido){
    select.value = _catFreteEscolhido.tipo==='retirada' ? 'retirada' : `frete:${_catFreteEscolhido.id}`;
  }
  const widget = document.getElementById('catFreteWidget');
  if(widget) widget.style.display = 'block';
}

/** "✕" do aviso — fecha sem escolher nada. Pedido da usuária: nunca
 * bloqueia a navegação, e não some pra sempre — o cliente ainda consegue
 * reabrir pelo carrinho quando quiser. */
function _catFecharFreteWidget(){
  _catFreteWidgetDispensado = true;
  const widget = document.getElementById('catFreteWidget');
  if(widget) widget.style.display = 'none';
}

/** Confirma a escolha do select (localidade cadastrada ou "retirar na
 * loja") e atualiza carrinho/badge na hora, se o painel já estiver aberto. */
function _catConfirmarFrete(){
  const select = document.getElementById('catFreteSelect');
  const valor = select ? select.value : '';
  if(!valor){ catToast('Escolha uma opção antes de confirmar.'); return; }
  if(valor==='retirada'){
    _catFreteEscolhido = { tipo:'retirada', localidade:null, valor:0 };
  }else{
    const freteId = valor.replace(/^frete:/, '');
    const frete = (CATALOGO.fretes||[]).find(f=>f.id===freteId);
    if(!frete) return;
    _catFreteEscolhido = { tipo:'entrega', localidade: frete.localidade, id: frete.id, valor: frete.valor };
  }
  const widget = document.getElementById('catFreteWidget');
  if(widget) widget.style.display = 'none';
  catToast(_catFreteEscolhido.tipo==='retirada' ? 'Retirada na loja selecionada.' : `Entrega em ${_catFreteEscolhido.localidade} selecionada.`);
  if(document.getElementById('catCarrinhoOverlay').style.display !== 'none') Carrinho.renderItens();
}

/** Aplica a logo e as cores personalizadas da empresa (Fase 4, parte 37) — se
 * ela não configurou nada em Configurações, fica tudo no padrão visual da
 * FLYNOW definido em css/catalogo-publico.css. */
function _catAplicarBranding(){
  const logo = document.getElementById('catLogo');
  if(CATALOGO.logoUrl){
    logo.src = CATALOGO.logoUrl;
    logo.style.display = '';
    // Encaixe da logo (Fase 4, parte 74) — posição/zoom ajustados pela
    // empresa em Cadastros → Catálogo → Configurações da vitrine, pra
    // caber direito na moldura bem maior (ver .cat-logo em
    // css/catalogo-publico.css). Padrão (50/50, escala 1) reproduz
    // exatamente o comportamento de antes (imagem centralizada, sem zoom).
    logo.style.objectPosition = `${CATALOGO.logoPosX}% ${CATALOGO.logoPosY}%`;
    logo.style.transform = `scale(${CATALOGO.logoEscala})`;
  }
  // Marca d'água no cabeçalho (Fase 4, parte 79) — pedido da Mayara: "quero
  // colocar uma marca dagua nessa parte rosa". Usa a mesma logo da vitrine
  // (CATALOGO.logoUrl), repetida em mosaico via CSS (.cat-header-marca-dagua).
  // Sem logo cadastrada, a camada continua escondida (display:none do CSS).
  const marcaDagua = document.getElementById('catHeaderMarcaDagua');
  if(marcaDagua){
    if(CATALOGO.logoUrl){
      marcaDagua.style.backgroundImage = `url("${CATALOGO.logoUrl}")`;
      marcaDagua.style.display = '';
    } else {
      marcaDagua.style.backgroundImage = '';
      marcaDagua.style.display = 'none';
    }
  }
  const raiz = document.documentElement;
  if(CATALOGO.corPrimaria) raiz.style.setProperty('--cat-azul-900', CATALOGO.corPrimaria);
  if(CATALOGO.corSecundaria){
    raiz.style.setProperty('--cat-acento-600', CATALOGO.corSecundaria);
    raiz.style.setProperty('--cat-acento-500', CATALOGO.corSecundaria);
  }
}

/** Constrói os filtros de categoria/tamanho (usados na sidebar) — separado
 * de renderCatalogoRaiz porque essa lista de categorias/tamanhos nunca
 * muda depois de carregado o catálogo, só o estado "ativo"/"selecionado"
 * de cada opção (Fase 4, parte 46). */
function _catFiltrosHtml(){
  const categorias = [...new Set(CATALOGO.produtos.map(p=>p.categoria))];
  // Tamanhos com pelo menos um produto disponível naquele tamanho — só esses
  // entram no filtro (filtrar por um tamanho 100% esgotado não ajudaria
  // ninguém). Desde a Fase 4/parte 39, tamanho é texto livre — não dá mais
  // pra ordenar com subtração numérica; usa a "ordem" que já vem da view
  // (vw_catalogo_publico), guardando a primeira ordem vista pra cada rótulo.
  const tamanhoOrdemMap = new Map();
  CATALOGO.produtos.forEach(p=>{
    // Cores por produto (Fase 4, parte 76): a grade de tamanho fica dentro
    // de cada cor, não em p.tamanhos (que vem null quando temCor=true) — o
    // filtro do topo continua enxergando todos os tamanhos, de qualquer cor.
    const listaTamanhos = p.temCor ? (p.cores||[]).flatMap(c=>c.tamanhos||[]) : (p.tamanhos||[]);
    listaTamanhos.forEach(t=>{
      // Chave do Map sempre como texto (ver _catTamanhoEq) — pra "41" de um
      // produto e "41" (número) de outro nunca virarem duas entradas
      // diferentes no filtro por engano.
      const chave = String(t.tamanho);
      if(t.disponivel && !tamanhoOrdemMap.has(chave)) tamanhoOrdemMap.set(chave, t.ordem||0);
    });
  });
  const tamanhos = [...tamanhoOrdemMap.keys()].sort((a,b)=>tamanhoOrdemMap.get(a)-tamanhoOrdemMap.get(b));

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
      <select id="catSelectTamanho" onchange="_catFiltrarTamanho(this.value===''?null:this.value)">
        <option value="" ${_catFiltroTamanho===null?'selected':''}>Todos os tamanhos</option>
        ${tamanhos.map(t=>`<option value="${escapeHtml(t)}" ${_catTamanhoEq(_catFiltroTamanho,t)?'selected':''}>Tam. ${escapeHtml(t)}</option>`).join('')}
      </select>
    </div>` : '';

  return filtroCategoriaHtml + filtroTamanhoHtml;
}

/** Fase 4, parte 46 — layout novo: sidebar de categorias/tamanho (esquerda,
 * vira menu hambúrguer no celular) + faixa de Destaques + barra "Ordenar
 * por" + grade de produtos, no lugar da lista única de antes. Os ids/
 * classes dos filtros (#catFiltrosCategoria, #catSelectTamanho etc.)
 * continuam os mesmos de sempre — só mudaram de container (agora vivem na
 * sidebar, não mais em cima da grade). */
function renderCatalogoRaiz(){
  const sidebarFiltros = document.getElementById('catFiltrosSidebar');
  if(sidebarFiltros) sidebarFiltros.innerHTML = _catFiltrosHtml();

  const root = document.getElementById('catRoot');
  root.innerHTML = `
    <div id="catDestaques"></div>
    <div class="cat-toolbar">
      <div class="cat-toolbar-contagem" id="catContagem"></div>
      <div class="cat-ordenar-wrap">
        <label for="catOrdenar">Ordenar por</label>
        <select id="catOrdenar" onchange="_catOrdenarPor(this.value)">
          <option value="padrao" ${_catOrdenacao==='padrao'?'selected':''}>Relevância</option>
          <option value="menor-preco" ${_catOrdenacao==='menor-preco'?'selected':''}>Menor preço</option>
          <option value="maior-preco" ${_catOrdenacao==='maior-preco'?'selected':''}>Maior preço</option>
          <option value="nome-az" ${_catOrdenacao==='nome-az'?'selected':''}>Nome A-Z</option>
        </select>
      </div>
    </div>
    <div class="cat-grid" id="catGrid"></div>
  `;
  renderDestaques();
  renderGrid();
}

function _catFiltrarCategoria(categoria){
  _catFiltroCategoria = categoria;
  renderCatalogoRaiz();
  _catFecharSidebar();
}

function _catFiltrarTamanho(tamanho){
  _catFiltroTamanho = tamanho;
  renderCatalogoRaiz();
  _catFecharSidebar();
}

/** Faixa de "Destaques" no topo — só os produtos marcados manualmente pela
 * empresa (Store.updateFicha 'destaqueCatalogo', tela Cadastros → Catálogo
 * → produto), sempre TODOS eles, sem respeitar categoria/tamanho/busca/
 * ordenação (é uma vitrine fixa, não uma view filtrada da grade). Some
 * completamente quando nenhum produto está marcado. Fase 4, parte 46. */
function renderDestaques(){
  const wrap = document.getElementById('catDestaques');
  if(!wrap) return;
  const destaques = CATALOGO.produtos.filter(p=>p.destaque);
  if(destaques.length===0){ wrap.innerHTML = ''; return; }
  wrap.innerHTML = `
    <div class="cat-destaques-titulo"><span>✨</span> Destaques</div>
    <div class="cat-destaques-scroll">
      ${destaques.map(p=>_catCardHtml(p, 'destaque')).join('')}
    </div>
  `;
}

function renderGrid(){
  const grid = document.getElementById('catGrid');
  const contagem = document.getElementById('catContagem');
  let lista = CATALOGO.produtos;
  if(_catFiltroCategoria) lista = lista.filter(p=>p.categoria===_catFiltroCategoria);
  if(_catFiltroTamanho!=null) lista = lista.filter(p=>p.temCor
    ? (p.cores||[]).some(c=>(c.tamanhos||[]).some(t=>_catTamanhoEq(t.tamanho,_catFiltroTamanho) && t.disponivel))
    : (p.temVariacao && (p.tamanhos||[]).some(t=>_catTamanhoEq(t.tamanho,_catFiltroTamanho) && t.disponivel)));
  // Fase 4, parte 46 — busca por nome/descrição (ignora acento/maiúscula,
  // mesmo helper "semAcento" já usado no resto do sistema, ver js/utils.js).
  if(_catFiltroBusca.trim()){
    const alvo = semAcento(_catFiltroBusca);
    lista = lista.filter(p => semAcento(p.nome).includes(alvo) || semAcento(p.descricao||'').includes(alvo));
  }
  lista = _catOrdenarLista(lista);

  if(contagem) contagem.textContent = lista.length===1 ? '1 produto encontrado' : `${lista.length} produtos encontrados`;

  if(lista.length===0){
    grid.innerHTML = `<p class="cat-msg">Nenhum produto encontrado${_catFiltroBusca.trim()?` para "${escapeHtml(_catFiltroBusca.trim())}"`:' com esse filtro'}.</p>`;
    return;
  }

  grid.innerHTML = lista.map(p=>_catCardHtml(p)).join('');
}

/** Fase 4, parte 46 — "Ordenar por": não muda quais produtos aparecem, só a
 * ordem. 'padrao' mantém a ordem que já vinha da view (vw_catalogo_publico). */
function _catOrdenarLista(lista){
  const copia = lista.slice();
  if(_catOrdenacao==='menor-preco') copia.sort((a,b)=>a.preco-b.preco);
  else if(_catOrdenacao==='maior-preco') copia.sort((a,b)=>b.preco-a.preco);
  else if(_catOrdenacao==='nome-az') copia.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'}));
  return copia;
}

/** Fase 4, parte 46 — busca (barra no cabeçalho) e "Ordenar por" só
 * precisam re-render a grade (não a sidebar nem os Destaques, que não
 * dependem desses dois filtros) — mantém o campo de busca com o foco,
 * já que ele nem faz parte do #catRoot que é reconstruído. */
function _catBuscar(valor){
  _catFiltroBusca = valor || '';
  renderGrid();
}

function _catOrdenarPor(valor){
  _catOrdenacao = valor;
  renderGrid();
}

/** Fase 4, parte 46 — sidebar de categorias vira um menu que abre/fecha
 * (hambúrguer) no celular; no computador ela já fica sempre visível
 * (controlado só por CSS, media query em css/catalogo-publico.css) — por
 * isso estas funções são seguras de chamar em qualquer tamanho de tela,
 * mesmo quando não há nada de visível pra abrir/fechar. */
function _catAlternarSidebar(){
  if(_catSidebarAberta) _catFecharSidebar(); else _catAbrirSidebar();
}

function _catAbrirSidebar(){
  _catSidebarAberta = true;
  const sidebar = document.getElementById('catSidebar');
  const overlay = document.getElementById('catSidebarOverlay');
  if(sidebar) sidebar.classList.add('aberta');
  if(overlay) overlay.classList.add('mostrar');
}

function _catFecharSidebar(){
  _catSidebarAberta = false;
  const sidebar = document.getElementById('catSidebar');
  const overlay = document.getElementById('catSidebarOverlay');
  if(sidebar) sidebar.classList.remove('aberta');
  if(overlay) overlay.classList.remove('mostrar');
}

/** Chips de tamanho reaproveitados no card E no modal de detalhes — só muda o prefixo do id (pra não colidir quando os dois estão na tela ao mesmo tempo).
 * Tamanho é texto livre desde a Fase 4/parte 39 — o rótulo entra no onclick
 * sempre entre aspas e com aspas simples escapadas (mesmo padrão já usado
 * pro filtro de categoria, acima), porque um "${t.tamanho}" sem aspas ao
 * redor quebraria o JavaScript gerado assim que o rótulo deixasse de ser um
 * número (ex: "P" viraria uma referência a uma variável inexistente). */
/**
 * `tamanhosOverride` (Fase 4, parte 76, ver sql/039) — opcional. Sem ele,
 * usa `p.tamanhos` (produto sem cor, comportamento de sempre). Com ele,
 * desenha a grade de tamanho de UMA COR específica (produto com
 * `temCor=true` — ver `_catCoresEtamanhoHtml`), reaproveitando exatamente a
 * mesma lógica de chip disponível/esgotado/selecionado.
 */
function _catTamanhosHtml(p, prefixoId, tamanhosOverride){
  const tamanhosLista = tamanhosOverride || p.tamanhos || [];
  const selecionado = _catSelecaoTamanho[p.id];
  const temAlgumDisponivel = tamanhosLista.some(t=>t.disponivel);
  // Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040): um tamanho
  // sem estoque deixa de ficar bloqueado quando o produto aceita
  // encomenda — continua clicável, só com um visual diferente (não é mais
  // "esgotado de verdade", é "esgotado agora, mas dá pra encomendar").
  const aceitaEncomenda = !!p.aceitaEncomenda;
  return `
    <div class="cat-tamanhos" data-ficha="${p.id}">
      ${tamanhosLista.map(t=>{
        const bloqueado = !t.disponivel && !aceitaEncomenda;
        const viaEncomenda = !t.disponivel && aceitaEncomenda;
        return `
        <button type="button"
          class="cat-tamanho-chip ${bloqueado?'esgotado':''} ${viaEncomenda?'encomenda':''} ${_catTamanhoEq(selecionado,t.tamanho)?'selecionado':''}"
          ${bloqueado?'disabled':''}
          title="${viaEncomenda?'Sob encomenda':''}"
          onclick="event.stopPropagation();_catSelecionarTamanho('${p.id}', '${escapeHtml(String(t.tamanho)).replace(/'/g,"\\'")}')"
          id="${prefixoId}-${p.id}-${String(t.tamanho).replace(/[^a-zA-Z0-9_-]/g,'_')}">${escapeHtml(t.tamanho)}</button>
      `;}).join('')}
    </div>
    ${!temAlgumDisponivel ? (aceitaEncomenda
      ? `<p class="cat-encomenda-msg">🕒 Sob encomenda${p.prazoEncomenda ? ` — ${escapeHtml(p.prazoEncomenda)}` : ''}</p>`
      : '<p class="cat-esgotado-msg">Esgotado em todos os tamanhos</p>') : ''}
  `;
}

/**
 * Cores por produto (Fase 4, parte 76, ver sql/039) — desenha as "bolinhas"
 * de cor (pedido da usuária) de um produto com `temCor=true`. Uma cor sem
 * NENHUM tamanho disponível fica desabilitada (mesmo tratamento visual dos
 * chips de tamanho esgotados) — mas continua aparecendo, nunca some, pra o
 * cliente ver que a cor existe mesmo esgotada.
 */
function _catCoresHtml(p, prefixoId){
  const selecionada = _catSelecaoCor[p.id];
  // Pronta entrega + encomenda (Fase 4, parte 77): uma cor sem nenhum
  // tamanho disponível deixa de ficar bloqueada quando o produto aceita
  // encomenda — mesmo princípio de _catTamanhosHtml, acima.
  const aceitaEncomenda = !!p.aceitaEncomenda;
  return `
    <div class="cat-cores" data-ficha="${p.id}">
      ${(p.cores||[]).map(c=>{
        const disponivel = (c.tamanhos||[]).some(t=>t.disponivel);
        const bloqueada = !disponivel && !aceitaEncomenda;
        const viaEncomenda = !disponivel && aceitaEncomenda;
        return `<button type="button"
          class="cat-cor-bolinha ${bloqueada?'esgotado':''} ${viaEncomenda?'encomenda':''} ${selecionada===c.id?'selecionada':''}"
          style="background-color:${escapeHtml(c.hex||'#CCCCCC')}"
          ${bloqueada?'disabled':''}
          title="${escapeHtml(c.nome)}${bloqueada?' (esgotado)':''}${viaEncomenda?' (sob encomenda)':''}"
          aria-label="${escapeHtml(c.nome)}"
          onclick="event.stopPropagation();_catSelecionarCor('${p.id}', '${c.id}')"
          id="${prefixoId}-${p.id}-${c.id}"></button>`;
      }).join('')}
    </div>
    ${selecionada ? `<div class="cat-cor-nome-selecionada">${escapeHtml((p.cores||[]).find(c=>c.id===selecionada)?.nome || '')}</div>` : ''}
  `;
}

/** Junta as bolinhas de cor com a grade de tamanho da cor escolhida (Fase 4,
 * parte 76) — usada tanto no card da grade quanto no modal de detalhes,
 * pra nunca duplicar essa lógica em dois lugares (ver _catCardHtml/
 * _catRenderDetalheConteudo). Escolher uma cor nova sempre limpa o tamanho
 * escolhido antes (ver _catSelecionarCor) — os tamanhos de cada cor são
 * independentes, um rótulo escolhido numa cor não faz sentido na outra. */
function _catCoresEtamanhoHtml(p, prefixoTamanho, prefixoCor){
  const corSelecionadaId = _catSelecaoCor[p.id];
  const corSelecionada = corSelecionadaId ? (p.cores||[]).find(c=>c.id===corSelecionadaId) : null;
  const temAlgumDisponivel = (p.cores||[]).some(c=>(c.tamanhos||[]).some(t=>t.disponivel));
  // Pronta entrega + encomenda (Fase 4, parte 77): nenhuma cor esgotada
  // vira "Esgotado em todas as cores" quando o produto aceita encomenda.
  return `
    ${_catCoresHtml(p, prefixoCor)}
    ${corSelecionada ? _catTamanhosHtml(p, prefixoTamanho, corSelecionada.tamanhos) : '<p class="cat-esgotado-msg cat-escolha-cor-msg">Escolha a cor para ver os tamanhos</p>'}
    ${!temAlgumDisponivel ? (p.aceitaEncomenda
      ? `<p class="cat-encomenda-msg">🕒 Sob encomenda${p.prazoEncomenda ? ` — ${escapeHtml(p.prazoEncomenda)}` : ''}</p>`
      : '<p class="cat-esgotado-msg">Esgotado em todas as cores</p>') : ''}
  `;
}

/** Cores por produto (Fase 4, parte 76) — escolher uma cor nova reseta o
 * tamanho escolhido (grades independentes por cor) e re-renderiza tanto a
 * grade principal quanto os Destaques/modal, mesmo padrão de
 * _catSelecionarTamanho. */
function _catSelecionarCor(fichaId, corId){
  _catSelecaoCor[fichaId] = corId;
  _catSelecaoTamanho[fichaId] = null;
  renderGrid();
  renderDestaques();
  if(_catDetalheAberto===fichaId) _catRenderDetalheConteudo(fichaId);
}

/**
 * Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040) — selo de
 * disponibilidade de um produto SEM tamanho/cor (o caso principal pedido:
 * doces/salgados, sem numeração). Só aparece alguma coisa quando o
 * produto usa "aceita encomenda" — um produto que nunca ligou isso
 * continua exatamente como sempre (nada quando disponível, "Esgotado"
 * quando não), pra não mudar a vitrine de quem não usa este recurso.
 */
function _catDisponibilidadeSimplesHtml(p){
  if(!p.aceitaEncomenda) return p.disponivel ? '' : `<p class="cat-esgotado-msg">Esgotado</p>`;
  if(p.disponivel) return `<p class="cat-prontaentrega-msg">✅ Pronta entrega</p>`;
  return `<p class="cat-encomenda-msg">🕒 Sob encomenda${p.prazoEncomenda ? ` — ${escapeHtml(p.prazoEncomenda)}` : ''}</p>`;
}

function _catBotaoAddHtml(p, idPrefixo){
  // Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040): quando o
  // produto aceita encomenda, o rótulo "Esgotado" nunca aparece — vira
  // "Encomendar" (e o botão nunca fica travado só por falta de estoque).
  const rotuloSemEstoque = p.aceitaEncomenda ? 'Encomendar' : 'Esgotado';
  if(p.temCor){
    // Cores por produto (Fase 4, parte 76): só pode adicionar depois de
    // escolher COR e TAMANHO (ambos, nessa ordem — ver _catCoresEtamanhoHtml).
    const corId = _catSelecaoCor[p.id];
    const cor = corId ? (p.cores||[]).find(c=>c.id===corId) : null;
    const tamanho = _catSelecaoTamanho[p.id];
    const temAlgumDisponivel = (p.cores||[]).some(c=>(c.tamanhos||[]).some(t=>t.disponivel));
    const podeAdicionar = !!cor && tamanho!=null;
    return `<button type="button" class="cat-btn-add" id="${idPrefixo}-${p.id}" ${podeAdicionar?'':'disabled'} onclick="event.stopPropagation();adicionarAoCarrinho('${p.id}')">${temAlgumDisponivel ? 'Adicionar ao carrinho' : rotuloSemEstoque}</button>`;
  }
  if(p.temVariacao){
    const selecionado = _catSelecaoTamanho[p.id];
    const temAlgumDisponivel = (p.tamanhos||[]).some(t=>t.disponivel);
    const podeAdicionar = selecionado!=null;
    return `<button type="button" class="cat-btn-add" id="${idPrefixo}-${p.id}" ${podeAdicionar?'':'disabled'} onclick="event.stopPropagation();adicionarAoCarrinho('${p.id}')">${temAlgumDisponivel ? 'Adicionar ao carrinho' : rotuloSemEstoque}</button>`;
  }
  const podeAdicionar = p.disponivel || p.aceitaEncomenda;
  return `<button type="button" class="cat-btn-add" id="${idPrefixo}-${p.id}" ${podeAdicionar?'':'disabled'} onclick="event.stopPropagation();adicionarAoCarrinho('${p.id}')">${p.disponivel ? 'Adicionar ao carrinho' : rotuloSemEstoque}</button>`;
}

/** "variante" (Fase 4, parte 46): omitida/'grid' = card normal da grade
 * principal (ids "cat-produto-…"/"cat-tamanho-…"/"cat-add-…", os mesmos de
 * sempre — nenhum teste existente muda). 'destaque' = card da faixa de
 * Destaques no topo, com um prefixo de id próprio ("cat-destaque-produto-…"
 * etc.) — necessário porque o MESMO produto pode aparecer nos dois lugares
 * ao mesmo tempo (destaque + grade), e ids duplicados no HTML quebrariam
 * qualquer getElementById/locator que dependesse de um id único. */
function _catCardHtml(p, variante){
  const ehDestaque = variante==='destaque';
  const prefixoCard = ehDestaque ? 'cat-destaque-produto' : 'cat-produto';
  const prefixoTamanho = ehDestaque ? 'cat-destaque-tamanho' : 'cat-tamanho';
  const prefixoCor = ehDestaque ? 'cat-destaque-cor' : 'cat-cor';
  const prefixoAdd = ehDestaque ? 'cat-destaque-add' : 'cat-add';

  const foto = _catFotoCapa(p);
  const fotoHtml = foto
    ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(p.nome)}" class="cat-card-foto" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'cat-card-foto cat-card-foto-vazia',textContent:'📦'}))">`
    : `<div class="cat-card-foto cat-card-foto-vazia">📦</div>`;

  // Fase 4, parte 49 — pedido da usuária: o card da faixa de Destaques deve
  // mostrar só foto, nome, descrição e preço (sem seletor de tamanho nem
  // botão "Adicionar ao carrinho" — quem quiser comprar clica no card e
  // escolhe o tamanho no modal de detalhes, que já tem os dois). O card da
  // grade principal continua exatamente como sempre (com tamanho e botão).
  const disponibilidadeHtml = ehDestaque ? '' : (p.temCor ? _catCoresEtamanhoHtml(p, prefixoTamanho, prefixoCor) : (p.temVariacao ? _catTamanhosHtml(p, prefixoTamanho) : _catDisponibilidadeSimplesHtml(p)));
  const botaoHtml = ehDestaque ? '' : _catBotaoAddHtml(p, prefixoAdd);

  // O card inteiro abre o modal de detalhes (galeria de fotos + descrição
  // completa) — pedido da usuária ("cada card poder clicar e abrir mais
  // detalhes"). Os controles de tamanho/adicionar usam stopPropagation
  // (acima) pra não abrir o modal quando o clique é neles.
  return `
    <div class="cat-card ${ehDestaque?'cat-card-destaque':''}" id="${prefixoCard}-${p.id}" onclick="_catAbrirDetalhe('${p.id}')">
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
  // Fase 4, parte 46 — o mesmo produto pode estar mostrado ao mesmo tempo
  // na grade E na faixa de Destaques; escolher o tamanho num dos dois tem
  // que refletir no outro também (mesmo "_catSelecaoTamanho", compartilhado).
  renderDestaques();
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

  const disponibilidadeHtml = p.temCor ? _catCoresEtamanhoHtml(p, 'cat-modal-tamanho', 'cat-modal-cor') : (p.temVariacao ? _catTamanhosHtml(p, 'cat-modal-tamanho') : _catDisponibilidadeSimplesHtml(p));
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
  let corId = null;
  let corNome = null;
  // Pronta entrega + encomenda (Fase 4, parte 77, ver sql/040): true
  // quando este pedido específico está sendo feito SEM ter estoque pronto
  // agora (só porque o produto aceita encomenda) — vira uma "fotografia"
  // no item do carrinho (mesmo princípio de corNome), pra loja saber
  // exatamente quais itens do pedido precisam ser preparados antes de
  // entregar (ver Carrinho.renderItens/montarMensagem).
  let encomenda = false;
  // Cores por produto (Fase 4, parte 76, ver sql/039): exige escolher a
  // COR antes do tamanho — cada cor tem sua própria grade/estoque,
  // totalmente independente (mesmo princípio de exigir o tamanho num
  // produto com temVariacao, abaixo).
  if(produto.temCor){
    corId = _catSelecaoCor[fichaId];
    if(corId==null){ catToast('Escolha a cor antes de adicionar.'); return; }
    const cor = (produto.cores||[]).find(c=>c.id===corId);
    if(!cor) return;
    corNome = cor.nome;
    tamanho = _catSelecaoTamanho[fichaId];
    if(tamanho==null){ catToast('Escolha o tamanho antes de adicionar.'); return; }
    const infoTamanho = (cor.tamanhos||[]).find(t=>_catTamanhoEq(t.tamanho,tamanho));
    if(!infoTamanho || !infoTamanho.disponivel){
      if(!produto.aceitaEncomenda){ catToast('Esse tamanho está esgotado.'); return; }
      encomenda = true;
    }
  }else if(produto.temVariacao){
    tamanho = _catSelecaoTamanho[fichaId];
    if(tamanho==null){ catToast('Escolha o tamanho antes de adicionar.'); return; }
    const infoTamanho = (produto.tamanhos||[]).find(t=>_catTamanhoEq(t.tamanho,tamanho));
    if(!infoTamanho || !infoTamanho.disponivel){
      if(!produto.aceitaEncomenda){ catToast('Esse tamanho está esgotado.'); return; }
      encomenda = true;
    }
  }else if(!produto.disponivel){
    if(!produto.aceitaEncomenda){ catToast('Este produto está esgotado.'); return; }
    encomenda = true;
  }

  // Formato de sempre pra produto sem cor ("fichaId|tamanho", tamanho vazio
  // quando não tem variação) — só ganha um segmento extra de cor quando o
  // produto realmente tem (nunca muda a "chave" de um produto sem cor, que
  // tests/ids antigos dependem — ver id="cat-carrinho-item-${chave}").
  const chave = fichaId + '|' + (corId ? corId + '|' : '') + (tamanho!=null ? tamanho : '');
  const existente = carrinho.find(it=>it.chave===chave);
  if(existente){
    existente.qtd += 1;
  }else{
    carrinho.push({ chave, fichaId, nome: produto.nome, preco: produto.preco, tamanho, corId, corNome, qtd: 1, fotoUrl: _catFotoCapa(produto), encomenda, prazoEncomenda: encomenda ? produto.prazoEncomenda : null });
  }

  catToast(encomenda ? 'Adicionado ao carrinho (sob encomenda).' : 'Adicionado ao carrinho.');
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
    // O ícone do cabeçalho fica sempre visível, mesmo com o carrinho
    // zerado (pedido da usuária) — só o número muda. O botão flutuante
    // (FAB) do rodapé segue o mesmo total, pra nunca ficar dessincronizado.
    const total = carrinho.reduce((s,it)=>s+it.qtd, 0);
    document.getElementById('catCarrinhoQtd').textContent = total;
    const fabQtdEl = document.getElementById('catCarrinhoFabQtd');
    if(fabQtdEl) fabQtdEl.textContent = total;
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
      wrap.innerHTML = carrinho.map(it=>{
        // "chave" pode conter o rótulo do tamanho (texto livre desde a
        // parte 39) — escapado sempre que entra num onclick, mesmo padrão
        // já usado no filtro de categoria/tamanho.
        const chaveJs = escapeHtml(it.chave).replace(/'/g,"\\'");
        return `
        <div class="cat-carrinho-item" id="cat-carrinho-item-${escapeHtml(it.chave)}">
          <div class="cat-carrinho-item-info">
            <div class="cat-carrinho-item-nome">${escapeHtml(it.nome)}${it.corNome?` <span class="cat-carrinho-item-tam">cor: ${escapeHtml(it.corNome)}</span>`:''}${it.tamanho!=null?` <span class="cat-carrinho-item-tam">tam. ${escapeHtml(it.tamanho)}</span>`:''}${it.encomenda?` <span class="cat-carrinho-item-encomenda">🕒 sob encomenda${it.prazoEncomenda?` — ${escapeHtml(it.prazoEncomenda)}`:''}</span>`:''}</div>
            <div class="cat-carrinho-item-preco">R$ ${fmtNum(it.preco*it.qtd,2)}</div>
          </div>
          <div class="cat-carrinho-item-qtd">
            <button type="button" onclick="Carrinho.alterarQtd('${chaveJs}', -1)" aria-label="Diminuir">−</button>
            <span>${it.qtd}</span>
            <button type="button" onclick="Carrinho.alterarQtd('${chaveJs}', 1)" aria-label="Aumentar">+</button>
          </div>
          <button type="button" class="cat-carrinho-item-remover" onclick="Carrinho.remover('${chaveJs}')" aria-label="Remover">🗑️</button>
        </div>
      `;}).join('');
    }
    const subtotal = carrinho.reduce((s,it)=>s+it.preco*it.qtd, 0);
    // Fase 4, parte 75 — linha de entrega/retirada acima do total, com o
    // valor do frete já somado quando o cliente escolheu uma localidade.
    const freteWrap = document.getElementById('catCarrinhoFrete');
    if(freteWrap){
      if(!_catFreteDisponivel()){
        freteWrap.innerHTML = '';
      }else if(!_catFreteEscolhido){
        freteWrap.innerHTML = `<span>Entrega</span><span><a href="#" onclick="_catAbrirFreteWidget();return false;">Escolher localidade</a></span>`;
      }else if(_catFreteEscolhido.tipo==='retirada'){
        freteWrap.innerHTML = `<span>Retirar na loja</span><span>Sem custo <a href="#" onclick="_catAbrirFreteWidget();return false;">alterar</a></span>`;
      }else{
        freteWrap.innerHTML = `<span>Entrega: ${escapeHtml(_catFreteEscolhido.localidade)}</span><span>R$ ${fmtNum(_catFreteEscolhido.valor,2)} <a href="#" onclick="_catAbrirFreteWidget();return false;">alterar</a></span>`;
      }
    }
    const totalComFrete = subtotal + (_catFreteEscolhido && _catFreteEscolhido.tipo==='entrega' ? _catFreteEscolhido.valor : 0);
    document.getElementById('catCarrinhoTotal').textContent = `R$ ${fmtNum(totalComFrete,2)}`;
    document.getElementById('catBtnPedido').disabled = carrinho.length===0;
  },
  montarMensagem(){
    const linhas = carrinho.map(it=>{
      const cor = it.corNome ? ` (cor: ${it.corNome})` : '';
      const tam = it.tamanho!=null ? ` (tam. ${it.tamanho})` : '';
      // Pronta entrega + encomenda (Fase 4, parte 77) — pedido da Mayara:
      // "quando for para wpp ela já vá dizendo onde entregar" valia pra
      // frete/retirada; aqui é o mesmo princípio aplicado a encomenda —
      // a loja precisa saber, item por item, o que já está pronto e o
      // que precisa ser preparado (e o prazo, se foi informado).
      const encomendaTxt = it.encomenda ? ` [SOB ENCOMENDA${it.prazoEncomenda ? ` — ${it.prazoEncomenda}` : ''}]` : '';
      return `• ${it.qtd}x ${it.nome}${cor}${tam}${encomendaTxt} — R$ ${fmtNum(it.preco*it.qtd,2)}`;
    });
    const subtotal = carrinho.reduce((s,it)=>s+it.preco*it.qtd, 0);
    // Fase 4, parte 75 — pedido da usuária: "quando for para wpp ela já vá
    // dizendo onde entregar (e tenha também a opção de retirada em loja)".
    // Se o cliente não escolheu nada (fechou o aviso sem responder), a
    // mensagem simplesmente não menciona entrega — nunca inventa um dado
    // que o cliente não informou.
    let linhaEntrega = '';
    let freteValor = 0;
    if(_catFreteEscolhido && _catFreteEscolhido.tipo==='retirada'){
      linhaEntrega = '\nRetirada: na loja';
    }else if(_catFreteEscolhido && _catFreteEscolhido.tipo==='entrega'){
      linhaEntrega = `\nEntrega: ${_catFreteEscolhido.localidade} (frete R$ ${fmtNum(_catFreteEscolhido.valor,2)})`;
      freteValor = _catFreteEscolhido.valor;
    }
    const total = subtotal + freteValor;
    // Fase 4, parte 77 — nota geral só aparece quando há pelo menos um
    // item sob encomenda no carrinho (nunca aparece à toa).
    const temEncomenda = carrinho.some(it=>it.encomenda);
    const notaEncomenda = temEncomenda ? '\n\n⚠️ Itens marcados como SOB ENCOMENDA precisam de confirmação de prazo.' : '';
    return `Olá! Vim pelo catálogo online${CATALOGO.empresaNome?` da ${CATALOGO.empresaNome}`:''} e gostaria de fazer este pedido:\n\n${linhas.join('\n')}${linhaEntrega}\n\nTotal: R$ ${fmtNum(total,2)}${notaEncomenda}`;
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
