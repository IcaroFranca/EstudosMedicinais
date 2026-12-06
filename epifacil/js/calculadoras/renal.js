// Fisiologia renal (Fisiologia I, 1º ano, 2º semestre). Quatro modos:
//   TFG estimada: CKD-EPI 2021 (a versão sem raça), com o estágio do KDIGO e, com a ureia, a relação
//     ureia/creatinina (pré-renal ou renal);
//   Clearance: C = U × V ÷ P de uma substância (inulina, creatinina, PAH, ureia, glicose ou outra),
//     e o que ela diz sobre o néfron (só filtrada, reabsorvida ou secretada);
//   Fração de filtração: TFG ÷ fluxo plasmático renal, e o fluxo sanguíneo renal pelo hematócrito;
//   Água livre: clearance osmolar e de água livre, o rim corrigindo a osmolaridade do plasma.
// Ligações com a osmolaridade: a ureia vai daqui para lá; de lá, a osmolaridade do plasma vem para a água livre.

import { fmt } from './estrutura.js';
import { criarNefron2D } from './nefron2d.js';

// CKD-EPI 2021 (Inker et al., NEJM 2021)
const CKD = {
  F: { kappa: 0.7, alfa: -0.241, fator: 1.012 },
  M: { kappa: 0.9, alfa: -0.302, fator: 1 },
};
export const TFG_INULINA = 125;            // mL/min, adulto jovem
export const FPR_NORMAL = 650;             // mL/min, fluxo plasmático renal efetivo (clearance de PAH)
const FF_NORMAL = [0.16, 0.21];
const MIN_POR_DIA = 1440;
const UREIA_CR_PRE_RENAL = 40;             // ureia/creatinina (≈ BUN/creatinina de 20)

// Inteiro sem vírgula (40), senão uma casa (46,2)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);
const inteiro = (x) => fmt(x, 0);
const pct = (x) => `${fmt(x * 100, 1)}%`;

/** Volume de urina: a base é mL/min; também em L/dia e em mL num dia (coleta de 24 h). */
const UNIDADES_FLUXO = [
  { id: 'mlmin', rotulo: 'mL/min' },
  { id: 'ldia', rotulo: 'L/dia', de: (x) => (x * MIN_POR_DIA) / 1000, para: (x) => (x * 1000) / MIN_POR_DIA },
  { id: 'ml24', rotulo: 'mL em 24 h', de: (x) => x * MIN_POR_DIA, para: (x) => x / MIN_POR_DIA },
];

/** Diurese do dia: a base é L/dia; também em mL/min e em mL/h. */
const UNIDADES_DIURESE = [
  { id: 'ldia', rotulo: 'L/dia' },
  { id: 'mlmin', rotulo: 'mL/min', de: (x) => (x * 1000) / MIN_POR_DIA, para: (x) => (x * MIN_POR_DIA) / 1000 },
  { id: 'mlh', rotulo: 'mL/h', de: (x) => (x * 1000) / 24, para: (x) => (x * 24) / 1000 },
];

/** TFG estimada pela CKD-EPI 2021, em mL/min/1,73 m². creatinina em mg/dL; sexo 'F' ou 'M'. */
export function ckdEpi2021({ creatinina, idade, sexo }) {
  const { kappa, alfa, fator } = CKD[sexo];
  const r = creatinina / kappa;
  return 142 * Math.min(r, 1) ** alfa * Math.max(r, 1) ** -1.2 * 0.9938 ** idade * fator;
}

/** Estágio da TFG pelo KDIGO 2024. */
export function estagioKdigo(tfg) {
  if (tfg >= 90) return { id: 'G1', nome: 'normal ou alta' };
  if (tfg >= 60) return { id: 'G2', nome: 'levemente diminuída' };
  if (tfg >= 45) return { id: 'G3a', nome: 'leve a moderadamente diminuída' };
  if (tfg >= 30) return { id: 'G3b', nome: 'moderada a gravemente diminuída' };
  if (tfg >= 15) return { id: 'G4', nome: 'gravemente diminuída' };
  return { id: 'G5', nome: 'falência renal' };
}

/** Clearance: C = U × V ÷ P, em mL/min (U e P na mesma unidade; V em mL/min). */
export const clearance = ({ urina, plasma, fluxo }) => (urina * fluxo) / plasma;

// Três algarismos significativos (0,025 · 1,25 · 438), para cargas de mg/min a µg/min
export const sig = (x) => {
  if (x === 0 || !Number.isFinite(x)) return '0';
  const casas = Math.max(0, Math.min(6, 2 - Math.floor(Math.log10(Math.abs(x)))));
  const arredondado = Number(x.toFixed(casas));
  let c = 0;
  while (c < casas && Math.abs(Number(arredondado.toFixed(c)) - arredondado) > Math.abs(arredondado) * 1e-9) c++;
  return fmt(arredondado, c);
};

