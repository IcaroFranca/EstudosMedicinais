// Indicadores de saúde (Introdução à Saúde Coletiva, 1º ano).
// Todos os campos são opcionais: a calculadora mostra cada indicador que os dados permitem, com a
// fórmula, a conta, o intervalo de confiança de 95% e o que o número quer dizer, e avisa o que
// falta para os outros. Considera o período de um ano.

import { fmt } from './estrutura.js';
import { textoMultiplicador } from '../textos.js';

const Z = 1.959964; // IC 95%

/** IC 95% de uma contagem (Poisson), pela aproximação de Byar. Para x = 0, o limite inferior é 0. */
export function icPoisson(x) {
  const inf = x === 0 ? 0 : x * (1 - 1 / (9 * x) - Z / (3 * Math.sqrt(x))) ** 3;
  const y = x + 1;
  const sup = y * (1 - 1 / (9 * y) + Z / (3 * Math.sqrt(y))) ** 3;
  return [Math.max(0, inf), sup];
}

/** IC 95% de uma proporção x/n, pelo método de Wilson. */
export function icWilson(x, n) {
  const p = x / n;
  const z2 = Z * Z;
  const centro = (p + z2 / (2 * n)) / (1 + z2 / n);
  const meia = (Z / (1 + z2 / n)) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return [Math.max(0, centro - meia), Math.min(1, centro + meia)];
}

const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Contagem: 3200 → "3.200"
const int = (x) => fmt(x, 0);
// Taxa com casas que façam sentido: 1.280,0 · 12,7 · 0,13
const val = (x) => fmt(x, x !== 0 && Math.abs(x) < 1 ? 2 : 1);
const MIL = { 1000: '1.000', 100000: '100.000', 100: '100' };
// Mesmos textos de multiplicador da Análise ecológica ("100 mil habitantes")
const POR_100MIL = textoMultiplicador(100000);
const POR_MIL = textoMultiplicador(1000);

/** Taxa a partir de uma contagem: valor, IC (Poisson) e a conta escrita. */
function taxa(eventos, denominador, multiplicador) {
  const [a, b] = icPoisson(eventos);
  return {
    valor: (eventos / denominador) * multiplicador,
    ic: [(a / denominador) * multiplicador, (b / denominador) * multiplicador],
    conta: (resultado) => `${int(eventos)} ÷ ${int(denominador)} × ${MIL[multiplicador]} = ${resultado}`,
  };
}

/** Proporção em % a partir de x/n: valor, IC (Wilson) e a conta escrita. */
function proporcao(x, n) {
  const [a, b] = icWilson(x, n);
  return {
    valor: (x / n) * 100,
    ic: [a * 100, b * 100],
    conta: (resultado) => `${int(x)} ÷ ${int(n)} × 100 = ${resultado}`,
  };
}

const textoIC = (ic, unidade) => `IC 95%: ${val(ic[0])} a ${val(ic[1])}${unidade}.`;
const poucos = (eventos) => (eventos < 20
  ? ` Com ${eventos === 1 ? 'só 1 evento' : `só ${int(eventos)} eventos`}, o valor muda muito de um ano para outro, como mostra o intervalo de confiança: compare com cautela.`
  : '');

// Mortalidade infantil (por 1.000 nascidos vivos), classificação da RIPSA
function classeInfantil(x) {
  if (x >= 50) return 'alta (50 ou mais por 1.000 nascidos vivos)';
  if (x >= 20) return 'média (de 20 a 49 por 1.000 nascidos vivos)';
  return 'baixa (menos de 20 por 1.000 nascidos vivos)';
}

// Razão de mortalidade materna (por 100.000 nascidos vivos), classificação da OMS usada pela RIPSA
function classeMaterna(x) {
  if (x >= 150) return 'muito alta (150 ou mais por 100 mil nascidos vivos)';
  if (x >= 50) return 'alta (de 50 a 149 por 100 mil nascidos vivos)';
  if (x >= 20) return 'média (de 20 a 49 por 100 mil nascidos vivos)';
  return 'baixa (menos de 20 por 100 mil nascidos vivos)';
}

/**
 * Calcula os indicadores possíveis. Entradas são contagens (ou null). Devolve null quando nenhum
 * indicador pode ser calculado.
 */
