// Potencial de membrana (Biofísica, 1º ano): equação de Nernst para cada íon e de Goldman-Hodgkin-Katz
// para a membrana, com controles deslizantes e o gráfico do potencial em função do K⁺ de fora, que
// mostra por que o potencial de repouso se afasta do E_K⁺ quando o K⁺ está baixo.

import { fmt, UNIDADES_TEMPERATURA } from './estrutura.js';
import { moleculasPotencial } from './potencial-membrana-3d.js';

const R = 8.314462618;    // J/(mol·K)
const F = 96485.33212;    // C/mol

// Os íons da calculadora, com o símbolo do elemento: prontos para abrir a tabela periódica (item 7 do plano)
export const IONS = [
  { id: 'k', simbolo: 'K', nome: 'K⁺', elemento: 'Potássio', z: 1 },
  { id: 'na', simbolo: 'Na', nome: 'Na⁺', elemento: 'Sódio', z: 1 },
  { id: 'cl', simbolo: 'Cl', nome: 'Cl⁻', elemento: 'Cloro', z: -1 },
  { id: 'ca', simbolo: 'Ca', nome: 'Ca²⁺', elemento: 'Cálcio', z: 2 },
];

/** RT/F em mV na temperatura dada (°C): 26,7 mV a 37 °C. */
export const rtf = (tempC) => ((R * (tempC + 273.15)) / F) * 1000;

/** Potencial de equilíbrio (Nernst), em mV. */
export function nernst(z, fora, dentro, tempC) {
  return (rtf(tempC) / z) * Math.log(fora / dentro);
}

/** Potencial de membrana (Goldman-Hodgkin-Katz), em mV. Permeabilidades relativas ao K⁺ (pK = 1). */
export function goldman({ temp, kOut, kIn, naOut, naIn, clOut, clIn, pNa, pCl }) {
  const numerador = kOut + pNa * naOut + pCl * clIn;
  const denominador = kIn + pNa * naIn + pCl * clOut;
  return { vm: rtf(temp) * Math.log(numerador / denominador), numerador, denominador };
}

const mv = (x) => `${x < 0 ? '−' : x > 0 ? '+' : ''}${fmt(Math.abs(x), 1)} mV`;
// Três algarismos significativos, sem zeros sobrando: 140 · 4 · 0,45 · 0,0001
const n = (x) => {
  if (x === 0) return '0';
  const arredondado = Number(x.toFixed(Math.max(0, Math.min(8, 2 - Math.floor(Math.log10(Math.abs(x)))))));
  return fmt(arredondado, (String(arredondado).split('.')[1] ?? '').length);
};

/** Para onde o íon tende a ir, pela força motriz (Vm − E) e pela carga. */
export function tendencia(z, vm, e) {
  const d = vm - e;
  if (Math.abs(d) < 3) return 'está praticamente em equilíbrio: quase não há fluxo líquido';
  const sai = z > 0 ? d > 0 : d < 0;
  return sai ? 'tende a sair da célula' : 'tende a entrar na célula';
}