/**
 * Carga filtrada e excretada, em mg/min (U e P em mg/dL, V em mL/min). A TFG da conta: na inulina,
 * o próprio clearance; na creatinina, o clearance ÷ 1,15 (cerca de 15% vem da secreção); nas outras,
 * a TFG de referência (125 mL/min), porque o clearance delas não diz a TFG.
 */
export function cargas({ substancia, urina, plasma, fluxo }) {
  const c = clearance({ urina, plasma, fluxo });
  const tfg = substancia === 'inulina' ? c : substancia === 'creatinina' ? c / 1.15 : TFG_INULINA;
  const filtrada = (tfg * plasma) / 100;
  const excretada = (urina * fluxo) / 100;
  const saldo = excretada - filtrada;
  // Diferença menor que 1% da filtrada: só filtrada
  const pequena = Math.abs(saldo) < filtrada * 0.01;
  return {
    tfg, filtrada, excretada,
    reabsorvida: !pequena && saldo < 0 ? -saldo : 0,
    secretada: !pequena && saldo > 0 ? saldo : 0,
  };
}

function calcularTfg({ creatinina, idade, sexo, ureia = null }) {
  const passos = [];
  const avisos = [];
  const tfg = ckdEpi2021({ creatinina, idade, sexo });
  const { kappa, alfa, fator } = CKD[sexo];
  const estagio = estagioKdigo(tfg);
  const mulher = sexo === 'F';
  passos.push({
    titulo: `TFG estimada: ${inteiro(tfg)} mL/min/1,73 m²`,
    formula: 'TFG = 142 × mín(Cr/κ, 1)^α × máx(Cr/κ, 1)^−1,2 × 0,9938^idade × (1,012 na mulher)',
    conta: `κ = ${fmt(kappa, 1)} e α = ${fmt(alfa, 3)} (${mulher ? 'mulher' : 'homem'}): 142 × mín(${n(creatinina)} ÷ ${fmt(kappa, 1)}, 1)^${fmt(alfa, 3)} × máx(${n(creatinina)} ÷ ${fmt(kappa, 1)}, 1)^−1,2 × 0,9938^${n(idade)}${fator !== 1 ? ' × 1,012' : ''} = ${inteiro(tfg)}`,
    texto: `A creatinina vem do músculo numa velocidade quase constante e sai do corpo quase só por filtração: quanto menos o rim filtra, mais ela se acumula no sangue. A relação não é linear: a creatinina só dobra quando a TFG cai pela metade, e uma creatinina "no limite" já pode esconder uma perda grande. A equação corrige pelo sexo e pela idade porque a massa muscular muda a creatinina produzida. É a CKD-EPI 2021, a versão sem o fator de raça, recomendada pela Sociedade Brasileira de Nefrologia.`,
  });
  passos.push({
    titulo: `Estágio ${estagio.id} do KDIGO: TFG ${estagio.nome}`,
    texto: `${{
      G1: 'Acima de 90. Só é doença renal crônica se houver outro sinal de lesão (albumina na urina, alteração no exame de imagem ou na biópsia) por mais de 3 meses.',
      G2: 'Entre 60 e 89. Comum com a idade; como no G1, só é doença renal crônica com outro sinal de lesão.',
      G3a: 'Entre 45 e 59. Abaixo de 60 por mais de 3 meses já é doença renal crônica, mesmo sem outro sinal. Começa a ser preciso ajustar a dose de alguns remédios.',
      G3b: 'Entre 30 e 44. Aparecem a anemia (falta de eritropoetina) e as alterações do cálcio e do fósforo.',
      G4: 'Entre 15 e 29. É hora de preparar a terapia renal substitutiva (diálise ou transplante).',
      G5: 'Abaixo de 15: falência renal. Com sintomas de uremia, diálise ou transplante.',
    }[estagio.id]} O KDIGO classifica também pela albumina na urina (A1 a A3), que a calculadora não pede.`,
    tom: tfg < 60 ? 'alerta' : null,
  });
  if (idade < 18) avisos.push('A CKD-EPI é validada a partir dos 18 anos. Em crianças, usa-se a equação de Schwartz (com a altura).');

  let razao = null;
  if (ureia != null) {
    razao = ureia / creatinina;
    const preRenal = razao > UREIA_CR_PRE_RENAL;
    passos.push({
      titulo: `Relação ureia/creatinina: ${inteiro(razao)}`,
      formula: 'Ureia ÷ creatinina (as duas em mg/dL)',
      conta: `${n(ureia)} ÷ ${n(creatinina)} = ${inteiro(razao)} (acima de ${UREIA_CR_PRE_RENAL} sugere causa pré-renal; é a BUN/creatinina acima de 20 dos livros, já que a ureia é o BUN × 2,14)`,
      texto: `As duas são filtradas, mas a ureia, diferente da creatinina, também é reabsorvida no túbulo, e mais ainda quando o fluxo de urina é lento. ${preRenal
        ? 'Relação alta: a ureia subiu mais que a creatinina. Sugere que chega pouco sangue ao rim (desidratação, hemorragia, insuficiência cardíaca), com o túbulo ainda funcionando e reabsorvendo muita ureia. Também sobe com sangramento digestivo e corticoide (mais ureia produzida).'
        : 'Relação abaixo de 40: a ureia e a creatinina subiram juntas, o que combina mais com lesão do próprio rim (renal) do que com falta de sangue chegando a ele.'}`,
      tom: preRenal ? 'alerta' : null,
      acao: {
        rotulo: 'Calcular a osmolaridade',
        para: 'osmolaridade',
        valores: { ureia },
        origem: `Ureia de ${n(ureia)} mg/dL, trazida da calculadora renal. Complete o sódio e a glicose.`,
      },
    });
  }
  return {
    conclusao: `TFG estimada: ${inteiro(tfg)} mL/min/1,73 m² (${estagio.id})`,
    detalhe: razao != null && razao > UREIA_CR_PRE_RENAL ? `Função renal ${estagio.nome}, com padrão pré-renal.` : `Função renal ${estagio.nome}.`,
    avisos, passos, tfg, estagio: estagio.id, razao,
  };
}

