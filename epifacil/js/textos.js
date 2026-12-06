// Interpretações e textos de métodos e resultados, em português.
// Os números vêm do R; aqui só transformamos em texto, com regras fixas.
import { preposicaoUF } from './referencias.js';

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

// Artigo do nome do indicador ("o número de casos", "a prevalência…")
export function artigo(nome) {
  return /^(numero|número|total|coeficiente|indice|índice|percentual|risco|valor|tempo|consumo|uso)(\s|$)/i.test(String(nome).trim()) ? 'o' : 'a';
}
const comArtigo = (nome) => `${artigo(nome)} ${nome}`;

// Contrações do português quando um nome com artigo entra depois de preposição:
// "casos de o agravo estudado" → "casos do agravo estudado", "óbitos por a dengue" → "óbitos pela dengue".
// Vale também para o que o aluno digita em "O que foi estudado" (ex.: "a sífilis congênita").
const CONTRACOES = { de: ['do', 'da', 'dos', 'das'], em: ['no', 'na', 'nos', 'nas'], por: ['pelo', 'pela', 'pelos', 'pelas'] };
export function contrair(texto) {
  return String(texto).replace(/\b(de|em|por) (o|a|os|as) /gi, (trecho, prep, art) => {
    const forma = CONTRACOES[prep.toLowerCase()][['o', 'a', 'os', 'as'].indexOf(art.toLowerCase())];
    return `${prep[0] === prep[0].toUpperCase() ? forma[0].toUpperCase() + forma.slice(1) : forma} `;
  });
}

// Unidade de análise no texto: "por unidade da federação", "por região geográfica",
// "para o Brasil como um todo" (antes saía "segundo região geográfica", sem artigo)
const porNivel = (nivel) => (/^o /.test(nivel) ? `para ${nivel}` : `por ${nivel}`);

// "do Sistema…", "da NCD Risk Factor Collaboration…"
function deFonte(fonte) {
  if (/^(sistema|global|vigitel|ministério|ministerio|instituto|painel|inquérito|inquerito)/i.test(fonte)) return `do ${fonte}`;
  if (/^(ncd|organiza|pesquisa|secretaria|fundação|fundacao|base)/i.test(fonte)) return `da ${fonte}`;
  return `de ${fonte}`;
}

// Como citar cada série no texto: "no Ceará", "na região Norte", "entre os homens", "no grupo X"
const GRUPOS_FIXOS = {
  homens: 'entre os homens', mulheres: 'entre as mulheres',
  masculino: 'no sexo masculino', feminino: 'no sexo feminino',
  'ambos os sexos': 'em ambos os sexos', total: 'no total', mundo: 'no mundo', brasil: 'no Brasil',
};
// Países mais citados com o artigo certo ("na Argentina", "nos Estados Unidos"); os demais ficam com "em"
const PREPOSICAO_PAIS = {
  brasil: 'no', argentina: 'na', chile: 'no', uruguai: 'no', paraguai: 'no', bolivia: 'na', peru: 'no', colombia: 'na',
  venezuela: 'na', equador: 'no', mexico: 'no', 'estados unidos': 'nos', canada: 'no', espanha: 'na', franca: 'na',
  italia: 'na', alemanha: 'na', 'reino unido': 'no', china: 'na', india: 'na', japao: 'no', russia: 'na',
  'africa do sul': 'na', inglaterra: 'na', suica: 'na', suecia: 'na', noruega: 'na', holanda: 'na', 'paises baixos': 'nos',
  australia: 'na', 'nova zelandia': 'na', coreia: 'na', 'coreia do sul': 'na', nigeria: 'na', etiopia: 'na', egito: 'no',
  'arabia saudita': 'na', indonesia: 'na', filipinas: 'nas', tailandia: 'na', vietna: 'no', ira: 'no', iraque: 'no',
  turquia: 'na', grecia: 'na', polonia: 'na', ucrania: 'na', belgica: 'na', austria: 'na', irlanda: 'na', dinamarca: 'na',
  finlandia: 'na', hungria: 'na', romenia: 'na', 'republica dominicana': 'na', guatemala: 'na', nicaragua: 'na',
  'costa rica': 'na', jamaica: 'na', guiana: 'na', 'guiana francesa': 'na',
};
const semAcentoMin = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Nomes de todos os pa\u00edses em portugu\u00eas (o navegador sabe), para reconhecer "Portugal", "Angola"\u2026
const NOMES_PAISES = (() => {
  const nomes = new Set();
  try {
    const dn = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
    const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const a of letras) for (const b of letras) {
      const nome = dn.of(a + b);
      if (nome && nome !== a + b) nomes.add(semAcentoMin(nome));
    }
  } catch { /* navegador sem suporte: fica s\u00f3 a lista fixa */ }
  return nomes;
})();
const ehPais = (nome) => !!PREPOSICAO_PAIS[semAcentoMin(nome)] || NOMES_PAISES.has(semAcentoMin(nome));

