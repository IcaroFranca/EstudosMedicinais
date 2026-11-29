// Interpretações e textos de métodos e resultados, em português.
// Os números vêm do R; aqui só transformamos em texto, com regras fixas.

export const fmt = (n, casas = 2) =>
  Number.isFinite(n) ? n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) : '–';

export const fmtInt = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('pt-BR') : '–');

export const fmtP = (p) => {
  if (!Number.isFinite(p)) return 'p = –';
  if (p < 0.001) return 'p < 0,001';
  return `p = ${fmt(p, 3)}`;
};

export const MULTIPLICADORES = {
  100000: '100 mil habitantes',
  10000: '10 mil habitantes',
  1000: '1.000 habitantes',
  100: '100 habitantes',
};

export function textoMultiplicador(mult, rotuloDenominador) {
  if (rotuloDenominador) return `${fmtInt(mult)} ${rotuloDenominador}`;
  return MULTIPLICADORES[mult] || `${fmtInt(mult)} habitantes`;
}

// Classificação da força da correlação (Mukaka, 2012)
export function forcaCorrelacao(r) {
  const a = Math.abs(r);
  if (a >= 0.9) return 'muito forte';
  if (a >= 0.7) return 'forte';
  if (a >= 0.5) return 'moderada';
  if (a >= 0.3) return 'fraca';
  return 'desprezível';
}

const nomeMetodo = (m) => (m === 'pearson' ? 'Pearson' : 'Spearman');
const simboloMetodo = (m) => (m === 'pearson' ? 'r' : 'ρ');

