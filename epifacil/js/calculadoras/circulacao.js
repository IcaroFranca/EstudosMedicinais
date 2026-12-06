// Física da circulação (Biofísica, 1º ano): lei de Poiseuille (resistência de um vaso e a pressão
// que ele gasta para manter o fluxo) e número de Reynolds (quando o fluxo deixa de ser laminar).
// A entrada é o fluxo, e não a pressão: o corpo ajusta a pressão para manter o fluxo, e assim uma
// estenose acelera o sangue (e aumenta o Reynolds), como acontece de verdade.

import { fmt } from './estrutura.js';

const MMHG = 133.322;      // Pa
const DENSIDADE = 1060;    // kg/m³, sangue
const RE_BIFURCACAO = 200; // a partir daqui, turbulência em bifurcações e estenoses (Guyton)
const RE_TUBO_RETO = 2000; // a partir daqui, turbulência mesmo num tubo reto e liso

// Três algarismos significativos abaixo de 100, sem zeros sobrando (0,000000847 · 0,55 · 42,7);
// de 100 para cima, o inteiro (1.286)
export const n = (x) => {
  if (x === 0 || !Number.isFinite(x)) return fmt(x || 0, 0);
  const casas = Math.max(0, Math.min(12, 2 - Math.floor(Math.log10(Math.abs(x)))));
  const arredondado = Number(x.toFixed(casas));
  let c = 0;
  while (c < casas && Math.abs(Number(arredondado.toFixed(c)) - arredondado) > Math.abs(arredondado) * 1e-9) c++;
  return fmt(arredondado, c);
};

/**
 * Poiseuille e Reynolds. Entradas: raio em µm, comprimento em cm, viscosidade em cP (mPa·s),
 * fluxo em mL/min. Saídas em SI e nas unidades da clínica.
 */
export function poiseuille({ raio, comprimento, viscosidade, fluxo }) {
  const r = raio * 1e-6;
  const L = comprimento * 1e-2;
  const mu = viscosidade * 1e-3;
  const Q = (fluxo * 1e-6) / 60;                      // m³/s
  const resistenciaSI = (8 * mu * L) / (Math.PI * r ** 4); // Pa·s/m³
  const pressao = (Q * resistenciaSI) / MMHG;          // mmHg
  const resistencia = (resistenciaSI / MMHG) * (1e-6 / 60); // mmHg·min/mL
  const velocidade = Q / (Math.PI * r ** 2);           // m/s
  const reynolds = (DENSIDADE * velocidade * 2 * r) / mu;
  return { pressao, resistencia, velocidade, reynolds };
}

/** 'laminar' (< 200), 'bifurcacoes' (200 a 2.000) ou 'turbulento' (> 2.000). */
export function regime(reynolds) {
  if (reynolds < RE_BIFURCACAO) return 'laminar';
  if (reynolds <= RE_TUBO_RETO) return 'bifurcacoes';
  return 'turbulento';
}

const comprimentoTexto = (cm) => (cm < 1 ? `${n(cm * 10)} mm` : `${n(cm)} cm`);
const raioTexto = (um) => (um >= 1000 ? `${n(um / 1000)} mm` : `${n(um)} µm`);

