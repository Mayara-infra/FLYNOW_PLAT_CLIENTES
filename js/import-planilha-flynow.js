/* =====================================================================
   FLYNOW GESTÃO — Importar a planilha modelo FLYNOW de uma vez só
   ---------------------------------------------------------------------
   Fase 4, parte 54. Pedido da usuária, com a planilha real de um cliente
   dela (SANTOS CORREIA ARQUITETURA E ENGENHARIA), que usava a planilha
   padrão da FLYNOW (a mesma distribuída em "DNA e Metodologia FLYNOW")
   antes de vir pro sistema: "quero uma forma de imputar essa planilha no
   sistema e puxar todos os dados de uma vez só, por que se não da muito
   trabalho paara colocar ttudo manualmente".

   ESCOPO DESTA PARTE (confirmado com a usuária antes de começar — ver
   pergunta feita e respondida no chat): reconhece o modelo específico da
   planilha padrão FLYNOW (não qualquer planilha — pra isso já existe o
   "Importar relatório" de Entradas/Saídas, mais genérico) e importa:
     - Aba "Cadastros" → Serviços (nome; "Valor" geralmente vem em
       branco na planilha, então o serviço é criado com valor 0 e a
       usuária precisa preencher/precificar depois — nunca inventamos
       um valor).
     - Aba "Meus Clientes" → Clientes (nome, WhatsApp, endereço/outra
       informação). As colunas "Nº de vendas/serviços" e "Receita
       gerada" NÃO são trazidas — são números CALCULADOS pela própria
       planilha a partir do histórico dela, e o sistema já calcula os
       mesmos números sozinho a partir das Entradas importadas; trazer
       os valores da planilha arriscaria descolar do que o sistema
       realmente tem lançado.
     - Cada aba de mês (Janeiro a Dezembro) → Entradas e Saídas. Os
       meses variam de layout entre si (ex.: a planilha real usada para
       validar tinha "Valor" simples em Janeiro-Junho e "Valor Previsto"
       + "Valor Recebido" em Julho-Dezembro) — por isso a leitura é
       SEMPRE por TEXTO do cabeçalho (linha 7, dentro do intervalo de
       colunas de cada bloco), nunca por letra de coluna fixa. Os blocos
       de Entradas/Saídas/Movimentações são localizados pelos rótulos da
       linha 2 ("Controle de Entradas" / "Controle de Saídas" /
       "Movimentações do Estoque"), então a posição exata das colunas
       pode mudar de mês pra mês sem quebrar a leitura.
     - Aba "CAIXINHAS" → os 4 percentuais (Operacional, Investimento,
       Pró-labore, Reserva de Emergência) — só são salvos se os 4 vierem
       preenchidos E somarem exatamente 100%, a mesma regra que a tela
       de Caixinhas já exige manualmente (nunca "arredonda" ou inventa o
       que falta).

   FICA PARA UMA PRÓXIMA PARTE (a planilha usada para validar não tinha
   nenhum dado real nessas abas — não dava pra testar com segurança):
   Produtos e Materiais/Insumos (aba Cadastros), Controle de Estoque,
   Movimentações de estoque (dentro de cada mês) e Registro de Fiados.
   Quando alguma dessas é encontrada com linhas preenchidas, a tela de
   conferência avisa que existe mas ainda não é importada — nunca some
   com o dado silenciosamente.

   FLUXO (dentro de um modal, 3 telas — mesmo padrão de
   js/import-fluxocaixa.js): Upload → Conferência (uma seção por tipo de
   dado, cada uma com suas próprias caixinhas "Importar") → Resultado.

   Reaproveita as mesmas funções de cadastro manual por baixo
   (Store.addServico/addCliente/addEntrada/addSaida/salvarPercentuaisCaixinhas
   e os "obterOuCriarCategoria...PorNome" já usados no resto do sistema)
   através de Store.importarPlanilhaFlynow — nenhuma regra de negócio é
   duplicada aqui, só a leitura da planilha e a tela de conferência.
   Reaproveita também _normalizarTextoImportacao/_parseNumeroImportado
   (js/import-produtos.js) e _parseDataFluxoCaixa (js/import-fluxocaixa.js),
   carregados antes deste arquivo no index.html.
   ===================================================================== */

const MESES_PLANILHA_FLYNOW = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function _pflynow_normTxt(s){
  return _normalizarTextoImportacao(s);
}

/** Converte uma aba (worksheet do SheetJS) numa matriz de linhas (array de arrays), 0-indexado. */
function _pflynow_linhas(sheet){
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
}

/** Acha, numa linha de cabeçalho, a coluna cujo texto é EXATAMENTE um dos alvos (normalizado). */
function _pflynow_achaColunaExata(linha, alvos){
  const norm = (linha || []).map(h => _pflynow_normTxt(h));
  for(const alvo of alvos){
    const idx = norm.findIndex(h => h === alvo);
    if(idx !== -1) return idx;
  }
  return -1;
}

/**
 * Acha, numa linha de cabeçalho, a coluna de um campo nosso — primeiro por
 * igualdade exata, depois por "contém" (nessa ordem, pra "Valor" não roubar
 * a coluna de "Valor Recebido" antes dela ser reconhecida à parte). `usados`
 * é um Set de índices já atribuídos a OUTRO campo, pra nunca reaproveitar a
 * mesma coluna duas vezes dentro do mesmo bloco.
 */
function _pflynow_achaColuna(linha, alvos, usados){
  const norm = (linha || []).map(h => _pflynow_normTxt(h));
  const usadosSet = usados || new Set();
  for(const alvo of alvos){
    const idx = norm.findIndex((h,i) => !usadosSet.has(i) && h === alvo);
    if(idx !== -1) return idx;
  }
  for(const alvo of alvos){
    const idx = norm.findIndex((h,i) => !usadosSet.has(i) && h.includes(alvo));
    if(idx !== -1) return idx;
  }
  return -1;
}