const SUBSTANCIAS = {
  inulina: {
    texto: 'A inulina é filtrada e não é reabsorvida nem secretada: tudo o que aparece na urina veio do filtrado. Por isso o clearance dela é a TFG exata, o padrão-ouro (cerca de 125 mL/min num adulto jovem). Não é usada na rotina porque precisa de infusão contínua na veia.',
    acao: 'tfg',
  },
  creatinina: {
    texto: 'A creatinina é filtrada e um pouco secretada pelo túbulo: o clearance dela supera a TFG em 10 a 20%, e mais quando a TFG cai (a parte secretada pesa mais). Na coleta de urina de 24 h, o erro mais comum é perder urina, o que faz o clearance parecer menor.',
    acao: 'tfg',
  },
  pah: {
    texto: 'O PAH (ácido para-amino-hipúrico) é filtrado e quase todo o resto é secretado na primeira passagem: o rim limpa cerca de 90% do PAH que chega. Por isso o clearance de PAH mede o fluxo plasmático renal efetivo (normal: cerca de 650 mL/min). O fluxo real é um pouco maior: o clearance ÷ 0,9.',
    acao: 'fpr',
  },
  ureia: {
    texto: 'A ureia é filtrada, mas cerca de metade volta para o sangue no túbulo: o clearance dela fica perto da metade da TFG, e cai mais quando a urina sai lenta (desidratação). Na doença renal avançada, a média dos clearances de ureia e de creatinina estima bem a TFG, porque um erra para baixo e o outro para cima.',
  },
  glicose: {
    texto: 'A glicose é filtrada e toda reabsorvida no túbulo proximal (pelos transportadores SGLT2 e SGLT1), até um limite: acima de 180 a 200 mg/dL no plasma, os transportadores saturam e a glicose sobra na urina. O clearance normal é zero; acima de zero, a glicose passou do limiar (diabetes), o túbulo falha (síndrome de Fanconi) ou a pessoa usa um inibidor de SGLT2.',
  },
  outra: {
    texto: 'Compare com a TFG (cerca de 125 mL/min): o que só é filtrado tem o clearance igual a ela; o que é reabsorvido, menor; o que é secretado, maior.',
  },
};

