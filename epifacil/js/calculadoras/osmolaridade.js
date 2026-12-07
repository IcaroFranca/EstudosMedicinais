// Osmolaridade plasmática (Biofísica, 1º ano): osmolaridade calculada, osmolaridade efetiva
// (tonicidade), sódio corrigido pela glicose e gap osmolar. Aceita a ureia, que é o que os
// laboratórios brasileiros informam, ou o BUN (nitrogênio ureico), que é o que os livros usam.

import { fmt } from './estrutura.js';
import { moleculasOsmolaridade } from './osmolaridade-3d.js';
import { DIVISOR, OSM_NORMAL, osmEfetiva, classificarTonicidade } from './osmolaridade-calculo.js';

// As contas que o 3D também usa ficam em osmolaridade-calculo.js; daqui também saem
export { DIVISOR, osmEfetiva, classificarTonicidade };

const GAP_NORMAL = 10;             // até 10 mOsm/kg
const GAP_FORTE = 20;              // acima disso, álcool tóxico entra forte na lista
const NA_NORMAL = [135, 145];      // mEq/L

// Inteiro sem vírgula (290), senão uma casa (6,7)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);
const osm = (x) => `${n(x)} mOsm/L`;

const mgParaMmol = (divisor) => [
  { id: 'mg', rotulo: 'mg/dL' },
  { id: 'mmol', rotulo: 'mmol/L', de: (x) => x / divisor, para: (x) => x * divisor },
];

/**
 * Entradas: na em mEq/L; glicose, ureia, bun e etanol em mg/dL; medida em mOsm/kg.
 * ureia, bun, etanol e medida podem ser null. Com ureia e BUN juntos, vale a ureia.
 */