/** Aba "Cadastros" → lista de Serviços (nome + valor, se preenchido) + contagem de Produtos/Materiais encontrados (não importados nesta versão). */
function _pflynow_parseCadastros(wb){
  const resultado = { servicos: [], produtosEncontrados: 0, materiaisEncontrados: 0 };
  const sheet = wb.Sheets['Cadastros'];
  if(!sheet) return resultado;
  const linhas = _pflynow_linhas(sheet);

  let headerRowIdx = -1, colServ = -1;
  for(let r=0; r<Math.min(linhas.length, 15); r++){
    const idx = _pflynow_achaColunaExata(linhas[r] || [], ['cadastro de servicos']);
    if(idx !== -1){ headerRowIdx = r; colServ = idx; break; }
  }
  if(headerRowIdx !== -1){
    const headerRow = linhas[headerRowIdx] || [];
    const colValorServ = _pflynow_achaColuna(headerRow, ['valor'], new Set([colServ]));
    for(let r=headerRowIdx+1; r<linhas.length; r++){
      const linha = linhas[r] || [];
      const nome = linha[colServ];
      if(nome == null || String(nome).trim() === '') continue;
      const valor = colValorServ !== -1 ? _parseNumeroImportado(linha[colValorServ]) : null;
      resultado.servicos.push({ nome: String(nome).trim(), valor: valor || 0 });
    }
  }

  let colProd = -1, headerRowProd = -1, colMat = -1, headerRowMat = -1;
  for(let r=0; r<Math.min(linhas.length, 15); r++){
    const linha = linhas[r] || [];
    if(colProd === -1){
      const idxP = _pflynow_achaColunaExata(linha, ['nome do produto']);
      if(idxP !== -1){ colProd = idxP; headerRowProd = r; }
    }
    if(colMat === -1){
      const idxM = _pflynow_achaColunaExata(linha, ['nome do material']);
      if(idxM !== -1){ colMat = idxM; headerRowMat = r; }
    }
  }
  if(colProd !== -1){
    for(let r=headerRowProd+1; r<linhas.length; r++){
      const v = (linhas[r] || [])[colProd];
      if(v != null && String(v).trim() !== '') resultado.produtosEncontrados++;
    }
  }
  if(colMat !== -1){
    for(let r=headerRowMat+1; r<linhas.length; r++){
      const v = (linhas[r] || [])[colMat];
      if(v != null && String(v).trim() !== '') resultado.materiaisEncontrados++;
    }
  }
  return resultado;
}

/** Aba "Meus Clientes" → nome, WhatsApp e observações (endereço + outra informação). Nunca traz "Nº de vendas"/"Receita gerada" — são números calculados pela própria planilha, o sistema recalcula os dele sozinho a partir das Entradas. */
function _pflynow_parseClientes(wb){
  const sheet = wb.Sheets['Meus Clientes'];
  if(!sheet) return [];
  const linhas = _pflynow_linhas(sheet);

  let headerRowIdx = -1, colNome = -1;
  for(let r=0; r<Math.min(linhas.length, 15); r++){
    const linha = linhas[r] || [];
    const idxNome = _pflynow_achaColunaExata(linha, ['nome']);
    const temWhats = _pflynow_achaColunaExata(linha, ['whatsapp']) !== -1;
    if(idxNome !== -1 && temWhats){ headerRowIdx = r; colNome = idxNome; break; }
  }
  if(headerRowIdx === -1) return [];

  const headerRow = linhas[headerRowIdx] || [];
  const usados = new Set([colNome]);
  const colWhats = _pflynow_achaColuna(headerRow, ['whatsapp'], usados); usados.add(colWhats);
  const colEndereco = _pflynow_achaColuna(headerRow, ['endereco'], usados); usados.add(colEndereco);
  const colOutra = _pflynow_achaColuna(headerRow, ['outra informacao'], usados); usados.add(colOutra);

  const clientes = [];
  for(let r=headerRowIdx+1; r<linhas.length; r++){
    const linha = linhas[r] || [];
    const nome = linha[colNome];
    if(nome == null || String(nome).trim() === '') continue;
    const telefone = colWhats !== -1 ? String(linha[colWhats] || '').trim() : '';
    const endereco = colEndereco !== -1 ? String(linha[colEndereco] || '').trim() : '';
    const outra = colOutra !== -1 ? String(linha[colOutra] || '').trim() : '';
    clientes.push({ nome: String(nome).trim(), telefone, observacoes: [endereco, outra].filter(Boolean).join(' — ') });
  }
  return clientes;
}

/** Aba "CAIXINHAS" → os 4 percentuais (a planilha guarda como fração, ex. 0.15 — convertido aqui para 0-100, escala usada pelo sistema). Retorna null se não achar nenhum dos 4. */
function _pflynow_parseCaixinhas(wb){
  const sheet = wb.Sheets['CAIXINHAS'];
  if(!sheet) return null;
  const linhas = _pflynow_linhas(sheet);
  const mapa = { operacional: null, investimento: null, pro_labore: null, reserva_emergencia: null };
  const identificarTipo = (nomeCel) => {
    const n = _pflynow_normTxt(nomeCel);
    if(n.includes('operacional')) return 'operacional';
    if(n.includes('investimento')) return 'investimento';
    if(n.includes('pro-labore') || n.includes('prolabore') || n.includes('pro labore')) return 'pro_labore';
    if(n.includes('reserva')) return 'reserva_emergencia';
    return null;
  };
  for(let r=0; r<linhas.length; r++){
    const linha = linhas[r] || [];
    const tipo = identificarTipo(linha[0]);
    if(!tipo) continue;
    const pct = _parseNumeroImportado(linha[1]);
    if(pct == null) continue;
    mapa[tipo] = pct <= 1 ? pct * 100 : pct; // planilha guarda fração (0.15); sistema usa 0-100
  }
  return Object.values(mapa).some(v => v != null) ? mapa : null;
}

/**
 * Aba "Cadastros" → a lista OFICIAL de categorias de saída, separada em
 * "Gastos Fixos" e "Gastos Variáveis" (colunas AL15:AL50 na planilha real
 * usada pra validar — mas localizadas aqui pelo TEXTO dos dois rótulos,
 * nunca pela letra da coluna). Essa lista é o que alimenta o menu suspenso
 * de Categoria em cada aba de mês — é DIFERENTE (e mais completa) do que
 * dá pra descobrir só olhando quais categorias já aparecem em alguma
 * Saída lançada, porque inclui categorias cadastradas que ainda não
 * tiveram nenhum lançamento. Junto com o "grupo" (fixo/variável), essa é
 * a mesma classificação que `js/render-categorias.js` já usa (Custos
 * Fixos e Planejado x Realizado dependem dela).
 */
