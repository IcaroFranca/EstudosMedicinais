// Fisiologia respiratória (Fisiologia I, 1º ano, 2º semestre): equação do gás alveolar, gradiente
// alvéolo-arterial (A-a) e relação PaO₂/FiO₂, com o mecanismo da hipoxemia (hipoventilação, ar pobre
// em O₂ ou doença do pulmão). Usa a mesma gasometria do ácido-base: de lá, o botão "Levar esta
// gasometria" traz a PaCO₂ e a PaO₂ (o pH vai só como contexto, porque nenhuma destas contas o usa).
// Com a PaO₂/FiO₂ baixa, aponta para a lei de Laplace no alvéolo, na física da circulação.

import { fmt } from './estrutura.js';
import { criarCascataO2 } from './cascata-o2.js';

export const PATM_NIVEL_MAR = 760;   // mmHg
export const PH2O = 47;              // pressão do vapor d'água a 37 °C, mmHg
export const QR = 0.8;               // quociente respiratório (dieta mista)
export const FIO2_AR = 21;           // %
const PAO2_NORMAL = 80;              // mmHg: abaixo disso, hipoxemia
const PACO2_ALTA = 45;
const AA_SEM_IDADE = 15;             // mmHg: limite do gradiente num adulto jovem, em ar ambiente
const AA_POR_10_FIO2 = 6;            // o normal do gradiente sobe uns 5 a 7 mmHg a cada 10% de FiO₂

// Inteiro sem vírgula (40), senão uma casa (46,2)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);
const inteiro = (x) => fmt(x, 0);

/** Pressão alveolar de O₂ (equação do gás alveolar simplificada). fio2 em %, pressões em mmHg. */
export const pressaoAlveolar = ({ pco2, fio2 = FIO2_AR, patm = PATM_NIVEL_MAR }) => (fio2 / 100) * (patm - PH2O) - pco2 / QR;

/** Limite de cima do gradiente A-a: idade ÷ 4 + 4 (sem a idade, 15), mais a parte da FiO₂ acima de 21%. */
export function limiteGradiente(idade = null, fio2 = FIO2_AR) {
  const base = idade != null ? idade / 4 + 4 : AA_SEM_IDADE;
  return base + (AA_POR_10_FIO2 * (fio2 - FIO2_AR)) / 10;
}

/** PaO₂ esperada para a idade, em ar ambiente ao nível do mar (Sorbini, 1968). */
export const pao2EsperadaParaIdade = (idade) => 109 - 0.43 * idade;

/** SDRA pela relação PaO₂/FiO₂ (definição de Berlim). null acima de 300. */
export function gravidadeSdra(pf) {
  if (pf > 300) return null;
  if (pf > 200) return 'leve';
  if (pf > 100) return 'moderada';
  return 'grave';
}

/** Hipoxemia pela PaO₂. */
export function classificarPao2(pao2) {
  if (pao2 >= PAO2_NORMAL) return 'normal';
  if (pao2 >= 60) return 'leve';
  if (pao2 >= 40) return 'moderada';
  return 'grave';
}

const TEXTO_PAO2 = {
  normal: 'Sem hipoxemia (80 a 100 mmHg em ar ambiente).',
  leve: 'Hipoxemia leve (60 a 79 mmHg).',
  moderada: 'Hipoxemia moderada (40 a 59 mmHg). Abaixo de 60 é insuficiência respiratória: a saturação cai para menos de 90%, na parte íngreme da curva de dissociação da hemoglobina.',
  grave: 'Hipoxemia grave (abaixo de 40 mmHg): a saturação fica abaixo de 75%, e os tecidos já não recebem O₂ suficiente.',
};

/**
 * Entradas: pco2 e pao2 em mmHg; fio2 em % (null: ar ambiente, 21%); patm em mmHg (null: nível do mar);
 * idade em anos (null: limite de adulto jovem).
 */