export function calcularOsmolaridade({ na, glicose, ureia = null, bun = null, etanol = null, medida = null }) {
  const passos = [];
  const avisos = [];
  const secoes = [];

  const termoGlicose = glicose / DIVISOR.glicose;
  const efetiva = osmEfetiva(na, glicose);

  // Ureia ou BUN: o termo do nitrogênio ureico
  let nitrogenio = null;
  if (ureia != null) {
    nitrogenio = { nome: 'ureia', valor: ureia, divisor: DIVISOR.ureia };
    if (bun != null) avisos.push('Foram informados a ureia e o BUN: a conta usou a ureia. O BUN é a ureia ÷ 2,14 (só o nitrogênio da molécula).');
  } else if (bun != null) nitrogenio = { nome: 'BUN', valor: bun, divisor: DIVISOR.bun };
  const termoUreia = nitrogenio ? nitrogenio.valor / nitrogenio.divisor : null;
  const calculada = termoUreia == null ? null : efetiva + termoUreia;

  // 1. Osmolaridade calculada (precisa da ureia ou do BUN)
  if (calculada != null) {
    const faixa = calculada < OSM_NORMAL[0] ? 'baixa' : calculada > OSM_NORMAL[1] ? 'alta' : 'normal';
    // Ureia alta: o rim é quem a elimina; a calculadora renal mostra a função dele (a ureia vai em mg/dL)
    const ureiaMgDl = nitrogenio.nome === 'ureia' ? nitrogenio.valor : nitrogenio.valor * 2.14;
    const acaoRenal = ureiaMgDl > 50 && ureiaMgDl <= 600 ? {
      rotulo: 'Ver a função renal',
      para: 'renal',
      valores: { modo: 'tfg', ureia: Math.round(ureiaMgDl) },
      origem: `Ureia de ${n(ureiaMgDl)} mg/dL, trazida da osmolaridade. Complete a creatinina, a idade e o sexo.`,
    } : null;
    passos.push({
      acao: acaoRenal,
      titulo: `Osmolaridade calculada: ${osm(calculada)}`,
      formula: `Osm = 2 × Na⁺ + glicose ÷ 18 + ${nitrogenio.nome} ÷ ${fmt(nitrogenio.divisor, nitrogenio.divisor % 1 ? 1 : 0)}`,
      conta: `2 × ${n(na)} + ${n(glicose)} ÷ 18 + ${n(nitrogenio.valor)} ÷ ${fmt(nitrogenio.divisor, nitrogenio.divisor % 1 ? 1 : 0)} = ${n(2 * na)} + ${n(termoGlicose)} + ${n(termoUreia)} = ${osm(calculada)}`,
      texto: `${faixa === 'normal' ? `Dentro da faixa normal (${OSM_NORMAL[0]} a ${OSM_NORMAL[1]}).` : faixa === 'alta' ? `Acima de ${OSM_NORMAL[1]}: plasma hiperosmolar.` : `Abaixo de ${OSM_NORMAL[0]}: plasma hipo-osmolar.`} O Na⁺ entra dobrado porque cada Na⁺ vem acompanhado de um ânion (Cl⁻, HCO₃⁻). Os divisores passam mg/dL para mmol/L: 18 é a massa molar da glicose (180) ÷ 10, ${nitrogenio.nome === 'ureia' ? '6 é a da ureia (60) ÷ 10' : '2,8 é a dos dois nitrogênios da ureia (28) ÷ 10'}.`,
    });
  }

  // 2. Osmolaridade efetiva (tonicidade): a ureia atravessa a membrana e não puxa água
  const tom = classificarTonicidade(efetiva);
  passos.push({
    titulo: `Osmolaridade efetiva (tonicidade): ${osm(efetiva)}`,
    formula: 'Osm efetiva = 2 × Na⁺ + glicose ÷ 18',
    conta: `2 × ${n(na)} + ${n(glicose)} ÷ 18 = ${osm(efetiva)}`,
    texto: `A ureia fica de fora porque atravessa a membrana das células (por transportadores próprios, como o UT-B das hemácias) e logo se equilibra dos dois lados: ela aumenta a osmolaridade, mas não puxa água de um lado para o outro. ${tom === 'hipertonica'
      ? 'Plasma hipertônico: a água sai das células, que murcham. No cérebro, isso dá confusão, convulsão e, se a correção for rápida demais, edema cerebral.'
      : tom === 'hipotonica'
        ? 'Plasma hipotônico: a água entra nas células, que incham. No cérebro, isso dá dor de cabeça, náusea, confusão e convulsão (edema cerebral).'
        : 'Tonicidade normal: a água não tem para onde ir, e as células mantêm o volume.'}`,
    tom: tom === 'normal' ? null : 'alerta',
    // Fora do normal: o rim corrige pela água livre (a osmolalidade medida, se houver, é a melhor)
    acao: tom === 'normal' ? null : (() => {
      const posm = medida ?? calculada ?? efetiva;
      return posm >= 200 && posm <= 400 ? {
        rotulo: 'Ver como o rim responde',
        para: 'renal',
        valores: { modo: 'agua', posm: Math.round(posm) },
        origem: `Osmolalidade do plasma de ${n(posm)} mOsm/kg, trazida da osmolaridade${medida == null ? ' (a calculada, que fica perto da medida)' : ''}. Complete a osmolalidade e o volume da urina.`,
      } : null;
    })(),
  });

  // 3. Sódio corrigido pela glicose: a glicose alta puxa água das células e dilui o Na⁺
  if (glicose > 200) {
    const corrigido = na + (1.6 * (glicose - 100)) / 100;
    const corrigido24 = na + (2.4 * (glicose - 100)) / 100;
    passos.push({
      titulo: `Sódio corrigido pela glicose: ${n(corrigido)} mEq/L`,
      formula: 'Na⁺ corrigido = Na⁺ + 1,6 × (glicose − 100) ÷ 100',
      conta: `${n(na)} + 1,6 × (${n(glicose)} − 100) ÷ 100 = ${n(corrigido)} mEq/L (pelo fator 2,4 de Hillier: ${n(corrigido24)})`,
      texto: `A glicose alta puxa água das células e dilui o sódio: o Na⁺ medido parece mais baixo do que é. ${corrigido > NA_NORMAL[1]
        ? 'Corrigido, o sódio fica alto: há falta de água livre por trás da hiperglicemia.'
        : corrigido < NA_NORMAL[0]
          ? 'Mesmo corrigido, o sódio continua baixo: há uma hiponatremia verdadeira, além do efeito da glicose.'
          : 'Corrigido, o sódio fica normal: a hiponatremia aparente é só diluição pela glicose (hiponatremia translocacional).'}`,
    });
  }

  // Estado hiperglicêmico hiperosmolar (consenso ADA/EASD 2024)
  if (glicose >= 600 && efetiva > 300) {
    passos.push({
      titulo: 'Compatível com estado hiperglicêmico hiperosmolar',
      tom: 'alerta',
      texto: `Glicose ≥ 600 mg/dL com osmolaridade efetiva acima de 300 é um dos critérios do consenso ADA/EASD 2024 (o outro é osmolaridade total acima de 320). O diagnóstico exige também a ausência de cetoacidose importante: pH ≥ 7,3 e HCO₃⁻ ≥ 15 mEq/L.`,
    });
  }

  // 4. Gap osmolar (precisa da osmolalidade medida e da ureia)
  let gap = null;
  if (medida != null && calculada != null) {
    const termoEtanol = etanol != null ? etanol / DIVISOR.etanol : 0;
    gap = medida - calculada;
    const gapSemEtanol = gap - termoEtanol;
    const relevante = etanol != null ? gapSemEtanol : gap;
    const passosGap = [{
      titulo: `Gap osmolar: ${n(gap)} mOsm/kg`,
      formula: 'Gap = osmolalidade medida − osmolaridade calculada',
      conta: `${n(medida)} − ${n(calculada)} = ${n(gap)}`,
      texto: 'O laboratório mede a osmolalidade (por kg de água, no osmômetro); a fórmula estima a osmolaridade (por litro). No plasma, a diferença entre as duas é pequena, e o gap normal fica até 10.',
    }];
    if (etanol != null) {
      passosGap.push({
        titulo: `Sem a parte do etanol: ${n(gapSemEtanol)} mOsm/kg`,
        formula: 'Gap corrigido = gap − etanol ÷ 4,6',
        conta: `${n(gap)} − ${n(etanol)} ÷ 4,6 = ${n(gap)} − ${n(termoEtanol)} = ${n(gapSemEtanol)}`,
        texto: 'O etanol é a causa mais comum de gap osmolar. O divisor 4,6 vem da massa molar (46); há quem use 3,7, que na prática explica um pouco mais do gap.',
      });
    }
    if (relevante > GAP_NORMAL) {
      passosGap.push({
        titulo: relevante > GAP_FORTE ? 'Gap osmolar muito elevado' : 'Gap osmolar elevado',
        tom: 'alerta',
        texto: `${etanol != null ? 'Mesmo descontado o etanol, sobra' : 'Sobra'} uma substância osmoticamente ativa que a fórmula não conta. ${relevante > GAP_FORTE ? 'Acima de 20, a suspeita de metanol ou etilenoglicol fica forte, sobretudo com acidose metabólica de ânion gap elevado.' : 'Entre 10 e 20, entram também causas menos graves.'}`,
        itens: [
          'Álcoois tóxicos: metanol, etilenoglicol, isopropanol (este sem acidose)',
          ...(etanol == null ? ['Etanol (informe a dosagem para descontar)'] : []),
          'Manitol, glicerol, contraste iodado',
          'Cetoacidose (diabética ou alcoólica) e acidose lática grave',
          'Insuficiência renal avançada',
          'Pseudo-hiponatremia por lipídio ou proteína muito altos',
        ],
      });
    } else if (relevante < -GAP_NORMAL) {
      passosGap.push({
        titulo: 'Gap osmolar negativo',
        tom: 'alerta',
        texto: 'A medida veio bem menor que a calculada, o que não tem explicação fisiológica: confira as unidades, a digitação e se as amostras são do mesmo horário.',
      });
    } else {
      passosGap.push({
        titulo: 'Gap osmolar normal',
        texto: `A fórmula explica quase tudo o que o osmômetro mediu. Um gap normal não afasta intoxicação por álcool tóxico: com horas de evolução, o metanol e o etilenoglicol já viraram ácidos, que não aumentam o gap, mas aumentam o ânion gap.`,
      });
    }
    secoes.push({ titulo: 'Gap osmolar', subtitulo: 'O que o osmômetro mediu e a fórmula não conta', passos: passosGap });
  } else if (medida != null) {
    avisos.push('Para o gap osmolar, informe a ureia ou o BUN: sem eles não há osmolaridade calculada para comparar com a medida.');
  } else if (etanol != null) {
    avisos.push('O etanol só entra no gap osmolar: informe também a osmolalidade medida.');
  }

  if (calculada == null) avisos.push('Sem a ureia ou o BUN, só dá para calcular a osmolaridade efetiva (tonicidade).');

  const conclusao = calculada != null
    ? `Osmolaridade calculada: ${osm(calculada)}`
    : `Osmolaridade efetiva: ${osm(efetiva)}`;
  const detalhe = tom === 'hipertonica'
    ? 'Plasma hipertônico: a água sai das células.'
    : tom === 'hipotonica'
      ? 'Plasma hipotônico: a água entra nas células.'
      : calculada != null && calculada > OSM_NORMAL[1]
        ? 'Hiperosmolar pela ureia, mas com tonicidade normal: a ureia atravessa as membranas e não move água.'
        : 'Tonicidade normal: as células mantêm o volume.';

  return { conclusao, detalhe, avisos, passos, secoes, calculada, efetiva, gap, tonicidade: tom };
}

