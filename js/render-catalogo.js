/* =====================================================================
   FLYNOW GESTÃO — Catálogo Online (piloto VK Shoes): tela própria em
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
   ===================================================================== */

/** Cadastros → Catálogo: lista todos os produtos cadastrados, cada linha leva
 * para renderCatalogoProduto (onde o catálogo daquele produto é editado). */
function renderCatalogo(root){
  const state = Store.get();
  const fichas = state.fichas.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const visiveis = fichas.filter(f=>f.visivelCatalogo).length;

  root.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="display:flex;align-items:center;gap:8px;">Catálogo Online <span class="badge-piloto">Piloto VK Shoes</span></h2>
          <p>Escolha quais produtos aparecem na vitrine pública, com fotos, descrição e — para produtos com tamanho — o estoque de cada tamanho. Clique num produto para editar o catálogo dele. A vitrine em si (link, WhatsApp, logo, cores) é configurada em Configurações → Catálogo Online.</p>
        </div>
      </div>
      ${fichas.length===0 ? `
        <p class="small-muted">Nenhum produto cadastrado ainda. Cadastre primeiro em Produtos (menu Estoque).</p>
      ` : `
        <p class="small-muted" style="margin-bottom:14px;">${visiveis} de ${fichas.length} produto(s) visível(is) no catálogo agora.</p>
        <div class="catalogo-lista">
          ${fichas.map(f=>_catalogoListaLinhaHtml(f)).join('')}
        </div>
      `}
    </div>
  `;
}

function _catalogoListaLinhaHtml(ficha){
  const fotos = ficha.fotos || [];
  const capa = fotos.find(f=>f.capa) || fotos[0];
  return `
    <div class="catalogo-lista-linha" onclick="App.navigate('catalogo','${ficha.id}')">
      ${capa
        ? `<img src="${escapeHtml(capa.url)}" alt="" class="catalogo-lista-thumb">`
        : `<div class="catalogo-lista-thumb catalogo-lista-thumb-vazia">📦</div>`}
      <div class="catalogo-lista-info">
        <div class="catalogo-lista-nome">${escapeHtml(ficha.nome)}</div>
        <div class="small-muted">${escapeHtml(ficha.categoria||'')}${ficha.temVariacao?' · com tamanhos':''}</div>
      </div>
      <span class="badge ${ficha.visivelCatalogo?'badge-verde':'badge-neutro'}">${ficha.visivelCatalogo?'Visível':'Fora do catálogo'}</span>
      <span class="catalogo-lista-seta">›</span>
    </div>
  `;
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
          <span class="badge-piloto">Piloto VK Shoes</span>
        </div>
        <label class="catalogo-toggle-visivel">
          <input type="checkbox" id="fi_visivelCatalogo_${ficha.id}" style="margin:0;" ${ficha.visivelCatalogo?'checked':''} onchange="Store.updateFicha('${ficha.id}',{visivelCatalogo:this.checked});App.rerender();showToast('Salvo.');">
          <span>${ficha.visivelCatalogo?'✅ Visível no catálogo':'🚫 Fora do catálogo'}</span>
        </label>
      </div>
      <div class="catalogo-box-body">

        <p class="small-muted" style="margin:-6px 0 14px;">${escapeHtml(ficha.categoria||'')} — preço, estoque simples e insumos continuam em <a onclick="App.navigate('fichas','${ficha.id}')" style="cursor:pointer;color:var(--acento-600);font-weight:600;">Fichas Técnicas</a>. Aqui é só o catálogo (o que aparece na vitrine pública).</p>

        ${ficha.temVariacao ? `
        <div class="catalogo-subsecao">
          <div class="catalogo-subsecao-titulo">📏 Estoque por tamanho</div>
          <p class="catalogo-subsecao-desc">O "Estoque atual" da ficha é sempre a soma dos tamanhos aqui embaixo — é ele que alimenta a vitrine (disponível/esgotado por tamanho).</p>
          <div class="tamanho-grid">
            ${variacoesFicha.slice().sort((a,b)=>a.tamanho-b.tamanho).map(v=>`
              <div class="tamanho-chip ${v.estoqueQtd<=0?'sem-estoque':''}">
                <span class="tam-num">Tam. ${v.tamanho}</span>
                <input type="number" min="0" step="1" value="${v.estoqueQtd}" onchange="salvarEstoqueVariacaoCatalogo('${ficha.id}',${v.tamanho},this.value)">
              </div>
            `).join('')}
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
            <span class="help">JPG ou PNG. Requer o bucket "produtos-fotos" configurado no Supabase (ver sql/025).</span>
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

/** Catálogo Online (piloto VK Shoes) — salva o estoque de um tamanho específico (33 a 44) e atualiza a tela. */
function salvarEstoqueVariacaoCatalogo(fichaId, tamanho, valor){
  const qtd = valor==='' ? 0 : parseFloat(valor);
  const r = Store.updateEstoqueVariacao(fichaId, tamanho, qtd<0?0:qtd);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}

/** Catálogo Online (piloto VK Shoes) — envia a foto escolhida para o Storage (bucket "produtos-fotos") e registra no produto. */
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

/** Catálogo Online (piloto VK Shoes) — remove uma foto do produto (do cadastro e do Storage). */
function removerFotoProdutoCatalogo(fichaId, fotoId){
  if(!confirmar('Remover esta foto do produto?')) return;
  const r = Store.removeFotoProduto(fichaId, fotoId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('catalogo', fichaId);
}