function calcularClearance({ substancia, urina, plasma, fluxo }) {
  const passos = [];
  const c = clearance({ urina, plasma, fluxo });
  const sub = SUBSTANCIAS[substancia];
  const razao = c / TFG_INULINA;
  const nome = { inulina: 'inulina', creatinina: 'creatinina', pah: 'PAH', ureia: 'ureia', glicose: 'glicose', outra: 'substância' }[substancia];
  passos.push({
    titulo: `Clearance de ${nome}: ${n(c)} mL/min`,
    formula: 'C = U × V ÷ P',
    conta: `${n(urina)} × ${n(fluxo)} mL/min ÷ ${n(plasma)} = ${n(c)} mL/min (${n((c * MIN_POR_DIA) / 1000)} L/dia)`,
    texto: `É o volume de plasma que o rim limpa por completo daquela substância a cada minuto. A urina tem ${n(urina / plasma)} vezes a concentração do plasma, e sai ${n(fluxo)} mL de urina por minuto: para juntar essa quantidade, o rim precisa limpar ${n(c)} mL de plasma.`,
  });
  const papel = substancia === 'glicose'
    ? (c < 0.5 ? 'Clearance zero ou quase: toda a glicose filtrada foi reabsorvida, como deve ser.' : 'Clearance acima de zero: há glicose na urina (glicosúria).')
    : razao > 1.1
      ? `${n(razao)} vezes a TFG de ${TFG_INULINA}: além de filtrada, a substância é secretada pelo túbulo.`
      : razao < 0.9
        ? `${pct(razao)} da TFG de ${TFG_INULINA}: parte do que foi filtrado é reabsorvida no túbulo (ou a TFG desta pessoa está baixa).`
        : `Perto da TFG de ${TFG_INULINA}: a substância é só filtrada (ou a reabsorção e a secreção se compensam).`;
  // Carga filtrada × excretada: de onde vem a diferença
  const q = cargas({ substancia, urina, plasma, fluxo });
  const tfgTexto = substancia === 'inulina' ? 'a TFG é o próprio clearance da inulina'
    : substancia === 'creatinina' ? `a TFG é o clearance ÷ 1,15 (${n(q.tfg)} mL/min), porque cerca de 15% da creatinina vem da secreção`
      : `a TFG usada é a de referência, ${TFG_INULINA} mL/min, porque o clearance de ${nome} não diz a TFG`;
  passos.push({
    titulo: q.reabsorvida ? `Reabsorvida: ${sig(q.reabsorvida)} mg/min (${pct(q.reabsorvida / q.filtrada)} do filtrado)`
      : q.secretada ? `Secretada: ${sig(q.secretada)} mg/min (${n(q.secretada / q.filtrada)} vezes o filtrado)`
        : 'Nem reabsorvida nem secretada',
    formula: 'Filtrada = TFG × P  ·  Excretada = U × V  ·  a diferença é o que o túbulo fez',
    conta: `Filtrada: ${n(q.tfg)} mL/min × ${n(plasma)} mg/dL = ${sig(q.filtrada)} mg/min · Excretada: ${n(urina)} mg/dL × ${n(fluxo)} mL/min = ${sig(q.excretada)} mg/min`,
    texto: `Aqui ${tfgTexto}. ${q.reabsorvida
      ? 'Saiu na urina menos do que foi filtrado: o túbulo devolveu o resto ao sangue.'
      : q.secretada
        ? 'Saiu na urina mais do que foi filtrado: o túbulo tirou o resto do sangue dos capilares em volta dele e jogou na urina.'
        : 'O que foi filtrado é o que saiu na urina.'}`,
  });
  const passo = { titulo: 'O que o clearance diz sobre o néfron', texto: `${sub.texto} ${papel}` };
  if (sub.acao === 'tfg') {
    passo.acao = { rotulo: 'Usar como TFG na fração de filtração', para: 'renal', valores: { modo: 'filtracao', tfgFF: Math.round(c) }, origem: `TFG de ${inteiro(c)} mL/min, pelo clearance de ${nome}. Complete o fluxo plasmático renal (o clearance de PAH).` };
  } else if (sub.acao === 'fpr') {
    passo.acao = { rotulo: 'Usar como fluxo plasmático na fração de filtração', para: 'renal', valores: { modo: 'filtracao', fpr: Math.round(c) }, origem: `Fluxo plasmático renal de ${inteiro(c)} mL/min, pelo clearance de PAH. Complete a TFG.` };
  }
  passos.push(passo);
  return { conclusao: `Clearance de ${nome}: ${n(c)} mL/min`, detalhe: papel, avisos: [], passos, clearance: c, cargas: q };
}