export const osmolaridade = {
  id: 'osmolaridade',
  titulo: 'Osmolaridade plasmática',
  disciplina: 'Biofísica',
  descricao: 'Calcule a osmolaridade do plasma, a tonicidade e o gap osmolar, com ureia ou BUN, em mg/dL ou mmol/L.',
  icone: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5h5M12 12v5"/>',
  gruposNaMesmaLinha: true,
  grupos: [
    {
      titulo: 'Bioquímica do sangue',
      campos: [
        { id: 'na', rotulo: 'Sódio (Na⁺)', unidade: 'mEq/L', min: 90, max: 200, dica: '140' },
        { id: 'glicose', rotulo: 'Glicose', unidades: mgParaMmol(DIVISOR.glicose), min: 10, max: 3000, dica: '90', dicaBase: 90 },
      ],
    },
    {
      titulo: 'Ureia ou BUN (um dos dois)',
      campos: [
        { id: 'ureia', rotulo: 'Ureia', unidades: mgParaMmol(DIVISOR.ureia), min: 1, max: 600, opcional: true, dica: '30', dicaBase: 30 },
        { id: 'bun', rotulo: 'BUN (nitrogênio ureico)', unidades: mgParaMmol(DIVISOR.bun), min: 0.5, max: 280, opcional: true, dica: '14', dicaBase: 14 },
      ],
    },
    {
      titulo: 'Para o gap osmolar',
      campos: [
        { id: 'medida', rotulo: 'Osmolalidade medida', unidade: 'mOsm/kg', min: 150, max: 500, opcional: true, dica: '290' },
        { id: 'etanol', rotulo: 'Etanol', unidades: mgParaMmol(DIVISOR.etanol), min: 0, max: 1000, opcional: true, dica: '0', dicaBase: 0 },
      ],
    },
  ],
  // Resultados conferidos em osmolaridade.test.js
  exemplos: [
    { nome: 'Normal', valores: { na: 140, glicose: 90, ureia: 30, medida: 290 } },
    { nome: 'Hiponatremia', valores: { na: 118, glicose: 95, ureia: 20 } },
    { nome: 'Hiperosmolar', valores: { na: 148, glicose: 900, ureia: 90 } },
    { nome: 'Uremia', valores: { na: 138, glicose: 100, ureia: 250 } },
    { nome: 'Metanol', valores: { na: 140, glicose: 110, ureia: 36, medida: 330 } },
    { nome: 'Etanol', valores: { na: 140, glicose: 100, ureia: 30, etanol: 230, medida: 345 } },
  ],
  calcular: (valores) => calcularOsmolaridade(valores),
  moleculas3d: moleculasOsmolaridade,
  referencias: [
    'Rasouli M. Basic concepts and practical equations on osmolality: biochemical approach. Clin Biochem. 2016;49(12):936-41.',
    'Kraut JA, Kurtz I. Toxic alcohol ingestions: clinical features, diagnosis, and management. Clin J Am Soc Nephrol. 2008;3(1):208-25.',
    'Hillier TA, Abbott RD, Barrett EJ. Hyponatremia: evaluating the correction factor for hyperglycemia. Am J Med. 1999;106(4):399-403.',
    'Umpierrez GE, Davis GM, ElSayed NA, et al. Hyperglycemic crises in adults with diabetes: a consensus report. Diabetes Care. 2024;47(8):1257-75.',
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 25.',
  ],
};