function emLugar(nome) {
  const chave = semAcentoMin(nome);
  if (chave === 'mundo') return 'no mundo';
  if (/\(oms\)$/.test(chave)) return `na região ${nome.replace(/\s*\(OMS\)$/, '')} da OMS`;
  return `${PREPOSICAO_PAIS[chave] || 'em'} ${nome}`;
}

function emSerie(m) {
  if (m.id?.nivel === 'uf') return `${preposicaoUF(m.id.sigla)} ${m.local}`;
  if (m.id?.nivel === 'regiao') return `na região ${m.local}`;
  if (m.id?.nivel === 'brasil') return 'no Brasil';
  const local = String(m.local);
  const chave = local.toLowerCase();
  if (GRUPOS_FIXOS[chave]) return GRUPOS_FIXOS[chave];
  if (/^\d+[–-]\d+ anos$|anos ou mais$/.test(local)) return `na faixa de ${local}`;
  // Série combinada ("Argentina · Homens"): "na Argentina, entre os homens"
  const partes = local.split(' · ');
  if (partes.length > 1) {
    const [lugar, ...grupos] = partes;
    const comoGrupo = (g) => GRUPOS_FIXOS[g.toLowerCase()] || `no grupo ${g}`;
    return `${emLugar(lugar)}, ${grupos.map(comoGrupo).join(', ')}`;
  }
  if (ehPais(local) || semAcentoMin(local) === 'mundo' || /\(OMS\)$/.test(local)) return emLugar(local);
  return `no grupo ${local}`;
}