function listaNatural(itens) {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

// ---------------------------------------------------------------------------
// Interpretações em linguagem simples (para o estudante entender o resultado)
// ---------------------------------------------------------------------------
export function interpretarTendencia(t, indicador) {
  if (t.erro) return t.erro;
  const periodo = `${t.ano_inicio} a ${t.ano_fim}`;
  if (t.tendencia === 'estacionária') {
    return `De ${periodo}, a ${indicador} ficou estável: a variação de ${fmt(t.vpa)}% ao ano não foi estatisticamente significativa (${fmtP(t.p)}). O intervalo de confiança (${fmt(t.ic_inf)}% a ${fmt(t.ic_sup)}%) inclui o zero, então não dá para afirmar que houve aumento ou queda.`;
  }
  const verbo = t.tendencia === 'crescente' ? 'aumentou' : 'diminuiu';
  return `De ${periodo}, a ${indicador} ${verbo} em média ${fmt(Math.abs(t.vpa))}% ao ano (IC95%: ${fmt(t.ic_inf)}% a ${fmt(t.ic_sup)}%; ${fmtP(t.p)}). Como o intervalo de confiança não inclui o zero, a tendência é ${t.tendencia} com significância estatística.`;
}

export function interpretarCorrelacao(c, nomeX, nomeY) {
  if (c.erro) return c.erro;
  const forca = forcaCorrelacao(c.coeficiente);
  const sentido = c.coeficiente > 0 ? 'positiva' : 'negativa';
  const leitura = c.coeficiente > 0
    ? `quanto maior o ${nomeX}, maior tende a ser a ${nomeY}`
    : `quanto maior o ${nomeX}, menor tende a ser a ${nomeY}`;
  const sig = c.p < 0.05;
  let texto = `Foi usado o coeficiente de ${nomeMetodo(c.metodo)} porque ${c.motivo}. `;
  texto += `A correlação foi ${sentido} e ${forca} (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}; n = ${c.n}). `;
  texto += sig
    ? `Ela é estatisticamente significativa: ${leitura}.`
    : `Ela não é estatisticamente significativa, então os dados não mostram uma relação clara entre as duas variáveis.`;
  if (c.n < 10) texto += ' Atenção: com menos de 10 locais, o resultado deve ser lido com cautela.';
  texto += ' Lembre que correlação em estudo ecológico não indica causa e vale para os locais, não para os indivíduos (falácia ecológica).';
  return texto;
}

// ---------------------------------------------------------------------------
// Texto para o artigo
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Valores já calculados (prevalência, proporção, taxa pronta…)
// ---------------------------------------------------------------------------
const comUnidade = (v, ctx) => `${fmt(v)}${ctx.unidade === '%' ? '%' : ''}`;
const comIC = (r, ctx) => (Number.isFinite(r.ic_inf) && Number.isFinite(r.ic_sup)
  ? `${comUnidade(r.taxa, ctx)} (IC95%: ${comUnidade(r.ic_inf, ctx)} a ${comUnidade(r.ic_sup, ctx)})`
  : comUnidade(r.taxa, ctx));

function textoMetodosIndicador(ctx) {
  const partes = [];
  const recorte = ctx.contexto.length ? ` (${ctx.contexto.join('; ')})` : '';
  const grupos = ctx.medias.length > 1 ? `, segundo ${listaNatural(ctx.medias.map((m) => m.local))}` : '';
  partes.push(`Trata-se de um estudo ecológico de séries temporais sobre a ${ctx.nomeIndicador}${recorte}, com dados de ${ctx.fonte}, referentes ao período de ${ctx.anoInicio} a ${ctx.anoFim}${grupos}.`);
  partes.push(`Foram utilizadas as estimativas já calculadas e publicadas pela fonte${ctx.temIC ? ', acompanhadas de seus intervalos de 95%' : ''}${ctx.filtros.length ? `, considerando ${ctx.filtros.join('; ')}` : ''}.`);
  if (ctx.temTendencia) {
    partes.push(
      'A análise de tendência temporal foi realizada por regressão linear generalizada de Prais-Winsten, que corrige a autocorrelação serial de primeira ordem, tendo como variável dependente o logaritmo na base 10 dos valores do indicador e como variável independente o ano. A variação percentual anual (VPA) e seu intervalo de confiança de 95% (IC95%) foram calculados conforme Antunes e Cardoso (2015). A tendência foi classificada como crescente ou decrescente quando p < 0,05 e o IC95% não incluiu o zero, e como estacionária nos demais casos.'
    );
  }
  if (ctx.correlacao && !ctx.correlacao.erro) {
    partes.push(`A correlação entre o valor médio do indicador no período e o IDHM foi avaliada pelo coeficiente de ${nomeMetodo(ctx.correlacao.metodo)}, escolhido após avaliação da normalidade pelo teste de Shapiro-Wilk, e classificada segundo Mukaka (2012).`);
  }
  partes.push(`Adotou-se nível de significância de 5%. As análises foram realizadas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

function textoResultadosIndicador(ctx) {
  const partes = [];
  const nome = ctx.nomeIndicador;
  const ms = ctx.medias;
  if (ms.length === 1) {
    const m = ms[0];
    partes.push(`A ${nome} foi de ${comIC(m.primeiro, ctx)} em ${m.primeiro.ano} e de ${comIC(m.ultimo, ctx)} em ${m.ultimo.ano}.`);
  } else if (ms.length <= 4) {
    const em = (m, r) => `${comIC(r, ctx)} em ${m.local}`;
    partes.push(`Em ${ctx.anoInicio}, a ${nome} foi de ${listaNatural(ms.map((m) => em(m, m.primeiro)))}. Em ${ctx.anoFim}, foi de ${listaNatural(ms.map((m) => em(m, m.ultimo)))}.`);
  } else {
    const ordem = [...ms].sort((a, b) => b.taxa - a.taxa);
    partes.push(`Os maiores valores médios de ${nome} no período foram observados em ${listaNatural(ordem.slice(0, 2).map((m) => `${m.local} (${comUnidade(m.taxa, ctx)})`))}, e o menor em ${ordem.at(-1).local} (${comUnidade(ordem.at(-1).taxa, ctx)}).`);
  }
  if (ctx.tendencias?.length) {
    const validas = ctx.tendencias.filter((t) => !t.erro);
    const descreve = (lista) => listaNatural(lista.map((t) => `${ms.length > 1 ? `${t.local} ` : ''}(VPA: ${fmt(t.vpa)}%; IC95%: ${fmt(t.ic_inf)} a ${fmt(t.ic_sup)})`.trim()));
    for (const tipo of ['crescente', 'decrescente', 'estacionária']) {
      const lista = validas.filter((t) => t.tendencia === tipo);
      if (!lista.length) continue;
      partes.push(ms.length > 1
        ? `A tendência foi ${tipo} em ${descreve(lista)}.`
        : `A tendência foi ${tipo} ${descreve(lista)}.`);
    }
  }
  const c = ctx.correlacao;
  if (c && !c.erro) {
    partes.push(c.p < 0.05
      ? `Observou-se correlação ${c.coeficiente > 0 ? 'positiva' : 'negativa'} e ${forcaCorrelacao(c.coeficiente)} entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`
      : `Não houve correlação estatisticamente significativa entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`);
  }
  return partes.join(' ');
}

export function textoMetodos(ctx) {
  if (ctx.modo === 'indicador') return textoMetodosIndicador(ctx);
  const partes = [];
  partes.push(
    `Trata-se de um estudo ecológico de séries temporais sobre ${ctx.agravo}, com dados de ${ctx.fonte}, referentes ao período de ${ctx.anoInicio} a ${ctx.anoFim}, segundo ${ctx.nivelTexto}.`
  );
  let denominador;
  if (ctx.usouIBGE) {
    denominador = 'as estimativas populacionais e os dados dos Censos Demográficos de 2010 e 2022 do Instituto Brasileiro de Geografia e Estatística (IBGE)';
    if (ctx.anosInterpolados.length) {
      const plural = ctx.anosInterpolados.length > 1;
      denominador += `, com interpolação linear para ${listaNatural(ctx.anosInterpolados.map(String))}, ${plural ? 'anos' : 'ano'} sem estimativa publicada`;
    }
  } else {
    denominador = ctx.rotuloDenominador ? `o número de ${ctx.rotuloDenominador}` : 'a população informada na base de dados';
  }
  partes.push(
    `As taxas de ${ctx.indicador} foram calculadas por ${textoMultiplicador(ctx.multiplicador, ctx.rotuloDenominador)}, utilizando como denominador ${denominador}.`
  );
  partes.push('A taxa média do período foi obtida pela razão entre o total de casos e a soma das populações anuais.');
  if (ctx.temTendencia) {
    partes.push(
      'A análise de tendência temporal foi realizada por regressão linear generalizada de Prais-Winsten, que corrige a autocorrelação serial de primeira ordem, tendo como variável dependente o logaritmo na base 10 das taxas e como variável independente o ano. A variação percentual anual (VPA) e seu intervalo de confiança de 95% (IC95%) foram calculados conforme Antunes e Cardoso (2015). A tendência foi classificada como crescente ou decrescente quando p < 0,05 e o IC95% não incluiu o zero, e como estacionária nos demais casos.'
    );
  }
  if (ctx.correlacao && !ctx.correlacao.erro) {
    const fonteIdhm = ctx.idhmEmbutido
      ? 'o Índice de Desenvolvimento Humano Municipal (IDHM) de 2010 (Atlas do Desenvolvimento Humano no Brasil, PNUD/Ipea/FJP)'
      : 'o Índice de Desenvolvimento Humano Municipal (IDHM)';
    partes.push(
      `A correlação entre a taxa média de ${ctx.indicador} no período e ${fonteIdhm} foi avaliada pelo coeficiente de correlação de ${nomeMetodo(ctx.correlacao.metodo)}, escolhido após avaliação da normalidade pelo teste de Shapiro-Wilk. A força da correlação foi classificada segundo Mukaka (2012).`
    );
  }
  partes.push(`Adotou-se nível de significância de 5%. As análises foram realizadas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

// [palavra, particípio, preposição] para a frase "foram registrados N casos de ..."
const EVENTO = {
  mortalidade: ['óbitos', 'registrados', 'por'],
  internação: ['internações', 'registradas', 'por'],
};

// "em Goiás e Ceará", "na região Norte", "nas regiões Norte e Sul"
function emLocais(itens, ctx, rotulo = () => '') {
  const ehRegiao = ctx.medias.find((m) => m.local === itens[0].local)?.id?.nivel === 'regiao';
  const prefixo = ehRegiao ? (itens.length > 1 ? 'nas regiões ' : 'na região ') : 'em ';
  return prefixo + listaNatural(itens.map((x) => `${x.local}${rotulo(x)}`));
}

export function textoResultados(ctx) {
  if (ctx.modo === 'indicador') return textoResultadosIndicador(ctx);
  const partes = [];
  const mult = textoMultiplicador(ctx.multiplicador, ctx.rotuloDenominador);
  const [evento, verbo, prep] = EVENTO[ctx.indicador] || ['casos', 'registrados', 'de'];
  partes.push(
    `No período de ${ctx.anoInicio} a ${ctx.anoFim}, foram ${verbo} ${fmtInt(ctx.totalCasos)} ${evento} ${prep} ${ctx.agravo}.`
  );
  const medias = [...ctx.medias].sort((a, b) => b.taxa - a.taxa);
  const comTaxa = (m) => ` (${fmt(m.taxa)} por ${mult})`;
  if (medias.length === 1) {
    partes.push(`A taxa média de ${ctx.indicador} foi de ${fmt(medias[0].taxa)} por ${mult}.`);
  } else if (medias.length > 1) {
    const top = medias.slice(0, Math.min(2, medias.length - 1));
    const baixo = medias.slice(-1);
    partes.push(
      `As maiores taxas médias de ${ctx.indicador} foram observadas ${emLocais(top, ctx, comTaxa)}, e a menor ${emLocais(baixo, ctx, comTaxa)}.`
    );
  }

  if (ctx.tendencias?.length) {
    const validas = ctx.tendencias.filter((t) => !t.erro);
    const grupo = (tipo) => validas.filter((t) => t.tendencia === tipo);
    const descreve = (lista) => emLocais(lista, ctx, (t) => ` (VPA: ${fmt(t.vpa)}%; IC95%: ${fmt(t.ic_inf)} a ${fmt(t.ic_sup)})`);
    if (validas.length === 1) {
      const t = validas[0];
      partes.push(
        t.tendencia === 'estacionária'
          ? `A tendência foi estacionária (VPA: ${fmt(t.vpa)}%; IC95%: ${fmt(t.ic_inf)} a ${fmt(t.ic_sup)}; ${fmtP(t.p)}).`
          : `A tendência foi ${t.tendencia}, com VPA de ${fmt(t.vpa)}% (IC95%: ${fmt(t.ic_inf)} a ${fmt(t.ic_sup)}; ${fmtP(t.p)}).`
      );
    } else {
      const cres = grupo('crescente');
      const decr = grupo('decrescente');
      const est = grupo('estacionária');
      if (cres.length) partes.push(`Houve tendência crescente ${descreve(cres)}.`);
      if (decr.length) partes.push(`Houve tendência decrescente ${descreve(decr)}.`);
      if (est.length) {
        partes.push(
          est.length === validas.length
            ? 'A tendência foi estacionária em todos os locais analisados.'
            : `A tendência foi estacionária ${emLocais(est, ctx)}.`
        );
      }
    }
  }

  const c = ctx.correlacao;
  if (c && !c.erro) {
    const sentido = c.coeficiente > 0 ? 'positiva' : 'negativa';
    partes.push(
      c.p < 0.05
        ? `Observou-se correlação ${sentido} e ${forcaCorrelacao(c.coeficiente)} entre a taxa média de ${ctx.indicador} e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`
        : `Não houve correlação estatisticamente significativa entre a taxa média de ${ctx.indicador} e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`
    );
  }
  return partes.join(' ');
}

export function referencias(ctx) {
  const refs = [];
  if (ctx.temTendencia) {
    refs.push('Antunes JLF, Cardoso MRA. Uso da análise de séries temporais em estudos epidemiológicos. Epidemiol Serv Saúde. 2015;24(3):565-76.');
  }
  if (ctx.correlacao && !ctx.correlacao.erro) {
    refs.push('Mukaka MM. A guide to appropriate use of correlation coefficient in medical research. Malawi Med J. 2012;24(3):69-71.');
  }
  refs.push('R Core Team. R: A language and environment for statistical computing. Vienna: R Foundation for Statistical Computing.');
  return refs;
}
