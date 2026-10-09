/* =====================================================================
   FLYNOW GESTÃO — Catálogo Online: tela própria em
   Cadastros → Catálogo (Fase 4, parte 37)
   ---------------------------------------------------------------------
   Até aqui, cadastrar o catálogo de um produto (fotos, tamanhos/estoque,
   visibilidade, descrição) só dava pra fazer de dentro da tela de
   "Fichas Técnicas" (Editar ficha) — a usuária pediu uma tela própria,
   em Cadastros, que já lista os produtos cadastrados e deixa editar
   tudo isso num lugar só. Continua 100% ligado aos mesmos dados de
   sempre (fichas_tecnicas / fichas_tecnicas_variacoes /
   fichas_tecnicas_fotos, via Store) — esta tela não duplica nada, só
   reorganiza ONDE editar. O bloco visual em si (a classe .catalogo-box)
   é o mesmo que antes vivia dentro de renderFichaDetalhe.

   Fase 4, parte 39: a grade de tamanhos deixou de ser sempre "33 a 44"
   (fixo, só calçado) — ao ligar "Tem variação?" em Fichas Técnicas, o
   produto fica com temVariacao=true mas SEM nenhuma linha ainda; é aqui,
   na primeira vez que a tela do produto é aberta, que a empresa escolhe
   um preset (Calçados/Roupas) ou digita uma lista personalizada — ver
   CATALOGO_PRESET_TAMANHOS e Store.criarVariacoesTamanho. Depois de
   criada, a grade pode ganhar ou perder uma linha avulsa a qualquer
   momento (Store.adicionarVariacaoTamanho/removerVariacaoTamanho).
   ===================================================================== */

/** Presets prontos oferecidos ao criar a grade de tamanhos de um produto —
 * "Personalizado" não tem preset aqui, é a lista que a própria empresa
 * digita na hora (qualquer ramo que não seja calçado nem roupa: porções,
 * numeração diferente etc.). */
const CATALOGO_PRESET_TAMANHOS = {
  calcados: { nome: 'Calçados (33 a 44)', linhas: Array.from({length:12}, (_,i)=>({ tamanho: String(33+i), ordem: i+1 })) },
  roupas:   { nome: 'Roupas (PP, P, M, G, GG, XG)', linhas: ['PP','P','M','G','GG','XG'].map((t,i)=>({ tamanho: t, ordem: i+1 })) }
};

/* Fase 4, parte 84 — pedido da Mayara, com print da lista de Catálogo
 * cheia de produtos (53 no caso): "quero um campo de pesquisa e de
 * filtro por categoria dentro da aba catalago". Mesmo padrão já usado em
 * Produtos/Fichas Técnicas (window._buscaProdutos) — texto digitado
 * filtra pelo nome (sem acento/maiúscula) e o select de categoria filtra
 * pela categoria do produto; os dois juntos (e). Reiniciados sempre que
 * a tela é aberta de novo, pra nunca reabrir o Catálogo já filtrado de
 * uma visita anterior sem a usuária perceber. */
window._catalogoBusca = window._catalogoBusca || '';
window._catalogoFiltroCategoria = window._catalogoFiltroCategoria || 'todas';

/** Cadastros → Catálogo: lista todos os produtos cadastrados, cada linha leva
 * para renderCatalogoProduto (onde o catálogo daquele produto é editado).
 *
 * Fase 4, parte 52 — pedido direto da usuária: as configurações da vitrine
 * (ativar, identificador/slug, WhatsApp, logo, cores, link público) viviam
 * na tela de Configurações Gerais, junto com um card retrátil (Parte 50) —
 * mas ela apontou que "as configurações do catálogo online continua nas
 * configurações", deixando claro que o pedido original era essas
 * configurações morarem DENTRO da aba/tela "Catálogo Online" (esta aqui),
 * não em Configurações Gerais. Todo o card (mesmos campos, mesma lógica,
 * só que agora com um localStorage/nome de função próprios) foi movido pra
 * cá, retrátil e recolhido por padrão, antes da lista de produtos. */