export function calcularIndicadores({
  populacao = null, casosNovos = null, casosExistentes = null, obitosDoenca = null,
  obitosTotais = null, nascidosVivos = null, obitosMenor1 = null, obitosMaternos = null,
} = {}) {
  const tem = (x) => x != null;
  const pop = tem(populacao) && populacao > 0 ? populacao : null;
  const nv = tem(nascidosVivos) && nascidosVivos > 0 ? nascidosVivos : null;
  const avisos = [];
  const faltam = [];
  const morbidade = [];
  const mortalidade = [];
  const maternoInfantil = [];
  const resumo = [];

  // Conferência dos dados: o que não pode ser maior que o quê
  const maior = (a, b, texto) => { if (tem(a) && tem(b) && a > b) avisos.push(texto); };
  maior(casosNovos, populacao, 'Há mais casos novos que habitantes: confira os valores.');
  maior(casosExistentes, populacao, 'Há mais casos existentes que habitantes: confira os valores.');
  maior(obitosTotais, populacao, 'Há mais óbitos que habitantes: confira os valores.');
  maior(obitosDoenca, casosNovos, 'Há mais óbitos pela doença que casos: a letalidade passaria de 100%. Confira se os óbitos são dos mesmos casos e do mesmo período.');
  maior(obitosDoenca, obitosTotais, 'Os óbitos pela doença passam do total de óbitos: confira os valores.');
  maior(obitosMenor1, obitosTotais, 'Os óbitos de menores de 1 ano passam do total de óbitos: confira os valores.');
  maior(obitosMaternos, obitosTotais, 'Os óbitos maternos passam do total de óbitos: confira os valores.');
  maior(obitosMenor1, nascidosVivos, 'Há mais óbitos de menores de 1 ano que nascidos vivos: confira os valores.');

  // Incidência
  if (pop && tem(casosNovos)) {
    const t = taxa(casosNovos, pop, 100000);
    morbidade.push({
      titulo: `Incidência: ${val(t.valor)} por ${POR_100MIL}`,
      formula: 'casos novos ÷ população × 100.000',
      conta: t.conta(val(t.valor)),
      texto: `Mede o risco de adoecer: de cada 100 mil habitantes, cerca de ${val(t.valor)} ficaram doentes no período. ${textoIC(t.ic, ' por 100 mil')}${poucos(casosNovos)}`,
    });
    resumo.push(`incidência de ${val(t.valor)} por 100 mil`);
  } else faltam.push(pop ? 'incidência (casos novos)' : 'incidência (população e casos novos)');

  // Prevalência
  if (pop && tem(casosExistentes)) {
    const t = taxa(casosExistentes, pop, 100000);
    const pct = (casosExistentes / pop) * 100;
    morbidade.push({
      titulo: `Prevalência: ${val(t.valor)} por ${POR_100MIL} (${val(pct)}%)`,
      formula: 'casos existentes ÷ população × 100.000',
      conta: t.conta(val(t.valor)),
      texto: `Mede o peso da doença num momento: quantas pessoas estão doentes, sejam casos novos ou antigos. Depende da incidência e da duração da doença, por isso doenças crônicas têm prevalência alta mesmo com incidência baixa. ${textoIC(t.ic, ' por 100 mil')}${poucos(casosExistentes)}`,
    });
    if (tem(casosNovos) && casosNovos > 0 && casosExistentes > 0) {
      morbidade.at(-1).itens = [`Prevalência ÷ incidência = ${val(casosExistentes / casosNovos)}: a grosso modo, a duração média da doença, em anos, se a situação estiver estável (P ≈ I × D).`];
    }
    resumo.push(`prevalência de ${val(t.valor)} por 100 mil`);
  } else faltam.push(pop ? 'prevalência (casos existentes)' : 'prevalência (população e casos existentes)');

  // Letalidade
  if (tem(casosNovos) && casosNovos > 0 && tem(obitosDoenca)) {
    const p = proporcao(obitosDoenca, casosNovos);
    morbidade.push({
      titulo: `Letalidade: ${val(p.valor)}%`,
      formula: 'óbitos pela doença ÷ casos × 100',
      conta: p.conta(`${val(p.valor)}%`),
      texto: `Mede a gravidade da doença: de cada 100 doentes, ${val(p.valor)} morreram dela. Não é o risco da população morrer da doença (isso é a mortalidade específica). ${textoIC(p.ic, '%')}${poucos(obitosDoenca)}`,
    });
    resumo.push(`letalidade de ${val(p.valor)}%`);
  } else faltam.push('letalidade (casos novos e óbitos pela doença)');

  // Mortalidade geral
  if (pop && tem(obitosTotais)) {
    const t = taxa(obitosTotais, pop, 1000);
    mortalidade.push({
      titulo: `Mortalidade geral: ${val(t.valor)} por ${POR_MIL}`,
      formula: 'óbitos (todas as causas) ÷ população × 1.000',
      conta: t.conta(val(t.valor)),
      texto: `De cada 1.000 habitantes, ${val(t.valor)} morreram no período. Depende muito da idade da população: um lugar com mais idosos tem mortalidade geral maior mesmo com boa saúde. Para comparar lugares, use a taxa padronizada por idade. ${textoIC(t.ic, ' por 1.000')}`,
    });
    resumo.push(`mortalidade geral de ${val(t.valor)} por 1.000`);
  } else faltam.push(pop ? 'mortalidade geral (óbitos de todas as causas)' : 'mortalidade geral (população e óbitos)');

  // Mortalidade específica pela doença
  if (pop && tem(obitosDoenca)) {
    const t = taxa(obitosDoenca, pop, 100000);
    mortalidade.push({
      titulo: `Mortalidade específica pela doença: ${val(t.valor)} por ${POR_100MIL}`,
      formula: 'óbitos pela doença ÷ população × 100.000',
      conta: t.conta(val(t.valor)),
      texto: `Mede o risco da população morrer da doença: junta quanto ela aparece (incidência) e quanto mata (letalidade). ${textoIC(t.ic, ' por 100 mil')}${poucos(obitosDoenca)}`,
    });
  } else faltam.push(pop ? 'mortalidade específica (óbitos pela doença)' : 'mortalidade específica (população e óbitos pela doença)');

  // Mortalidade proporcional
  if (tem(obitosTotais) && obitosTotais > 0 && tem(obitosDoenca)) {
    const p = proporcao(obitosDoenca, obitosTotais);
    mortalidade.push({
      titulo: `Mortalidade proporcional pela doença: ${val(p.valor)}%`,
      formula: 'óbitos pela doença ÷ óbitos (todas as causas) × 100',
      conta: p.conta(`${val(p.valor)}%`),
      texto: `De cada 100 mortes, ${val(p.valor)} foram pela doença. Mostra o peso da causa entre os óbitos, não o risco: se as outras causas diminuem, a proporção sobe mesmo sem a doença piorar. ${textoIC(p.ic, '%')}`,
    });
  }

  // Mortalidade infantil
  if (nv && tem(obitosMenor1)) {
    const t = taxa(obitosMenor1, nv, 1000);
    maternoInfantil.push({
      titulo: `Mortalidade infantil: ${val(t.valor)} por 1.000 nascidos vivos`,
      formula: 'óbitos de menores de 1 ano ÷ nascidos vivos × 1.000',
      conta: t.conta(val(t.valor)),
      texto: `De cada 1.000 crianças que nasceram vivas, ${val(t.valor)} morreram antes de completar 1 ano. Pela classificação da RIPSA, é ${classeInfantil(t.valor)}. ${textoIC(t.ic, ' por 1.000')}${poucos(obitosMenor1)}`,
      itens: ['No Brasil, o cálculo direto (com os dados do SIM e do Sinasc) só é recomendado onde a cobertura desses sistemas é boa; nos outros lugares, o Ministério da Saúde usa estimativas.'],
    });
    resumo.push(`mortalidade infantil de ${val(t.valor)} por 1.000 NV`);
  } else faltam.push('mortalidade infantil (nascidos vivos e óbitos de menores de 1 ano)');

  // Razão de mortalidade materna
  if (nv && tem(obitosMaternos)) {
    const t = taxa(obitosMaternos, nv, 100000);
    maternoInfantil.push({
      titulo: `Razão de mortalidade materna: ${val(t.valor)} por 100 mil nascidos vivos`,
      formula: 'óbitos maternos ÷ nascidos vivos × 100.000',
      conta: t.conta(val(t.valor)),
      texto: `É chamada de razão, e não de taxa, porque o denominador (nascidos vivos) não é exatamente a população exposta (todas as gestações). Pela classificação da OMS usada pela RIPSA, é ${classeMaterna(t.valor)}. ${textoIC(t.ic, ' por 100 mil')}${poucos(obitosMaternos)}`,
      itens: ['O óbito materno é subnotificado (nem toda declaração de óbito registra a gravidez), por isso o Ministério da Saúde aplica fatores de correção ao valor calculado direto.'],
    });
    resumo.push(`razão de mortalidade materna de ${val(t.valor)} por 100 mil NV`);
  } else faltam.push('razão de mortalidade materna (nascidos vivos e óbitos maternos)');

  const secoes = [
    { titulo: 'Morbidade', subtitulo: 'Quanto a doença aparece e quão grave ela é', passos: morbidade },
    { titulo: 'Mortalidade', passos: mortalidade },
    { titulo: 'Saúde materno-infantil', passos: maternoInfantil },
  ].filter((s) => s.passos.length);
  if (!secoes.length) return null;

  const total = secoes.reduce((n, s) => n + s.passos.length, 0);
  return {
    conclusao: `${total} ${total === 1 ? 'indicador calculado' : 'indicadores calculados'}`,
    detalhe: [
      resumo.length ? `${maiuscula(resumo.join(' · '))}.` : null,
      faltam.length ? `Faltam dados para: ${faltam.join('; ')}.` : null,
    ].filter(Boolean).join(' '),
    avisos,
    passos: [],
    secoes,
  };
}