function _pflynow_parseCategoriasSaida(wb){
  const sheet = wb.Sheets['Cadastros'];
  if(!sheet) return [];
  const linhas = _pflynow_linhas(sheet);
  let colLista = -1, rowFixo = -1, rowVariavel = -1;
  for(let r=0; r<linhas.length; r++){
    const linha = linhas[r] || [];
    for(let c=0; c<linha.length; c++){
      const norm = _pflynow_normTxt(linha[c]);
      if(norm === 'gastos fixos' && rowFixo === -1){ rowFixo = r; colLista = c; }
      if(norm === 'gastos variaveis' && rowVariavel === -1){ rowVariavel = r; if(colLista === -1) colLista = c; }
    }
  }
  if(colLista === -1) return [];

  const categorias = [];
  if(rowFixo !== -1){
    const fim = rowVariavel !== -1 ? rowVariavel : linhas.length;
    for(let r=rowFixo+1; r<fim; r++){
      const nome = (linhas[r] || [])[colLista];
      if(nome != null && String(nome).trim() !== '') categorias.push({ nome: String(nome).trim(), grupo: 'fixo' });
    }
  }
  if(rowVariavel !== -1){
    for(let r=rowVariavel+1; r<linhas.length; r++){
      const nome = (linhas[r] || [])[colLista];
      if(nome != null && String(nome).trim() !== '') categorias.push({ nome: String(nome).trim(), grupo: 'variavel' });
    }
  }
  return categorias;
}

/**
 * Aba "Con. Recebimentos" → Contratos. Cada contrato aparece em DUAS
 * linhas na planilha: uma "PLANEJADO" (o que foi combinado — data de
 * assinatura/vigência e o valor esperado em cada mês do ano) e uma
 * "REAL" logo abaixo (o que efetivamente entrou). Só a linha PLANEJADO
 * vira o Contrato + parcelas no sistema (uma parcela por mês com valor
 * > 0, mesmo padrão de "valor da parcela nunca é digitado, é a soma
 * dividida" já usado no resto do Store) — a linha REAL é só usada pra
 * MOSTRAR, na conferência, quanto já foi recebido segundo a planilha,
 * nunca pra criar um lançamento novo: esse dinheiro já chega ao sistema
 * pelas Entradas de cada mês (ex. "PARCELA 04/08" já importada da aba
 * "Julho") — duplicar aqui contaria a mesma receita duas vezes.
 *
 * A planilha só informa o MÊS de cada parcela, nunca o dia exato — a
 * data prevista de cada parcela é gravada no dia 1 daquele mês (marcado
 * claramente na tela de conferência), e o ANO usado é o mesmo da data de
 * assinatura do contrato.
 */