function renderCatalogo(root){
  const state = Store.get();
  window._catalogoBusca = '';
  window._catalogoFiltroCategoria = 'todas';
  // "Arquivar produto" (Fase 4, parte 83) — produto arquivado nunca
  // aparece aqui (nem como opção de catálogo): já foi descontinuado de
  // propósito, inclusive desligando visivelCatalogo automaticamente ao
  // arquivar (ver Store.arquivarFicha). Gerenciar/desarquivar um produto
  // arquivado é feito em Produtos (Fichas Técnicas), não aqui.
  const fichas = state.fichas.filter(f=>!f.arquivado).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));

  root.innerHTML = `
    <div class="card catalogo-config-card">
      <div class="card-header card-header-colapsavel" onclick="toggleCatalogoVitrineColapsada()">
        <h2>Configurações da vitrine <span class="card-header-chevron">${_catalogoVitrineColapsada() ? '▸' : '▾'}</span></h2>
        <p>Ativar a vitrine pública (sem login), identificador do link, WhatsApp que recebe os pedidos, logo e cores. O cliente escolhe os itens e o tamanho, e o pedido é enviado pronto pelo WhatsApp — não há pagamento nem checkout dentro do sistema.</p>
      </div>
      ${_catalogoVitrineColapsada() ? '' : `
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
              ? `<img src="${escapeHtml(state.meta.catalogoLogoUrl)}" class="catalogo-logo-preview" alt="Logo atual" style="object-position:${state.meta.catalogoLogoPosX ?? 50}% ${state.meta.catalogoLogoPosY ?? 50}%;transform:scale(${state.meta.catalogoLogoEscala ?? 1});">`
              : `<div class="catalogo-logo-preview" style="display:flex;align-items:center;justify-content:center;font-size:22px;">🖼️</div>`}
            <input type="file" id="cfg_uploadLogo" accept="image/*" onchange="_catalogo_subirLogo(this)" style="max-width:240px;">
            ${state.meta.catalogoLogoUrl ? `<button type="button" class="btn btn-ghost btn-sm" onclick="_catalogo_removerLogo()">Remover logo</button>` : ''}
          </div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">JPG ou PNG, de preferência com fundo transparente. Aparece no topo da vitrine pública, bem maior que antes — use os ajustes de encaixe abaixo se a imagem ficar cortada do jeito errado. Requer o bucket "produtos-fotos" configurado no Supabase (ver sql/025) — o mesmo já usado pelas fotos dos produtos.</span></span>
        </div>

        ${state.meta.catalogoLogoUrl ? `
        <div class="field" style="grid-column:1/-1;">
          <label>Encaixe da logo no cabeçalho <span style="font-weight:400;color:var(--texto-fraco)">(pedido: "logo do tamanho do retângulo rosa, mas encaixada")</span></label>
          <p class="small-muted" style="margin:0 0 8px;">A logo agora ocupa quase todo o cabeçalho rosa da vitrine. Se ela ficar cortada do jeito errado, mova a posição e ajuste o zoom até encaixar — o quadrado abaixo mostra exatamente como vai aparecer.</p>
          <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start;">
            <img src="${escapeHtml(state.meta.catalogoLogoUrl)}" alt="Prévia do encaixe da logo" class="catalogo-logo-encaixe-preview" style="object-position:${state.meta.catalogoLogoPosX ?? 50}% ${state.meta.catalogoLogoPosY ?? 50}%;transform:scale(${state.meta.catalogoLogoEscala ?? 1});">
            <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px;">
              <div>
                <label style="font-size:12.5px;">Posição horizontal</label>
                <input type="range" min="0" max="100" step="1" value="${state.meta.catalogoLogoPosX ?? 50}" oninput="_catalogo_ajustarLogoEncaixe('catalogoLogoPosX', this.value)">
              </div>
              <div>
                <label style="font-size:12.5px;">Posição vertical</label>
                <input type="range" min="0" max="100" step="1" value="${state.meta.catalogoLogoPosY ?? 50}" oninput="_catalogo_ajustarLogoEncaixe('catalogoLogoPosY', this.value)">
              </div>
              <div>
                <label style="font-size:12.5px;">Zoom</label>
                <input type="range" min="0.5" max="3" step="0.05" value="${state.meta.catalogoLogoEscala ?? 1}" oninput="_catalogo_ajustarLogoEncaixe('catalogoLogoEscala', this.value)">
              </div>
              <button type="button" class="btn btn-ghost btn-sm" style="align-self:flex-start;" onclick="_catalogo_resetarLogoEncaixe()">↺ Restaurar padrão (centralizado, sem zoom)</button>
            </div>
          </div>
        </div>
        ` : ''}

        <div class="field" style="grid-column:1/-1;">
          <label>Frase abaixo do nome da loja <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <input type="text" id="cfg_catalogoSlogan" value="${escapeHtml(state.meta.catalogoSlogan||'')}" maxlength="140" placeholder="Ex: Os melhores tênis, direto de fábrica" onchange="_catalogo_salvarSlogan(this)">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Aparece como uma frase pequena logo abaixo do nome da empresa, no cabeçalho da vitrine pública. Deixe em branco para não mostrar nada.</span></span>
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

    <div class="card" id="cardCatalogoFrete">
      <div class="card-header card-header-colapsavel" onclick="toggleCatalogoFreteColapsada()">
        <div>
          <h2>Frete e retirada <span class="card-header-chevron">${_catalogoFreteColapsada() ? '▸' : '▾'}</span></h2>
          <p>Pedido da Mayara: localidades e valores de frete que o cliente escolhe na vitrine pública (num aviso flutuante, que ele pode fechar/ignorar e escolher depois no carrinho) — mais a opção de "Retirar na loja", sem custo de frete.</p>
        </div>
        <div class="actions"><button class="btn btn-primary btn-sm" onclick="event.stopPropagation();_catalogo_abrirFormFrete()">+ Novo frete</button></div>
      </div>
      ${_catalogoFreteColapsada() ? '' : `
      <div class="field" style="display:flex;align-items:center;gap:8px;margin-bottom:14px;">
        <input type="checkbox" id="cfg_catalogoPermiteRetirada" style="width:18px;height:18px;" ${state.meta.catalogoPermiteRetirada?'checked':''} onchange="_catalogo_togglePermiteRetirada(this.checked)">
        <label for="cfg_catalogoPermiteRetirada" style="margin:0;">Oferecer "Retirar na loja" (sem custo de frete)</label>
      </div>
      ${_catalogoFretesListaHtml(state.fretes)}
      `}
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2>Produtos no catálogo</h2>
          <p>Escolha quais produtos aparecem na vitrine pública, com fotos, descrição e — para produtos com tamanho — o estoque de cada tamanho. Clique num produto para editar o catálogo dele.</p>
        </div>
      </div>
      ${fichas.length===0 ? `
        <p class="small-muted">Nenhum produto cadastrado ainda. Cadastre primeiro em Produtos (menu Estoque).</p>
      ` : `
        <div class="toolbar-row" style="margin-bottom:12px;">
          <div class="field" style="margin:0;max-width:320px;flex:1;">
            <input type="text" id="cat_busca" placeholder="🔎 Buscar produto pelo nome..." value="${escapeHtml(window._catalogoBusca)}" oninput="mudarCatalogoBusca(this.value)">
          </div>
          <div class="field" style="margin:0;min-width:200px;">
            <select id="cat_filtroCategoria" onchange="mudarCatalogoFiltroCategoria(this.value)">
              ${_catalogoOpcoesFiltroCategoriaHtml(fichas, window._catalogoFiltroCategoria)}
            </select>
          </div>
        </div>
        <div id="catalogoListaProdutosContainer"></div>
      `}
    </div>
  `;
  if(fichas.length>0) renderCatalogoListaProdutos();
}

/** Opções do select de filtro por categoria — monta a partir das categorias
 * realmente presentes entre os produtos do catálogo (não da lista cadastrada
 * em Categorias, que pode ter categoria sem nenhum produto ainda, ou produto
 * velho com um nome de categoria que já nem existe mais lá). */
function _catalogoOpcoesFiltroCategoriaHtml(fichas, categoriaAtual){
  const categorias = [...new Set(fichas.map(f=>f.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'}));
  return `
    <option value="todas" ${categoriaAtual==='todas'?'selected':''}>Todas as categorias</option>
    ${categorias.map(c=>`<option value="${escapeHtml(c)}" ${categoriaAtual===c?'selected':''}>${escapeHtml(c)}</option>`).join('')}
  `;
}

/** Filtra a lista pelo texto digitado (busca por nome) — pedido da Mayara:
 * "quero um campo de pesquisa e de filtro por categoria dentro da aba
 * catalago". Mesmo padrão de window._buscaProdutos em Fichas Técnicas. */
function mudarCatalogoBusca(valor){
  window._catalogoBusca = valor || '';
  renderCatalogoListaProdutos();
}

function mudarCatalogoFiltroCategoria(valor){
  window._catalogoFiltroCategoria = valor || 'todas';
  renderCatalogoListaProdutos();
}

/** Recalcula e redesenha só a lista de produtos (busca + categoria), sem
 * re-renderizar a tela inteira — assim o campo de busca não perde o foco
 * a cada letra digitada, e os cards de Configurações da vitrine/Frete
 * (retráteis) não piscam/recolhem à toa. */
function renderCatalogoListaProdutos(){
  const container = document.getElementById('catalogoListaProdutosContainer');
  if(!container) return;
  const state = Store.get();
  const fichas = state.fichas.filter(f=>!f.arquivado).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const visiveis = fichas.filter(f=>f.visivelCatalogo).length;
  const _semAcento = (t) => (t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const busca = _semAcento(window._catalogoBusca);
  const categoria = window._catalogoFiltroCategoria || 'todas';
  const fichasFiltradas = fichas
    .filter(f => categoria==='todas' || f.categoria===categoria)
    .filter(f => !busca || _semAcento(f.nome).includes(busca));
  const filtroAtivo = !!busca || categoria!=='todas';

  container.innerHTML = `
    <p class="small-muted" style="margin-bottom:4px;">${visiveis} de ${fichas.length} produto(s) visível(is) no catálogo agora.</p>
    ${filtroAtivo ? `<p class="small-muted" style="margin-bottom:14px;">Mostrando ${fichasFiltradas.length} de ${fichas.length} produto(s)${busca?` para "${escapeHtml(window._catalogoBusca)}"`:''}${categoria!=='todas'?` em "${escapeHtml(categoria)}"`:''}.</p>` : ''}
    ${fichasFiltradas.length===0 ? `
      <p class="small-muted">Nenhum produto encontrado${busca?` para "${escapeHtml(window._catalogoBusca)}"`:''}${categoria!=='todas'?` na categoria "${escapeHtml(categoria)}"`:''}.</p>
    ` : `
      <div class="catalogo-lista-scroll">
        <div class="catalogo-lista-legenda">
          <span class="catalogo-legenda-item"><span class="catalogo-legenda-dot catalogo-legenda-dot-visivel"></span>Visível no catálogo</span>
          <span class="catalogo-legenda-item"><span class="catalogo-legenda-dot catalogo-legenda-dot-prontaentrega"></span>Pronta entrega</span>
          <span class="catalogo-legenda-item"><span class="catalogo-legenda-dot catalogo-legenda-dot-encomenda"></span>Sob encomenda</span>
          <span class="catalogo-legenda-dica">Clique numa pílula pra marcar/desmarcar, sem precisar abrir o produto</span>
        </div>
        <div class="catalogo-lista">
          ${fichasFiltradas.map(f=>_catalogoListaLinhaHtml(f)).join('')}
        </div>
      </div>
    `}
  `;
}

/* Fase 4, parte 52 — mesmo padrão retrátil da Parte 50 (setinha, guardado
 * no localStorage do navegador — preferência de tela, não dado da
 * empresa), agora com nome/chave próprios desta tela. Recolhido por
 * padrão, pelo mesmo motivo: tirar peso visual de quem só quer ver/editar
 * produtos, não mexer na configuração da vitrine todo dia. */
function _catalogoVitrineColapsada(){
  try{ return localStorage.getItem('flynow_catalogo_vitrine_colapsada') !== '0'; }
  catch(e){ return true; }
}

function toggleCatalogoVitrineColapsada(){
  const novoColapsada = !_catalogoVitrineColapsada();
  try{ localStorage.setItem('flynow_catalogo_vitrine_colapsada', novoColapsada ? '1' : '0'); }
  catch(e){ /* ignora — só não lembra na próxima visita */ }
  App.rerender();
}

/* Fase 4, parte 80 — pedido da Mayara: "quero que o frete tenha a
 * setinha para fechar a janela igual da configuração da vitrine". Mesmo
 * padrão retrátil (setinha + localStorage) de _catalogoVitrineColapsada/
 * toggleCatalogoVitrineColapsada acima, só que com chave própria —
 * cada card lembra se está aberto/fechado de forma independente. O
 * botão "+ Novo frete" no cabeçalho usa event.stopPropagation() pra não
 * recolher/abrir o card sozinho ao clicar nele. */
function _catalogoFreteColapsada(){
  try{ return localStorage.getItem('flynow_catalogo_frete_colapsada') !== '0'; }
  catch(e){ return true; }
}

function toggleCatalogoFreteColapsada(){
  const novoColapsada = !_catalogoFreteColapsada();
  try{ localStorage.setItem('flynow_catalogo_frete_colapsada', novoColapsada ? '1' : '0'); }
  catch(e){ /* ignora — só não lembra na próxima visita */ }
  App.rerender();
}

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

/** Pedido da usuária: "logo do tamanho do retângulo rosa, mas encaixada,
 * possa movimentar para encaixar" — a logo agora ocupa quase todo o
 * cabeçalho (ver css/catalogo-publico.css, .cat-logo), então quando a
 * imagem enviada tem espaço em branco ou não está centralizada, estes 3
 * controles (posição X/Y + zoom) deixam ajustar até encaixar direito,
 * sem precisar reenviar a imagem editada. Aplicado via CSS
 * object-position + transform:scale(), tanto na prévia de Configurações
 * quanto na vitrine pública de verdade (ver _catAplicarBranding em
 * js/catalogo-publico.js). Não usa App.rerender() a cada arraste do
 * slider — só atualiza a prévia na hora (visual, sem ida ao banco a cada
 * pixel) e grava de fato só quando o usuário solta o controle (onchange
 * seria mais raro no meio do arraste do que oninput; como HTML <input
 * type=range> já dispara 'change' ao soltar, chamamos updateMeta ali).
 */
function _catalogo_ajustarLogoEncaixe(campo, valor){
  const num = Number(valor);
  // Atualiza a prévia (2 imagens: a pequena e o quadrado de encaixe) na
  // hora, sem esperar re-render — arrastar o slider precisa ser fluido.
  const posX = campo==='catalogoLogoPosX' ? num : (Store.get().meta.catalogoLogoPosX ?? 50);
  const posY = campo==='catalogoLogoPosY' ? num : (Store.get().meta.catalogoLogoPosY ?? 50);
  const escala = campo==='catalogoLogoEscala' ? num : (Store.get().meta.catalogoLogoEscala ?? 1);
  document.querySelectorAll('.catalogo-logo-preview, .catalogo-logo-encaixe-preview').forEach(img=>{
    img.style.objectPosition = `${posX}% ${posY}%`;
    img.style.transform = `scale(${escala})`;
  });
  Store.updateMeta({ [campo]: num });
}

/** Volta a logo pro encaixe padrão (centralizada, sem zoom). */
function _catalogo_resetarLogoEncaixe(){
  Store.updateMeta({ catalogoLogoPosX: 50, catalogoLogoPosY: 50, catalogoLogoEscala: 1 });
  App.rerender();
  showToast('Encaixe da logo restaurado.');
}

/** Salva a frase (slogan) mostrada abaixo do nome da empresa na vitrine. */
function _catalogo_salvarSlogan(input){
  const texto = (input.value||'').trim();
  Store.updateMeta({ catalogoSlogan: texto || null });
  showToast(texto ? 'Frase salva.' : 'Frase removida.');
}

/* ---------------- Frete e retirada (Fase 4, parte 75) ----------------
   Pedido da Mayara: "incluir no catálogo localidades e valores do
   frete... tenha uma cadastro de fretes onde eu coloque a localidade e
   o valor do frete... e tenha também a opção de retirada em loja". */
function _catalogoFretesListaHtml(fretes){
  if(!fretes || fretes.length===0){
    return `<p class="small-muted">Nenhuma localidade de frete cadastrada ainda — o cliente só verá a opção de retirar na loja (se estiver ativada acima).</p>`;
  }
  return `
    <table class="data-table">
      <thead><tr><th>Localidade</th><th class="num">Valor do frete</th><th></th></tr></thead>
      <tbody>
        ${fretes.map(f=>`
          <tr>
            <td data-label="Localidade">${escapeHtml(f.localidade)}</td>
            <td data-label="Valor do frete" class="num">${fmtBRL(f.valor)}</td>
            <td data-label="" style="text-align:right;">
              <button class="btn-icon" onclick="_catalogo_abrirFormFrete('${f.id}')">✏️</button>
              <button class="btn-icon" onclick="_catalogo_excluirFrete('${f.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function _catalogo_abrirFormFrete(id){
  const item = id ? Store.getFrete(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} frete</h3>
    <div class="form-grid single">
      <div class="field"><label>Localidade <span class="req">*</span></label><input type="text" id="frete_localidade" value="${item?escapeHtml(item.localidade):''}" placeholder="Ex: Centro, Bairro X, Cidade Y"></div>
      <div class="field"><label>Valor do frete <span class="req">*</span></label><input type="number" id="frete_valor" min="0" step="0.01" value="${item!=null?item.valor:''}" placeholder="Ex: 10,00"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="_catalogo_salvarFrete(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}

function _catalogo_salvarFrete(id){
  const localidade = txtInput('frete_localidade');
  if(!localidade){ setErro('frete_localidade', true); showToast('Informe a localidade.', 'erro'); return; }
  const valorInput = document.getElementById('frete_valor');
  const valor = Number(valorInput.value);
  if(valorInput.value==='' || !isFinite(valor) || valor<0){ setErro('frete_valor', true); showToast('Informe um valor de frete válido.', 'erro'); return; }
  const r = id ? Store.updateFrete(id, { localidade, valor }) : Store.addFrete({ localidade, valor });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  Modal.closeCustom();
  App.rerender();
  showToast('Frete salvo.');
}

function _catalogo_excluirFrete(id){
  if(!confirmar('Excluir este frete?')) return;
  Store.removeFrete(id);
  App.rerender();
  showToast('Frete removido.');
}

function _catalogo_togglePermiteRetirada(checked){
  Store.updateMeta({ catalogoPermiteRetirada: checked });
  showToast(checked ? '"Retirar na loja" ativado.' : '"Retirar na loja" desativado.');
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

/** Produto com grade (tamanho/cor) tem estoque "disponível" por LINHA da
 * grade — nunca um valor único pro produto inteiro. Usado só pra mostrar
 * o estado informativo da pílula "Pronta entrega" quando ela está
 * desabilitada na lista (ver _catalogoListaLinhaHtml). */
function _catalogoTemEstoqueDisponivel(ficha){
  if(ficha.temCor) return (ficha.cores||[]).some(c=>(ficha.variacoes||[]).some(v=>v.corId===c.id && v.estoqueQtd>0));
  if(ficha.temVariacao) return (ficha.variacoes||[]).some(v=>v.estoqueQtd>0);
  return (ficha.estoqueQtd||0) > 0;
}

function _catalogoListaLinhaHtml(ficha){
  const fotos = ficha.fotos || [];
  const capa = fotos.find(f=>f.capa) || fotos[0];
  // Fase 4/parte 42 — destaca na lista o produto que já tem "Tem variação
  // de tamanho" ligado mas ainda não teve a grade criada (ver
  // renderFichaDetalhe em js/render-fichas.js para o mesmo aviso).
  const variacoesPendentes = ficha.temVariacao && (ficha.variacoes||[]).length===0;
  // Fase 4, parte 78 — "Pronta entrega" só é um toggle de marcar/desmarcar
  // pra produto SEM tamanho/cor (o caso da grade, com estoque por linha,
  // continua se editando dentro do produto — ver
  // _catalogoListaAlternarProntaEntrega, abaixo).
  const prontaEntregaDesabilitada = !!ficha.temVariacao;
  const prontaEntregaLigada = _catalogoTemEstoqueDisponivel(ficha);
  return `
    <div class="catalogo-lista-linha" onclick="App.navigate('catalogo','${ficha.id}')">
      ${capa
        ? `<img src="${escapeHtml(capa.url)}" alt="" class="catalogo-lista-thumb">`
        : `<div class="catalogo-lista-thumb catalogo-lista-thumb-vazia">📦</div>`}
      <div class="catalogo-lista-info">
        <div class="catalogo-lista-nome">${escapeHtml(ficha.nome)}</div>
        <div class="small-muted">${escapeHtml(ficha.categoria||'')}${ficha.temVariacao?(variacoesPendentes?' · tamanhos pendentes':' · com tamanhos'):''}</div>
      </div>
      ${variacoesPendentes ? `<span class="badge badge-alerta" title="Tem variação de tamanho ligada, mas a grade ainda não foi criada">⚠️ criar tamanhos</span>` : ''}
      ${ficha.destaqueCatalogo ? `<span class="badge badge-info" title="Aparece na faixa de Destaques da vitrine pública">⭐ Destaque</span>` : ''}
      <div class="catalogo-lista-chips">
        <button type="button" class="catalogo-chip-toggle catalogo-chip-visivel ${ficha.visivelCatalogo?'ligado':''}" title="${ficha.visivelCatalogo?'Clique para tirar do catálogo':'Clique para deixar visível no catálogo'}" onclick="event.stopPropagation();_catalogoListaAlternarVisivel('${ficha.id}')">${ficha.visivelCatalogo?'✓ Visível':'Visível'}</button>
        <button type="button" class="catalogo-chip-toggle catalogo-chip-prontaentrega ${prontaEntregaLigada?'ligado':''} ${prontaEntregaDesabilitada?'desabilitado':''}" title="${prontaEntregaDesabilitada?'Produto com tamanho/cor — a disponibilidade é por linha da grade, dentro do produto':(prontaEntregaLigada?'Clique para marcar sem estoque':'Clique para marcar como pronta entrega')}" onclick="event.stopPropagation();_catalogoListaAlternarProntaEntrega('${ficha.id}')">${prontaEntregaLigada?'✓ Pronta entrega':'Pronta entrega'}</button>
        <button type="button" class="catalogo-chip-toggle catalogo-chip-encomenda ${ficha.aceitaEncomenda?'ligado':''}" title="${ficha.aceitaEncomenda?'Clique para desligar encomenda':'Clique para aceitar encomenda mesmo sem estoque'}" onclick="event.stopPropagation();_catalogoListaAlternarEncomenda('${ficha.id}')">${ficha.aceitaEncomenda?'✓ Sob encomenda':'Sob encomenda'}</button>
      </div>
      <span class="catalogo-lista-seta">›</span>
    </div>
  `;
}

/** Lista do Catálogo (Fase 4, parte 78) — pedido da Mayara: marcar/desmarcar
 * "Visível no catálogo" direto na lista, sem precisar abrir o produto.
 * Mesmo campo/efeito do toggle que já existia dentro do produto. */
function _catalogoListaAlternarVisivel(fichaId){
  const ficha = Store.getFicha(fichaId);
  if(!ficha) return;
  Store.updateFicha(fichaId, { visivelCatalogo: !ficha.visivelCatalogo });
  renderCatalogoListaProdutos();
  showToast(ficha.visivelCatalogo ? 'Produto visível no catálogo.' : 'Produto tirado do catálogo.');
}

/** Lista do Catálogo (Fase 4, parte 78) — marcar/desmarcar "Pronta entrega"
 * direto na lista. Só vale pra produto SEM tamanho/cor (ficha.temVariacao
 * false): "pronta entrega" nesse caso é simplesmente "tem estoque" —
 * então ligar grava estoqueQtd=1 (disponível) e desligar grava
 * estoqueQtd=0 (sem estoque, mas sem apagar nenhum cadastro). É um
 * controle rápido de sim/não; pra uma quantidade exata, continua editando
 * em Fichas Técnicas. Produto com grade (tamanho/cor) não usa este
 * toggle — a pílula fica desabilitada na lista (ver
 * _catalogoListaLinhaHtml) porque a disponibilidade ali é por linha da
 * grade, não um valor único pro produto inteiro. */
function _catalogoListaAlternarProntaEntrega(fichaId){
  const ficha = Store.getFicha(fichaId);
  if(!ficha || ficha.temVariacao) return;
  const ligarAgora = !(ficha.estoqueQtd > 0);
  Store.updateFicha(fichaId, { estoqueQtd: ligarAgora ? 1 : 0 });
  renderCatalogoListaProdutos();
  showToast(ligarAgora ? 'Marcado como pronta entrega.' : 'Marcado sem estoque (fora de pronta entrega).');
}

/** Lista do Catálogo (Fase 4, parte 78) — marcar/desmarcar "Sob encomenda"
 * direto na lista. Mesmo campo (aceitaEncomenda) e mesmo efeito do toggle
 * que já existia dentro do produto — ver _catalogoAlternarAceitaEncomenda.
 * Nunca apaga o prazo já digitado (ele só volta a valer se religar). */
function _catalogoListaAlternarEncomenda(fichaId){
  const ficha = Store.getFicha(fichaId);
  if(!ficha) return;
  Store.updateFicha(fichaId, { aceitaEncomenda: !ficha.aceitaEncomenda });
  renderCatalogoListaProdutos();
  showToast(ficha.aceitaEncomenda ? 'Produto aceita encomenda.' : 'Encomenda desligada para este produto.');
}

/** Tela de edição do catálogo de UM produto — mesmo conteúdo (fotos, tamanhos,
 * visibilidade, descrição) que antes vivia dentro de Fichas Técnicas. */
function renderCatalogoProduto(root, id){
  const ficha = Store.getFicha(id);
  if(!ficha){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Produto não encontrado.</span></div><button class="btn btn-secondary" onclick="App.navigate('catalogo')">Voltar para o Catálogo</button>`;
    return;
  }
  // Fichas antigas (ou fixtures de teste montadas direto em Store._state, sem
  // passar por addFicha/_carregarDoSupabase) podem não ter esses 2 arrays
  // ainda; nunca quebra a tela por isso.
  const variacoesFicha = ficha.variacoes || [];
  const fotosFicha = ficha.fotos || [];

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('catalogo')">← Voltar para o Catálogo</div>

    <div class="catalogo-box">
      <div class="catalogo-box-header">
        <div class="catalogo-box-title">
          <span class="icon">🛍️</span>
          <h2>${escapeHtml(ficha.nome)}</h2>
        </div>
        <label class="catalogo-toggle-visivel">
          <input type="checkbox" id="fi_visivelCatalogo_${ficha.id}" style="margin:0;" ${ficha.visivelCatalogo?'checked':''} onchange="Store.updateFicha('${ficha.id}',{visivelCatalogo:this.checked});App.rerender();showToast('Salvo.');">
          <span>${ficha.visivelCatalogo?'✅ Visível no catálogo':'🚫 Fora do catálogo'}</span>
        </label>
        <!-- Fase 4, parte 46: independente de "visível" — só decide se este
             produto entra na faixa de "Destaques" no topo da vitrine. Um
             produto fora do catálogo marcado aqui não aparece em lugar
             nenhum, porque a vitrine pública já filtra por visivelCatalogo
             antes de chegar na faixa de destaques (ver sql/035). -->
        <label class="catalogo-toggle-visivel">
          <input type="checkbox" id="fi_destaqueCatalogo_${ficha.id}" style="margin:0;" ${ficha.destaqueCatalogo?'checked':''} onchange="Store.updateFicha('${ficha.id}',{destaqueCatalogo:this.checked});App.rerender();showToast('Salvo.');">
          <span>${ficha.destaqueCatalogo?'⭐ Em destaque':'☆ Mostrar em destaque'}</span>
        </label>
        <!-- Fase 4, parte 77 — pedido da Mayara, pra uma cliente que vende
             doces/salgados (sem numeração): "ela vai disponibilizar os
             itens que estão disponível para pronta entrega e outros para
             encomenda". Independente de estoque/temVariacao/temCor: um
             produto pode estar disponível AGORA (com estoque) E, ao
             mesmo tempo, aceitar encomenda — quando o estoque zera, o
             produto nunca fica "Esgotado" na vitrine, só passa a mostrar
             "Sob encomenda" (ver js/catalogo-publico.js). -->
        <label class="catalogo-toggle-visivel">
          <input type="checkbox" id="fi_aceitaEncomenda_${ficha.id}" style="margin:0;" ${ficha.aceitaEncomenda?'checked':''} onchange="_catalogoAlternarAceitaEncomenda('${ficha.id}', this.checked)">
          <span>${ficha.aceitaEncomenda?'📦 Aceita encomenda':'Só pronta entrega'}</span>
        </label>
        <!-- Fase 4, parte 76 — pedido da Mayara: "cadastrar um único
             produto e cadastrar as cores deles". Ligar isto substitui a
             grade de tamanhos "sem cor" (abaixo) por uma grade própria
             por cor — nunca as duas ao mesmo tempo. Não apaga nada ao
             desligar (mesmo espírito do "Tem variação?" de Fichas
             Técnicas): as cores/tamanhos já cadastrados só ficam
             escondidos até religar. -->
        <label class="catalogo-toggle-visivel">
          <input type="checkbox" id="fi_temCor_${ficha.id}" style="margin:0;" ${ficha.temCor?'checked':''} onchange="_catalogoAlternarTemCor('${ficha.id}', this.checked)">
          <span>${ficha.temCor?'🎨 Com cores':'Sem cores'}</span>
        </label>
      </div>
      <div class="catalogo-box-body">

        <p class="small-muted" style="margin:-6px 0 14px;">${escapeHtml(ficha.categoria||'')} — preço, estoque simples e insumos continuam em <a onclick="App.navigate('fichas','${ficha.id}')" style="cursor:pointer;color:var(--acento-600);font-weight:600;">Fichas Técnicas</a>. Aqui é só o catálogo (o que aparece na vitrine pública).</p>

        ${ficha.aceitaEncomenda ? `
        <div class="field" style="max-width:420px;">
          <label>Prazo de encomenda <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <input type="text" id="fi_prazoEncomenda_${ficha.id}" value="${escapeHtml(ficha.prazoEncomenda||'')}" maxlength="140" placeholder="Ex: com 2 dias de antecedência" onchange="Store.updateFicha('${ficha.id}',{prazoEncomenda:this.value.trim()||null});showToast('Salvo.');">
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Mostrado na vitrine junto com "Sob encomenda" e incluído na mensagem do pedido pelo WhatsApp quando o cliente pede sem ter estoque pronto. Deixe em branco se não quiser informar um prazo.</span></span>
        </div>
        ` : ''}

        ${ficha.temCor ? _catalogoCoresHtml(ficha) : ''}

        ${!ficha.temCor && ficha.temVariacao && variacoesFicha.length===0 ? `
        <div class="catalogo-subsecao">
          <div class="catalogo-subsecao-titulo">📏 Tamanhos deste produto</div>
          <p class="catalogo-subsecao-desc">Escolha como este produto é vendido por tamanho/variação. Dá pra adicionar ou remover um tamanho avulso depois de criada a grade.</p>
          <div class="field" style="max-width:320px;">
            <label>Modelo de tamanhos</label>
            <select id="fi_presetTamanho_${ficha.id}" onchange="_catalogoAlternarPresetPersonalizado('${ficha.id}')">
              ${Object.entries(CATALOGO_PRESET_TAMANHOS).map(([chave,p])=>`<option value="${chave}">${escapeHtml(p.nome)}</option>`).join('')}
              <option value="personalizado">Personalizado (digite a lista)</option>
            </select>
          </div>
          <div class="field" id="fi_personalizadoWrap_${ficha.id}" style="display:none;max-width:320px;">
            <label>Lista de tamanhos, separados por vírgula, na ordem que quiser</label>
            <input type="text" id="fi_personalizadoTexto_${ficha.id}" placeholder="Ex: 300g, 500g, 1kg">
          </div>
          <button class="btn btn-secondary btn-sm" onclick="criarGradeTamanhoCatalogo('${ficha.id}')">Criar grade de tamanhos</button>
        </div>
        ` : ''}

        ${!ficha.temCor && ficha.temVariacao && variacoesFicha.length>0 ? `
        <div class="catalogo-subsecao">
          <div class="catalogo-subsecao-titulo">📏 Estoque por tamanho</div>
          <p class="catalogo-subsecao-desc">O "Estoque atual" da ficha é sempre a soma dos tamanhos aqui embaixo — é ele que alimenta a vitrine (disponível/esgotado por tamanho).</p>
          <div class="tamanho-grid">
            ${variacoesFicha.slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(v=>`
              <div class="tamanho-chip ${v.estoqueQtd<=0?'sem-estoque':''}">
                <button class="tamanho-chip-remover" title="Remover este tamanho" onclick="removerVariacaoTamanhoCatalogo('${ficha.id}','${v.id}')">✕</button>
                <span class="tam-num">${escapeHtml(v.tamanho)}</span>
                <input type="number" min="0" step="1" value="${v.estoqueQtd}" onchange="salvarEstoqueVariacaoCatalogo('${ficha.id}','${escapeHtml(v.tamanho).replace(/'/g,"\\'")}',this.value)">
              </div>
            `).join('')}
          </div>
          <div class="field" style="max-width:280px;margin:12px 0 0;">
            <label>Adicionar um tamanho novo</label>
            <div style="display:flex;gap:8px;">
              <input type="text" id="fi_novoTamanho_${ficha.id}" placeholder="Ex: 45">
              <button class="btn btn-secondary btn-sm" onclick="adicionarVariacaoTamanhoCatalogo('${ficha.id}')">+ Adicionar</button>
            </div>
          </div>
        </div>
        ` : ''}

        <div class="catalogo-subsecao">
          <div class="catalogo-subsecao-titulo">🖼️ Fotos do produto</div>
          <p class="catalogo-subsecao-desc">A primeira foto adicionada vira a capa automaticamente; escolha outra a qualquer momento com a ⭐.</p>
          ${fotosFicha.length===0 ? `
          <div class="foto-vazia"><span class="icon">🖼️</span>Nenhuma foto adicionada ainda.</div>
          ` : `
          <div class="fotos-grid">
            ${fotosFicha.slice().sort((a,b)=>a.ordem-b.ordem).map(f=>`
              <div class="foto-thumb ${f.capa?'capa':''}">
                <img src="${escapeHtml(f.url)}" alt="Foto do produto">
                ${f.capa
                  ? `<span class="capa-badge">Capa</span>`
                  : `<button class="foto-btn" title="Definir como capa" style="top:3px;left:3px;" onclick="Store.definirFotoCapa('${ficha.id}','${f.id}');App.rerender();">⭐</button>`}
                <button class="foto-btn" title="Remover foto" style="top:3px;right:3px;" onclick="removerFotoProdutoCatalogo('${ficha.id}','${f.id}')">🗑️</button>
              </div>
            `).join('')}
          </div>
          `}
          <div class="field" style="max-width:320px;margin:0;">
            <input type="file" id="fi_uploadFoto_${ficha.id}" accept="image/*" onchange="subirFotoProdutoCatalogo('${ficha.id}')">
            <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">JPG ou PNG. Requer o bucket "produtos-fotos" configurado no Supabase (ver sql/025).</span></span>
          </div>
        </div>

        <div class="catalogo-subsecao">
          <div class="catalogo-subsecao-titulo">📝 Descrição para o catálogo</div>
          <p class="catalogo-subsecao-desc">Pode ser diferente de qualquer descrição interna — este texto é o que o cliente final vê na vitrine.</p>
          <textarea id="fi_descCatalogo_${ficha.id}" rows="3" placeholder="Texto que o cliente final vê na vitrine..." onchange="Store.updateFicha('${ficha.id}',{descricaoCatalogo:this.value});showToast('Salvo.');">${escapeHtml(ficha.descricaoCatalogo||'')}</textarea>
        </div>

      </div>
    </div>
  `;
}

/* ---------------- Cores por produto (Fase 4, parte 76) ----------------
   Pedido da Mayara: "cadastrar um único produto e cadastrar as cores
   deles, e no catálogo ficar as bolinhas com as cores correspondentes e
   numerações disponíveis". Cada cor tem sua própria grade de tamanhos
   (mesma UI de "Estoque por tamanho" de sempre, só que uma cópia por
   cor) — estoque 100% independente de cor pra cor. */
function _catalogoCoresHtml(ficha){
  const cores = (ficha.cores||[]).slice().sort((a,b)=>a.ordem-b.ordem);
  const variacoes = ficha.variacoes || [];
  return `
    <div class="catalogo-subsecao">
      <div class="catalogo-subsecao-titulo">🎨 Cores deste produto</div>
      <p class="catalogo-subsecao-desc">Cada cor tem sua própria grade de tamanhos e estoque, independente das outras. No catálogo, o cliente vê uma bolinha para cada cor e escolhe o tamanho disponível dela.</p>

      ${cores.length===0 ? `<p class="small-muted">Nenhuma cor cadastrada ainda — adicione a primeira abaixo.</p>` : cores.map(cor=>{
        const variacoesCor = variacoes.filter(v=>v.corId===cor.id);
        return `
        <div class="catalogo-cor-bloco">
          <div class="catalogo-cor-bloco-topo">
            <span class="catalogo-cor-bolinha" style="background:${escapeHtml(cor.hex)};" title="${escapeHtml(cor.hex)}"></span>
            <b>${escapeHtml(cor.nome)}</b>
            <button class="btn-icon" title="Remover esta cor" onclick="removerCorProdutoCatalogo('${ficha.id}','${cor.id}')">🗑️</button>
          </div>
          ${variacoesCor.length===0 ? `
          <div class="field" style="max-width:320px;">
            <label>Modelo de tamanhos</label>
            <select id="fi_presetTamanhoCor_${ficha.id}_${cor.id}" onchange="_catalogoAlternarPresetPersonalizadoCor('${ficha.id}','${cor.id}')">
              ${Object.entries(CATALOGO_PRESET_TAMANHOS).map(([chave,p])=>`<option value="${chave}">${escapeHtml(p.nome)}</option>`).join('')}
              <option value="personalizado">Personalizado (digite a lista)</option>
            </select>
          </div>
          <div class="field" id="fi_personalizadoWrapCor_${ficha.id}_${cor.id}" style="display:none;max-width:320px;">
            <label>Lista de tamanhos, separados por vírgula, na ordem que quiser</label>
            <input type="text" id="fi_personalizadoTextoCor_${ficha.id}_${cor.id}" placeholder="Ex: 36, 37, 38">
          </div>
          <button class="btn btn-secondary btn-sm" onclick="criarGradeTamanhoCorCatalogo('${ficha.id}','${cor.id}')">Criar grade de tamanhos desta cor</button>
          ` : `
          <div class="tamanho-grid">
            ${variacoesCor.slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(v=>`
              <div class="tamanho-chip ${v.estoqueQtd<=0?'sem-estoque':''}">
                <button class="tamanho-chip-remover" title="Remover este tamanho" onclick="removerVariacaoTamanhoCatalogo('${ficha.id}','${v.id}')">✕</button>
                <span class="tam-num">${escapeHtml(v.tamanho)}</span>
                <input type="number" min="0" step="1" value="${v.estoqueQtd}" onchange="salvarEstoqueVariacaoCatalogo('${ficha.id}','${escapeHtml(v.tamanho).replace(/'/g,"\\'")}',this.value,'${cor.id}')">
              </div>
            `).join('')}
          </div>
          <div class="field" style="max-width:280px;margin:12px 0 0;">
            <label>Adicionar um tamanho novo nesta cor</label>
            <div style="display:flex;gap:8px;">
              <input type="text" id="fi_novoTamanhoCor_${ficha.id}_${cor.id}" placeholder="Ex: 45">
              <button class="btn btn-secondary btn-sm" onclick="adicionarVariacaoTamanhoCorCatalogo('${ficha.id}','${cor.id}')">+ Adicionar</button>
            </div>
          </div>
          `}
        </div>
        `;
      }).join('')}

      <div class="catalogo-cor-nova">
        <div class="field" style="max-width:200px;display:inline-block;margin-right:10px;">
          <label>Nova cor</label>
          <input type="text" id="fi_novaCorNome_${ficha.id}" placeholder="Ex: Branco">
        </div>
        <div class="field" style="max-width:70px;display:inline-block;margin-right:10px;">
          <label>Cor</label>
          <input type="color" id="fi_novaCorHex_${ficha.id}" value="#CCCCCC">
        </div>
        <button class="btn btn-secondary btn-sm" onclick="adicionarCorProdutoCatalogo('${ficha.id}')">+ Adicionar cor</button>
      </div>

      <p class="small-muted" style="margin-top:12px;">Já tem produtos cadastrados em separado por cor (ex: "SAPATO 01 BRANCO" + "SAPATO 01 PRETO")? Use a <a onclick="App.navigate('catalogoMesclarCores','${ficha.id}');return false;" style="cursor:pointer;color:var(--acento-600);font-weight:600;">ferramenta de juntar automaticamente</a> em vez de recriar tudo daqui.</p>
    </div>
  `;
}

/** Liga/desliga "aceita encomenda" (Fase 4, parte 77) — nunca apaga o prazo já digitado ao desligar, só deixa de valer até religar (mesmo espírito de temCor/temVariacao, acima). */
function _catalogoAlternarAceitaEncomenda(fichaId, ligado){
  Store.updateFicha(fichaId, { aceitaEncomenda: ligado });
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Salvo.');
}

/** Liga/desliga "tem cor" — mesmo espírito do "Tem variação?" de Fichas Técnicas: nunca apaga nada ao desligar, só esconde a seção até religar. Ligar também liga "tem variação" (uma cor sempre tem sua própria grade de tamanhos). */
function _catalogoAlternarTemCor(fichaId, ligado){
  const dados = ligado ? { temCor:true, temVariacao:true } : { temCor:false };
  Store.updateFicha(fichaId, dados);
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Salvo.');
}

/** Adiciona uma cor nova ao produto (nome + hex escolhido no seletor de cor). */
function adicionarCorProdutoCatalogo(fichaId){
  const nomeEl = document.getElementById('fi_novaCorNome_'+fichaId);
  const hexEl = document.getElementById('fi_novaCorHex_'+fichaId);
  const r = Store.addCorProduto(fichaId, { nome: nomeEl?nomeEl.value:'', hex: hexEl?hexEl.value:'#CCCCCC' });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Cor adicionada.');
}

/** Remove uma cor (e a grade de tamanhos dela) — bloqueado pelo Store se já existir venda registrada com essa cor. */
function removerCorProdutoCatalogo(fichaId, corId){
  if(!confirmar('Remover esta cor e toda a grade de tamanhos dela?')) return;
  const r = Store.removerCorProduto(fichaId, corId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}

/** Mostra/esconde o campo de texto do preset "Personalizado", dentro do bloco de UMA cor. */
function _catalogoAlternarPresetPersonalizadoCor(fichaId, corId){
  const presetEl = document.getElementById(`fi_presetTamanhoCor_${fichaId}_${corId}`);
  const wrap = document.getElementById(`fi_personalizadoWrapCor_${fichaId}_${corId}`);
  if(wrap) wrap.style.display = (presetEl && presetEl.value==='personalizado') ? '' : 'none';
}

/** Cria a grade de tamanhos de UMA cor específica (preset ou lista personalizada) — só a primeira vez para aquela cor, ver Store.criarVariacoesTamanho(fichaId, linhas, corId). */
function criarGradeTamanhoCorCatalogo(fichaId, corId){
  const presetEl = document.getElementById(`fi_presetTamanhoCor_${fichaId}_${corId}`);
  const preset = presetEl ? presetEl.value : '';
  let linhas;
  if(preset==='personalizado'){
    const textoEl = document.getElementById(`fi_personalizadoTextoCor_${fichaId}_${corId}`);
    const texto = textoEl ? textoEl.value : '';
    linhas = texto.split(',').map(t=>t.trim()).filter(t=>t).map((t,i)=>({ tamanho:t, ordem:i+1 }));
    if(linhas.length===0){ showToast('Digite pelo menos um tamanho.', 'erro'); return; }
  }else{
    const p = CATALOGO_PRESET_TAMANHOS[preset];
    if(!p){ showToast('Escolha um modelo de tamanhos.', 'erro'); return; }
    linhas = p.linhas;
  }
  const r = Store.criarVariacoesTamanho(fichaId, linhas, corId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Grade de tamanhos criada.');
}

/** Adiciona uma linha avulsa na grade já existente de UMA cor específica. */
function adicionarVariacaoTamanhoCorCatalogo(fichaId, corId){
  const input = document.getElementById(`fi_novoTamanhoCor_${fichaId}_${corId}`);
  const valor = input ? input.value : '';
  const r = Store.adicionarVariacaoTamanho(fichaId, valor, corId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Tamanho adicionado.');
}

/** Catálogo Online — cria a grade de tamanhos de um produto (preset ou lista personalizada) — só a primeira vez, ver Store.criarVariacoesTamanho. */
function criarGradeTamanhoCatalogo(fichaId){
  const presetEl = document.getElementById('fi_presetTamanho_'+fichaId);
  const preset = presetEl ? presetEl.value : '';
  let linhas;
  if(preset==='personalizado'){
    const textoEl = document.getElementById('fi_personalizadoTexto_'+fichaId);
    const texto = textoEl ? textoEl.value : '';
    linhas = texto.split(',').map(t=>t.trim()).filter(t=>t).map((t,i)=>({ tamanho:t, ordem:i+1 }));
    if(linhas.length===0){ showToast('Digite pelo menos um tamanho.', 'erro'); return; }
  }else{
    const p = CATALOGO_PRESET_TAMANHOS[preset];
    if(!p){ showToast('Escolha um modelo de tamanhos.', 'erro'); return; }
    linhas = p.linhas;
  }
  const r = Store.criarVariacoesTamanho(fichaId, linhas);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Grade de tamanhos criada.');
}

/** Catálogo Online — mostra/esconde o campo de texto do preset "Personalizado". */
function _catalogoAlternarPresetPersonalizado(fichaId){
  const presetEl = document.getElementById('fi_presetTamanho_'+fichaId);
  const wrap = document.getElementById('fi_personalizadoWrap_'+fichaId);
  if(wrap) wrap.style.display = (presetEl && presetEl.value==='personalizado') ? '' : 'none';
}

/** Catálogo Online — adiciona uma linha avulsa na grade já existente (ex: chegou um tamanho novo). */
function adicionarVariacaoTamanhoCatalogo(fichaId){
  const input = document.getElementById('fi_novoTamanho_'+fichaId);
  const valor = input ? input.value : '';
  const r = Store.adicionarVariacaoTamanho(fichaId, valor);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Tamanho adicionado.');
}

/** Catálogo Online — remove uma linha da grade (não mexe no histórico de vendas/movimentações que já citam esse tamanho). */
function removerVariacaoTamanhoCatalogo(fichaId, variacaoId){
  if(!confirmar('Remover este tamanho da grade? O histórico de vendas e movimentações que já citam esse tamanho não é afetado — só deixa de existir pra novas vendas.')) return;
  const r = Store.removerVariacaoTamanho(fichaId, variacaoId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}

/** Catálogo Online — salva o estoque de um tamanho específico e atualiza a tela. `corId` (Fase 4, parte 76): opcional, escopa a qual cor pertence esse tamanho. */
function salvarEstoqueVariacaoCatalogo(fichaId, tamanho, valor, corId){
  const qtd = valor==='' ? 0 : parseFloat(valor);
  const r = Store.updateEstoqueVariacao(fichaId, tamanho, qtd<0?0:qtd, corId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}

/** Catálogo Online — envia a foto escolhida para o Storage (bucket "produtos-fotos") e registra no produto. */
async function subirFotoProdutoCatalogo(fichaId){
  const input = document.getElementById('fi_uploadFoto_'+fichaId);
  const file = input && input.files && input.files[0];
  if(!file) return;
  const r = await Store.uploadFotoProduto(fichaId, file);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
  showToast('Foto adicionada.');
}

/** Catálogo Online — remove uma foto do produto (do cadastro e do Storage). */
function removerFotoProdutoCatalogo(fichaId, fotoId){
  if(!confirmar('Remover esta foto do produto?')) return;
  const r = Store.removeFotoProduto(fichaId, fotoId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}

/* =====================================================================
   Ferramenta de juntar produtos em cores (Fase 4, parte 76)
   ---------------------------------------------------------------------
   Pedido da Mayara: "Hoje eu cadastro SAPATO 01 BRANCO, SAPATO 1
   PRETO... Eu quero cadastrar um único produto e cadastrar as cores
   deles" — em vez de recadastrar tudo à mão, esta tela junta produtos já
   existentes (cada um virando uma cor nova do produto principal
   escolhido), preservando histórico de vendas e o estoque atual de cada
   um (ver Store.mesclarFichasEmCores).
   ===================================================================== */
let _mesclarCoresLinhas = null;

function renderCatalogoMesclarCores(root, principalIdPreSelecionado){
  const state = Store.get();
  // Produto arquivado (Fase 4, parte 83) não entra como opção aqui — já
  // foi descontinuado de propósito, não faz sentido virar nem produto
  // principal nem cor nova de outro.
  const fichas = state.fichas.filter(f=>!f.arquivado).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));

  // Reinicia a lista de linhas só na primeira vez que a tela abre (não a
  // cada re-render, senão perderia o que a usuária já preencheu).
  if(!_mesclarCoresLinhas){
    _mesclarCoresLinhas = {
      principalId: principalIdPreSelecionado || (fichas[0] ? fichas[0].id : ''),
      linhas: [{ fichaId:'', nomeCor:'', hex:'#CCCCCC' }]
    };
  }
  const dados = _mesclarCoresLinhas;

  if(fichas.length<2){
    root.innerHTML = `
      <div class="link-back" onclick="_mesclarCoresVoltar()">← Voltar</div>
      <div class="note-box"><span class="icon">ℹ️</span><span>Você precisa de pelo menos 2 produtos cadastrados para usar esta ferramenta.</span></div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="link-back" onclick="_mesclarCoresVoltar()">← Voltar</div>

    <div class="catalogo-box">
      <div class="catalogo-box-header"><div class="catalogo-box-title"><span class="icon">🎨</span><h2>Juntar produtos em cores</h2></div></div>
      <div class="catalogo-box-body">
        <p class="small-muted" style="margin-top:-4px;">Escolha o produto principal (o que vai sobreviver e passar a ter cores) e, para cada produto que hoje é uma cor separada, escolha o produto e dê um nome para essa cor. O histórico de vendas e o estoque atual de cada um são preservados — os produtos escolhidos como cor são excluídos ao final.</p>

        <div class="field" style="max-width:360px;">
          <label>Produto principal (o que vai sobreviver, com cores)</label>
          <select id="mc_principal" onchange="_mesclarCoresAtualizarPrincipal(this.value)">
            ${fichas.map(f=>`<option value="${f.id}" ${dados.principalId===f.id?'selected':''}>${escapeHtml(f.nome)}</option>`).join('')}
          </select>
        </div>

        <div class="catalogo-subsecao" style="margin-top:16px;">
          <div class="catalogo-subsecao-titulo">Produtos que vão virar uma cor</div>
          ${dados.linhas.map((linha,i)=>`
            <div class="catalogo-cor-nova" style="margin-bottom:10px;display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">
              <div class="field" style="max-width:260px;margin:0;">
                <label>Produto</label>
                <select onchange="_mesclarCoresAtualizarLinha(${i},'fichaId',this.value)">
                  <option value="">Selecione...</option>
                  ${fichas.filter(f=>f.id!==dados.principalId).map(f=>`<option value="${f.id}" ${linha.fichaId===f.id?'selected':''}>${escapeHtml(f.nome)}</option>`).join('')}
                </select>
              </div>
              <div class="field" style="max-width:160px;margin:0;">
                <label>Nome da cor</label>
                <input type="text" value="${escapeHtml(linha.nomeCor)}" placeholder="Ex: Branco" onchange="_mesclarCoresAtualizarLinha(${i},'nomeCor',this.value)">
              </div>
              <div class="field" style="max-width:70px;margin:0;">
                <label>Cor</label>
                <input type="color" value="${linha.hex}" onchange="_mesclarCoresAtualizarLinha(${i},'hex',this.value)">
              </div>
              ${dados.linhas.length>1 ? `<button type="button" class="btn-icon" title="Remover esta linha" onclick="_mesclarCoresRemoverLinha(${i})">🗑️</button>` : ''}
            </div>
          `).join('')}
          <button type="button" class="btn btn-secondary btn-sm" onclick="_mesclarCoresAdicionarLinha()">+ Adicionar outro produto</button>
        </div>

        <div class="modal-actions" style="margin-top:16px;">
          <button class="btn btn-secondary" onclick="_mesclarCoresVoltar()">Cancelar</button>
          <button class="btn btn-primary" onclick="_mesclarCoresConfirmar()">Mesclar produtos</button>
        </div>
      </div>
    </div>
  `;
}

function _mesclarCoresVoltar(){
  _mesclarCoresLinhas = null;
  App.navigate('catalogo');
}
function _mesclarCoresAtualizarPrincipal(fichaId){
  _mesclarCoresLinhas.principalId = fichaId;
  // Uma linha que apontava pro mesmo produto que virou o principal deixa
  // de fazer sentido (não pode ser cor de si mesmo) — limpa essa linha.
  _mesclarCoresLinhas.linhas.forEach(l=>{ if(l.fichaId===fichaId) l.fichaId=''; });
  App.rerender();
}
function _mesclarCoresAtualizarLinha(indice, campo, valor){
  if(!_mesclarCoresLinhas.linhas[indice]) return;
  _mesclarCoresLinhas.linhas[indice][campo] = valor;
}
function _mesclarCoresAdicionarLinha(){
  _mesclarCoresLinhas.linhas.push({ fichaId:'', nomeCor:'', hex:'#CCCCCC' });
  App.rerender();
}
function _mesclarCoresRemoverLinha(indice){
  _mesclarCoresLinhas.linhas.splice(indice,1);
  App.rerender();
}
function _mesclarCoresConfirmar(){
  const dados = _mesclarCoresLinhas;
  const linhasPreenchidas = dados.linhas.filter(l=>l.fichaId);
  if(linhasPreenchidas.length===0){ showToast('Escolha pelo menos um produto para virar cor.', 'erro'); return; }
  const semNome = linhasPreenchidas.find(l=>!(l.nomeCor||'').trim());
  if(semNome){ showToast('Dê um nome para cada cor escolhida.', 'erro'); return; }
  const principal = Store.getFicha(dados.principalId);
  const nomesEnvolvidos = linhasPreenchidas.map(l=>Store.getFicha(l.fichaId)).filter(Boolean).map(f=>f.nome);
  if(!confirmar(`Juntar ${nomesEnvolvidos.join(', ')} como cores de "${principal?principal.nome:''}"? Os produtos escolhidos como cor serão excluídos (o histórico de vendas e o estoque atual são preservados dentro do produto principal).`)) return;

  const r = Store.mesclarFichasEmCores(dados.principalId, linhasPreenchidas.map(l=>({ fichaId:l.fichaId, nomeCor:l.nomeCor, hex:l.hex })));
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  const principalId = dados.principalId;
  _mesclarCoresLinhas = null;
  App.rerender();
  App.navigate('catalogo', principalId);
  showToast('Produtos mesclados com sucesso.');
}