export function calcularCirculacao(v) {
  const { raio, comprimento, viscosidade, fluxo } = v;
  const { pressao, resistencia, velocidade, reynolds } = poiseuille(v);
  const tipo = regime(reynolds);
  const avisos = [];

  const passos = [
    {
      titulo: `Resistência do vaso: ${n(resistencia)} mmHg·min/mL`,
      formula: 'R = 8 × η × L ÷ (π × r⁴)',
      conta: `8 × ${n(viscosidade)} mPa·s × ${comprimentoTexto(comprimento)} ÷ (π × (${raioTexto(raio)})⁴) = ${n(resistencia)} mmHg·min/mL`,
      texto: 'A resistência cresce com a viscosidade (η) e com o comprimento, mas cai com a quarta potência do raio. Viscosidade e comprimento quase não mudam no corpo; o raio muda o tempo todo, pela contração do músculo liso das arteríolas.',
    },
    {
      titulo: `Diferença de pressão para manter o fluxo: ${n(pressao)} mmHg`,
      formula: 'ΔP = fluxo × R',
      conta: `${n(fluxo)} mL/min × ${n(resistencia)} mmHg·min/mL = ${n(pressao)} mmHg`,
      texto: `É a "lei de Ohm" da circulação: a pressão faz o papel da voltagem, o fluxo o da corrente. A mesma conta vale para o corpo inteiro: a pressão arterial média é o débito cardíaco vezes a resistência vascular sistêmica (Fisiologia I). ${pressao < 1
        ? 'Aqui quase não se gasta pressão: vasos largos como este só conduzem o sangue.'
        : pressao > 20
          ? 'É muita pressão para um único trecho de vaso.'
          : ''}`.trim(),
    },
  ];

  // O peso do raio: o que acontece com metade do raio, e com 10% a menos
  const metade = poiseuille({ ...v, raio: raio / 2 });
  passos.push({
    titulo: 'O peso do raio (r⁴)',
    formula: 'Raio pela metade: R × 2⁴ = R × 16',
    conta: `Com ${raioTexto(raio / 2)} de raio: ${n(metade.resistencia)} mmHg·min/mL`,
    texto: 'Com o raio pela metade, a resistência fica 16 vezes maior. Se a pressão não mudar, o fluxo cai 16 vezes. Se o corpo mantiver o fluxo, a pressão precisa subir 16 vezes, e o sangue passa 4 vezes mais rápido.',
    itens: [
      `Mesmo fluxo: a pressão iria de ${n(pressao)} para ${n(metade.pressao)} mmHg.`,
      `Mesma pressão: o fluxo cairia de ${n(fluxo)} para ${n(fluxo / 16)} mL/min.`,
      `Um aperto de só 10% no raio já aumenta a resistência em ${fmt((1 / 0.9 ** 4 - 1) * 100, 0)}%: é assim que as arteríolas controlam quanto sangue cada órgão recebe.`,
    ],
  });

  if (raio < 150) {
    avisos.push('Em vasos com menos de 300 µm de diâmetro, a viscosidade aparente do sangue cai (efeito Fåhræus-Lindqvist: as hemácias correm pelo centro e o plasma fica junto da parede). A conta com a viscosidade do sangue inteiro superestima a resistência.');
  }

  // Reynolds
  const textoRegime = {
    laminar: `Abaixo de ${RE_BIFURCACAO}: fluxo laminar. O sangue corre em camadas, mais rápido no centro e parado junto à parede, e não faz barulho.`,
    bifurcacoes: `Entre ${RE_BIFURCACAO} e ${fmt(RE_TUBO_RETO, 0)}: laminar nos trechos retos, mas já pode virar turbulento nas bifurcações e logo depois de uma estenose, onde a parede muda de direção.`,
    turbulento: `Acima de ${fmt(RE_TUBO_RETO, 0)}: fluxo turbulento, com redemoinhos mesmo num vaso reto. A turbulência faz vibrar a parede, e é isso que se ouve como sopro no estetoscópio.`,
  }[tipo];
  const passosReynolds = [
    {
      titulo: `Velocidade média: ${n(velocidade * 100)} cm/s`,
      formula: 'v = fluxo ÷ (π × r²)',
      conta: `${n(fluxo)} mL/min ÷ (π × (${raioTexto(raio)})²) = ${n(velocidade * 100)} cm/s`,
      texto: 'O mesmo fluxo num vaso mais estreito passa mais rápido: a velocidade cai com o quadrado do raio.',
    },
    {
      titulo: `Número de Reynolds: ${n(reynolds)}`,
      formula: 'Re = ρ × v × D ÷ η',
      conta: `1.060 kg/m³ × ${n(velocidade)} m/s × ${raioTexto(2 * raio)} ÷ ${n(viscosidade)} mPa·s = ${n(reynolds)}`,
      texto: `${textoRegime} O Reynolds compara a inércia do sangue, que tende a formar redemoinhos, com a viscosidade, que os amortece.`,
      tom: tipo === 'turbulento' ? 'alerta' : null,
    },
  ];
  if (tipo !== 'laminar' && viscosidade < 2.5) {
    passosReynolds.push({
      titulo: 'Viscosidade baixa',
      tom: 'alerta',
      texto: 'Na anemia, com menos hemácias, o sangue fica menos viscoso, e o coração bate mais forte para compensar: o Reynolds sobe pelos dois lados. É a causa do sopro funcional da anemia, que some quando ela é corrigida.',
    });
  }
  if (tipo === 'turbulento') {
    avisos.push('Com fluxo turbulento, a lei de Poiseuille deixa de valer: a pressão necessária é maior do que a calculada.');
  }

  return {
    conclusao: `Pressão para manter o fluxo: ${n(pressao)} mmHg`,
    detalhe: `Resistência de ${n(resistencia)} mmHg·min/mL, fluxo ${{ laminar: 'laminar', bifurcacoes: 'laminar, com risco de turbulência nas bifurcações', turbulento: 'turbulento' }[tipo]} (Reynolds ${n(reynolds)}).`,
    avisos,
    passos,
    secoes: [{ titulo: 'Laminar ou turbulento? (Reynolds)', subtitulo: 'Com a densidade do sangue, 1.060 kg/m³', passos: passosReynolds }],
    pressao, resistencia, velocidade, reynolds, regime: tipo,
  };
}

