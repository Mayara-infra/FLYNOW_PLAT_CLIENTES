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
          <h2>Catálogo Online</h2>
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
  // Fase 4/parte 42 — destaca na lista o produto que já tem "Tem variação
  // de tamanho" ligado mas ainda não teve a grade criada (ver
  // renderFichaDetalhe em js/render-fichas.js para o mesmo aviso).
  const variacoesPendentes = ficha.temVariacao && (ficha.variacoes||[]).length===0;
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
      </div>
      <div class="catalogo-box-body">

        <p class="small-muted" style="margin:-6px 0 14px;">${escapeHtml(ficha.categoria||'')} — preço, estoque simples e insumos continuam em <a onclick="App.navigate('fichas','${ficha.id}')" style="cursor:pointer;color:var(--acento-600);font-weight:600;">Fichas Técnicas</a>. Aqui é só o catálogo (o que aparece na vitrine pública).</p>

        ${ficha.temVariacao && variacoesFicha.length===0 ? `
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

        ${ficha.temVariacao && variacoesFicha.length>0 ? `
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

/** Catálogo Online — salva o estoque de um tamanho específico e atualiza a tela. */
function salvarEstoqueVariacaoCatalogo(fichaId, tamanho, valor){
  const qtd = valor==='' ? 0 : parseFloat(valor);
  const r = Store.updateEstoqueVariacao(fichaId, tamanho, qtd<0?0:qtd);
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
