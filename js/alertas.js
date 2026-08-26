/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Motor de ALERTAS
   ---------------------------------------------------------------------
   Só lê dados (Store) e resultados de cálculo (Calc) já prontos — não
   inventa números. Cada alerta só aparece quando existe dado suficiente
   para sustentá-lo (nunca por suposição).
   ===================================================================== */

const Alertas = {
  /**
   * @param {Array} precificacoes - lista [{ficha, resultado}] já calculada
   * @param {Object} state - Store.get()
   */
  gerar(precificacoes, state){
    const alertas = [];

    // ALERTA DE INSUMO — variações de preço ainda não revisadas pelo usuário
    state.notificacoes.filter(n=>n.tipo==='insumo' && !n.lida).forEach(n=>{
      alertas.push({ tipo:'insumo', nivel:'atencao', titulo:'Alerta de insumo', mensagem:n.mensagem, notifId:n.id });
    });

    const margensValidas = [];

    precificacoes.forEach(({ficha, resultado})=>{
      if(resultado.erro) return;

      // ALERTA DE CUSTO — ficha marcada após mudança de preço de insumo
      if(ficha.avisoCustoAlterado){
        alertas.push({ tipo:'custo', nivel:'atencao', titulo:'Alerta de custo', mensagem:`O custo de "${ficha.nome}" mudou devido à alteração no preço de um ou mais insumos. Vale revisar o preço de venda.`, fichaId:ficha.id });
      }

      // ALERTA DE PREÇO — preço atual abaixo do sugerido
      if(resultado.comparacaoPrecoAtual && resultado.comparacaoPrecoAtual.diferencaRS > 0){
        alertas.push({ tipo:'preco', nivel:'atencao', titulo:'Alerta de preço', mensagem:`O preço atual de "${ficha.nome}" está abaixo do preço calculado com base nos custos e na margem informada.`, fichaId:ficha.id });
      }

      // ALERTA DE MARGEM — margem atual bem abaixo da desejada
      if(resultado.comparacaoPrecoAtual){
        const gap = ficha.margemDesejadaPct - resultado.comparacaoPrecoAtual.margemAtualPct;
        if(gap > 5){
          alertas.push({ tipo:'margem', nivel:'critico', titulo:'Alerta de margem', mensagem:`"${ficha.nome}" está com margem estimada de ${resultado.comparacaoPrecoAtual.margemAtualPct.toFixed(1)}% no preço atual, abaixo da margem desejada (${ficha.margemDesejadaPct}%).`, fichaId:ficha.id });
        }
      }

      margensValidas.push({ ficha, margemPct: (resultado.lucroUnit/resultado.preco)*100, volume: ficha.volumeVendidoMensal });
    });

    // ALERTA DE OPORTUNIDADE — margem alta e volume baixo (só se houver volume informado em pelo menos 2 produtos)
    const comVolume = margensValidas.filter(m=>m.volume!=null && m.volume>=0);
    if(comVolume.length>=2){
      const margemMedia = comVolume.reduce((s,m)=>s+m.margemPct,0)/comVolume.length;
      const volumeMedio = comVolume.reduce((s,m)=>s+m.volume,0)/comVolume.length;
      comVolume.forEach(m=>{
        if(m.margemPct > margemMedia*1.15 && m.volume < volumeMedio*0.7){
          alertas.push({ tipo:'oportunidade', nivel:'info', titulo:'Alerta de oportunidade', mensagem:`"${m.ficha.nome}" tem margem acima da média e volume de vendas abaixo da média. Pode ser interessante avaliar ações comerciais para vender mais deste produto.`, fichaId:m.ficha.id });
        }
      });
    }

    return alertas;
  }
};