function calcularFiltracao({ tfgFF, fpr, hematocrito = null }) {
  const passos = [];
  const avisos = [];
  if (tfgFF >= fpr) {
    return { conclusao: 'Confira os valores: a TFG passou do fluxo plasmático', avisos: ['A TFG tem que ser menor que o fluxo plasmático renal: o rim não filtra mais plasma do que recebe.'], passos: [] };
  }
  const ff = tfgFF / fpr;
  const faixa = ff > FF_NORMAL[1] ? 'alta' : ff < FF_NORMAL[0] ? 'baixa' : 'normal';
  passos.push({
    titulo: `Fração de filtração: ${pct(ff)}`,
    formula: 'FF = TFG ÷ FPR',
    conta: `${n(tfgFF)} ÷ ${n(fpr)} = ${fmt(ff, 3)} = ${pct(ff)} (normal: cerca de 20%)`,
    texto: `De cada 100 mL de plasma que passam pelo glomérulo, ${n(ff * 100)} são filtrados para a cápsula de Bowman. ${{
      alta: 'Fração alta: a arteríola eferente (a de saída do glomérulo) está contraída. A pressão no glomérulo sobe e ele filtra mais do pouco plasma que chega. É o que a angiotensina II faz na desidratação e na insuficiência cardíaca, para manter a TFG com o fluxo baixo.',
      baixa: 'Fração baixa: a arteríola eferente está dilatada (como com os IECA e os BRA, que bloqueiam a angiotensina II) ou a aferente está contraída (anti-inflamatórios, que tiram as prostaglandinas). A pressão no glomérulo cai, e ele filtra uma parte menor do plasma.',
      normal: 'Fração normal: as arteríolas aferente e eferente estão em equilíbrio.',
    }[faixa]}`,
    tom: faixa === 'normal' ? null : 'alerta',
  });
  passos.push({
    titulo: `Filtrado por dia: ${inteiro((tfgFF * MIN_POR_DIA) / 1000)} L`,
    conta: `${n(tfgFF)} mL/min × 1.440 min = ${inteiro((tfgFF * MIN_POR_DIA) / 1000)} L/dia`,
    texto: 'O plasma inteiro (uns 3 L) é filtrado cerca de 60 vezes por dia, e só 1 a 2 L viram urina: mais de 99% do filtrado volta para o sangue no túbulo. Filtrar tudo e reabsorver o que serve é o jeito do rim de se livrar rápido do que não foi reconhecido como útil.',
  });
  let fsr = null;
  if (hematocrito != null) {
    fsr = fpr / (1 - hematocrito / 100);
    passos.push({
      titulo: `Fluxo sanguíneo renal: ${inteiro(fsr)} mL/min`,
      formula: 'FSR = FPR ÷ (1 − hematócrito)',
      conta: `${n(fpr)} ÷ (1 − ${n(hematocrito / 100)}) = ${inteiro(fsr)} mL/min`,
      texto: `O plasma é só a parte do sangue sem as hemácias. Com cerca de 1,1 a 1,2 L/min, os rins recebem uns 20% do débito cardíaco pesando menos de 0,5% do corpo: o sangue vai ao rim para ser filtrado, não para nutri-lo.`,
    });
  }
  return { conclusao: `Fração de filtração: ${pct(ff)}`, detalhe: faixa === 'normal' ? 'As arteríolas do glomérulo estão em equilíbrio.' : faixa === 'alta' ? 'Arteríola eferente contraída (angiotensina II).' : 'Arteríola eferente dilatada ou aferente contraída.', avisos, passos, ff, fsr };
}

function calcularAgua({ uosm, posm, diurese: litrosPorDia }) {
  const passos = [];
  const diurese = (litrosPorDia * 1000) / MIN_POR_DIA;     // mL/min
  const cosm = (uosm * diurese) / posm;                 // mL/min
  const ch2o = diurese - cosm;
  const porDia = (x) => (x * MIN_POR_DIA) / 1000;      // L/dia
  const diluida = ch2o > 0;
  passos.push({
    titulo: `Clearance osmolar: ${n(porDia(cosm))} L/dia`,
    formula: 'Cosm = Uosm × V ÷ Posm',
    conta: `${n(uosm)} × ${n(porDia(diurese))} L/dia ÷ ${n(posm)} = ${n(porDia(cosm))} L/dia`,
    texto: 'É o volume de urina que levaria embora os solutos de hoje com a mesma osmolaridade do plasma. Se a urina saísse exatamente assim, o rim não mexeria na osmolaridade do sangue.',
  });
  passos.push({
    titulo: `Clearance de água livre: ${diluida ? '+' : '−'}${n(Math.abs(porDia(ch2o)))} L/dia`,
    formula: 'CH₂O = V − Cosm',
    conta: `${n(porDia(diurese))} − ${n(porDia(cosm))} = ${diluida ? '' : '−'}${n(Math.abs(porDia(ch2o)))} L/dia`,
    texto: diluida
      ? `Positivo: a urina é mais diluída que o plasma (${n(uosm)} contra ${n(posm)}), e o rim está jogando fora água pura além dos solutos. O sangue fica mais concentrado: é a resposta certa a um plasma diluído, com o ADH (hormônio antidiurético) desligado.`
      : `Negativo: a urina é mais concentrada que o plasma (${n(uosm)} contra ${n(posm)}), e o rim está devolvendo água pura ao sangue. O sangue fica mais diluído: é a resposta certa a um plasma concentrado, com o ADH ligado abrindo as aquaporinas-2 do ducto coletor.`,
  });
  // O rim está corrigindo ou piorando a osmolaridade?
  let resposta = null;
  if (posm > 295 && diluida) resposta = 'di';
  else if (posm < 275 && !diluida) resposta = 'siadh';
  else if (posm > 295) resposta = 'concentra';
  else if (posm < 275) resposta = 'dilui';
  if (resposta) {
    passos.push({
      titulo: { di: 'O rim está piorando: perde água com o plasma concentrado', siadh: 'O rim está piorando: segura água com o plasma diluído', concentra: 'O rim está corrigindo: segura água', dilui: 'O rim está corrigindo: joga água fora' }[resposta],
      texto: {
        di: 'Com o plasma concentrado (acima de 295), o certo seria guardar água, e a urina está diluída. É o diabetes insípido: falta ADH (central, depois de trauma ou cirurgia na hipófise) ou o rim não responde a ele (nefrogênico, como com o lítio). A pessoa urina litros e tem muita sede.',
        siadh: 'Com o plasma diluído (abaixo de 275), o certo seria jogar água fora com a urina bem diluída (abaixo de 100), e ela está concentrada. É a secreção inapropriada de ADH (SIADH): pneumonia, tumores de pulmão, doenças do cérebro, remédios como os antidepressivos. A água fica retida e o sódio cai.',
        concentra: 'Com o plasma concentrado, o ADH sobe e o rim guarda água: a urina sai pouca e concentrada. Junto, a sede faz a pessoa beber. É assim que o corpo volta à osmolaridade normal (275 a 295).',
        dilui: 'Com o plasma diluído, o ADH desliga e o rim joga água fora: a urina sai muita e diluída. É a resposta a beber muita água.',
      }[resposta],
      tom: resposta === 'di' || resposta === 'siadh' ? 'alerta' : null,
    });
  }
  return {
    conclusao: `Clearance de água livre: ${diluida ? '+' : '−'}${n(Math.abs(porDia(ch2o)))} L/dia`,
    detalhe: diluida ? 'Urina diluída: o rim joga água pura fora.' : 'Urina concentrada: o rim devolve água pura ao sangue.',
    avisos: [], passos, cosm, ch2o,
  };
}