export function calcularPotencial(v) {
  const { temp, kOut, kIn, naOut, naIn, clOut, clIn, caOut = null, caIn = null, pNa, pCl } = v;
  const fator = rtf(temp);
  const { vm, numerador, denominador } = goldman(v);
  const concentracoes = { k: [kOut, kIn], na: [naOut, naIn], cl: [clOut, clIn], ca: [caOut, caIn] };
  const equilibrio = {};
  const passosNernst = [];
  for (const ion of IONS) {
    const [fora, dentro] = concentracoes[ion.id];
    if (fora == null || dentro == null) continue;
    const e = nernst(ion.z, fora, dentro, temp);
    equilibrio[ion.id] = e;
    const zTexto = ion.z === 1 ? '' : ion.z === -1 ? ' × (−1)' : ` ÷ ${ion.z}`;
    passosNernst.push({
      titulo: `E ${ion.nome} = ${mv(e)}`,
      formula: `E = (RT/zF) × ln([${ion.nome}] fora ÷ [${ion.nome}] dentro)`,
      conta: `${fmt(fator, 2)} mV${zTexto} × ln(${n(fora)} ÷ ${n(dentro)}) = ${mv(e)}`,
      texto: `Com a membrana em ${mv(vm)}, a força motriz é ${mv(vm - e)} (Vm − E): o ${ion.nome} ${tendencia(ion.z, vm, e)}.${ion.id === 'ca' ? ' O Ca²⁺ fica de fora do Goldman: em repouso a membrana quase não deixa ele passar.' : ''}`,
    });
  }

  // De quem o Vm fica perto: do íon com mais peso na equação (permeabilidade)
  const pesos = [['k', 1], ['na', pNa], ['cl', pCl]].sort((a, b) => b[1] - a[1]);
  const dominante = IONS.find((i) => i.id === pesos[0][0]);
  const detalhe = dominante.id === 'k'
    ? `Fica perto do E K⁺ (${mv(equilibrio.k)}): em repouso, a membrana é muito mais permeável ao K⁺ do que aos outros íons.`
    : dominante.id === 'na'
      ? `Fica perto do E Na⁺ (${mv(equilibrio.na)}): com a permeabilidade ao Na⁺ maior que a do K⁺, como no pico do potencial de ação.`
      : `Fica perto do E Cl⁻ (${mv(equilibrio.cl)}): com a permeabilidade ao Cl⁻ maior que a do K⁺.`;

  const passos = [{
    titulo: `RT/F a ${fmt(temp, temp % 1 ? 1 : 0)} °C = ${fmt(fator, 2)} mV`,
    formula: 'RT/F = 8,314 × (temperatura + 273,15) ÷ 96.485',
    conta: `8,314 × ${fmt(temp + 273.15, 2)} ÷ 96.485 = ${fmt(fator, 2)} mV (em log de base 10: ${fmt(fator * Math.LN10, 1)} mV por década)`,
    texto: 'É o fator que transforma a diferença de concentração em diferença de potencial. A 37 °C, cada 10 vezes de diferença no K⁺ vale cerca de 61,5 mV.',
  }];

  const avisos = [];
  const secoes = [
    { titulo: 'Potencial de equilíbrio de cada íon (Nernst)', subtitulo: 'O potencial em que o íon, sozinho, pararia de passar', passos: passosNernst },
    {
      titulo: 'Potencial de membrana (Goldman)',
      subtitulo: 'Junta os íons, cada um pesado pela permeabilidade da membrana a ele (pK = 1)',
      passos: [{
        titulo: `Vm = ${mv(vm)}`,
        formula: 'Vm = (RT/F) × ln[(K⁺fora + pNa·Na⁺fora + pCl·Cl⁻dentro) ÷ (K⁺dentro + pNa·Na⁺dentro + pCl·Cl⁻fora)]',
        conta: `${fmt(fator, 2)} mV × ln[(${n(kOut)} + ${n(pNa)}×${n(naOut)} + ${n(pCl)}×${n(clIn)}) ÷ (${n(kIn)} + ${n(pNa)}×${n(naIn)} + ${n(pCl)}×${n(clOut)})] = ${fmt(fator, 2)} × ln(${n(numerador)} ÷ ${n(denominador)}) = ${mv(vm)}`,
        texto: 'O Cl⁻ entra com as concentrações trocadas (a de dentro em cima) porque tem carga negativa.',
      }],
    },
  ];

  // Comentário clínico do K⁺ de fora (a 37 °C, que é o caso do corpo)
  if (kOut > 5.5) {
    secoes[1].passos.push({
      titulo: `Hipercalemia: K⁺ de fora em ${n(kOut)} mM`,
      tom: 'alerta',
      texto: `O normal é de 3,5 a 5,5 mM. Com mais K⁺ fora, o E K⁺ sobe e a membrana em repouso despolariza (${mv(vm)}). No coração, a despolarização mantida inativa canais de Na⁺ e muda a repolarização: onda T apiculada, QRS alargado e risco de arritmias graves.`,
    });
  } else if (kOut < 3.5) {
    secoes[1].passos.push({
      titulo: `Hipocalemia: K⁺ de fora em ${n(kOut)} mM`,
      tom: 'alerta',
      texto: `O normal é de 3,5 a 5,5 mM. Com menos K⁺ fora, o E K⁺ desce e, pela equação, a membrana em repouso hiperpolariza (${mv(vm)}). Na clínica aparecem fraqueza muscular, onda U no ECG e arritmias.`,
    });
  }
  if (Math.abs(temp - 37) > 5) avisos.push(`A ${fmt(temp, 0)} °C o fator RT/F muda: as contas valem, mas os valores de referência do corpo são a 37 °C.`);

  return { conclusao: `Potencial de membrana: ${mv(vm)}`, detalhe, avisos, passos, secoes, vm, equilibrio };
}