/** Gráfico: a pressão necessária para manter o mesmo fluxo conforme o raio diminui. */
export function graficoCirculacao(v) {
  const { pressao } = poiseuille(v);
  const pontos = [];
  for (let i = 0; i <= 120; i++) {
    const reducao = (60 * i) / 120; // 0% a 60%
    pontos.push([reducao, pressao / (1 - reducao / 100) ** 4]);
  }
  return {
    titulo: 'Pressão para manter o fluxo conforme o raio diminui',
    descricao: 'Com o raio 50% menor, a pressão precisa ser 16 vezes maior; com 60% menor, 39 vezes.',
    x: { rotulo: 'Redução do raio (%)', min: 0, max: 60 },
    y: { rotulo: 'Diferença de pressão (mmHg)', unidade: 'mmHg', min: 0 },
    series: [{ nome: 'Pressão necessária', pontos, tipo: 'principal' }],
    marcador: { x: 0, y: pressao, rotulo: `Agora: ${n(pressao)} mmHg` },
    formatarX: (x) => `${fmt(x, 0)}%`,
    formatarY: (y) => n(y),
  };
}

const CAROTIDA = { raio: 3000, comprimento: 10, viscosidade: 3.5, fluxo: 400 };

export const circulacao = {
  id: 'circulacao',
  titulo: 'Física da circulação',
  disciplina: 'Biofísica · 1º ano',
  descricao: 'Mexa no raio do vaso e veja a resistência, a pressão para manter o fluxo (Poiseuille) e quando o fluxo deixa de ser laminar (Reynolds).',
  icone: '<path d="M3 7c4 0 6-2 9-2s5 2 9 2M3 17c4 0 6 2 9 2s5-2 9-2"/><path d="M6 12h10m-3-3 3 3-3 3"/>',
  grupos: [
    {
      titulo: 'O vaso',
      campos: [
        {
          id: 'raio', rotulo: 'Raio',
          unidades: [{ id: 'um', rotulo: 'µm' }, { id: 'mm', rotulo: 'mm', de: (x) => x / 1000, para: (x) => x * 1000 }],
          min: 1, max: 20000, dica: '3000', dicaBase: 3000, deslizante: { log: true },
        },
        { id: 'comprimento', rotulo: 'Comprimento', unidade: 'cm', min: 0.01, max: 200, dica: '10', deslizante: { log: true } },
      ],
    },
    {
      titulo: 'O sangue',
      campos: [
        { id: 'viscosidade', rotulo: 'Viscosidade', unidade: 'mPa·s', min: 0.5, max: 20, dica: '3,5', deslizante: { log: true } },
        {
          id: 'fluxo', rotulo: 'Fluxo',
          unidades: [
            { id: 'mlmin', rotulo: 'mL/min' },
            { id: 'lmin', rotulo: 'L/min', de: (x) => x / 1000, para: (x) => x * 1000 },
            { id: 'mls', rotulo: 'mL/s', de: (x) => x / 60, para: (x) => x * 60 },
          ],
          min: 1e-8, max: 40000, dica: '400', dicaBase: 400, deslizante: { log: true },
        },
      ],
    },
  ],
  inicial: CAROTIDA,
  // Resultados conferidos em circulacao.test.js
  exemplos: [
    { nome: 'Carótida', valores: CAROTIDA },
    { nome: 'Carótida com raio pela metade', valores: { ...CAROTIDA, raio: 1500 } },
    { nome: 'Aorta', valores: { raio: 12500, comprimento: 40, viscosidade: 3.5, fluxo: 5000 } },
    { nome: 'Aorta na anemia', valores: { raio: 12500, comprimento: 40, viscosidade: 2, fluxo: 8000 } },
    { nome: 'Arteríola', valores: { raio: 15, comprimento: 0.15, viscosidade: 3.5, fluxo: 0.00021 } },
    { nome: 'Capilar', valores: { raio: 3, comprimento: 0.05, viscosidade: 3.5, fluxo: 0.00000085 } },
  ],
  calcular: (valores) => calcularCirculacao(valores),
  grafico: (valores) => graficoCirculacao(valores),
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 14.',
    'Pries AR, Neuhaus D, Gaehtgens P. Blood viscosity in tube flow: dependence on diameter and hematocrit. Am J Physiol. 1992;263(6 Pt 2):H1770-8.',
    'Ku DN. Blood flow in arteries. Annu Rev Fluid Mech. 1997;29:399-434.',
    'Klabunde RE. Cardiovascular physiology concepts. 3. ed. Filadélfia: Wolters Kluwer; 2021.',
  ],
};