export function calcularRespiratorio({ pco2, pao2, fio2 = null, patm = null, idade = null }) {
  const passos = [];
  const avisos = [];
  const fio2Usada = fio2 ?? FIO2_AR;
  const patmUsada = patm ?? PATM_NIVEL_MAR;
  const emArAmbiente = fio2Usada === FIO2_AR;
  if (fio2 == null) avisos.push('Sem a FiO₂, a conta usou o ar ambiente (21%).');

  // 1. Equação do gás alveolar
  const pio2 = (fio2Usada / 100) * (patmUsada - PH2O);
  const pAO2 = pio2 - pco2 / QR;
  passos.push({
    titulo: `Pressão alveolar de O₂ (PAO₂): ${n(pAO2)} mmHg`,
    formula: 'PAO₂ = FiO₂ × (Patm − 47) − PaCO₂ ÷ 0,8',
    conta: `${fmt(fio2Usada / 100, 2)} × (${n(patmUsada)} − 47) − ${n(pco2)} ÷ 0,8 = ${n(pio2)} − ${n(pco2 / QR)} = ${n(pAO2)} mmHg`,
    texto: `É quanto O₂ chega ao alvéolo. O ar entra com ${n(pio2)} mmHg de O₂ (a FiO₂ vezes a pressão do ar, já descontado o vapor d'água, que ocupa 47 mmHg a 37 °C). No alvéolo, o CO₂ que sai do sangue toma o lugar de parte do O₂: por isso a PaCO₂ entra subtraindo, dividida pelo quociente respiratório (0,8: o corpo produz 8 moléculas de CO₂ para cada 10 de O₂ que consome). ${pco2 > PACO2_ALTA
      ? `Com a PaCO₂ alta (${n(pco2)}), sobra menos espaço para o O₂: é assim que a hipoventilação causa hipoxemia, mesmo com o pulmão normal.`
      : patmUsada < 700
        ? `Com a pressão atmosférica de ${n(patmUsada)} mmHg (altitude), o ar já entra pobre em O₂.`
        : ''}`.trim(),
  });

  if (pao2 > pAO2 + 2) {
    avisos.push(`A PaO₂ (${n(pao2)}) ficou maior que a PAO₂ (${n(pAO2)}): o sangue não tem como ter mais O₂ que o alvéolo. Confira a FiO₂, a pressão atmosférica e se a amostra é arterial.`);
    return { conclusao: 'Confira os valores: a PaO₂ passou da alveolar', avisos, passos, pAO2, gradiente: null, pf: null, mecanismo: null };
  }

  // 2. Gradiente alvéolo-arterial
  const gradiente = pAO2 - pao2;
  const limite = limiteGradiente(idade, fio2Usada);
  const alto = gradiente > limite;
  passos.push({
    titulo: `Gradiente alvéolo-arterial (A-a): ${n(gradiente)} mmHg`,
    formula: 'A-a = PAO₂ − PaO₂',
    conta: `${n(pAO2)} − ${n(pao2)} = ${n(gradiente)} mmHg (normal até ${n(limite)}${idade != null ? `: idade ÷ 4 + 4 = ${n(idade / 4 + 4)}` : ', num adulto jovem'}${emArAmbiente ? '' : `, mais ${n(limite - (idade != null ? idade / 4 + 4 : AA_SEM_IDADE))} pela FiO₂ de ${n(fio2Usada)}%`})`,
    texto: `É o O₂ que chega ao alvéolo e não passa para o sangue. Mesmo no pulmão normal há uma pequena diferença, porque um pouco de sangue não passa pelos alvéolos (as veias brônquicas e as de Tebésio) e a ventilação e o fluxo não combinam perfeitamente em todas as regiões. ${alto
      ? 'Gradiente alto: o problema está no pulmão, entre o alvéolo e o sangue.'
      : 'Gradiente normal: o pulmão passa para o sangue o O₂ que recebe.'}${emArAmbiente ? '' : ' Com O₂ suplementar, o normal do gradiente sobe e o limite fica aproximado: a PaO₂/FiO₂ serve melhor.'}`,
    tom: alto ? 'alerta' : null,
  });

  // 3. PaO₂ e o esperado para a idade
  const classe = classificarPao2(pao2);
  const esperada = idade != null && emArAmbiente && patm == null ? pao2EsperadaParaIdade(idade) : null;
  passos.push({
    titulo: `PaO₂: ${n(pao2)} mmHg`,
    formula: esperada != null ? 'PaO₂ esperada = 109 − 0,43 × idade' : null,
    conta: esperada != null ? `109 − 0,43 × ${n(idade)} = ${n(esperada)} mmHg (em ar ambiente, ao nível do mar)` : null,
    texto: `${emArAmbiente ? TEXTO_PAO2[classe] : `Com FiO₂ de ${n(fio2Usada)}%, a PaO₂ precisa ser lida junto com a FiO₂ (passo seguinte): ${n(pao2)} mmHg com O₂ suplementar pode esconder um pulmão muito doente.`}${esperada != null ? ` A PaO₂ cai com a idade, porque a ventilação e o fluxo combinam pior nos pulmões mais velhos: para ${n(idade)} anos, o esperado é ${n(esperada)}.` : ''}`,
    tom: classe === 'moderada' || classe === 'grave' ? 'alerta' : null,
  });

  // 4. PaO₂/FiO₂
  const pf = pao2 / (fio2Usada / 100);
  // A definição de Berlim é para quem está com PEEP (ventilador ou CPAP), nunca em ar ambiente
  const sdra = emArAmbiente ? null : gravidadeSdra(pf);
  const passoPf = {
    titulo: `Relação PaO₂/FiO₂: ${inteiro(pf)}`,
    formula: 'P/F = PaO₂ ÷ FiO₂',
    conta: `${n(pao2)} ÷ ${fmt(fio2Usada / 100, 2)} = ${inteiro(pf)} (normal: acima de 400; ar ambiente com PaO₂ de 100 dá 476)`,
    texto: `Compara a PaO₂ com o O₂ que a pessoa está recebendo, o que o gradiente faz mal quando a FiO₂ é alta. ${sdra
      ? `Até 300 é o critério de oxigenação da síndrome do desconforto respiratório agudo (SDRA) pela definição de Berlim: aqui, ${sdra} (leve de 201 a 300, moderada de 101 a 200, grave até 100). O diagnóstico de SDRA também exige início agudo, infiltrado nos dois pulmões e PEEP de pelo menos 5 cmH₂O, sem ser explicado só pelo coração.`
      : pf <= 300
        ? 'Até 300 em ar ambiente: a troca gasosa está bem comprometida. A SDRA usa esse mesmo corte, mas só com a pessoa no ventilador ou no CPAP, com PEEP de pelo menos 5 cmH₂O.'
        : pf < 400
          ? 'Entre 300 e 400: oxigenação um pouco abaixo do normal, sem chegar ao critério de SDRA.'
          : 'Acima de 400: oxigenação normal.'}`,
    tom: pf <= 300 ? 'alerta' : null,
  };
  if (sdra) {
    passoPf.itens = ['Na SDRA, o surfactante falha e a tensão superficial sobe: pela lei de Laplace (P = 2T ÷ r), os alvéolos pequenos colapsam primeiro, e o sangue passa por eles sem pegar O₂ (shunt).'];
    passoPf.acao = {
      rotulo: 'Ver o alvéolo na lei de Laplace',
      para: 'circulacao',
      valores: { modo: 'laplace', formato: 'alveolo', tensaoSup: 50, raioAlv: 100 },
      origem: `Alvéolo sem surfactante (50 mN/m), como na SDRA ${sdra} (PaO₂/FiO₂ de ${inteiro(pf)}), trazido da calculadora respiratória.`,
    };
  }
  passos.push(passoPf);

  // 5. Mecanismo da hipoxemia
  const hipoxemia = pao2 < PAO2_NORMAL || (!emArAmbiente && pf < 300);
  const hipercapnia = pco2 > PACO2_ALTA;
  let mecanismo = null;
  if (hipoxemia || alto) {
    if (alto && hipercapnia) mecanismo = 'misto';
    else if (alto) mecanismo = hipoxemia ? 'pulmao' : 'pulmao-compensado';
    else if (hipercapnia) mecanismo = 'hipoventilacao';
    else if (pio2 < 140) mecanismo = 'ar-pobre';
    else mecanismo = 'idade';
  }
  const MECANISMOS = {
    hipoventilacao: {
      titulo: 'Mecanismo: hipoventilação',
      curto: 'Hipoxemia por hipoventilação, com o pulmão normal.',
      texto: 'Gradiente normal com a PaCO₂ alta: o pulmão troca bem, mas o ar se renova pouco. O CO₂ se acumula no alvéolo e toma o lugar do O₂. Acontece quando o comando ou a bomba da respiração falham: opioides e sedativos, AVC do tronco, doenças neuromusculares (Guillain-Barré, miastenia), obesidade grave. É uma insuficiência respiratória tipo 2 (hipercápnica). Dar O₂ corrige a PaO₂, mas não o CO₂: o tratamento é fazer a pessoa ventilar.',
    },
    'ar-pobre': {
      titulo: 'Mecanismo: ar pobre em O₂',
      curto: 'Hipoxemia pelo ar pobre em O₂ (altitude), com o pulmão normal.',
      texto: 'Gradiente normal e PaCO₂ que não está alta: o pulmão e a ventilação funcionam, mas o ar que entra já tem pouco O₂, como na altitude. O corpo responde hiperventilando (a PaCO₂ cai e abre espaço para o O₂ no alvéolo) e, em dias a semanas, produzindo mais hemácias.',
    },
    pulmao: {
      titulo: 'Mecanismo: doença do pulmão',
      curto: 'Hipoxemia com gradiente A-a alto: o problema está no pulmão.',
      texto: 'Gradiente alto: o O₂ chega ao alvéolo, mas não passa para o sangue. Três mecanismos, que muitas vezes se somam:',
      itens: [
        'Distúrbio V/Q, o mais comum: regiões ventiladas de menos para o sangue que recebem (asma, DPOC, pneumonia, embolia pulmonar, que faz o contrário: ventila sem fluxo).',
        'Shunt: sangue que passa por alvéolos sem ventilação nenhuma (atelectasia, pneumonia extensa, edema pulmonar, SDRA, comunicação entre as câmaras do coração).',
        'Difusão: a parede entre o alvéolo e o capilar engrossa (fibrose pulmonar). Pesa mais no exercício, quando o sangue passa rápido demais.',
        'O teste do O₂ a 100% separa os dois primeiros: no distúrbio V/Q a PaO₂ sobe bem; no shunt quase não sobe, porque o O₂ não chega ao sangue que passa pelos alvéolos fechados.',
      ],
    },
    'pulmao-compensado': {
      titulo: 'Gradiente alto, ainda sem hipoxemia',
      curto: 'Gradiente A-a alto, com a PaO₂ ainda normal.',
      texto: 'A PaO₂ está normal, mas o gradiente já está alto: o pulmão troca mal, e a pessoa compensa respirando mais (o que baixa a PaCO₂ e sobe a PAO₂). É o que se vê no começo da embolia pulmonar, da pneumonia e da crise de asma. O gradiente mostra o problema antes da PaO₂.',
    },
    misto: {
      titulo: 'Mecanismo: misto',
      curto: 'Hipoxemia mista: hipoventilação e doença do pulmão.',
      texto: 'Gradiente alto e PaCO₂ alta ao mesmo tempo: a pessoa ventila pouco e, além disso, o pulmão troca mal. É o quadro da DPOC agudizada e da asma grave já cansando: a PaCO₂ que sobe numa crise de asma é sinal de que o paciente está se esgotando.',
    },
    idade: {
      titulo: 'PaO₂ um pouco baixa, com gradiente normal',
      curto: 'PaO₂ um pouco baixa, com gradiente normal.',
      texto: 'O gradiente e a PaCO₂ estão normais. Uma PaO₂ pouco abaixo de 80 pode ser só da idade: veja o esperado no passo da PaO₂.',
    },
  };
  if (mecanismo) {
    const m = MECANISMOS[mecanismo];
    passos.push({ titulo: m.titulo, texto: m.texto, itens: m.itens, tom: mecanismo === 'idade' ? null : 'alerta' });
  }

  const conclusao = `Gradiente A-a ${n(gradiente)} mmHg · PaO₂/FiO₂ ${inteiro(pf)}`;
  const detalhe = mecanismo ? MECANISMOS[mecanismo].curto : 'Troca gasosa normal.';
  return { conclusao, detalhe, avisos, passos, pAO2, gradiente, pf, sdra, mecanismo };
}