export function calcularRenal(v) {
  if (v.modo === 'clearance') return calcularClearance(v);
  if (v.modo === 'filtracao') return calcularFiltracao(v);
  if (v.modo === 'agua') return calcularAgua(v);
  return calcularTfg(v);
}

const eModo = (valor) => ({ campo: 'modo', valor });

/** Spec do néfron em 2D (nefron2d.js): só no modo Clearance. */
export function specNefron(valores, r) {
  if (valores.modo !== 'clearance' || !r?.cargas) return null;
  const { filtrada, reabsorvida, secretada, excretada } = r.cargas;
  const sub = valores.substancia;
  const frac = filtrada > 0 ? reabsorvida / filtrada : 0;
  let legenda;
  if (sub === 'glicose') {
    legenda = frac > 0.99
      ? 'Toda a glicose filtrada volta ao sangue no túbulo proximal: nenhuma partícula chega à urina.'
      : `A maior parte volta ao sangue no túbulo proximal, mas os transportadores saturaram: ${fmt((1 - frac) * 100, 0)}% do que foi filtrado segue até a urina.`;
  } else if (sub === 'pah') {
    legenda = 'Pouco PAH é filtrado: quase tudo o que sai na urina foi secretado (as partículas em âmbar), tirado do sangue que passa em volta do túbulo. É por isso que o clearance dele mede o fluxo de plasma, e não a filtração.';
  } else if (sub === 'inulina') {
    legenda = 'Tudo o que é filtrado sai na urina: nenhuma partícula volta para o sangue nem entra por secreção. É por isso que o clearance da inulina é a TFG.';
  } else if (sub === 'creatinina') {
    legenda = 'Quase toda a creatinina da urina foi filtrada; uma parte pequena (em âmbar) foi secretada. É por isso que o clearance dela passa um pouco da TFG.';
  } else if (sub === 'ureia') {
    legenda = `${fmt(frac * 100, 0)}% da ureia filtrada volta ao sangue. No desenho, toda a reabsorção fica no túbulo proximal; na verdade, parte dela acontece também no ducto coletor, onde a ureia ajuda o rim a concentrar a urina.`;
  } else {
    legenda = reabsorvida ? `${fmt(frac * 100, 0)}% do que foi filtrado volta ao sangue.` : secretada ? 'Sai na urina mais do que foi filtrado: o resto entra por secreção (em âmbar).' : 'O que é filtrado sai na urina, sem reabsorção nem secreção.';
  }
  return {
    titulo: 'O caminho da substância no néfron',
    descricao: 'As partículas saem do glomérulo filtradas e correm pelo túbulo até a urina. A reabsorção (para o sangue) e a secreção (do sangue) aparecem no túbulo proximal, onde acontece a maior parte delas.',
    filtrada, reabsorvida, secretada, excretada,
    numeros: [
      `Filtrada: ${sig(filtrada)} mg/min`,
      ...(reabsorvida ? [`Reabsorvida: ${sig(reabsorvida)} mg/min`] : []),
      ...(secretada ? [`Secretada: ${sig(secretada)} mg/min`] : []),
      `Na urina: ${sig(excretada)} mg/min`,
    ],
    legenda,
  };
}