function _pflynow_parseContratos(wb){
  const sheet = wb.Sheets['Con. Recebimentos'];
  if(!sheet) return [];
  const linhas = _pflynow_linhas(sheet);

  let headerRowIdx = -1;
  for(let r=0; r<Math.min(linhas.length, 10); r++){
    if(_pflynow_achaColunaExata(linhas[r] || [], ['contratos de recebimento']) !== -1){ headerRowIdx = r; break; }
  }
  if(headerRowIdx === -1) return [];

  const header = linhas[headerRowIdx] || [];
  const colStatus = 0; // coluna A: "PLANEJADO" ou "REAL"
  const colNome = _pflynow_achaColunaExata(header, ['contratos de recebimento']);
  const colAssinatura = _pflynow_achaColunaExata(header, ['data de assinatura']);
  const colVigencia = _pflynow_achaColunaExata(header, ['data de vigencia']);
  const colValorPago = _pflynow_achaColunaExata(header, ['valor pago']);
  const NOMES_MES = ['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const colPorMes = NOMES_MES.map(m => _pflynow_achaColunaExata(header, [m]));
  if(colNome === -1) return [];

  const contratos = [];
  for(let r=headerRowIdx+1; r<linhas.length; r++){
    const linha = linhas[r] || [];
    if(_pflynow_normTxt(linha[colStatus]) !== 'planejado') continue; // a linha "REAL" é tratada junto, abaixo

    const nome = String(linha[colNome] || '').trim();
    if(!nome) continue;

    const dataAssinatura = colAssinatura !== -1 ? _parseDataFluxoCaixa(linha[colAssinatura]) : null;
    const ano = dataAssinatura ? Number(dataAssinatura.slice(0, 4)) : new Date().getFullYear();

    const parcelas = [];
    colPorMes.forEach((col, idxMes) => {
      if(col === -1) return;
      const valor = _parseNumeroImportado(linha[col]);
      if(valor > 0){
        const mesTexto = String(idxMes + 1).padStart(2, '0');
        parcelas.push({ numero: parcelas.length + 1, valor, dataPrevista: `${ano}-${mesTexto}-01` });
      }
    });
    if(parcelas.length === 0) continue; // contrato sem nenhum valor mensal preenchido — nada pra importar

    const linhaReal = linhas[r+1] || [];
    const valorPagoSegundoPlanilha = (_pflynow_normTxt(linhaReal[colStatus]) === 'real' && colValorPago !== -1)
      ? _parseNumeroImportado(linhaReal[colValorPago]) : null;

    contratos.push({
      clienteNome: nome,
      dataInicio: dataAssinatura,
      dataFim: colVigencia !== -1 ? _parseDataFluxoCaixa(linha[colVigencia]) : null,
      parcelas,
      valorTotal: parcelas.reduce((s,p) => s + p.valor, 0),
      valorPagoSegundoPlanilha
    });
  }
  return contratos;
}

/**
 * Aba de um mês (ex. "Julho") → Entradas e Saídas. Localiza os 3 blocos
 * (Entradas/Saídas/Movimentações) pelos rótulos da linha 2, e dentro de
 * cada bloco lê os campos por TEXTO do cabeçalho (linha do "Data (DD/MM)"),
 * nunca por letra de coluna fixa — os meses da planilha real usada pra
 * validar não tinham exatamente as mesmas colunas entre si.
 */
function _pflynow_parseMes(wb, nomeAba){
  const vazio = { entradas: [], saidas: [], movimentacoesEncontradas: 0, reconhecido: false };
  const sheet = wb.Sheets[nomeAba];
  if(!sheet) return vazio;
  const linhas = _pflynow_linhas(sheet);
  if(linhas.length < 3) return vazio;

  const linhaAncoras = linhas[1] || [];
  const colEntradaInicio = _pflynow_achaColunaExata(linhaAncoras, ['controle de entradas']);
  const colSaidaInicio = _pflynow_achaColunaExata(linhaAncoras, ['controle de saidas']);
  if(colEntradaInicio === -1 || colSaidaInicio === -1) return vazio;
  const colMovInicio = _pflynow_achaColunaExata(linhaAncoras, ['movimentacoes do estoque']);

  let headerRowIdx = -1;
  for(let r=0; r<Math.min(linhas.length, 12); r++){
    const trecho = (linhas[r] || []).slice(colEntradaInicio, colSaidaInicio);
    if(_pflynow_achaColunaExata(trecho, ['data (dd/mm)', 'data']) !== -1){ headerRowIdx = r; break; }
  }
  if(headerRowIdx === -1) return vazio;

  const linhaHeader = linhas[headerRowIdx] || [];
  const limiteSaida = colMovInicio !== -1 ? colMovInicio : linhaHeader.length;
  const headerEntrada = linhaHeader.slice(colEntradaInicio, colSaidaInicio);
  const headerSaida = linhaHeader.slice(colSaidaInicio, limiteSaida);

  const usadosE = new Set();
  const campoE = (alvos) => { const idx = _pflynow_achaColuna(headerEntrada, alvos, usadosE); if(idx !== -1) usadosE.add(idx); return idx; };
  const eData = campoE(['data (dd/mm)', 'data']);
  const eCategoria = campoE(['categoria']);
  const eServico = campoE(['o que foi vendido']);
  const eCliente = campoE(['cliente']);
  const eDescricao = campoE(['descricao (opcional)', 'descricao']);
  const eValorRecebido = campoE(['valor recebido']);
  const eValorPrevisto = campoE(['valor previsto']);
  const eValor = campoE(['valor']);
  const ePagamento = campoE(['pagamento']);
  const eTaxas = campoE(['taxas']);
  const eStatus = campoE(['status']);

  const usadosS = new Set();
  const campoS = (alvos) => { const idx = _pflynow_achaColuna(headerSaida, alvos, usadosS); if(idx !== -1) usadosS.add(idx); return idx; };
  const sData = campoS(['data (dd/mm)', 'data']);
  const sCategoria = campoS(['categoria do gasto', 'categoria']);
  const sDescricao = campoS(['descricao (opcional)', 'descricao']);
  const sValor = campoS(['valor']);
  const sPagamento = campoS(['pagamento']);

  const entradas = [];
  const saidas = [];
  for(let r=headerRowIdx+1; r<linhas.length; r++){
    const linha = linhas[r] || [];
    const blocoE = linha.slice(colEntradaInicio, colSaidaInicio);
    const blocoS = linha.slice(colSaidaInicio, limiteSaida);

    if(eData !== -1){
      const dataIso = _parseDataFluxoCaixa(blocoE[eData]);
      if(dataIso){
        const valorRecebido = eValorRecebido !== -1 ? _parseNumeroImportado(blocoE[eValorRecebido]) : null;
        const valorSimples = eValor !== -1 ? _parseNumeroImportado(blocoE[eValor]) : null;
        const valor = valorRecebido != null ? valorRecebido : valorSimples;
        if(valor > 0){
          const servico = eServico !== -1 ? String(blocoE[eServico] || '').trim() : '';
          const descOriginal = eDescricao !== -1 ? String(blocoE[eDescricao] || '').trim() : '';
          entradas.push({
            referenciaExterna: `planilha:${nomeAba}:entrada:${r+1}`,
            data: dataIso, valor,
            categoriaNome: eCategoria !== -1 ? String(blocoE[eCategoria] || '').trim() : '',
            clienteNome: eCliente !== -1 ? String(blocoE[eCliente] || '').trim() : '',
            descricao: [servico, descOriginal].filter(Boolean).join(' — '),
            formaPagamento: ePagamento !== -1 ? String(blocoE[ePagamento] || '').trim() : '',
            taxas: eTaxas !== -1 ? _parseNumeroImportado(blocoE[eTaxas]) : null,
            status: eStatus !== -1 ? String(blocoE[eStatus] || '').trim() : '',
            mes: nomeAba
          });
        }
      }
    }

    if(sData !== -1){
      const dataIso = _parseDataFluxoCaixa(blocoS[sData]);
      if(dataIso){
        const valor = sValor !== -1 ? _parseNumeroImportado(blocoS[sValor]) : null;
        if(valor > 0){
          saidas.push({
            referenciaExterna: `planilha:${nomeAba}:saida:${r+1}`,
            data: dataIso, valor,
            categoriaNome: sCategoria !== -1 ? String(blocoS[sCategoria] || '').trim() : '',
            descricao: sDescricao !== -1 ? String(blocoS[sDescricao] || '').trim() : '',
            formaPagamento: sPagamento !== -1 ? String(blocoS[sPagamento] || '').trim() : '',
            mes: nomeAba
          });
        }
      }
    }
  }

  let movimentacoesEncontradas = 0;
  if(colMovInicio !== -1){
    const headerMov = linhaHeader.slice(colMovInicio);
    const mData = _pflynow_achaColunaExata(headerMov, ['data (dd/mm)', 'data']);
    if(mData !== -1){
      for(let r=headerRowIdx+1; r<linhas.length; r++){
        const blocoM = (linhas[r] || []).slice(colMovInicio);
        if(_parseDataFluxoCaixa(blocoM[mData])) movimentacoesEncontradas++;
      }
    }
  }

  return { entradas, saidas, movimentacoesEncontradas, reconhecido: true };
}

/** Lê o workbook inteiro e junta tudo que reconheceu. Nunca lança erro — quem chama decide o que fazer com `reconhecido:false`. */
function _pflynow_detectarWorkbook(wb){
  const cadastros = _pflynow_parseCadastros(wb);
  const clientes = _pflynow_parseClientes(wb);
  const caixinhas = _pflynow_parseCaixinhas(wb);
  const categoriasSaida = _pflynow_parseCategoriasSaida(wb);
  const contratos = _pflynow_parseContratos(wb);

  let mesesReconhecidos = 0, totalMov = 0;
  const entradas = [], saidas = [];
  MESES_PLANILHA_FLYNOW.forEach(mes => {
    if(!wb.SheetNames.includes(mes)) return;
    const r = _pflynow_parseMes(wb, mes);
    if(!r.reconhecido) return;
    mesesReconhecidos++;
    entradas.push(...r.entradas);
    saidas.push(...r.saidas);
    totalMov += r.movimentacoesEncontradas;
  });

  const reconhecido = mesesReconhecidos > 0 || cadastros.servicos.length > 0 || clientes.length > 0 || !!caixinhas || categoriasSaida.length > 0 || contratos.length > 0;
  return { reconhecido, mesesReconhecidos, cadastros, clientes, caixinhas, categoriasSaida, contratos, entradas, saidas, totalMov };
}

/** Decora tudo que foi detectado com `incluir`/`jaExiste`/`duplicado`, pra montar a tela de conferência sem repetir essa lógica no HTML. */
function _pflynow_prepararConferencia(det){
  const state = Store.get();
  const nomesServicoExistentes = new Set(state.servicos.map(s => s.nome.trim().toLowerCase()));
  const nomesClienteExistentes = new Set(state.clientes.map(c => c.nome.trim().toLowerCase()));
  const refsEntrada = new Set(state.entradas.filter(e => e.referenciaExterna).map(e => e.referenciaExterna));
  const refsSaida = new Set(state.saidas.filter(s => s.referenciaExterna).map(s => s.referenciaExterna));

  const servicos = det.cadastros.servicos.map((s, idx) => {
    const jaExiste = nomesServicoExistentes.has(s.nome.trim().toLowerCase());
    return { ...s, idx, jaExiste, incluir: !jaExiste };
  });
  const clientes = det.clientes.map((c, idx) => {
    const jaExiste = nomesClienteExistentes.has(c.nome.trim().toLowerCase());
    return { ...c, idx, jaExiste, incluir: !jaExiste };
  });
  const entradas = det.entradas.map((e, idx) => {
    const duplicado = refsEntrada.has(e.referenciaExterna);
    const statusOk = !e.status || /paga|recebid|conclu/.test(_pflynow_normTxt(e.status));
    return { ...e, idx, duplicado, incluir: statusOk };
  });
  const saidas = det.saidas.map((s, idx) => ({ ...s, idx, duplicado: refsSaida.has(s.referenciaExterna), incluir: true }));

  let caixinhas = null;
  if(det.caixinhas){
    const tipos = ['operacional', 'investimento', 'pro_labore', 'reserva_emergencia'];
    const soma = tipos.reduce((s, t) => s + (Number(det.caixinhas[t]) || 0), 0);
    const somaValida = Math.abs(soma - 100) < 0.01;
    caixinhas = { valores: det.caixinhas, soma, somaValida, incluir: somaValida };
  }

  const nomesCategoriaSaidaExistentes = new Set(state.categorias.filter(c => c.tipo === 'saida' && !c.transferencia).map(c => c.nome.trim().toLowerCase()));
  const categoriasSaida = det.categoriasSaida.map((c, idx) => {
    const jaExiste = nomesCategoriaSaidaExistentes.has(c.nome.trim().toLowerCase());
    return { ...c, idx, jaExiste, incluir: true };
  });

  // Nome de cliente disponível pra vincular um Contrato: os já cadastrados no
  // sistema OU os que estão sendo trazidos nesta mesma importação (Clientes é
  // processado antes de Contratos em Store.importarPlanilhaFlynow).
  const nomesClienteDisponiveis = new Set([...nomesClienteExistentes, ...det.clientes.map(c => c.nome.trim().toLowerCase())]);
  const contratos = det.contratos.map((c, idx) => ({
    ...c, idx,
    clienteEncontrado: nomesClienteDisponiveis.has(c.clienteNome.trim().toLowerCase()),
    incluir: true
  }));

  return {
    servicos, clientes, caixinhas, categoriasSaida, contratos, entradas, saidas,
    mesesReconhecidos: det.mesesReconhecidos,
    naoSuportado: { produtos: det.cadastros.produtosEncontrados, materiais: det.cadastros.materiaisEncontrados, movimentacoes: det.totalMov }
  };
}

/* ---------------- Modal / telas ---------------- */

function abrirImportarPlanilhaFlynow(){
  window._importarPlanilhaFlynow = { etapa: 'upload', nomeArquivo: '', secoes: null, resultado: null };
  _renderModalImportarPlanilhaFlynow();
}

function _renderModalImportarPlanilhaFlynow(){
  const st = window._importarPlanilhaFlynow;
  let corpo = '';
  if(st.etapa === 'upload') corpo = _htmlImportarPlanilhaFlynowUpload();
  else if(st.etapa === 'conferencia') corpo = _htmlImportarPlanilhaFlynowConferencia();
  else corpo = _htmlImportarPlanilhaFlynowResultado(st.resultado);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Importar planilha FLYNOW</h3>
    ${corpo}
  `);
}

function _htmlImportarPlanilhaFlynowUpload(){
  return `
    <p class="small-muted">Envie o arquivo .xlsx da planilha padrão da FLYNOW (as abas Cadastros, um mês por aba, Meus Clientes, CAIXINHAS etc). O sistema reconhece esse modelo específico — se o arquivo não for esse modelo, ele avisa em vez de tentar adivinhar.</p>
    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span>Nesta versão são trazidos: Serviços, Clientes, Entradas e Saídas (todos os meses reconhecidos) e os percentuais das Caixinhas. Produtos, Materiais/Insumos, Controle de Estoque e Fiados ainda não — se a planilha tiver algo preenchido nessas abas, a próxima tela avisa, sem descartar silenciosamente.</span>
    </div>
    <div class="form-grid single">
      <div class="field">
        <label>Arquivo (.xlsx)</label>
        <input type="file" id="imp_pf_arquivo" accept=".xlsx,.xls" onchange="_importarPlanilhaFlynow_lerArquivo(this)">
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
    </div>
  `;
}

async function _importarPlanilhaFlynow_lerArquivo(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const st = window._importarPlanilhaFlynow;
  st.nomeArquivo = file.name || '';
  const reader = new FileReader();
  reader.onerror = () => { showToast('Não foi possível ler o arquivo. Tente novamente.', 'erro'); };
  reader.onload = (e) => {
    try{
      const wb = XLSX.read(e.target.result, { type: 'array' });
      const deteccao = _pflynow_detectarWorkbook(wb);
      if(!deteccao.reconhecido){
        showToast('Não reconheci esse modelo de planilha — confira se é a planilha padrão da FLYNOW (abas Cadastros, um mês por aba, Meus Clientes, CAIXINHAS).', 'erro');
        return;
      }
      st.secoes = _pflynow_prepararConferencia(deteccao);
      st.etapa = 'conferencia';
      _renderModalImportarPlanilhaFlynow();
    }catch(err){
      console.error('[importarPlanilhaFlynow] erro ao ler arquivo', err);
      showToast('Não consegui ler esse arquivo. Confira se é um .xlsx válido.', 'erro');
    }
  };
  reader.readAsArrayBuffer(file);
}

function _importarPlanilhaFlynow_toggle(secao, idx, checked){
  const st = window._importarPlanilhaFlynow;
  const linha = (st.secoes[secao] || []).find(l => l.idx === idx);
  if(linha) linha.incluir = checked;
}
function _importarPlanilhaFlynow_toggleCaixinhas(checked){
  const st = window._importarPlanilhaFlynow;
  if(st.secoes.caixinhas) st.secoes.caixinhas.incluir = checked;
}
function _importarPlanilhaFlynow_marcarTodos(secao, checked){
  const st = window._importarPlanilhaFlynow;
  (st.secoes[secao] || []).forEach(l => { l.incluir = checked; });
  _renderModalImportarPlanilhaFlynow();
}

const CAIXINHAS_NOMES_PLANILHA_FLYNOW = { operacional: 'Operacional', investimento: 'Investimento', pro_labore: 'Pró-labore', reserva_emergencia: 'Reserva de Emergência' };

function _htmlImportarPlanilhaFlynowConferencia(){
  const st = window._importarPlanilhaFlynow;
  const sec = st.secoes;
  const nao = sec.naoSuportado;

  const avisoNaoSuportado = (nao.produtos > 0 || nao.materiais > 0 || nao.movimentacoes > 0) ? `
    <div class="note-box warn">
      <span class="icon">⚠️</span>
      <span>Encontrei dado(s) que esta versão ainda não importa automaticamente:
        ${nao.produtos > 0 ? `<b>${nao.produtos}</b> produto(s) (aba Cadastros). ` : ''}
        ${nao.materiais > 0 ? `<b>${nao.materiais}</b> material/insumo(s) (aba Cadastros). ` : ''}
        ${nao.movimentacoes > 0 ? `<b>${nao.movimentacoes}</b> movimentação(ões) de estoque. ` : ''}
        Cadastre esses manualmente por enquanto.
      </span>
    </div>` : '';

  const tabelaServicos = sec.servicos.length ? `
    <h4 style="margin-top:18px;">Serviços (${sec.servicos.length})</h4>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('servicos', true)">Marcar todos</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('servicos', false)">Desmarcar todos</button></div>
    <div style="overflow-x:auto;max-height:220px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Nome</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${sec.servicos.map(s => `<tr>
          <td><input type="checkbox" ${s.incluir?'checked':''} onchange="_importarPlanilhaFlynow_toggle('servicos', ${s.idx}, this.checked)"></td>
          <td>${escapeHtml(s.nome)}</td>
          <td class="num">${s.valor ? fmtBRL(s.valor) : '<span class="small-muted">não informado</span>'}</td>
          <td>${s.jaExiste ? '<span class="badge badge-neutro" title="Já existe um serviço com este nome — não será alterado">já existe</span>' : ''}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Serviços</h4><p class="small-muted">Nenhum serviço encontrado na aba Cadastros.</p>';

  const tabelaClientes = sec.clientes.length ? `
    <h4 style="margin-top:18px;">Clientes (${sec.clientes.length})</h4>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('clientes', true)">Marcar todos</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('clientes', false)">Desmarcar todos</button></div>
    <div style="overflow-x:auto;max-height:260px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Nome</th><th>WhatsApp</th><th>Observações</th><th></th></tr></thead><tbody>
        ${sec.clientes.map(c => `<tr>
          <td><input type="checkbox" ${c.incluir?'checked':''} onchange="_importarPlanilhaFlynow_toggle('clientes', ${c.idx}, this.checked)"></td>
          <td>${escapeHtml(c.nome)}</td>
          <td>${escapeHtml(c.telefone)||'—'}</td>
          <td>${escapeHtml(c.observacoes)||'—'}</td>
          <td>${c.jaExiste ? '<span class="badge badge-neutro" title="Já existe um cliente com este nome — não será alterado">já existe</span>' : ''}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Clientes</h4><p class="small-muted">Nenhum cliente encontrado na aba Meus Clientes.</p>';

  const tabelaCaixinhas = sec.caixinhas ? `
    <h4 style="margin-top:18px;">Caixinhas (percentuais)</h4>
    <div style="overflow-x:auto;">
      <table class="data-table"><thead><tr><th>Caixinha</th><th class="num">Percentual</th></tr></thead><tbody>
        ${Object.keys(CAIXINHAS_NOMES_PLANILHA_FLYNOW).map(t => `<tr><td>${CAIXINHAS_NOMES_PLANILHA_FLYNOW[t]}</td><td class="num">${sec.caixinhas.valores[t]!=null?fmtPct(sec.caixinhas.valores[t],2):'—'}</td></tr>`).join('')}
      </tbody></table>
    </div>
    <p class="small-muted">Soma: <b>${fmtPct(sec.caixinhas.soma,2)}</b>${sec.caixinhas.somaValida?'':' — não soma 100%, por isso os percentuais NÃO serão importados (confira a aba CAIXINHAS na planilha)'}</p>
    <label style="display:flex;align-items:center;gap:8px;">
      <input type="checkbox" ${sec.caixinhas.incluir?'checked':''} ${sec.caixinhas.somaValida?'':'disabled'} onchange="_importarPlanilhaFlynow_toggleCaixinhas(this.checked)">
      Importar estes percentuais
    </label>
  ` : '<h4 style="margin-top:18px;">Caixinhas</h4><p class="small-muted">Nenhum percentual encontrado na aba CAIXINHAS.</p>';

  const tabelaCategoriasSaida = sec.categoriasSaida.length ? `
    <h4 style="margin-top:18px;">Categorias de saída (${sec.categoriasSaida.length})</h4>
    <p class="small-muted">Lista oficial da aba Cadastros ("Gastos Fixos"/"Gastos Variáveis") — cadastra a categoria mesmo que ela ainda não tenha nenhum lançamento, já classificada como fixo/variável.</p>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('categoriasSaida', true)">Marcar todas</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('categoriasSaida', false)">Desmarcar todas</button></div>
    <div style="overflow-x:auto;max-height:220px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Nome</th><th>Grupo</th><th></th></tr></thead><tbody>
        ${sec.categoriasSaida.map(c => `<tr>
          <td><input type="checkbox" ${c.incluir?'checked':''} onchange="_importarPlanilhaFlynow_toggle('categoriasSaida', ${c.idx}, this.checked)"></td>
          <td>${escapeHtml(c.nome)}</td>
          <td>${c.grupo==='fixo'?'Fixo':'Variável'}</td>
          <td>${c.jaExiste ? '<span class="badge badge-neutro" title="Já existe uma categoria de saída com este nome — só completamos o grupo (fixo/variável) se estiver em branco">já existe</span>' : ''}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Categorias de saída</h4><p class="small-muted">Não encontrei a lista de "Gastos Fixos"/"Gastos Variáveis" na aba Cadastros.</p>';

  const linhaLancamento = (l, tipo) => `
    <tr>
      <td><input type="checkbox" ${l.incluir?'checked':''} onchange="_importarPlanilhaFlynow_toggle('${tipo}', ${l.idx}, this.checked)"></td>
      <td>${escapeHtml(l.mes)}</td>
      <td>${fmtData(l.data+'T00:00:00')}</td>
      <td>${escapeHtml(l.categoriaNome)||'<span class="small-muted">—</span>'}</td>
      <td>${tipo==='entradas' ? (escapeHtml(l.clienteNome)||'<span class="small-muted">—</span>') : (escapeHtml(l.descricao)||'<span class="small-muted">—</span>')}</td>
      <td>${tipo==='entradas' ? (escapeHtml(l.descricao)||'<span class="small-muted">—</span>') : (escapeHtml(l.formaPagamento)||'<span class="small-muted">—</span>')}</td>
      <td class="num">${fmtBRL(l.valor)}</td>
      <td>${l.duplicado?'<span class="badge badge-neutro" title="Já existe um lançamento desta mesma linha da planilha — será atualizado, não duplicado">🔄 atualiza</span>':''}</td>
    </tr>`;

  const tabelaEntradas = sec.entradas.length ? `
    <h4 style="margin-top:18px;">Entradas (${sec.entradas.length}, em ${sec.mesesReconhecidos} mês(es) reconhecido(s))</h4>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('entradas', true)">Marcar todas</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('entradas', false)">Desmarcar todas</button></div>
    <div style="overflow-x:auto;max-height:320px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Mês</th><th>Data</th><th>Categoria</th><th>Cliente</th><th>Descrição</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${sec.entradas.map(l => linhaLancamento(l, 'entradas')).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Entradas</h4><p class="small-muted">Nenhuma entrada encontrada nos meses reconhecidos.</p>';

  const tabelaSaidas = sec.saidas.length ? `
    <h4 style="margin-top:18px;">Saídas (${sec.saidas.length})</h4>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('saidas', true)">Marcar todas</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('saidas', false)">Desmarcar todas</button></div>
    <div style="overflow-x:auto;max-height:320px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Mês</th><th>Data</th><th>Categoria</th><th>Descrição</th><th>Pagamento</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${sec.saidas.map(l => linhaLancamento(l, 'saidas')).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Saídas</h4><p class="small-muted">Nenhuma saída encontrada nos meses reconhecidos.</p>';

  const tabelaContratos = sec.contratos.length ? `
    <h4 style="margin-top:18px;">Contratos (${sec.contratos.length})</h4>
    <p class="small-muted">Aba "Con. Recebimentos" — cada contrato entra com uma parcela por mês com valor preenchido (dia 1 do mês, a planilha não informa o dia exato). O que já foi recebido segundo a planilha é só informativo aqui — o dinheiro em si já entra pelas Entradas de cada mês, então não é lançado de novo.</p>
    <div class="actions" style="margin-bottom:6px;"><button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('contratos', true)">Marcar todos</button> <button class="btn btn-secondary btn-sm" onclick="_importarPlanilhaFlynow_marcarTodos('contratos', false)">Desmarcar todos</button></div>
    <div style="overflow-x:auto;max-height:280px;overflow-y:auto;">
      <table class="data-table"><thead><tr><th>Importar</th><th>Cliente</th><th>Início</th><th>Fim</th><th class="num">Parcelas</th><th class="num">Valor total</th><th class="num">Já pago (planilha)</th><th></th></tr></thead><tbody>
        ${sec.contratos.map(c => `<tr>
          <td><input type="checkbox" ${c.incluir?'checked':''} onchange="_importarPlanilhaFlynow_toggle('contratos', ${c.idx}, this.checked)"></td>
          <td>${escapeHtml(c.clienteNome)}</td>
          <td>${c.dataInicio?fmtData(c.dataInicio+'T00:00:00'):'<span class="small-muted">—</span>'}</td>
          <td>${c.dataFim?fmtData(c.dataFim+'T00:00:00'):'<span class="small-muted">—</span>'}</td>
          <td class="num">${c.parcelas.length}</td>
          <td class="num">${fmtBRL(c.valorTotal)}</td>
          <td class="num">${c.valorPagoSegundoPlanilha!=null?fmtBRL(c.valorPagoSegundoPlanilha):'<span class="small-muted">—</span>'}</td>
          <td>${c.clienteEncontrado?'':'<span class="badge badge-neutro" title="Não achei um cliente com este nome nem no cadastro nem nesta importação — o contrato entra sem cliente vinculado">sem cliente</span>'}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>
  ` : '<h4 style="margin-top:18px;">Contratos</h4><p class="small-muted">Nenhum contrato com valor preenchido encontrado na aba Con. Recebimentos.</p>';

  return `
    <p class="small-muted">Arquivo: <b>${escapeHtml(st.nomeArquivo)}</b>. Confira cada seção abaixo antes de confirmar — nada é gravado ainda.</p>
    ${avisoNaoSuportado}
    ${tabelaServicos}
    ${tabelaClientes}
    ${tabelaCaixinhas}
    ${tabelaCategoriasSaida}
    ${tabelaEntradas}
    ${tabelaSaidas}
    ${tabelaContratos}
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="_importarPlanilhaFlynow_confirmar()">Importar tudo que está marcado</button>
    </div>
  `;
}

function _importarPlanilhaFlynow_confirmar(){
  const st = window._importarPlanilhaFlynow;
  const sec = st.secoes;
  const dados = {
    servicos: sec.servicos.filter(s => s.incluir).map(s => ({ nome: s.nome, valor: s.valor })),
    clientes: sec.clientes.filter(c => c.incluir).map(c => ({ nome: c.nome, telefone: c.telefone, observacoes: c.observacoes })),
    caixinhas: (sec.caixinhas && sec.caixinhas.incluir) ? sec.caixinhas.valores : null,
    entradas: sec.entradas.filter(e => e.incluir).map(e => ({
      referenciaExterna: e.referenciaExterna, data: e.data, valor: e.valor, categoriaNome: e.categoriaNome,
      clienteNome: e.clienteNome, descricao: e.descricao, formaPagamento: e.formaPagamento, taxas: e.taxas
    })),
    saidas: sec.saidas.filter(s => s.incluir).map(s => ({
      referenciaExterna: s.referenciaExterna, data: s.data, valor: s.valor, categoriaNome: s.categoriaNome,
      descricao: s.descricao, formaPagamento: s.formaPagamento
    })),
    categoriasSaida: sec.categoriasSaida.filter(c => c.incluir).map(c => ({ nome: c.nome, grupo: c.grupo })),
    contratos: sec.contratos.filter(c => c.incluir).map(c => ({
      clienteNome: c.clienteNome, dataInicio: c.dataInicio, dataFim: c.dataFim, parcelas: c.parcelas
    }))
  };
  st.resultado = Store.importarPlanilhaFlynow(dados);
  st.etapa = 'resultado';

  // Pedido da usuária depois de testar a primeira versão: as Entradas/Saídas
  // importadas não apareciam pra ela porque as telas de Entradas/Saídas
  // sempre abrem filtradas no mês/ano ATUAL, e os dados importados quase
  // sempre são de meses passados — mesmo bug já resolvido antes em
  // js/import-fluxocaixa.js. Aqui os dados podem cobrir VÁRIOS meses de
  // uma vez, então não dá pra "acertar" um filtro único que mostre tudo;
  // a solução é ajustar os filtros para o PRIMEIRO mês com dado importado
  // (pelo menos o começo fica visível sem precisar navegar) e deixar bem
  // claro no resultado quais meses tiveram entrada/saída, pra usuária
  // saber que precisa trocar o filtro de mês pra ver os outros.
  const entradasImportadas = dados.entradas;
  const saidasImportadas = dados.saidas;
  if(entradasImportadas.length){
    const maisAntiga = entradasImportadas.reduce((a,b) => a.data < b.data ? a : b);
    const [ano, mes] = maisAntiga.data.split('-').map(Number);
    window._filtroEntradas = { mes, ano };
  }
  if(saidasImportadas.length){
    const maisAntiga = saidasImportadas.reduce((a,b) => a.data < b.data ? a : b);
    const [ano, mes] = maisAntiga.data.split('-').map(Number);
    window._filtroSaidas = { mes, ano };
  }
  st.mesesEntradaImportados = _pflynow_mesesComDados(sec.entradas.filter(e => e.incluir));
  st.mesesSaidaImportados = _pflynow_mesesComDados(sec.saidas.filter(s => s.incluir));

  _renderModalImportarPlanilhaFlynow();
  App.rerender();
}

/** Lista, em ordem, os nomes dos meses de Entradas/Saídas importados nesta leva — usado no resultado pra avisar quais meses trocar no filtro. */
function _pflynow_mesesComDados(lancamentos){
  const vistos = new Set();
  const ordem = [];
  lancamentos.forEach(l => { if(!vistos.has(l.mes)){ vistos.add(l.mes); ordem.push(l.mes); } });
  return ordem;
}

function _htmlImportarPlanilhaFlynowResultado(r){
  const st = window._importarPlanilhaFlynow;
  const mesesEntrada = st.mesesEntradaImportados || [];
  const mesesSaida = st.mesesSaidaImportados || [];
  const avisoMeses = (mesesEntrada.length > 1 || mesesSaida.length > 1) ? `
    <div class="note-box warn">
      <span class="icon">⚠️</span>
      <span>As telas de Entradas e Saídas sempre abrem filtradas no mês atual. Os dados importados cobrem mais de um mês
        ${mesesEntrada.length?` — Entradas: <b>${mesesEntrada.join(', ')}</b>`:''}${mesesSaida.length?` — Saídas: <b>${mesesSaida.join(', ')}</b>`:''} —
        então, além do primeiro mês (que já deixamos selecionado), troque o filtro de mês em cada tela pra ver os outros.
      </span>
    </div>` : '';
  return `
    <div class="note-box info">
      <span class="icon">✅</span>
      <span>
        Serviços: <b>${r.servicos.criados}</b> criado(s)${r.servicos.existentes?`, ${r.servicos.existentes} já existiam (não alterados)`:''}.<br>
        Clientes: <b>${r.clientes.criados}</b> criado(s)${r.clientes.existentes?`, ${r.clientes.existentes} já existiam (não alterados)`:''}.<br>
        Categorias de saída: <b>${r.categoriasSaida.criadas}</b> criada(s)${r.categoriasSaida.classificadas?`, ${r.categoriasSaida.classificadas} já existiam e ganharam o grupo (fixo/variável)`:''}${r.categoriasSaida.existentes?`, ${r.categoriasSaida.existentes} já existiam (sem mudança)`:''}.<br>
        Caixinhas: ${r.caixinhas.salvo ? 'percentuais importados.' : (r.caixinhas.motivoNaoSalvo || 'nada foi enviado nesta seção.')}<br>
        Entradas: <b>${r.entradas.importados}</b> importada(s)${r.entradas.atualizados?`, ${r.entradas.atualizados} atualizada(s)`:''}${r.entradas.erros.length?`, ${r.entradas.erros.length} com erro`:''}.<br>
        Saídas: <b>${r.saidas.importados}</b> importada(s)${r.saidas.atualizados?`, ${r.saidas.atualizados} atualizada(s)`:''}${r.saidas.erros.length?`, ${r.saidas.erros.length} com erro`:''}.<br>
        Contratos: <b>${r.contratos.criados}</b> criado(s)${r.contratos.jaExistiam?`, ${r.contratos.jaExistiam} já existiam (não duplicados)`:''}.
      </span>
    </div>
    ${avisoMeses}
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('config');App.rerender();">Concluir</button>
    </div>
  `;
}