// A cascata normal, para comparar: ar ambiente ao nível do mar, PaCO₂ 40 e PaO₂ 95
export const CASCATA_NORMAL = { pco2: 40, pao2: 95 };

/** Os quatro degraus do O₂, em mmHg: o ar, as vias aéreas (com vapor d'água), o alvéolo e a artéria. */
export function degrausDoO2({ pco2, pao2, fio2 = null, patm = null }) {
  const f = (fio2 ?? FIO2_AR) / 100;
  const p = patm ?? PATM_NIVEL_MAR;
  return [f * p, f * (p - PH2O), pressaoAlveolar({ pco2, fio2: fio2 ?? FIO2_AR, patm: p }), pao2];
}

/** Spec da cascata do O₂ (cascata-o2.js). null quando a conta não fecha (PaO₂ acima da alveolar). */
export function specCascata(valores, r) {
  if (!r || r.gradiente == null) return null;
  const valoresPessoa = degrausDoO2(valores);
  const normal = degrausDoO2(CASCATA_NORMAL);
  const m = r.mecanismo;
  const destaqueCo2 = m === 'hipoventilacao' || m === 'misto';
  const destaqueAa = m === 'pulmao' || m === 'pulmao-compensado' || m === 'misto';
  const queda = (i, v) => v[i] - v[i + 1];
  const frases = [];
  if ((valores.fio2 ?? FIO2_AR) > FIO2_AR) frases.push(`Com FiO₂ de ${n(valores.fio2)}%, a escada começa bem mais alta: o ar entra com ${n(valoresPessoa[0])} mmHg de O₂, contra ${n(normal[0])} no ar ambiente.`);
  else if (m === 'ar-pobre' || valoresPessoa[0] < normal[0] - 10) frases.push(`A escada inteira começa mais baixa: o ar entra com ${n(valoresPessoa[0])} mmHg de O₂, contra ${n(normal[0])} ao nível do mar. Os degraus são normais; falta O₂ desde o começo.`);
  if (destaqueCo2) frases.push(`O degrau do CO₂ cresceu (${n(queda(1, valoresPessoa))} mmHg, contra ${n(queda(1, normal))} no normal): o CO₂ acumulado no alvéolo toma o lugar do O₂.`);
  if (destaqueAa) frases.push(`O último degrau, o gradiente alvéolo-arterial, é de ${n(r.gradiente)} mmHg, contra ${n(queda(2, normal))} no normal: o O₂ chega ao alvéolo, mas não passa para o sangue.`);
  if (m === 'hipoventilacao') frases.push('O último degrau continua pequeno: o pulmão passa bem o O₂ que recebe.');
  if (!frases.length) frases.push(`Cada degrau tem um motivo: o vapor d'água umedece o ar nas vias aéreas, o CO₂ divide o alvéolo com o O₂, e um pouco se perde entre o alvéolo e o sangue (o gradiente A-a).`);
  if (valoresPessoa[1] - valoresPessoa[2] < queda(1, normal) - 10 && !destaqueCo2) frases.push(`O degrau do CO₂ está menor que o normal (${n(queda(1, valoresPessoa))} mmHg): respirando mais, a pessoa baixa a PaCO₂ e abre espaço para o O₂ no alvéolo.`);
  return {
    titulo: 'Cascata do O₂',
    descricao: 'A pressão de O₂ cai em degraus do ar até o sangue arterial. Depois da artéria, ela segue caindo até a mitocôndria, onde fica perto de 1 a 10 mmHg.',
    degraus: [
      { rotulo: 'Ar', valor: valoresPessoa[0] },
      { rotulo: 'Vias aéreas', valor: valoresPessoa[1] },
      { rotulo: 'Alvéolo', valor: valoresPessoa[2] },
      { rotulo: 'Artéria', valor: valoresPessoa[3] },
    ],
    referencia: normal,
    quedas: [{ rotulo: 'vapor' }, { rotulo: 'CO₂', destaque: destaqueCo2 }, { rotulo: 'A-a', destaque: destaqueAa }],
    legenda: frases.join(' '),
  };
}