export const renal = {
  id: 'renal',
  titulo: 'Fisiologia renal',
  disciplina: 'Fisiologia',
  descricao: 'Estime a TFG pela creatinina, calcule o clearance de uma substância, a fração de filtração e o clearance de água livre.',
  icone: '<path d="M8.5 3C5.5 3 4 6 4 9.5S5 17 7.5 19c1.6 1.3 3.5.6 3.5-1.5 0-1.6-1.5-2.3-1.5-4s1.5-2 1.5-4C11 6 10.6 3 8.5 3z"/><path d="M15.5 3c3 0 4.5 3 4.5 6.5S19 17 16.5 19c-1.6 1.3-3.5.6-3.5-1.5 0-1.6 1.5-2.3 1.5-4s-1.5-2-1.5-4C13 6 13.4 3 15.5 3z"/>',
  grupos: [
    {
      campos: [{
        id: 'modo', rotulo: 'Modo',
        escolha: [{ id: 'tfg', rotulo: 'TFG estimada' }, { id: 'clearance', rotulo: 'Clearance' }, { id: 'filtracao', rotulo: 'Fração de filtração' }, { id: 'agua', rotulo: 'Água livre' }],
      }],
    },
    {
      titulo: 'A pessoa',
      mostrarSe: eModo('tfg'),
      campos: [
        { id: 'sexo', rotulo: 'Sexo', escolha: [{ id: 'F', rotulo: 'Feminino' }, { id: 'M', rotulo: 'Masculino' }] },
        {
          id: 'creatinina', rotulo: 'Creatinina',
          unidades: [{ id: 'mg', rotulo: 'mg/dL' }, { id: 'umol', rotulo: 'µmol/L', de: (x) => x * 88.4, para: (x) => x / 88.4 }],
          min: 0.1, max: 20, dica: '0,9', dicaBase: 0.9,
        },
        { id: 'idade', rotulo: 'Idade', unidade: 'anos', min: 1, max: 120, dica: '40' },
        { id: 'ureia', rotulo: 'Ureia', unidade: 'mg/dL', min: 1, max: 600, opcional: true, dica: '30' },
      ],
    },
    {
      titulo: 'A substância',
      mostrarSe: eModo('clearance'),
      campos: [
        { id: 'substancia', rotulo: 'Substância', escolha: [{ id: 'creatinina', rotulo: 'Creatinina' }, { id: 'inulina', rotulo: 'Inulina' }, { id: 'pah', rotulo: 'PAH' }, { id: 'ureia', rotulo: 'Ureia' }, { id: 'glicose', rotulo: 'Glicose' }, { id: 'outra', rotulo: 'Outra' }] },
        { id: 'urina', rotulo: 'Concentração na urina (U)', unidade: 'mg/dL', min: 0, max: 100000, dica: '100' },
        { id: 'plasma', rotulo: 'Concentração no plasma (P)', unidade: 'mg/dL', min: 0.001, max: 5000, dica: '1' },
        { id: 'fluxo', rotulo: 'Volume de urina (V)', unidades: UNIDADES_FLUXO, min: 0.05, max: 30, dica: '1', dicaBase: 1 },
      ],
    },
    {
      titulo: 'O glomérulo',
      mostrarSe: eModo('filtracao'),
      campos: [
        { id: 'tfgFF', rotulo: 'TFG', unidade: 'mL/min', min: 1, max: 250, dica: '125' },
        { id: 'fpr', rotulo: 'Fluxo plasmático renal (FPR)', unidade: 'mL/min', min: 20, max: 1500, dica: '650' },
        { id: 'hematocrito', rotulo: 'Hematócrito', unidade: '%', min: 5, max: 80, opcional: true, dica: '45' },
      ],
    },
    {
      titulo: 'Urina e plasma',
      mostrarSe: eModo('agua'),
      campos: [
        { id: 'uosm', rotulo: 'Osmolalidade da urina', unidade: 'mOsm/kg', min: 30, max: 1500, dica: '600' },
        { id: 'posm', rotulo: 'Osmolalidade do plasma', unidade: 'mOsm/kg', min: 200, max: 400, dica: '290' },
        { id: 'diurese', rotulo: 'Volume de urina', unidades: UNIDADES_DIURESE, min: 0.1, max: 30, dica: '1,5', dicaBase: 1.5 },
      ],
    },
  ],
  exemplosPor: 'modo',
  // Resultados conferidos em renal.test.js
  exemplos: [
    { nome: 'Mulher de 30 anos', valores: { modo: 'tfg', sexo: 'F', creatinina: 0.8, idade: 30 } },
    { nome: 'Homem de 75 anos', valores: { modo: 'tfg', sexo: 'M', creatinina: 1.2, idade: 75 } },
    { nome: 'Desidratação (pré-renal)', valores: { modo: 'tfg', sexo: 'M', creatinina: 1.6, idade: 45, ureia: 90 } },
    { nome: 'Doença renal G4', valores: { modo: 'tfg', sexo: 'F', creatinina: 3, idade: 60, ureia: 100 } },
    { nome: 'Uremia', valores: { modo: 'tfg', sexo: 'M', creatinina: 9, idade: 55, ureia: 250 } },
    // V de 1 mL/min = 1.440 mL em 24 h
    { nome: 'Creatinina de 24 h', valores: { modo: 'clearance', substancia: 'creatinina', urina: 100, plasma: 1, fluxo: 1 } },
    { nome: 'Inulina', valores: { modo: 'clearance', substancia: 'inulina', urina: 31.25, plasma: 0.25, fluxo: 1 } },
    { nome: 'PAH', valores: { modo: 'clearance', substancia: 'pah', urina: 13, plasma: 0.02, fluxo: 1 } },
    { nome: 'Ureia', valores: { modo: 'clearance', substancia: 'ureia', urina: 1950, plasma: 30, fluxo: 1 } },
    { nome: 'Glicose no diabetes', valores: { modo: 'clearance', substancia: 'glicose', urina: 2000, plasma: 350, fluxo: 2 } },
    { nome: 'Normal', valores: { modo: 'filtracao', tfgFF: 125, fpr: 650, hematocrito: 45 } },
    { nome: 'Desidratação (angiotensina II)', valores: { modo: 'filtracao', tfgFF: 100, fpr: 400 } },
    { nome: 'Com IECA', valores: { modo: 'filtracao', tfgFF: 95, fpr: 650 } },
    { nome: 'Bebeu muita água', valores: { modo: 'agua', uosm: 100, posm: 270, diurese: 4 } },
    { nome: 'Desidratação', valores: { modo: 'agua', uosm: 900, posm: 300, diurese: 0.6 } },
    { nome: 'Diabetes insípido', valores: { modo: 'agua', uosm: 120, posm: 305, diurese: 8 } },
    { nome: 'SIADH', valores: { modo: 'agua', uosm: 500, posm: 255, diurese: 1 } },
  ],
  calcular: (valores) => calcularRenal(valores),
  visual: { criar: criarNefron2D, spec: specNefron },
  saibaMais: {
    titulo: 'Saiba mais: o que as contas não contam',
    secoes: [
      {
        titulo: 'TFG estimada',
        paragrafos: [
          'A equação supõe uma creatinina estável e uma massa muscular comum para a idade e o sexo. Erra na lesão renal aguda (a creatinina ainda está subindo), nos extremos de músculo (amputados, desnutridos, fisiculturistas), na gravidez e com dieta muito rica em carne ou suplemento de creatina.',
          'O resultado vem por 1,73 m² de superfície corporal, para comparar pessoas. Para a dose de um remédio numa pessoa muito grande ou muito pequena, às vezes se usa a TFG sem essa correção. A cistatina C, que não depende do músculo, ajuda quando a creatinina engana.',
        ],
      },
      {
        titulo: 'Clearance',
        paragrafos: [
          'A fórmula supõe que a concentração no plasma ficou constante durante a coleta, e que toda a urina foi juntada. Na coleta de 24 h, perder uma micção já derruba o resultado.',
          'O PAH mede o fluxo plasmático efetivo: o que passa pelos néfrons. Os 10% que escapam passam por partes do rim que não limpam o PAH.',
        ],
      },
      {
        titulo: 'Água livre',
        paragrafos: [
          'A conta usa a osmolalidade, que inclui a ureia. Para prever o que acontece com o sódio, os nefrologistas usam o clearance de água livre de eletrólitos, com o sódio e o potássio da urina no lugar da osmolalidade, porque a ureia não puxa água.',
        ],
      },
    ],
  },
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 26, 27, 28 e 29.',
    'Inker LA, Eneanya ND, Coresh J, et al. New creatinine- and cystatin C-based equations to estimate GFR without race. N Engl J Med. 2021;385(19):1737-49.',
    'Kidney Disease: Improving Global Outcomes (KDIGO) CKD Work Group. KDIGO 2024 clinical practice guideline for the evaluation and management of chronic kidney disease. Kidney Int. 2024;105(4S):S117-S314.',
    'Koeppen BM, Stanton BA. Berne & Levy: fisiologia renal. 6. ed. Rio de Janeiro: Elsevier; 2019.',
    'Rose BD, Post TW. Clinical physiology of acid-base and electrolyte disorders. 5. ed. Nova York: McGraw-Hill; 2001. Cap. 23 e 24.',
  ],
};