// Valores fictícios, coerentes entre si; o resultado de cada um é conferido em indicadores.test.js
const exemplos = [
  { nome: 'Surto de dengue', valores: { populacao: 250000, casosNovos: 3200, obitosDoenca: 4 } },
  { nome: 'Tuberculose', valores: { populacao: 500000, casosNovos: 180, casosExistentes: 240, obitosDoenca: 11, obitosTotais: 3400 } },
  { nome: 'Estatísticas vitais', valores: { populacao: 120000, obitosTotais: 780, nascidosVivos: 1650, obitosMenor1: 21, obitosMaternos: 1 } },
  { nome: 'Município pequeno', valores: { populacao: 8000, obitosTotais: 52, nascidosVivos: 110, obitosMenor1: 3, obitosMaternos: 0 } },
];

const contagem = (id, rotulo, dica, unidade) => ({ id, rotulo, unidade, dica, min: 0, max: 10000000000, opcional: true, inteiro: true });

export const indicadores = {
  id: 'indicadores',
  titulo: 'Indicadores de saúde',
  disciplina: 'Saúde Coletiva · 1º ano',
  descricao: 'Preencha o que tiver: a calculadora mostra cada indicador que os dados permitem, com a conta, o intervalo de confiança e o que o número quer dizer. Considera o período de um ano.',
  icone: '<path d="M3 21h18"/><path d="M6 17v-5M11 17V7M16 17v-8M21 17V4"/>',
  grupos: [
    { campos: [{ ...contagem('populacao', 'População', '250.000', 'hab.'), min: 1 }] },
    {
      titulo: 'Doença ou agravo (a mesma nos três campos)',
      campos: [
        contagem('casosNovos', 'Casos novos', '3.200'),
        contagem('casosExistentes', 'Casos existentes', '4.100'),
        contagem('obitosDoenca', 'Óbitos pela doença', '4'),
      ],
    },
    {
      titulo: 'Óbitos e nascimentos',
      campos: [
        contagem('obitosTotais', 'Óbitos (todas as causas)', '1.650'),
        contagem('nascidosVivos', 'Nascidos vivos', '3.400'),
        contagem('obitosMenor1', 'Óbitos de menores de 1 ano', '40'),
        contagem('obitosMaternos', 'Óbitos maternos', '2'),
      ],
    },
  ],
  exemplos,
  calcular: (valores) => calcularIndicadores(valores),
  vazio: 'Preencha a população e os casos ou óbitos que tiver para ver os indicadores passo a passo, ou escolha um exemplo.',
  referencias: [
    'Rede Interagencial de Informações para a Saúde (RIPSA). Indicadores básicos para a saúde no Brasil: conceitos e aplicações. 2. ed. Brasília: Organização Pan-Americana da Saúde; 2008.',
    'Rouquayrol MZ, Gurgel M, organizadores. Rouquayrol: epidemiologia & saúde. 8. ed. Rio de Janeiro: MedBook; 2018.',
    'Breslow NE, Day NE. Statistical methods in cancer research. Volume II: the design and analysis of cohort studies. Lyon: IARC; 1987. (IC de contagens pela aproximação de Byar)',
    'Wilson EB. Probable inference, the law of succession, and statistical inference. J Am Stat Assoc. 1927;22(158):209-12.',
  ],
};