export const respiratorio = {
  id: 'respiratorio',
  titulo: 'Fisiologia respiratória',
  disciplina: 'Fisiologia',
  descricao: 'Calcule a pressão alveolar de O₂, o gradiente alvéolo-arterial e a relação PaO₂/FiO₂, e veja de onde vem a hipoxemia.',
  icone: '<path d="M12 3v8m0 0-3 2.5m3-2.5 3 2.5"/><path d="M8.6 7C6 7.6 4 11 4 15.6 4 18.2 5 19.6 6.6 19.6c2 0 3.4-1.4 3.4-4V8.5A1.5 1.5 0 0 0 8.6 7z"/><path d="M15.4 7C18 7.6 20 11 20 15.6c0 2.6-1 4-2.6 4-2 0-3.4-1.4-3.4-4V8.5A1.5 1.5 0 0 1 15.4 7z"/>',
  gruposNaMesmaLinha: true,
  grupos: [
    {
      titulo: 'Gasometria arterial',
      campos: [
        { id: 'pco2', rotulo: 'PaCO₂', unidade: 'mmHg', min: 5, max: 150, dica: '40' },
        { id: 'pao2', rotulo: 'PaO₂', unidade: 'mmHg', min: 15, max: 700, dica: '95' },
      ],
    },
    {
      titulo: 'O ar e a pessoa',
      campos: [
        {
          id: 'fio2', rotulo: 'FiO₂ (O₂ no ar inspirado)',
          unidades: [{ id: 'pct', rotulo: '%' }, { id: 'fracao', rotulo: 'fração', de: (x) => x / 100, para: (x) => x * 100 }],
          min: 21, max: 100, opcional: true, dica: '21', dicaBase: 21,
        },
        { id: 'patm', rotulo: 'Pressão atmosférica', unidade: 'mmHg', min: 300, max: 800, opcional: true, dica: '760' },
        { id: 'idade', rotulo: 'Idade', unidade: 'anos', min: 1, max: 120, opcional: true, dica: '40' },
      ],
    },
  ],
  // Resultados conferidos em respiratorio.test.js
  exemplos: [
    { nome: 'Normal', valores: { pco2: 40, pao2: 95, fio2: 21, idade: 25 } },
    { nome: 'Overdose de opioide', valores: { pco2: 70, pao2: 55, fio2: 21, idade: 30 } },
    { nome: 'Pneumonia', valores: { pco2: 32, pao2: 58, fio2: 21, idade: 60 } },
    { nome: 'Embolia pulmonar', valores: { pco2: 30, pao2: 85, fio2: 21, idade: 45 } },
    { nome: 'DPOC agudizada', valores: { pco2: 60, pao2: 50, fio2: 21, idade: 70 } },
    { nome: 'SDRA', valores: { pco2: 45, pao2: 75, fio2: 60, idade: 50 } },
    { nome: 'Altitude (La Paz)', valores: { pco2: 30, pao2: 52, fio2: 21, patm: 495, idade: 25 } },
  ],
  calcular: (valores) => calcularRespiratorio(valores),
  visual: { criar: criarCascataO2, spec: specCascata },
  saibaMais: {
    titulo: 'Saiba mais: o que as contas não contam',
    secoes: [
      {
        titulo: 'Equação do gás alveolar',
        paragrafos: [
          'A versão usada aqui é a simplificada. A completa troca o "÷ 0,8" por "× [FiO₂ + (1 − FiO₂) ÷ 0,8]", e a diferença só pesa com FiO₂ alta.',
          'O quociente respiratório de 0,8 vale para uma dieta mista: só com carboidrato chega a 1, só com gordura cai para perto de 0,7. E a conta supõe que a PaCO₂ do sangue é igual à do alvéolo, o que vale bem porque o CO₂ atravessa a membrana com muita facilidade.',
          'A pressão atmosférica cai com a altitude: cerca de 695 mmHg em São Paulo (760 m), 660 em Brasília (1.170 m) e 495 em La Paz (3.640 m). Ao nível do mar, 760.',
        ],
      },
      {
        titulo: 'Gradiente alvéolo-arterial',
        paragrafos: [
          'O limite "idade ÷ 4 + 4" é uma aproximação para o ar ambiente. Com O₂ suplementar, o gradiente normal sobe (uns 5 a 7 mmHg a cada 10% de FiO₂), e por isso a calculadora soma essa parte ao limite.',
          'A conta precisa de sangue arterial: com uma amostra venosa por engano, a PaO₂ sai baixa e o gradiente parece alto.',
        ],
      },
      {
        titulo: 'PaO₂/FiO₂',
        paragrafos: [
          'A relação muda com a PEEP e com a própria FiO₂: o mesmo pulmão pode dar valores diferentes conforme o ventilador está ajustado. Por isso a definição de Berlim exige PEEP de pelo menos 5 cmH₂O.',
          'A definição global de SDRA de 2024 também aceita a SpO₂/FiO₂ (até 315, com a saturação até 97%) e o cateter nasal de alto fluxo, o que permite o diagnóstico onde não há gasometria.',
        ],
      },
    ],
  },
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 40, 41 e 43.',
    'West JB, Luks AM. Fisiologia respiratória de West: princípios básicos. 10. ed. Porto Alegre: Artmed; 2017.',
    'Mellemgaard K. The alveolar-arterial oxygen difference: its size and components in normal man. Acta Physiol Scand. 1966;67(1):10-20.',
    'Sorbini CA, Grassi V, Solinas E, Muiesan G. Arterial oxygen tension in relation to age in healthy subjects. Respiration. 1968;25(1):3-13.',
    'ARDS Definition Task Force. Acute respiratory distress syndrome: the Berlin Definition. JAMA. 2012;307(23):2526-33.',
    'Matthay MA, Arabi Y, Arroliga AC, et al. A new global definition of acute respiratory distress syndrome. Am J Respir Crit Care Med. 2024;209(1):37-47.',
  ],
};