// ---------------------------------------------------------------------------
// Interpretações em linguagem simples (para o estudante entender o resultado)
// ---------------------------------------------------------------------------
export function interpretarTendencia(t, indicador) {
  if (t.erro) return t.erro;
  const periodo = `${t.ano_inicio} a ${t.ano_fim}`;
  if (t.tendencia === 'estacionária') {
    return `De ${periodo}, ${comArtigo(indicador)} ficou estável: a variação de ${fmt(t.vpa)}% ao ano não foi estatisticamente significativa (${fmtP(t.p)}). O intervalo de confiança (${fmt(t.ic_inf)}% a ${fmt(t.ic_sup)}%) inclui o zero, então não dá para afirmar que houve aumento ou queda.`;
  }
  const verbo = t.tendencia === 'crescente' ? 'aumentou' : 'diminuiu';
  return `De ${periodo}, ${comArtigo(indicador)} ${verbo} em média ${fmt(Math.abs(t.vpa))}% ao ano (IC95%: ${fmt(t.ic_inf)}% a ${fmt(t.ic_sup)}%; ${fmtP(t.p)}). Como o intervalo de confiança não inclui o zero, a tendência é ${t.tendencia} com significância estatística.`;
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
const comUnidade = (v, ctx) => (ctx.contagem ? fmtInt(v) : `${fmt(v)}${ctx.unidade === '%' ? '%' : ''}`);
const comIC = (r, ctx) => (Number.isFinite(r.ic_inf) && Number.isFinite(r.ic_sup)
  ? `${comUnidade(r.taxa, ctx)} (IC95%: ${comUnidade(r.ic_inf, ctx)} a ${comUnidade(r.ic_sup, ctx)})`
  : comUnidade(r.taxa, ctx));

// Uma frase para todas as tendências: "foi crescente no grupo A (…) e estacionária no grupo B (…)"
function fraseTendencias(ctx, citar) {
  const validas = (ctx.tendencias || []).filter((t) => !t.erro);
  if (!validas.length) return '';
  const vpa = (t) => `VPA: ${fmt(t.vpa)}%; IC95%: ${fmt(t.ic_inf)} a ${fmt(t.ic_sup)}`;
  if (validas.length === 1) {
    const t = validas[0];
    return `A tendência foi ${t.tendencia} (${vpa(t)}; ${fmtP(t.p)}).`;
  }
  // Muitas séries: uma frase por tipo de tendência, para a leitura não se perder
  if (validas.length > 6) {
    const comeco = { crescente: 'A tendência foi crescente', decrescente: 'Foi decrescente', estacionária: 'Manteve-se estacionária' };
    return ['crescente', 'decrescente', 'estacionária'].map((tipo) => {
      const lista = validas.filter((t) => t.tendencia === tipo);
      if (!lista.length) return null;
      if (lista.length === validas.length) return `A tendência foi ${tipo} em todas as séries analisadas.`;
      return `${comeco[tipo]} ${listaNatural(lista.map((t) => `${citar(t)} (${vpa(t)})`))}.`;
    }).filter(Boolean).join(' ');
  }
  const partes = ['crescente', 'decrescente', 'estacionária'].map((tipo) => {
    const lista = validas.filter((t) => t.tendencia === tipo);
    if (!lista.length) return null;
    return `${tipo} ${listaNatural(lista.map((t) => `${citar(t)} (${vpa(t)})`))}`;
  }).filter(Boolean);
  return `A tendência foi ${listaNatural(partes)}.`;
}

// Dados de um único momento (sem ano): estudo transversal
function textoMetodosTransversal(ctx) {
  const partes = [];
  const recorte = ctx.contexto.length ? ` (${ctx.contexto.join('; ')})` : '';
  const grupos = ctx.gruposPor?.length ? `, segundo ${listaNatural(ctx.gruposPor)}` : '';
  partes.push(`Trata-se de um estudo ecológico transversal sobre ${comArtigo(ctx.nomeIndicador)}${recorte}, com dados ${deFonte(ctx.fonte)}${grupos}.`);
  partes.push(`Foram utilizadas as estimativas publicadas pela fonte${ctx.temIC ? ', com seus intervalos de 95%' : ''}${ctx.filtros.length ? `, considerando ${ctx.filtros.join('; ')}` : ''}.`);
  if (ctx.correlacao && !ctx.correlacao.erro) {
    partes.push(`A correlação entre o indicador e o IDHM foi avaliada pelo coeficiente de ${nomeMetodo(ctx.correlacao.metodo)}, escolhido após o teste de normalidade de Shapiro-Wilk, e classificada segundo Mukaka (2012). Adotou-se nível de significância de 5%.`);
  }
  partes.push(`As análises foram feitas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

function textoResultadosTransversal(ctx) {
  const partes = [];
  const nome = ctx.nomeIndicador;
  const ms = [...ctx.medias].sort((a, b) => b.taxa - a.taxa);
  const valor = (m) => comIC(m.primeiro, ctx);
  if (ms.length === 1) {
    partes.push(`${artigo(nome) === 'o' ? 'O' : 'A'} ${nome} foi de ${valor(ms[0])}.`);
  } else if (ms.length <= 4) {
    partes.push(`${artigo(nome) === 'o' ? 'O' : 'A'} ${nome} foi de ${listaNatural(ms.map((m) => `${valor(m)} ${emSerie(m)}`))}.`);
  } else {
    const citar = (m) => `${emSerie(m)} (${comUnidade(m.taxa, ctx)})`;
    partes.push(`Os maiores valores de ${nome} foram observados ${listaNatural(ms.slice(0, 2).map(citar))}, e o menor, ${citar(ms.at(-1))}.`);
  }
  const c = ctx.correlacao;
  if (c && !c.erro) {
    partes.push(c.p < 0.05
      ? `Observou-se correlação ${c.coeficiente > 0 ? 'positiva' : 'negativa'} e ${forcaCorrelacao(c.coeficiente)} entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`
      : `Não houve correlação estatisticamente significativa entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`);
  }
  return partes.join(' ');
}

function textoMetodosIndicador(ctx) {
  if (ctx.semTempo) return textoMetodosTransversal(ctx);
  const partes = [];
  const nome = ctx.nomeIndicador;
  const recorte = ctx.contexto.length ? ` (${ctx.contexto.join('; ')})` : '';
  const grupos = ctx.gruposPor?.length ? `, segundo ${listaNatural(ctx.gruposPor)}` : '';
  partes.push(`Trata-se de um estudo ecológico de séries temporais sobre ${comArtigo(nome)}${ctx.contagem ? ` de ${ctx.agravo}` : ''}${recorte}, com dados ${deFonte(ctx.fonte)}, de ${ctx.anoInicio} a ${ctx.anoFim}${grupos}.`);
  const filtros = ctx.filtros.length ? `, considerando ${ctx.filtros.join('; ')}` : '';
  partes.push(ctx.contagem
    ? `Os casos foram contados a partir dos registros individuais e agrupados por ano${filtros}.`
    : `Foram utilizadas as estimativas publicadas pela fonte${ctx.temIC ? ', com seus intervalos de 95%' : ''}${filtros}.`);
  if (ctx.temTendencia) {
    partes.push(
      `A tendência temporal foi analisada por regressão linear generalizada de Prais-Winsten, que corrige a autocorrelação serial de primeira ordem, com o logaritmo na base 10 ${ctx.contagem ? 'do número de casos' : 'dos valores do indicador'} como variável dependente e o ano como variável independente. A variação percentual anual (VPA) e seu intervalo de confiança de 95% (IC95%) foram calculados conforme Antunes e Cardoso (2015). A tendência foi classificada como crescente ou decrescente quando p < 0,05 e o IC95% não incluiu o zero, e como estacionária nos demais casos.`
    );
  }
  if (ctx.correlacao && !ctx.correlacao.erro) {
    partes.push(`A correlação entre o valor médio do indicador no período e o IDHM foi avaliada pelo coeficiente de ${nomeMetodo(ctx.correlacao.metodo)}, escolhido após o teste de normalidade de Shapiro-Wilk, e classificada segundo Mukaka (2012).`);
  }
  partes.push(`Adotou-se nível de significância de 5%. As análises foram feitas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

function textoResultadosIndicador(ctx) {
  if (ctx.semTempo) return textoResultadosTransversal(ctx);
  const partes = [];
  const nome = ctx.nomeIndicador;
  const ms = ctx.medias;
  if (ctx.contagem) {
    partes.push(`De ${ctx.anoInicio} a ${ctx.anoFim}, foram registrados ${fmtInt(ctx.totalContagem)} casos de ${ctx.agravo}.`);
  }
  if (ms.length === 1) {
    const m = ms[0];
    partes.push(ctx.contagem
      ? `Foram ${comUnidade(m.primeiro.taxa, ctx)} casos em ${m.primeiro.ano} e ${comUnidade(m.ultimo.taxa, ctx)} em ${m.ultimo.ano}.`
      : `${artigo(nome) === 'o' ? 'O' : 'A'} ${nome} foi de ${comIC(m.primeiro, ctx)} em ${m.primeiro.ano} e de ${comIC(m.ultimo, ctx)} em ${m.ultimo.ano}.`);
  } else if (ms.length <= 4) {
    const lista = (campo, sufixo = '') => listaNatural(ms.map((m, i) => `${comIC(m[campo], ctx)}${i === 0 ? sufixo : ''} ${emSerie(m)}`));
    partes.push(ctx.contagem
      ? `Em ${ctx.anoInicio}, foram ${lista('primeiro', ' casos')}; em ${ctx.anoFim}, ${lista('ultimo')}.`
      : `Em ${ctx.anoInicio}, ${comArtigo(nome)} foi de ${lista('primeiro')}. Em ${ctx.anoFim}, foi de ${lista('ultimo')}.`);
  } else {
    const ordem = [...ms].sort((a, b) => b.taxa - a.taxa);
    const citar = (m) => `${emSerie(m)} (${comUnidade(m.taxa, ctx)})`;
    partes.push(`Os maiores valores médios de ${nome} no período foram observados ${listaNatural(ordem.slice(0, 2).map(citar))}, e o menor, ${citar(ordem.at(-1))}.`);
  }
  const porLocal = new Map(ms.map((m) => [m.local, m]));
  const frase = fraseTendencias(ctx, (t) => emSerie(porLocal.get(t.local) || { local: t.local }));
  if (frase) partes.push(frase);
  const c = ctx.correlacao;
  if (c && !c.erro) {
    partes.push(c.p < 0.05
      ? `Observou-se correlação ${c.coeficiente > 0 ? 'positiva' : 'negativa'} e ${forcaCorrelacao(c.coeficiente)} entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`
      : `Não houve correlação estatisticamente significativa entre o indicador e o IDHM (${simboloMetodo(c.metodo)} = ${fmt(c.coeficiente)}; ${fmtP(c.p)}).`);
  }
  return partes.join(' ');
}

function textoMetodosBruto(ctx) {
  if (ctx.modo === 'indicador') return textoMetodosIndicador(ctx);
  const partes = [];
  partes.push(
    `Trata-se de um estudo ecológico de séries temporais sobre ${ctx.agravo}, com dados ${deFonte(ctx.fonte)}, de ${ctx.anoInicio} a ${ctx.anoFim}, ${porNivel(ctx.nivelTexto)}.`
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
      'A tendência temporal foi analisada por regressão linear generalizada de Prais-Winsten, que corrige a autocorrelação serial de primeira ordem, com o logaritmo na base 10 das taxas como variável dependente e o ano como variável independente. A variação percentual anual (VPA) e seu intervalo de confiança de 95% (IC95%) foram calculados conforme Antunes e Cardoso (2015). A tendência foi classificada como crescente ou decrescente quando p < 0,05 e o IC95% não incluiu o zero, e como estacionária nos demais casos.'
    );
  }
  if (ctx.correlacao && !ctx.correlacao.erro) {
    const fonteIdhm = ctx.idhmEmbutido
      ? 'o Índice de Desenvolvimento Humano Municipal (IDHM) de 2010 (Atlas do Desenvolvimento Humano no Brasil, PNUD/Ipea/FJP)'
      : 'o Índice de Desenvolvimento Humano Municipal (IDHM)';
    partes.push(
      `A correlação entre a taxa média de ${ctx.indicador} no período e ${fonteIdhm} foi avaliada pelo coeficiente de correlação de ${nomeMetodo(ctx.correlacao.metodo)}, escolhido após o teste de normalidade de Shapiro-Wilk. A força da correlação foi classificada segundo Mukaka (2012).`
    );
  }
  partes.push(`Adotou-se nível de significância de 5%. As análises foram feitas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

// [palavra, particípio, preposição] para a frase "foram registrados N casos de ..."
const EVENTO = {
  mortalidade: ['óbitos', 'registrados', 'por'],
  internação: ['internações', 'registradas', 'por'],
};

// "em Goiás e no Ceará", "nas regiões Norte e Sul"
function emLocais(itens, ctx, rotulo = () => '') {
  const achar = (x) => ctx.medias.find((m) => m.local === x.local) || { local: x.local };
  if (achar(itens[0]).id?.nivel === 'regiao') {
    return (itens.length > 1 ? 'nas regiões ' : 'na região ') + listaNatural(itens.map((x) => `${x.local}${rotulo(x)}`));
  }
  return listaNatural(itens.map((x) => `${emSerie(achar(x))}${rotulo(x)}`));
}

function textoResultadosBruto(ctx) {
  if (ctx.modo === 'indicador') return textoResultadosIndicador(ctx);
  const partes = [];
  const mult = textoMultiplicador(ctx.multiplicador, ctx.rotuloDenominador);
  const [evento, verbo, prep] = EVENTO[ctx.indicador] || ['casos', 'registrados', 'de'];
  partes.push(
    `De ${ctx.anoInicio} a ${ctx.anoFim}, foram ${verbo} ${fmtInt(ctx.totalCasos)} ${evento} ${prep} ${ctx.agravo}.`
  );
  const medias = [...ctx.medias].sort((a, b) => b.taxa - a.taxa);
  const comTaxa = (m) => ` (${fmt(m.taxa)} por ${mult})`;
  if (medias.length === 1) {
    partes.push(`A taxa média de ${ctx.indicador} foi de ${fmt(medias[0].taxa)} por ${mult}.`);
  } else if (medias.length > 1) {
    const top = medias.slice(0, Math.min(2, medias.length - 1));
    const baixo = medias.slice(-1);
    partes.push(
      `As maiores taxas médias de ${ctx.indicador} foram observadas ${emLocais(top, ctx, comTaxa)}, e a menor, ${emLocais(baixo, ctx, comTaxa)}.`
    );
  }

  const frase = fraseTendencias(ctx, (t) => emLocais([t], ctx));
  if (frase) partes.push(frase);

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

// ---------------------------------------------------------------------------
// Comparação entre grupos (dados com uma pessoa por linha)
// ---------------------------------------------------------------------------
const POSITIVOS = /^(sim|s|yes|y|1|positivo|positiva|presente|confirmado|reagente|true|verdadeiro)$/i;

// Para desfecho com 2 categorias: qual categoria relatar ("Sim", "1", "Positivo"… ou a menos frequente)
export function categoriaDeInteresse(c) {
  if (c.categorias.length !== 2) return null;
  const pos = c.categorias.find((k) => POSITIVOS.test(String(k).trim()));
  if (pos) return pos;
  const totais = c.categorias.map((_, j) => c.grupos.reduce((s, _, i) => s + c.contagens[i * c.categorias.length + j], 0));
  return totais[0] <= totais[1] ? c.categorias[0] : c.categorias[1];
}

// Tabela grupo × categoria com contagem e % dentro do grupo
export function tabelaCategorica(c) {
  const nc = c.categorias.length;
  return c.grupos.map((g, i) => {
    const linha = c.contagens.slice(i * nc, (i + 1) * nc);
    const total = linha.reduce((a, b) => a + b, 0);
    return { grupo: g, total, valores: linha.map((n) => ({ n, pct: total ? (100 * n) / total : NaN })) };
  });
}

function estatisticaTexto(c) {
  const p = fmtP(c.p);
  if (c.teste === 'exato de Fisher') return p;
  if (c.teste === 'qui-quadrado de Pearson') return `χ² = ${fmt(c.estatistica)}; gl = ${fmtInt(c.gl)}; ${p}`;
  if (c.teste === 't de Welch') return `t = ${fmt(c.estatistica)}; ${p}`;
  if (c.teste === 'ANOVA de um fator') return `F = ${fmt(c.estatistica)}; ${p}`;
  if (c.teste === 'Mann-Whitney') return `U = ${fmt(c.estatistica, 0)}; ${p}`;
  return `H = ${fmt(c.estatistica)}; gl = ${fmtInt(c.gl)}; ${p}`;
}

export function interpretarComparacao(c, ctx) {
  if (c.erro) return c.erro;
  const sig = c.p < 0.05;
  let texto;
  if (c.tipo === 'categorico') {
    const motivo = c.teste === 'exato de Fisher'
      ? 'alguma combinação de grupo e categoria tinha frequência esperada menor que 5, o que torna o qui-quadrado pouco confiável'
      : 'todas as frequências esperadas foram de pelo menos 5';
    texto = `Foi usado o teste ${c.teste} porque ${motivo}. `;
    texto += sig
      ? `A distribuição de ${ctx.desfecho} foi diferente entre os grupos de ${ctx.grupo} (${estatisticaTexto(c)}).`
      : `Não houve diferença estatisticamente significativa na distribuição de ${ctx.desfecho} entre os grupos de ${ctx.grupo} (${estatisticaTexto(c)}).`;
  } else {
    const motivo = c.normal
      ? 'os valores seguiram distribuição normal em todos os grupos (Shapiro-Wilk p ≥ 0,05)'
      : 'os valores não seguiram distribuição normal em pelo menos um grupo (Shapiro-Wilk p < 0,05)';
    texto = `Foi usado o teste ${c.teste} porque ${motivo}. `;
    const medida = c.normal ? 'as médias' : 'as distribuições';
    texto += sig
      ? `${medida.charAt(0).toUpperCase()}${medida.slice(1)} de ${ctx.desfecho} foram diferentes entre os grupos de ${ctx.grupo} (${estatisticaTexto(c)}).`
      : `Não houve diferença estatisticamente significativa entre ${medida} de ${ctx.desfecho} nos grupos de ${ctx.grupo} (${estatisticaTexto(c)}).`;
  }
  if (sig && c.grupos.length > 2) texto += ' Com mais de dois grupos, o teste diz que há diferença, mas não entre quais grupos; para isso seria preciso comparar os grupos dois a dois, com correção para múltiplas comparações.';
  texto += ' Uma diferença entre grupos mostra associação, não causa.';
  return texto;
}

function textoMetodosComparacaoBruto(ctx, c) {
  const partes = [];
  const fonte = ctx.fonte ? `, com dados ${deFonte(ctx.fonte)}` : '';
  partes.push(`Trata-se de um estudo transversal com ${fmtInt(c.n)} registros${ctx.agravo ? ` sobre ${ctx.agravo}` : ''}${fonte}. A variável ${ctx.desfecho} foi comparada entre os grupos de ${ctx.grupo}.`);
  if (c.tipo === 'categorico') {
    partes.push('As variáveis categóricas foram descritas por frequências absolutas e relativas e comparadas pelo teste qui-quadrado de Pearson ou, quando alguma frequência esperada foi menor que 5, pelo teste exato de Fisher.');
  } else {
    partes.push('A normalidade foi avaliada pelo teste de Shapiro-Wilk em cada grupo.');
    partes.push(c.normal
      ? `Como os dados seguiram distribuição normal, foram descritos por média e desvio-padrão (DP) e comparados pelo teste ${c.teste}.`
      : `Como os dados não seguiram distribuição normal, foram descritos por mediana e intervalo interquartil (IIQ) e comparados pelo teste de ${c.teste}.`);
  }
  partes.push(`Adotou-se nível de significância de 5%. As análises foram feitas no software R (${ctx.versaoR}).`);
  return partes.join(' ');
}

function textoResultadosComparacaoBruto(ctx, c) {
  if (c.erro) return c.erro;
  const partes = [];
  if (c.tipo === 'categorico') {
    const linhas = tabelaCategorica(c);
    const alvo = categoriaDeInteresse(c);
    if (alvo) {
      const j = c.categorias.indexOf(alvo);
      const desc = listaNatural(linhas.map((l) => `${fmt(l.valores[j].pct, 1)}% (${fmtInt(l.valores[j].n)}/${fmtInt(l.total)}) ${emSerie({ local: l.grupo })}`));
      const sujeito = POSITIVOS.test(String(alvo).trim()) ? ctx.desfecho : `"${alvo}" em ${ctx.desfecho}`;
      partes.push(`A frequência de ${sujeito} foi de ${desc} (${c.teste === 'exato de Fisher' ? 'teste exato de Fisher; ' : ''}${estatisticaTexto(c)}).`);
    } else {
      partes.push(`A distribuição de ${ctx.desfecho} ${c.p < 0.05 ? 'diferiu' : 'não diferiu'} entre os grupos de ${ctx.grupo} (${c.teste === 'exato de Fisher' ? 'teste exato de Fisher; ' : ''}${estatisticaTexto(c)}), conforme a tabela.`);
    }
    if (Number.isFinite(c.v_cramer)) partes.push(`O V de Cramér foi de ${fmt(c.v_cramer)}.`);
  } else {
    const desc = c.grupos.map((g, i) => (c.normal
      ? `${fmt(c.media[i])} (DP ${fmt(c.dp[i])}) ${emSerie({ local: g })}`
      : `${fmt(c.mediana[i])} (IIQ ${fmt(c.q1[i])} a ${fmt(c.q3[i])}) ${emSerie({ local: g })}`));
    partes.push(`${c.normal ? 'A média' : 'A mediana'} de ${ctx.desfecho} foi de ${listaNatural(desc)} (teste ${c.teste}; ${estatisticaTexto(c)}).`);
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

// Textos para o artigo, já com as contrações ("do agravo", "pela dengue")
export const textoMetodos = (...a) => contrair(textoMetodosBruto(...a));
export const textoResultados = (...a) => contrair(textoResultadosBruto(...a));
export const textoMetodosComparacao = (...a) => contrair(textoMetodosComparacaoBruto(...a));
export const textoResultadosComparacao = (...a) => contrair(textoResultadosComparacaoBruto(...a));