/** Gráfico: Vm (Goldman) e E K⁺ (Nernst) conforme o K⁺ de fora varia, com o resto fixo. */
export function graficoPotencial(v) {
  const pontos = [];
  const nernstK = [];
  for (let i = 0; i <= 120; i++) {
    const k = 10 ** (0 + (2 * i) / 120); // 1 a 100 mM
    pontos.push([k, goldman({ ...v, kOut: k }).vm]);
    nernstK.push([k, nernst(1, k, v.kIn, v.temp)]);
  }
  const atual = goldman(v).vm;
  return {
    titulo: 'Potencial de membrana conforme o K⁺ de fora',
    descricao: 'Com o K⁺ alto, o Vm acompanha o E K⁺. Com o K⁺ baixo, ele se afasta: o Na⁺ que vaza para dentro passa a pesar mais.',
    x: { rotulo: 'K⁺ de fora (mM, escala log)', min: 1, max: 100, log: true },
    y: { rotulo: 'Potencial (mV)', unidade: 'mV' },
    series: [
      { nome: 'E K⁺ (Nernst)', pontos: nernstK, tipo: 'referencia' },
      { nome: 'Vm (Goldman)', pontos, tipo: 'principal' },
    ],
    marcador: { x: v.kOut, y: atual, rotulo: `Agora: ${n(v.kOut)} mM, ${mv(atual)}` },
    formatarX: (x) => fmt(x, x < 10 && x % 1 ? 1 : 0),
    formatarY: (y) => fmt(y, 0),
  };
}

// Valores de um neurônio típico de mamífero a 37 °C (Hille, 2001; Kandel, 2021)
const REPOUSO = { temp: 37, kOut: 4, kIn: 140, naOut: 145, naIn: 12, clOut: 110, clIn: 10, caOut: 1.2, caIn: 0.0001, pNa: 0.04, pCl: 0.45 };

const concentracao = (id, rotulo, min, max, dica, log = false) => ({ id, rotulo, unidade: 'mM', min, max, dica, deslizante: { log } });

export const potencialMembrana = {
  id: 'potencial-membrana',
  titulo: 'Potencial de membrana',
  disciplina: 'Biofísica · 1º ano',
  descricao: 'Mexa nas concentrações e nas permeabilidades e veja o potencial de equilíbrio de cada íon (Nernst) e o potencial da membrana (Goldman) mudarem na hora.',
  icone: '<path d="M2 12h3l2-6 3 12 3-9 2 3h7"/>',
  grupos: [
    { campos: [{ id: 'temp', rotulo: 'Temperatura', unidades: UNIDADES_TEMPERATURA, min: 0, max: 45, dica: '37', dicaBase: 37, deslizante: {} }] },
    {
      titulo: 'Potássio (K⁺)',
      campos: [concentracao('kOut', 'Fora da célula', 0.5, 100, '4', true), concentracao('kIn', 'Dentro da célula', 10, 400, '140', true)],
    },
    {
      titulo: 'Sódio (Na⁺)',
      campos: [concentracao('naOut', 'Fora da célula', 10, 400, '145', true), concentracao('naIn', 'Dentro da célula', 1, 200, '12', true)],
    },
    {
      titulo: 'Cloreto (Cl⁻)',
      campos: [concentracao('clOut', 'Fora da célula', 10, 400, '110', true), concentracao('clIn', 'Dentro da célula', 1, 200, '10', true)],
    },
    {
      titulo: 'Cálcio (Ca²⁺) · só no Nernst',
      campos: [
        { ...concentracao('caOut', 'Fora (ionizado)', 0.1, 10, '1,2', true), opcional: true },
        { ...concentracao('caIn', 'Dentro', 0.00001, 0.01, '0,0001', true), opcional: true },
      ],
    },
    {
      titulo: 'Permeabilidade relativa ao K⁺ (pK = 1)',
      campos: [
        { id: 'pNa', rotulo: 'pNa', min: 0.001, max: 50, dica: '0,04', deslizante: { log: true } },
        { id: 'pCl', rotulo: 'pCl', min: 0.001, max: 10, dica: '0,45', deslizante: { log: true } },
      ],
    },
  ],
  inicial: REPOUSO,
  // Resultados conferidos em potencial-membrana.test.js
  exemplos: [
    { nome: 'Neurônio em repouso', valores: REPOUSO },
    { nome: 'Pico do potencial de ação', valores: { ...REPOUSO, pNa: 20 } },
    { nome: 'Hipercalemia', valores: { ...REPOUSO, kOut: 7.5 } },
    { nome: 'Hipocalemia', valores: { ...REPOUSO, kOut: 2.5 } },
  ],
  calcular: (valores) => calcularPotencial(valores),
  grafico: (valores) => graficoPotencial(valores),
  moleculas3d: moleculasPotencial,
  referencias: [
    'Hille B. Ion channels of excitable membranes. 3. ed. Sunderland: Sinauer; 2001.',
    'Goldman DE. Potential, impedance, and rectification in membranes. J Gen Physiol. 1943;27(1):37-60.',
    'Hodgkin AL, Katz B. The effect of sodium ions on the electrical activity of the giant axon of the squid. J Physiol. 1949;108(1):37-77.',
    'Kandel ER, Koester JD, Mack SH, Siegelbaum SA, organizadores. Principles of neural science. 6. ed. Nova York: McGraw Hill; 2021.',
  ],
};
