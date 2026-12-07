// Física da circulação (Biofísica, 1º ano). Este é o bloco da lei de Poiseuille: a resistência de
// um vaso, R = 8ηL / (πr⁴), e o fluxo, Q = ΔP / R. Dois modos:
//   relativo (o principal): "raio a 50% → fluxo a 6,25%", sem unidades do SI, como a prova cobra;
//   com números: ΔP em mmHg, raio em mm, comprimento em cm e viscosidade em mPa·s (= cP).
// A viscosidade pode sair do hematócrito, e há vasos iguais em paralelo (o leito capilar).
// O Reynolds fica no modo com números, porque precisa da velocidade de verdade.
// O modo "laminar ou turbulento" é o do Reynolds direto (velocidade e diâmetro), com os sons de Korotkoff.
// O modo Laplace é o da tensão na parede: no vaso (T = P·r), no coração (σ = P·r / 2h) e no alvéolo (P = 2T / r).
// O modo estenose é o da continuidade (A₁v₁ = A₂v₂) e do Bernoulli simplificado (ΔP = 4v²), a conta
// que o ecocardiograma usa para estimar o gradiente de uma estenose valvar.

import { fmt } from './estrutura.js';
import { criarTubo2D } from './tubo2d.js';

const MMHG = 133.322;      // Pa
const DENSIDADE = 1060;    // kg/m³, sangue
// Reynolds: num trecho reto, a turbulência aparece por volta de 2.000; numa bifurcação ou no jato que
// sai de uma estenose, começa bem antes (Guyton: 200 a 400). A conta usa 400 para esses trechos.
export const RE_RETO = 2000;
export const RE_JATO = 400;

// Viscosidade pelo hematócrito: η = η do plasma × e^(k × Ht), ajustada para dar 1,2 mPa·s no
// plasma (Ht 0) e 3,5 mPa·s com Ht de 45%. É uma aproximação para vasos grandes a 37 °C.
export const VISC_PLASMA = 1.2;
export const VISC_NORMAL = 3.5;
export const HT_NORMAL = 45;
const K_HT = Math.log(VISC_NORMAL / VISC_PLASMA) / (HT_NORMAL / 100);
export const viscosidadePeloHematocrito = (ht) => VISC_PLASMA * Math.exp(K_HT * (ht / 100));

// Três algarismos significativos abaixo de 100, sem zeros sobrando (0,000000847 · 0,55 · 6,25);
// de 100 para cima, o inteiro (1.286)
export const n = (x) => {
  if (x === 0 || !Number.isFinite(x)) return fmt(x || 0, 0);
  const casas = Math.max(0, Math.min(12, 2 - Math.floor(Math.log10(Math.abs(x)))));
  const arredondado = Number(x.toFixed(casas));
  let c = 0;
  while (c < casas && Math.abs(Number(arredondado.toFixed(c)) - arredondado) > Math.abs(arredondado) * 1e-9) c++;
  return fmt(arredondado, c);
};
const pct = (fracao) => `${n(fracao * 100)}%`;
const vezes = (f) => (Math.abs(f - 1) < 1e-9 ? 'igual' : f > 1 ? `${n(f)} vezes maior` : `${n(1 / f)} vezes menor`);
const raioTexto = (mm) => (mm < 1 ? `${n(mm * 1000)} µm` : `${n(mm)} mm`);
const comprimentoTexto = (cm) => (cm < 1 ? `${n(cm * 10)} mm` : `${n(cm)} cm`);

/**
 * Poiseuille com números. Entradas: ΔP em mmHg, raio em mm, comprimento em cm, viscosidade em mPa·s,
 * paralelo (vasos iguais lado a lado, 1 se omitido). Fluxo em mL/min; resistência em mmHg·min/mL.
 */
export function poiseuille({ pressao, raio, comprimento, viscosidade, paralelo = 1 }) {
  const r = raio * 1e-3;
  const L = comprimento * 1e-2;
  const mu = viscosidade * 1e-3;
  const resistenciaSI = (8 * mu * L) / (Math.PI * r ** 4);       // Pa·s/m³, um vaso
  const resistencia = (resistenciaSI / MMHG) * (1e-6 / 60);       // mmHg·min/mL
  const Q = (pressao * MMHG) / resistenciaSI;                     // m³/s, um vaso
  const fluxo = Q * 60 * 1e6;                                     // mL/min, um vaso
  const velocidade = Q / (Math.PI * r ** 2);                      // m/s
  const reynolds = (DENSIDADE * velocidade * 2 * r) / mu;
  return {
    resistencia, fluxo, velocidade, reynolds,
    resistenciaTotal: resistencia / paralelo, fluxoTotal: fluxo * paralelo,
  };
}

/** Poiseuille relativo: tudo como fração do normal (1 = igual). Com a mesma ΔP, Q/Q₀ = R₀/R. */
export function poiseuilleRelativo({ raio, comprimento = 1, viscosidade = 1 }) {
  const resistencia = (comprimento * viscosidade) / raio ** 4;
  return { resistencia, fluxo: 1 / resistencia };
}

// Bernoulli: ΔP = ½ρv². Com ρ = 1.060 kg/m³ e v em m/s, ½ρ ÷ 133,3 Pa/mmHg = 3,98: daí o "4"
export const MEIO_RHO_MMHG = (0.5 * DENSIDADE) / MMHG;

/**
 * Continuidade e Bernoulli numa estenose. Entradas: velocidade antes (m/s), diâmetros antes e no
 * trecho estreito (mm). Áreas em cm²; gradientes em mmHg.
 */
export function estenose({ velocidade, diametro, diametroEstreito }) {
  const area = Math.PI * (diametro / 20) ** 2;          // cm² (mm ÷ 10 ÷ 2)
  const areaEstreita = Math.PI * (diametroEstreito / 20) ** 2;
  const velocidadeEstreita = (velocidade * area) / areaEstreita;
  return {
    area, areaEstreita, velocidadeEstreita,
    gradienteSimples: 4 * velocidadeEstreita ** 2,
    gradienteCompleto: 4 * (velocidadeEstreita ** 2 - velocidade ** 2),
    reynoldsVezes: diametro / diametroEstreito,         // Re ∝ v × D ∝ 1/D com o mesmo fluxo
  };
}

/** Estenose aórtica pela velocidade máxima do jato (ACC/AHA 2020). */
export function gravidadeAortica(vmax) {
  if (vmax < 2) return null;
  if (vmax < 3) return 'leve';
  if (vmax < 4) return 'moderada';
  return 'grave';
}

/** 'laminar' ou 'turbulento'. local: 'reto' (limite de 2.000) ou 'jato' (bifurcação ou saída de estenose, 400). */
export function regime(reynolds, local = 'reto') {
  return reynolds >= (local === 'jato' ? RE_JATO : RE_RETO) ? 'turbulento' : 'laminar';
}

/** O que o Reynolds diz, em texto, para o trecho escolhido. */
function textoDoRegime(reynolds, local) {
  const tipo = regime(reynolds, local);
  if (local === 'jato') {
    return tipo === 'turbulento'
      ? `Acima de ${RE_JATO}: numa bifurcação ou no jato que sai de uma estenose, onde a parede muda de direção, a turbulência começa bem antes dos ${fmt(RE_RETO, 0)} de um trecho reto. Aqui o fluxo fica turbulento: a vibração que ele causa na parede é o que se ouve.`
      : `Abaixo de ${RE_JATO}: mesmo numa bifurcação ou na saída de uma estenose, o fluxo continua laminar e silencioso.`;
  }
  if (tipo === 'turbulento') return `Acima de ${fmt(RE_RETO, 0)}: fluxo turbulento, com redemoinhos mesmo num trecho reto. A turbulência faz vibrar a parede, e é isso que se ouve como sopro no estetoscópio.`;
  return `Abaixo de ${fmt(RE_RETO, 0)}: fluxo laminar. O sangue corre em camadas, mais rápido no centro e parado junto à parede, e não faz barulho.${reynolds >= RE_JATO ? ` Mas, acima de ${RE_JATO}, numa bifurcação ou logo depois de uma estenose a turbulência já pode aparecer.` : ''}`;
}

// Passo da viscosidade quando ela sai do hematócrito
function passoHematocrito(ht, eta) {
  const comparacao = ht > 50
    ? 'Hematócrito alto, como na policitemia: o sangue fica mais grosso, a resistência sobe e o coração trabalha mais para manter o fluxo. Também aumenta o risco de trombose.'
    : ht < 36
      ? 'Hematócrito baixo, como na anemia: o sangue fica mais fino e a resistência cai. O fluxo aumenta, mas cada mililitro leva menos O₂.'
      : 'Hematócrito dentro do normal (cerca de 36% a 50%, conforme o sexo).';
  return {
    titulo: `Viscosidade pelo hematócrito: ${n(eta)} mPa·s`,
    formula: `η ≈ ${fmt(VISC_PLASMA, 1)} × e^(${fmt(K_HT, 2)} × Ht)`,
    conta: `${fmt(VISC_PLASMA, 1)} × e^(${fmt(K_HT, 2)} × ${n(ht / 100)}) = ${n(eta)} mPa·s (a água, a 37 °C: 0,7; o plasma: ${fmt(VISC_PLASMA, 1)}; o sangue normal: cerca de 3 a 4)`,
    texto: `Quem dá a viscosidade ao sangue são as hemácias: quanto mais delas, mais grosso. ${comparacao} A fórmula é uma aproximação, ajustada ao plasma e ao sangue normal; nos vasos finos a viscosidade real é menor.`,
  };
}

// Série, paralelo e por que as arteríolas, e não os capilares, mandam na resistência periférica
function passoSerieParalelo() {
  // Valores típicos: arteríola com 15 µm de raio e 1,5 mm; capilar com 3 µm e 0,5 mm
  const capilarSobreArteriola = 5 ** 4 / 3;
  return {
    titulo: 'Resistências em série e em paralelo',
    formula: 'Série: R = R₁ + R₂ + …  ·  Paralelo: 1/R = 1/R₁ + 1/R₂ + … (N vasos iguais: R ÷ N)',
    texto: 'O sangue passa em série pela aorta, pelas artérias, pelas arteríolas, pelos capilares e pelas veias: as resistências de cada nível se somam. Dentro de cada nível, os vasos ficam em paralelo, e quanto mais vasos lado a lado, menor a resistência do conjunto.',
    itens: [
      `Um capilar sozinho resiste muito mais que uma arteríola: com 1/5 do raio e 1/3 do comprimento, são 5⁴ ÷ 3 ≈ ${fmt(Math.round(capilarSobreArteriola), 0)} vezes a resistência dela.`,
      `Mas cada arteríola se abre em muitos capilares em paralelo. Com mais de ${fmt(Math.round(capilarSobreArteriola), 0)} capilares por arteríola, o leito capilar resiste menos que a arteríola que o alimenta, e no corpo são bilhões de capilares.`,
      'E as arteríolas têm músculo liso: mudam o raio o tempo todo, e com o r⁴ isso pesa muito. Os capilares não têm músculo. Por isso são as arteríolas que mandam na resistência periférica e no fluxo de cada órgão.',
    ],
  };
}

function calcularRelativo(v) {
  const r = v.raioRel / 100;
  const L = (v.comprimentoRel ?? 100) / 100;
  const ht = v.hematocrito;
  const eta = ht != null ? viscosidadePeloHematocrito(ht) : null;
  const etaRel = eta != null ? eta / VISC_NORMAL : 1;
  const { resistencia, fluxo } = poiseuilleRelativo({ raio: r, comprimento: L, viscosidade: etaRel });

  const passos = [];
  if (eta != null) passos.push(passoHematocrito(ht, eta));
  const termos = [`(${pct(L)} de comprimento)`, ...(eta != null ? [`× (${n(etaRel)} da viscosidade normal)`] : []), `÷ (${n(r)})⁴`];
  passos.push(
    {
      titulo: `Resistência: ${pct(resistencia)} da normal (${vezes(resistencia)})`,
      formula: 'R ÷ R₀ = (L ÷ L₀) × (η ÷ η₀) ÷ (r ÷ r₀)⁴',
      conta: `${termos.join(' ')} = ${n(resistencia)}`,
      texto: `O raio entra elevado à quarta: com ${pct(r)} do raio, (${n(r)})⁴ = ${n(r ** 4)}. Comprimento e viscosidade entram direto, sem potência.`,
    },
    {
      titulo: `Com a mesma pressão, o fluxo fica a ${pct(fluxo)} do normal`,
      formula: 'Q ÷ Q₀ = R₀ ÷ R (Q = ΔP ÷ R)',
      conta: `1 ÷ ${n(resistencia)} = ${n(fluxo)}`,
      texto: `O fluxo fica ${vezes(fluxo)}. ${r === 0.5 && L === 1 && etaRel === 1 ? 'É o clássico da prova: raio pela metade, fluxo 16 vezes menor (1/2⁴ = 1/16).' : ''}`.trim(),
    },
    {
      titulo: `Para manter o mesmo fluxo, a pressão teria que ficar ${vezes(resistencia)}`,
      formula: 'ΔP ÷ ΔP₀ = R ÷ R₀',
      texto: 'É o outro lado da mesma conta. Na hipertensão, a resistência alta das arteríolas obriga o coração a gerar mais pressão para manter o fluxo. Um aperto de só 10% no raio já aumenta a resistência em 52% (1 ÷ 0,9⁴ = 1,52).',
    },
    {
      titulo: 'Se o estreitamento for só num trecho (uma estenose)',
      formula: 'Continuidade: A₁ × v₁ = A₂ × v₂, com A = π × r²',
      conta: `Área a (${n(r)})² = ${pct(r ** 2)} · velocidade ${vezes(1 / r ** 2)} · Reynolds ${vezes(1 / r)}`,
      texto: 'Aqui a conta muda de pergunta: o fluxo que chega é o mesmo, e ele precisa passar pelo trecho estreito. Com menos área, o sangue passa mais rápido; e a velocidade alta, com o Reynolds maior, faz o jato se desfazer em redemoinhos logo depois do estreitamento, que é o sopro. O modo Estenose faz essa conta com números, e o Bernoulli dá a queda de pressão.',
    },
    passoSerieParalelo(),
  );

  return {
    conclusao: `Fluxo a ${pct(fluxo)} do normal`,
    detalhe: `Com a mesma diferença de pressão: a resistência fica ${vezes(resistencia)}, e o fluxo ${vezes(fluxo)}.`,
    avisos: [],
    passos,
    resistencia, fluxo,
  };
}

function calcularAbsoluto(v) {
  const avisos = [];
  const passos = [];
  let eta = v.viscosidade;
  if (eta == null && v.hematocrito != null) {
    eta = viscosidadePeloHematocrito(v.hematocrito);
    passos.push(passoHematocrito(v.hematocrito, eta));
  } else if (eta == null) {
    eta = VISC_NORMAL;
    avisos.push(`Sem a viscosidade nem o hematócrito, a conta usou ${fmt(VISC_NORMAL, 1)} mPa·s (sangue normal).`);
  } else if (v.hematocrito != null) {
    avisos.push('Foram informados a viscosidade e o hematócrito: a conta usou a viscosidade.');
  }
  const paralelo = v.paralelo ?? 1;
  const entrada = { pressao: v.pressao, raio: v.raio, comprimento: v.comprimento, viscosidade: eta, paralelo };
  const r = poiseuille(entrada);
  const tipo = regime(r.reynolds, 'reto');

  passos.push(
    {
      titulo: `Resistência do vaso: ${n(r.resistencia)} mmHg·min/mL`,
      formula: 'R = 8 × η × L ÷ (π × r⁴)',
      conta: `8 × ${n(eta)} mPa·s × ${comprimentoTexto(v.comprimento)} ÷ (π × (${raioTexto(v.raio)})⁴) = ${n(r.resistencia)} mmHg·min/mL`,
      texto: 'A resistência cresce com a viscosidade (η) e com o comprimento, mas cai com a quarta potência do raio. Viscosidade e comprimento quase não mudam no corpo; o raio muda o tempo todo, pela contração do músculo liso das arteríolas.',
    },
    {
      titulo: `Fluxo: ${n(r.fluxo)} mL/min`,
      formula: 'Q = ΔP ÷ R',
      conta: `${n(v.pressao)} mmHg ÷ ${n(r.resistencia)} mmHg·min/mL = ${n(r.fluxo)} mL/min`,
      texto: 'É a "lei de Ohm" da circulação: a pressão faz o papel da voltagem, o fluxo o da corrente. A mesma conta vale para o corpo inteiro: o débito cardíaco é a pressão arterial média dividida pela resistência vascular sistêmica (Fisiologia I).',
    },
  );
  if (paralelo > 1) {
    passos.push({
      titulo: `${fmt(paralelo, 0)} vasos em paralelo: ${n(r.fluxoTotal)} mL/min no total`,
      formula: 'N vasos iguais: R total = R ÷ N; Q total = N × Q',
      conta: `${n(r.resistencia)} ÷ ${fmt(paralelo, 0)} = ${n(r.resistenciaTotal)} mmHg·min/mL · ${fmt(paralelo, 0)} × ${n(r.fluxo)} = ${n(r.fluxoTotal)} mL/min`,
      texto: `Cada vaso sozinho leva pouco, mas lado a lado a resistência do conjunto cai na mesma proporção.${r.fluxoTotal > 2000 && r.fluxoTotal < 10000 ? ' É da ordem do débito cardíaco (cerca de 5 L/min): o leito capilar inteiro dá conta do sangue que o coração bombeia.' : ''}`,
    });
  }
  const metade = poiseuille({ ...entrada, raio: v.raio / 2 });
  passos.push({
    titulo: 'O peso do raio (r⁴)',
    formula: 'Raio pela metade: R × 2⁴ = R × 16',
    conta: `Com ${raioTexto(v.raio / 2)} de raio: ${n(metade.resistencia)} mmHg·min/mL`,
    itens: [
      `Mesma pressão: o fluxo cairia de ${n(r.fluxoTotal)} para ${n(metade.fluxoTotal)} mL/min (16 vezes menos).`,
      `Mesmo fluxo: a pressão teria que ir de ${n(v.pressao)} para ${n(v.pressao * 16)} mmHg.`,
      'Um aperto de só 10% no raio já aumenta a resistência em 52%: é assim que as arteríolas controlam quanto sangue cada órgão recebe.',
    ],
  }, passoSerieParalelo());

  if (v.raio < 0.15) {
    avisos.push('Abaixo de 300 µm de diâmetro, o sangue se comporta como menos viscoso: as hemácias correm pelo centro e deixam uma camada de plasma junto à parede (efeito Fåhræus-Lindqvist). Com a viscosidade do sangue inteiro, a resistência calculada sai maior do que a real.');
  }

  // Reynolds, com a velocidade num vaso
  const textoRegime = textoDoRegime(r.reynolds, 'reto');
  const passosReynolds = [
    {
      titulo: `Velocidade média: ${n(r.velocidade * 100)} cm/s`,
      formula: 'v = Q ÷ (π × r²)',
      conta: `${n(r.fluxo)} mL/min ÷ (π × (${raioTexto(v.raio)})²) = ${n(r.velocidade * 100)} cm/s`,
    },
    {
      titulo: `Número de Reynolds: ${n(r.reynolds)}`,
      formula: 'Re = ρ × v × D ÷ η',
      conta: `1.060 kg/m³ × ${n(r.velocidade)} m/s × ${raioTexto(2 * v.raio)} ÷ ${n(eta)} mPa·s = ${n(r.reynolds)}`,
      texto: `${textoRegime} O Reynolds compara a inércia do sangue, que tende a formar redemoinhos, com a viscosidade, que os amortece.`,
      tom: tipo === 'turbulento' ? 'alerta' : null,
    },
  ];
  if (tipo === 'turbulento') avisos.push('Com fluxo turbulento, a lei de Poiseuille deixa de valer: o fluxo real é menor do que o calculado.');

  return {
    conclusao: `Fluxo: ${n(r.fluxoTotal)} mL/min`,
    detalhe: `Resistência de ${n(r.resistenciaTotal)} mmHg·min/mL${paralelo > 1 ? ` (${fmt(paralelo, 0)} vasos em paralelo)` : ''}; fluxo ${tipo}${tipo === 'laminar' && r.reynolds >= RE_JATO ? ', com risco de turbulência nas bifurcações' : ''} (Reynolds ${n(r.reynolds)}).`,
    avisos,
    passos,
    secoes: [{ titulo: 'Laminar ou turbulento? (Reynolds)', subtitulo: 'Num vaso, com a densidade do sangue, 1.060 kg/m³', passos: passosReynolds }],
    ...r, viscosidade: eta, regime: tipo,
  };
}

function calcularEstenose(v) {
  const { velocidade, diametro, diametroEstreito } = v;
  const avisos = [];
  if (diametroEstreito >= diametro) {
    avisos.push('O trecho estreito não é mais estreito que o vaso: confira os diâmetros.');
  }
  const e = estenose(v);
  const reducao = 1 - diametroEstreito / diametro;
  const passos = [
    {
      titulo: `Áreas: ${n(e.area)} cm² antes, ${n(e.areaEstreita)} cm² no trecho estreito`,
      formula: 'A = π × (D ÷ 2)²',
      conta: `π × (${n(diametro / 10)} cm ÷ 2)² = ${n(e.area)} cm² · π × (${n(diametroEstreito / 10)} cm ÷ 2)² = ${n(e.areaEstreita)} cm²`,
      texto: `O diâmetro ficou ${pct(reducao)} menor, mas a área cai com o quadrado: ficou a ${pct(e.areaEstreita / e.area)} da original.`,
    },
    {
      titulo: `Velocidade no trecho estreito: ${n(e.velocidadeEstreita)} m/s`,
      formula: 'Continuidade: A₁ × v₁ = A₂ × v₂  →  v₂ = v₁ × A₁ ÷ A₂',
      conta: `${n(velocidade)} m/s × ${n(e.area)} ÷ ${n(e.areaEstreita)} = ${n(e.velocidadeEstreita)} m/s`,
      texto: `O mesmo sangue que passa antes precisa passar pelo trecho estreito no mesmo tempo, então ele acelera: passa ${n(e.velocidadeEstreita / velocidade)} vezes mais rápido. É o que liga Poiseuille ao Reynolds: com o raio pela metade, a área cai a ¼ e a velocidade quadruplica.`,
    },
    {
      titulo: `Gradiente de pressão: ${n(e.gradienteSimples)} mmHg`,
      formula: 'Bernoulli simplificado: ΔP = 4 × v² (v em m/s, ΔP em mmHg)',
      conta: `4 × ${n(e.velocidadeEstreita)}² = ${n(e.gradienteSimples)} mmHg · descontando a velocidade de antes: 4 × (${n(e.velocidadeEstreita)}² − ${n(velocidade)}²) = ${n(e.gradienteCompleto)} mmHg`,
      texto: `Para acelerar, o sangue gasta pressão: a energia de pressão vira energia de movimento. O "4" vem de ½ × densidade do sangue (½ × 1.060 kg/m³) convertido para mmHg: ${fmt(MEIO_RHO_MMHG, 2)}. É a conta do ecocardiograma: o Doppler mede a velocidade do jato, e ela dá a diferença de pressão entre os dois lados da valva, sem cateter. Quando a velocidade de antes passa de 1,5 m/s, ela não pode ser ignorada.`,
    },
    {
      titulo: `Reynolds no trecho estreito: ${vezes(e.reynoldsVezes)}`,
      formula: 'Re = ρ × v × D ÷ η; com o mesmo fluxo, v × D cresce como 1 ÷ D',
      conta: `${n(diametro)} mm ÷ ${n(diametroEstreito)} mm = ${n(e.reynoldsVezes)}`,
      texto: 'A velocidade sobe com o quadrado e o diâmetro cai uma vez só: o Reynolds sobe na proporção do estreitamento. O jato rápido que sai da estenose se desfaz em redemoinhos, e a turbulência faz vibrar a parede: é o sopro, e às vezes o frêmito que se sente com a mão.',
    },
  ];
  const gravidade = gravidadeAortica(e.velocidadeEstreita);
  passos.push({
    titulo: 'Se o trecho estreito for a valva aórtica',
    tom: gravidade === 'grave' ? 'alerta' : null,
    texto: gravidade
      ? `Velocidade máxima de ${n(e.velocidadeEstreita)} m/s e área de ${n(e.areaEstreita)} cm²: estenose aórtica ${gravidade} pela velocidade (ACC/AHA 2020: leve de 2 a 2,9 m/s; moderada de 3 a 3,9; grave a partir de 4, em geral com área de até 1 cm²). O sopro é sistólico, em diamante, e irradia para o pescoço.`
      : `Velocidade máxima de ${n(e.velocidadeEstreita)} m/s: abaixo de 2 m/s, a valva aórtica não tem estenose que importe (ACC/AHA 2020).`,
    itens: ['O gradiente aqui é o de pico. A diretriz também usa o gradiente médio, que o eco calcula ao longo da sístole (grave a partir de 40 mmHg).'],
  });

  return {
    conclusao: `Velocidade no estreito: ${n(e.velocidadeEstreita)} m/s · gradiente de ${n(e.gradienteSimples)} mmHg`,
    detalhe: `A área caiu a ${pct(e.areaEstreita / e.area)}, e o sangue passa ${n(e.velocidadeEstreita / velocidade)} vezes mais rápido no trecho estreito.`,
    avisos,
    passos,
    ...e,
  };
}

/** Reynolds com velocidade em m/s, diâmetro em mm e viscosidade em mPa·s. */
export const reynoldsDe = (velocidade, diametro, viscosidade) => (DENSIDADE * velocidade * (diametro / 1000)) / (viscosidade / 1000);

// Viscosidade informada, pelo hematócrito ou a do sangue normal (com o passo ou o aviso de cada caso)
function viscosidadeDe(v) {
  if (v.viscosidade != null) {
    return { eta: v.viscosidade, aviso: v.hematocrito != null ? 'Foram informados a viscosidade e o hematócrito: a conta usou a viscosidade.' : null };
  }
  if (v.hematocrito != null) {
    const eta = viscosidadePeloHematocrito(v.hematocrito);
    return { eta, passo: passoHematocrito(v.hematocrito, eta) };
  }
  return { eta: VISC_NORMAL, aviso: `Sem a viscosidade nem o hematócrito, a conta usou ${fmt(VISC_NORMAL, 1)} mPa·s (sangue normal).` };
}

const PASSO_KOROTKOFF = {
  titulo: 'Na medida da pressão: os sons de Korotkoff',
  texto: 'O manguito aperta a artéria do braço, e o estetoscópio escuta logo abaixo dele, enquanto o manguito esvazia:',
  itens: [
    'Manguito acima da pressão sistólica: a artéria fica fechada, sem fluxo e sem som.',
    'Entre a sistólica e a diastólica: a artéria só abre no pico de cada batimento, e o sangue passa em jato pelo trecho apertado. É a saída de uma estenose: o Reynolds do jato passa do limite, o fluxo vira turbulento e a parede vibra. O primeiro som marca a sistólica.',
    'Abaixo da diastólica: a artéria fica aberta o tempo todo, o fluxo volta a ser laminar e o som some. O ponto em que ele some marca a diastólica.',
    'Sem o manguito, o fluxo na artéria do braço é laminar, com Reynolds na casa das centenas: por isso o estetoscópio não ouve nada. A parede que se abre de repente também contribui para o som; a turbulência é a parte que o Reynolds explica.',
  ],
};

function calcularReynolds(v) {
  const velocidade = v.velocidadeRe;
  const diametro = v.diametroRe;
  const local = v.local ?? 'reto';
  const { eta, passo, aviso } = viscosidadeDe(v);
  const re = reynoldsDe(velocidade, diametro, eta);
  const tipo = regime(re, local);
  const limite = local === 'jato' ? RE_JATO : RE_RETO;
  const passos = [];
  if (passo) passos.push(passo);
  passos.push({
    titulo: `Número de Reynolds: ${n(re)}`,
    formula: 'Re = ρ × v × D ÷ η',
    conta: `1.060 kg/m³ × ${n(velocidade)} m/s × ${n(diametro)} mm ÷ ${n(eta)} mPa·s = ${n(re)}`,
    texto: 'O Reynolds compara a inércia do sangue, que tende a formar redemoinhos, com a viscosidade, que os amortece. Não tem unidade: densidade e viscosidade em SI, velocidade em m/s e diâmetro em m.',
  }, {
    titulo: tipo === 'turbulento' ? 'Fluxo turbulento' : 'Fluxo laminar',
    formula: `Limite ${local === 'jato' ? 'numa bifurcação ou saída de estenose' : 'num trecho reto'}: ${fmt(limite, 0)}`,
    texto: textoDoRegime(re, local),
    tom: tipo === 'turbulento' ? 'alerta' : null,
  });
  // O que deixa o Reynolds alto: velocidade e diâmetro em cima, viscosidade embaixo
  if (tipo === 'turbulento' && eta < 2.5) {
    passos.push({
      titulo: 'Sopro funcional da anemia',
      tom: 'alerta',
      texto: 'Com menos hemácias, o sangue fica menos viscoso; e o coração bombeia mais para compensar o O₂ que falta, então o sangue corre mais rápido. O Reynolds sobe pelos dois lados e aparece um sopro sem nenhuma lesão na valva, que some quando a anemia é corrigida.',
    });
  } else if (tipo === 'turbulento' && local === 'jato') {
    passos.push({
      titulo: 'O sopro da estenose',
      tom: 'alerta',
      texto: 'O jato que sai do trecho estreito é rápido (continuidade) e se desfaz em redemoinhos logo depois: é o sopro de uma estenose de valva ou de artéria, como o sopro carotídeo da placa na carótida, ou o som que se ouve logo abaixo do manguito (veja os sons de Korotkoff, abaixo). Veja o modo Estenose para a velocidade do jato e o gradiente.',
    });
  }
  passos.push(PASSO_KOROTKOFF);

  return {
    conclusao: `Reynolds ${n(re)}: fluxo ${tipo}`,
    detalhe: `${local === 'jato' ? 'Numa bifurcação ou saída de estenose' : 'Num trecho reto'}, a turbulência começa por volta de ${fmt(limite, 0)}.`,
    avisos: aviso ? [aviso] : [],
    passos,
    reynolds: re, regime: tipo, viscosidade: eta,
  };
}

// ---- Laplace ----
const CMH2O = 98.0665; // Pa

/** Tensão na parede de um vaso (cilindro), em N/m: T = P × r. P em mmHg, r em mm. */
export const tensaoVaso = (pressao, raio) => pressao * MMHG * (raio / 1000);

/** Estresse na parede do ventrículo, em kPa: σ = P × r ÷ (2h). P em mmHg, r e h em mm. */
export const estresseParede = (pressao, raio, espessura) => (pressao * MMHG * raio) / (2 * espessura) / 1000;

/** Pressão para manter um alvéolo (esfera) aberto: P = 2T ÷ r. T em mN/m, r em µm; devolve cmH₂O. */
export const pressaoAlveolo = (tensao, raio) => (2 * (tensao / 1000)) / (raio * 1e-6) / CMH2O;

// Referências: aorta normal (PAM 100 mmHg, raio 12,5 mm) e ventrículo esquerdo normal
// (120 mmHg na sístole, cavidade com 25 mm de raio, parede de 10 mm)
export const T_AORTA = tensaoVaso(100, 12.5);
export const SIGMA_NORMAL = estresseParede(120, 25, 10);
// Tensão superficial no alvéolo (Guyton): líquido sem surfactante 50 mN/m; com surfactante, 5 a 30
export const T_SEM_SURFACTANTE = 50;

function calcularLaplace(v) {
  const formato = v.formato ?? 'vaso';
  if (formato === 'coracao') {
    const { pressaoLp: P, raioLp: raio, espessura: h } = v;
    const sigma = estresseParede(P, raio, h);
    const razao = sigma / SIGMA_NORMAL;
    const situacao = razao > 1.25
      ? { titulo: 'Estresse alto', tom: 'alerta', texto: `Bem acima do normal: cada fibra precisa fazer mais força, e o estresse da parede é um dos principais determinantes do consumo de O₂ do coração. ${raio > 30 ? 'É o ventrículo dilatado da insuficiência cardíaca: com o raio maior e a parede fina, o estresse sobe, e o estresse alto dilata o ventrículo ainda mais.' : 'Se a pressão continuar alta, a resposta do coração é engrossar a parede (hipertrofia).'}` }
      : razao < 0.8
        ? { titulo: 'Estresse baixo', texto: 'Abaixo do normal: a parede trabalha folgada.' }
        : { titulo: 'Estresse perto do normal', texto: P > 140 && h > 11 ? 'Mesmo com a pressão alta, a parede mais grossa trouxe o estresse de volta ao normal: é a hipertrofia concêntrica da hipertensão. Ela protege as fibras, mas a parede grossa fica mais rígida, enche pior na diástole e precisa de mais sangue.' : 'O ventrículo trabalha com o estresse de parede habitual.' };
    return {
      conclusao: `Estresse na parede: ${n(sigma)} kPa`,
      detalhe: `${razao > 1 ? `${n(razao)} vezes o` : `${pct(razao)} do`} estresse de um ventrículo normal (${n(SIGMA_NORMAL)} kPa).`,
      avisos: [],
      passos: [
        {
          titulo: `Estresse na parede do ventrículo: ${n(sigma)} kPa`,
          formula: 'Laplace na parede: σ = P × r ÷ (2 × h)',
          conta: `${n(P)} mmHg × ${n(raio)} mm ÷ (2 × ${n(h)} mm) = ${n(sigma)} kPa (normal: 120 mmHg, 25 mm e 10 mm dão ${n(SIGMA_NORMAL)} kPa)`,
          texto: 'O estresse é a força que cada pedaço da parede sente. Sobe com a pressão e com o raio da cavidade, e cai com a espessura: a parede grossa divide a carga entre mais fibras.',
        },
        { ...situacao, conta: null },
        {
          titulo: 'Como o coração se adapta',
          itens: [
            'Sobrecarga de pressão (hipertensão, estenose aórtica): a parede engrossa e o raio fica igual. É a hipertrofia concêntrica, que traz o estresse de volta ao normal.',
            'Sobrecarga de volume (insuficiência mitral ou aórtica): a cavidade cresce e a parede engrossa junto. É a hipertrofia excêntrica.',
            'Insuficiência cardíaca com ventrículo dilatado: o raio cresce mais do que a parede acompanha, o estresse sobe e o coração gasta mais O₂ para bombear menos.',
          ],
        },
      ],
      estresse: sigma,
    };
  }
  if (formato === 'alveolo') {
    const { tensaoSup: T, raioAlv: raio } = v;
    const P = pressaoAlveolo(T, raio);
    const metade = pressaoAlveolo(T, raio / 2);
    const semSurfactante = pressaoAlveolo(T_SEM_SURFACTANTE, raio);
    const comSurfactante = T < 35;
    return {
      conclusao: `Pressão para manter o alvéolo aberto: ${n(P)} cmH₂O`,
      detalhe: `${n(P * CMH2O / MMHG)} mmHg. ${comSurfactante ? 'Com surfactante.' : 'Sem surfactante, ou com pouco.'}`,
      avisos: [],
      passos: [
        {
          titulo: `Pressão de colapso: ${n(P)} cmH₂O`,
          formula: 'Laplace na esfera: P = 2 × T ÷ r',
          conta: `2 × ${n(T)} mN/m ÷ ${n(raio)} µm = ${n(P)} cmH₂O (${n(P * CMH2O / MMHG)} mmHg)`,
          texto: 'A camada de líquido que forra o alvéolo tem tensão superficial: ela puxa a parede para dentro, como uma bolha de sabão que tende a murchar. A pressão que a contrabalança cai com o raio: na esfera o 2 aparece porque a parede é curva nos dois sentidos.',
        },
        {
          titulo: `Um alvéolo com metade do raio: ${n(metade)} cmH₂O`,
          tom: comSurfactante ? null : 'alerta',
          texto: comSurfactante
            ? 'Com a mesma tensão, o alvéolo menor precisaria do dobro da pressão e se esvaziaria no maior. O surfactante impede isso: quando o alvéolo encolhe, as moléculas dele ficam mais juntas e a tensão cai mais, o que iguala as pressões. Os alvéolos pequenos ficam abertos.'
            : 'Com a mesma tensão, o alvéolo menor precisa do dobro da pressão: ele se esvazia no maior e colaba (atelectasia). Sem surfactante, é o que acontece no prematuro: a síndrome do desconforto respiratório do recém-nascido, tratada com surfactante pela cânula e com pressão positiva.',
        },
        {
          titulo: 'O papel do surfactante',
          formula: `Tensão: água ≈ 70 mN/m · líquido sem surfactante ≈ ${T_SEM_SURFACTANTE} · com surfactante 5 a 30`,
          conta: `Com ${T_SEM_SURFACTANTE} mN/m, este alvéolo precisaria de ${n(semSurfactante)} cmH₂O`,
          texto: 'O surfactante é produzido pelos pneumócitos tipo II. A produção começa por volta da 24ª semana de gestação, mas só chega a uma quantidade suficiente perto da 35ª: por isso o problema é do prematuro. Ele baixa a tensão superficial, o que deixa o pulmão mais fácil de encher (mais complacente) e estabiliza os alvéolos pequenos. É a ponte para a calculadora respiratória.',
        },
      ],
      pressao: P,
    };
  }
  // Vaso
  const { pressaoLp: P, raioLp: raio } = v;
  const T = tensaoVaso(P, raio);
  const razao = T / T_AORTA;
  const passos = [
    {
      titulo: `Tensão na parede: ${n(T)} N/m`,
      formula: 'Laplace no cilindro: T = P × r',
      conta: `${n(P)} mmHg × ${raio < 1 ? `${n(raio * 1000)} µm` : `${n(raio)} mm`} = ${n(P * MMHG)} Pa × ${n(raio / 1000)} m = ${n(T)} N/m`,
      texto: `A tensão é a força que a parede precisa aguentar, por unidade de comprimento, para não se romper. Sobe com a pressão e com o raio. Comparada à aorta normal (PAM de 100 mmHg e 12,5 mm de raio: ${n(T_AORTA)} N/m), esta é ${razao >= 1 ? `${n(razao)} vezes maior` : `${n(1 / razao)} vezes menor`}.`,
    },
  ];
  if (raio < 0.05) {
    passos.push({
      titulo: 'Por que o capilar não estoura',
      texto: 'A parede do capilar é uma camada só de células, mas o raio é tão pequeno que a tensão fica milhares de vezes menor que a da aorta. É o raio, e não a parede grossa, que protege o capilar.',
    });
  }
  if (raio >= 20) {
    passos.push({
      titulo: 'Aneurisma: um ciclo que se alimenta',
      tom: 'alerta',
      texto: 'Com o raio maior, a tensão na parede sobe; a parede, já fraca, cede mais; o raio cresce de novo. Por isso o aneurisma cresce cada vez mais rápido e o risco de ruptura sobe com o diâmetro. Na aorta abdominal, a cirurgia costuma ser indicada a partir de 5,5 cm de diâmetro. Controlar a pressão reduz a tensão pelo outro fator da conta.',
    });
  }
  return {
    conclusao: `Tensão na parede: ${n(T)} N/m`,
    detalhe: `${razao >= 1 ? `${n(razao)} vezes` : `${pct(razao)} d`}a tensão na parede da aorta normal.`,
    avisos: [],
    passos,
    tensao: T,
  };
}

export function calcularCirculacao(v) {
  if (v.modo === 'laplace') return calcularLaplace(v);
  if (v.modo === 'reynolds') return calcularReynolds(v);
  if (v.modo === 'estenose') return calcularEstenose(v);
  return v.modo === 'absoluto' ? calcularAbsoluto(v) : calcularRelativo(v);
}

// Limite redondo do eixo: 1, 2 ou 5 vezes uma potência de 10, acima de x
function tetoRedondo(x) {
  const pot = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= x);
}

/** Gráfico: o fluxo conforme o raio, com o resto fixo. É aqui que a curva em r⁴ aparece. */
export function graficoCirculacao(v) {
  if (v.modo === 'laplace') {
    const formato = v.formato ?? 'vaso';
    if (formato === 'coracao') {
      const pontos = [];
      for (let i = 0; i <= 80; i++) {
        const h = 4 + (16 * i) / 80;
        pontos.push([h, estresseParede(v.pressaoLp, v.raioLp, h)]);
      }
      return {
        titulo: 'Estresse na parede conforme a espessura',
        descricao: 'Com a mesma pressão e o mesmo raio, engrossar a parede divide a carga: é o que a hipertrofia concêntrica busca.',
        x: { rotulo: 'Espessura da parede (mm)', min: 4, max: 20 },
        y: { rotulo: 'Estresse (kPa)', unidade: 'kPa', min: 0 },
        series: [
          { nome: `Ventrículo normal (${n(SIGMA_NORMAL)} kPa)`, pontos: [[4, SIGMA_NORMAL], [20, SIGMA_NORMAL]], tipo: 'referencia' },
          { nome: 'Estresse (Laplace)', pontos, tipo: 'principal' },
        ],
        marcador: { x: Math.min(20, Math.max(4, v.espessura)), y: estresseParede(v.pressaoLp, v.raioLp, v.espessura), rotulo: `Agora: ${n(v.espessura)} mm, ${n(estresseParede(v.pressaoLp, v.raioLp, v.espessura))} kPa` },
        formatarX: (x) => n(x),
        formatarY: (y) => n(y),
      };
    }
    if (formato === 'alveolo') {
      const pontos = [];
      const sem = [];
      for (let i = 0; i <= 90; i++) {
        const raio = 20 + (180 * i) / 90;
        pontos.push([raio, pressaoAlveolo(v.tensaoSup, raio)]);
        sem.push([raio, pressaoAlveolo(T_SEM_SURFACTANTE, raio)]);
      }
      return {
        titulo: 'Pressão de colapso conforme o raio do alvéolo',
        descricao: 'Quanto menor o alvéolo, maior a pressão para mantê-lo aberto. O surfactante baixa a curva inteira.',
        x: { rotulo: 'Raio do alvéolo (µm)', min: 20, max: 200 },
        y: { rotulo: 'Pressão (cmH₂O)', unidade: 'cmH₂O', min: 0 },
        series: [
          { nome: `Sem surfactante (${T_SEM_SURFACTANTE} mN/m)`, pontos: sem, tipo: 'referencia' },
          { nome: `Com ${n(v.tensaoSup)} mN/m`, pontos, tipo: 'principal' },
        ],
        marcador: { x: Math.min(200, Math.max(20, v.raioAlv)), y: pressaoAlveolo(v.tensaoSup, v.raioAlv), rotulo: `Agora: ${n(v.raioAlv)} µm, ${n(pressaoAlveolo(v.tensaoSup, v.raioAlv))} cmH₂O` },
        formatarX: (x) => n(x),
        formatarY: (y) => n(y),
      };
    }
    const max = tetoRedondo(v.raioLp * 1.5);
    const pontos = [];
    for (let i = 0; i <= 60; i++) pontos.push([(max * i) / 60, tensaoVaso(v.pressaoLp, (max * i) / 60)]);
    return {
      titulo: 'Tensão na parede conforme o raio, com a mesma pressão',
      descricao: 'Em linha reta: o dobro do raio, o dobro da tensão. No aneurisma, o raio que cresce aumenta a tensão, que faz o raio crescer.',
      x: { rotulo: 'Raio (mm)', min: 0, max },
      y: { rotulo: 'Tensão (N/m)', unidade: 'N/m', min: 0 },
      series: [{ nome: 'Tensão (Laplace)', pontos, tipo: 'principal' }],
      marcador: { x: v.raioLp, y: tensaoVaso(v.pressaoLp, v.raioLp), rotulo: `Agora: ${n(v.raioLp)} mm, ${n(tensaoVaso(v.pressaoLp, v.raioLp))} N/m` },
      formatarX: (x) => n(x),
      formatarY: (y) => n(y),
    };
  }
  if (v.modo === 'reynolds') {
    const eta = v.viscosidade ?? (v.hematocrito != null ? viscosidadePeloHematocrito(v.hematocrito) : VISC_NORMAL);
    const limite = v.local === 'jato' ? RE_JATO : RE_RETO;
    // Até a velocidade que leva ao limite (ou um pouco além da de agora), para a linha do limite aparecer
    const vLimite = (limite * (eta / 1000)) / (DENSIDADE * (v.diametroRe / 1000));
    const max = tetoRedondo(Math.max(v.velocidadeRe, vLimite) * 1.3);
    const pontos = [];
    for (let i = 0; i <= 60; i++) {
      const vel = (max * i) / 60;
      pontos.push([vel, reynoldsDe(vel, v.diametroRe, eta)]);
    }
    const agora = reynoldsDe(v.velocidadeRe, v.diametroRe, eta);
    return {
      titulo: 'Reynolds conforme a velocidade, com o mesmo vaso e o mesmo sangue',
      descricao: 'O Reynolds cresce em linha reta com a velocidade. Onde a reta cruza o limite, o fluxo deixa de ser laminar.',
      x: { rotulo: 'Velocidade (m/s)', min: 0, max },
      y: { rotulo: 'Reynolds', min: 0 },
      series: [
        { nome: `Limite da turbulência (${fmt(limite, 0)})`, pontos: [[0, limite], [max, limite]], tipo: 'referencia' },
        { nome: 'Reynolds', pontos, tipo: 'principal' },
      ],
      marcador: { x: v.velocidadeRe, y: agora, rotulo: `Agora: ${n(v.velocidadeRe)} m/s, Reynolds ${n(agora)}` },
      formatarX: (x) => n(x),
      formatarY: (y) => n(y),
    };
  }
  if (v.modo === 'estenose') {
    // Até 60% de redução (gradiente 39 vezes o de antes), ou um pouco além da estenose de agora
    const reducaoAgora = 100 * (1 - v.diametroEstreito / v.diametro);
    const max = Math.min(90, Math.max(60, Math.ceil((reducaoAgora + 5) / 10 - 1e-9) * 10));
    const pontos = [];
    for (let i = 0; i <= 120; i++) {
      const reducao = (max * i) / 120;
      pontos.push([reducao, estenose({ ...v, diametroEstreito: v.diametro * (1 - reducao / 100) }).gradienteSimples]);
    }
    const agora = estenose(v);
    return {
      titulo: 'Gradiente de pressão conforme a estenose aperta',
      descricao: 'Com o mesmo fluxo, a velocidade cresce com o inverso do quadrado do diâmetro, e o gradiente com o quadrado da velocidade: no começo quase nada muda, depois o gradiente dispara.',
      x: { rotulo: 'Redução do diâmetro (%)', min: 0, max },
      y: { rotulo: 'Gradiente (mmHg)', unidade: 'mmHg', min: 0 },
      series: [{ nome: 'Bernoulli (4v²)', pontos, tipo: 'principal' }],
      marcador: { x: Math.min(max, Math.max(0, reducaoAgora)), y: agora.gradienteSimples, rotulo: `Agora: ${n(agora.velocidadeEstreita)} m/s, ${n(agora.gradienteSimples)} mmHg` },
      formatarX: (x) => `${fmt(x, 0)}%`,
      formatarY: (y) => n(y),
    };
  }
  if (v.modo === 'absoluto') {
    const eta = v.viscosidade ?? (v.hematocrito != null ? viscosidadePeloHematocrito(v.hematocrito) : VISC_NORMAL);
    const base = { pressao: v.pressao, comprimento: v.comprimento, viscosidade: eta, paralelo: v.paralelo ?? 1 };
    const max = tetoRedondo(v.raio * 1.5);
    const pontos = [];
    for (let i = 0; i <= 120; i++) {
      const raio = (max * i) / 120;
      pontos.push([raio, i === 0 ? 0 : poiseuille({ ...base, raio }).fluxoTotal]);
    }
    const atual = poiseuille({ ...base, raio: v.raio }).fluxoTotal;
    return {
      titulo: 'Fluxo conforme o raio, com a mesma pressão',
      descricao: 'Dobrar o raio multiplica o fluxo por 16; metade do raio divide por 16.',
      x: { rotulo: 'Raio (mm)', min: 0, max },
      y: { rotulo: 'Fluxo (mL/min)', unidade: 'mL/min', min: 0 },
      series: [{ nome: 'Fluxo (Poiseuille)', pontos, tipo: 'principal' }],
      marcador: { x: v.raio, y: atual, rotulo: `Agora: ${raioTexto(v.raio)}, ${n(atual)} mL/min` },
      formatarX: (x) => n(x),
      formatarY: (y) => n(y),
    };
  }
  const L = (v.comprimentoRel ?? 100) / 100;
  const etaRel = v.hematocrito != null ? viscosidadePeloHematocrito(v.hematocrito) / VISC_NORMAL : 1;
  const r4 = [];
  const r2 = [];
  for (let i = 0; i <= 150; i++) {
    const r = i / 100;
    r4.push([i, (100 * r ** 4) / (L * etaRel)]);
    r2.push([i, (100 * r ** 2) / (L * etaRel)]);
  }
  const atual = poiseuilleRelativo({ raio: v.raioRel / 100, comprimento: L, viscosidade: etaRel }).fluxo;
  return {
    titulo: 'Fluxo conforme o raio, com a mesma pressão',
    descricao: 'A curva cheia é a de Poiseuille (r⁴). A tracejada mostra como seria se o fluxo dependesse só da área (r²): o r⁴ cai muito mais rápido.',
    x: { rotulo: 'Raio (% do normal)', min: 0, max: 150 },
    y: { rotulo: 'Fluxo (% do normal)', unidade: '%', min: 0 },
    series: [
      { nome: 'Se dependesse só da área (r²)', pontos: r2, tipo: 'referencia' },
      { nome: 'Poiseuille (r⁴)', pontos: r4, tipo: 'principal' },
    ],
    marcador: { x: v.raioRel, y: atual * 100, rotulo: `Agora: raio a ${n(v.raioRel)}%, fluxo a ${pct(atual)}` },
    formatarX: (x) => `${fmt(x, 0)}%`,
    formatarY: (y) => `${n(y)}%`,
  };
}

// ---- Tubo animado (tubo2d.js) ----
// O tubo acompanha os resultados: a largura segue o raio (escala logarítmica, do capilar à aorta), a
// velocidade das partículas segue a velocidade do sangue (também logarítmica) e a força dos redemoinhos
// segue o quanto o Reynolds passa do limite.

/** Velocidade do sangue (m/s) → ritmo da animação: 0,2 m/s = 1; cada 10 vezes dobra ou corta pela metade. */
export const ritmoDaVelocidade = (v) => Math.max(0.12, Math.min(2.5, 2 ** Math.log10(v / 0.2)));
/** Reynolds acima do limite → força dos redemoinhos: 0,35 no limite, 1 com cem vezes o limite (os jatos passam de 30 vezes). */
export const forcaDoReynolds = (re, limite) => Math.max(0.35, Math.min(1, 0.35 + 0.65 * Math.log10(re / limite) / 2));
/** Raio (mm) → largura do tubo: 1 µm = 0,3; 20 mm = 1,45. */
export const calibreDoRaio = (mm) => 0.3 + 1.15 * Math.max(0, Math.min(1, (Math.log10(mm) + 3) / (Math.log10(20) + 3)));

const ESCALA_LOG = ' (A largura do tubo e a velocidade das partículas estão em escala logarítmica, para caber do capilar à aorta.)';

/** O que o tubo animado mostra em cada modo. null esconde o tubo (no modo Laplace). */
export function tuboCirculacao(v, r) {
  const base = {
    titulo: 'O fluxo no tubo',
    descricao: 'Visto de lado. As setas mostram o perfil de velocidade: rápido no centro, quase parado junto à parede.',
  };
  if (v.modo === 'laplace') return null;
  if (v.modo === 'relativo') {
    // O vaso inteiro com o raio novo e a mesma pressão: a velocidade média é Q ÷ área, e cai junto com o fluxo
    const f = v.raioRel / 100;
    const velocidade = r.fluxo / f ** 2;
    return {
      ...base, estreitamento: 1, calibre: f, ritmo: velocidade, turbulencia: 'nenhuma',
      legenda: `O vaso inteiro com o raio a ${pct(f)} e a mesma pressão: o fluxo fica a ${pct(r.fluxo)}, e o sangue anda ${velocidade > 1 ? `${n(velocidade)} vezes mais rápido` : velocidade < 1 ? `${n(1 / velocidade)} vezes mais devagar` : 'na mesma velocidade'}. Para ver o mesmo fluxo passando por um trecho estreito, use o modo Estenose.${f < 0.3 ? ' (Na animação, o tubo não fica mais fino que 30%.)' : ''}`,
    };
  }
  if (v.modo === 'estenose') {
    const f = Math.max(0.15, Math.min(1, v.diametroEstreito / v.diametro));
    const reJato = reynoldsDe(r.velocidadeEstreita, v.diametroEstreito, VISC_NORMAL);
    const turbulento = reJato >= RE_JATO;
    return {
      ...base, estreitamento: f, ritmo: ritmoDaVelocidade(v.velocidade), turbulencia: turbulento ? 'depois' : 'nenhuma',
      forca: turbulento ? forcaDoReynolds(reJato, RE_JATO) : undefined,
      legenda: `No trecho estreito, o sangue passa de ${n(v.velocidade)} para ${n(r.velocidadeEstreita)} m/s. ${turbulento ? `O jato, com Reynolds de ${n(reJato)} (${n(reJato / RE_JATO)} vezes o limite de ${RE_JATO}), se desfaz em redemoinhos logo depois: é o sopro.` : 'O jato ainda é lento demais para virar turbulento.'}${f < 1 / 3 ? ' (Na animação, a aceleração foi limitada a 9 vezes.)' : ''}`,
    };
  }
  if (v.modo === 'reynolds') {
    const turbulento = r.regime === 'turbulento';
    const jato = (v.local ?? 'reto') === 'jato';
    const limite = jato ? RE_JATO : RE_RETO;
    const comum = {
      calibre: calibreDoRaio(v.diametroRe / 2), ritmo: ritmoDaVelocidade(v.velocidadeRe),
      forca: turbulento ? forcaDoReynolds(r.reynolds, limite) : undefined,
    };
    const vezesLimite = `${n(r.reynolds / limite)} vezes o limite de ${fmt(limite, 0)}`;
    if (jato) {
      return {
        ...base, ...comum, estreitamento: 0.5, turbulencia: turbulento ? 'depois' : 'nenhuma',
        legenda: (turbulento ? `Reynolds de ${n(r.reynolds)} na saída do estreitamento (${vezesLimite}): o jato se desfaz em redemoinhos.` : `Reynolds de ${n(r.reynolds)}: abaixo de ${RE_JATO}, mesmo na saída do estreitamento o fluxo continua laminar.`) + ESCALA_LOG,
      };
    }
    return {
      ...base, ...comum, estreitamento: 1, turbulencia: turbulento ? 'toda' : 'nenhuma',
      legenda: (turbulento ? `Reynolds de ${n(r.reynolds)} (${vezesLimite}): o fluxo fica turbulento mesmo no trecho reto, e o perfil achata.` : `Reynolds de ${n(r.reynolds)}: abaixo de ${fmt(RE_RETO, 0)}, o fluxo é laminar, em camadas.`) + ESCALA_LOG,
    };
  }
  // Com números: um vaso reto, com a largura do raio e a velocidade calculada
  const turbulento = r.regime === 'turbulento';
  return {
    ...base, estreitamento: 1, calibre: calibreDoRaio(v.raio), ritmo: ritmoDaVelocidade(r.velocidade),
    turbulencia: turbulento ? 'toda' : 'nenhuma', forca: turbulento ? forcaDoReynolds(r.reynolds, RE_RETO) : undefined,
    legenda: (turbulento ? `Reynolds de ${n(r.reynolds)}: o fluxo fica turbulento no vaso inteiro.` : `Velocidade média de ${n(r.velocidade * 100)} cm/s e Reynolds de ${n(r.reynolds)}: fluxo laminar, com o perfil parabólico da lei de Poiseuille.`) + ESCALA_LOG,
  };
}

const RELATIVO = { modo: 'relativo' };
const ABSOLUTO = { modo: 'absoluto' };
const eModo = (valor) => ({ campo: 'modo', valor });
const eFormato = (valor) => ({ campo: 'formato', valor });

export const circulacao = {
  id: 'circulacao',
  titulo: 'Física da circulação',
  disciplina: 'Biofísica',
  descricao: 'Mexa no raio do vaso e veja a resistência e o fluxo mudarem pela lei de Poiseuille. Comece pelo modo relativo; o modo com números serve para os exercícios.',
  icone: '<path d="M3 7c4 0 6-2 9-2s5 2 9 2M3 17c4 0 6 2 9 2s5-2 9-2"/><path d="M6 12h10m-3-3 3 3-3 3"/>',
  gruposNaMesmaLinha: true,
  grupos: [
    {
      campos: [{
        id: 'modo', rotulo: 'Modo',
        escolha: [{ id: 'relativo', rotulo: 'Relativo (% do normal)' }, { id: 'absoluto', rotulo: 'Com números' }, { id: 'estenose', rotulo: 'Estenose' }, { id: 'reynolds', rotulo: 'Laminar ou turbulento' }, { id: 'laplace', rotulo: 'Laplace (parede)' }],
      }],
    },
    {
      titulo: 'O vaso, comparado ao normal',
      mostrarSe: eModo('relativo'),
      campos: [
        { id: 'raioRel', rotulo: 'Raio', unidade: '% do normal', min: 5, max: 150, dica: '50', deslizante: {} },
        { id: 'comprimentoRel', rotulo: 'Comprimento', unidade: '% do normal', min: 10, max: 500, opcional: true, dica: '100', deslizante: { log: true } },
      ],
    },
    {
      titulo: 'O vaso',
      mostrarSe: eModo('absoluto'),
      campos: [
        { id: 'pressao', rotulo: 'Diferença de pressão (ΔP)', unidade: 'mmHg', min: 0.001, max: 300, dica: '10', deslizante: { log: true } },
        {
          id: 'raio', rotulo: 'Raio',
          unidades: [{ id: 'mm', rotulo: 'mm' }, { id: 'um', rotulo: 'µm', de: (x) => x * 1000, para: (x) => x / 1000 }],
          min: 0.001, max: 20, dica: '3', dicaBase: 3, deslizante: { log: true },
        },
        { id: 'comprimento', rotulo: 'Comprimento', unidade: 'cm', min: 0.01, max: 200, dica: '10', deslizante: { log: true } },
        { id: 'paralelo', rotulo: 'Vasos iguais em paralelo', min: 1, max: 1e11, inteiro: true, opcional: true, dica: '1' },
      ],
    },
    {
      titulo: 'A estenose',
      mostrarSe: eModo('estenose'),
      campos: [
        { id: 'velocidade', rotulo: 'Velocidade antes do estreitamento', unidade: 'm/s', min: 0.05, max: 3, dica: '1', deslizante: {} },
        { id: 'diametro', rotulo: 'Diâmetro antes', unidade: 'mm', min: 1, max: 40, dica: '20' },
        { id: 'diametroEstreito', rotulo: 'Diâmetro no trecho estreito', unidade: 'mm', min: 0.5, max: 40, dica: '10', deslizante: { log: true } },
      ],
    },
    {
      titulo: 'O trecho',
      mostrarSe: eModo('reynolds'),
      campos: [
        { id: 'local', rotulo: 'Onde', escolha: [{ id: 'reto', rotulo: 'Trecho reto' }, { id: 'jato', rotulo: 'Bifurcação ou saída de estenose' }] },
        {
          id: 'velocidadeRe', rotulo: 'Velocidade',
          unidades: [{ id: 'ms', rotulo: 'm/s' }, { id: 'cms', rotulo: 'cm/s', de: (x) => x * 100, para: (x) => x / 100 }],
          min: 0.001, max: 10, dica: '0,2', dicaBase: 0.2, deslizante: { log: true },
        },
        { id: 'diametroRe', rotulo: 'Diâmetro', unidade: 'mm', min: 0.005, max: 40, dica: '25', deslizante: { log: true } },
      ],
    },
    {
      titulo: 'A parede',
      mostrarSe: eModo('laplace'),
      campos: [
        { id: 'formato', rotulo: 'Onde', escolha: [{ id: 'vaso', rotulo: 'Vaso' }, { id: 'coracao', rotulo: 'Coração' }, { id: 'alveolo', rotulo: 'Alvéolo' }] },
        { id: 'pressaoLp', rotulo: 'Pressão', unidade: 'mmHg', min: 1, max: 300, dica: '100', deslizante: {}, mostrarSe: eFormato(['vaso', 'coracao']) },
        { id: 'raioLp', rotulo: 'Raio', unidade: 'mm', min: 0.001, max: 60, dica: '12,5', deslizante: { log: true }, mostrarSe: eFormato(['vaso', 'coracao']) },
        { id: 'espessura', rotulo: 'Espessura da parede', unidade: 'mm', min: 2, max: 30, dica: '10', deslizante: {}, mostrarSe: eFormato('coracao') },
        { id: 'tensaoSup', rotulo: 'Tensão superficial', unidade: 'mN/m', min: 1, max: 75, dica: '20', deslizante: {}, mostrarSe: eFormato('alveolo') },
        { id: 'raioAlv', rotulo: 'Raio do alvéolo', unidade: 'µm', min: 10, max: 300, dica: '100', deslizante: {}, mostrarSe: eFormato('alveolo') },
      ],
    },
    {
      titulo: 'O sangue',
      mostrarSe: eModo(['relativo', 'absoluto', 'reynolds']),
      campos: [
        { id: 'hematocrito', rotulo: 'Hematócrito', unidade: '%', min: 5, max: 80, opcional: true, dica: '45' },
        { id: 'viscosidade', rotulo: 'Viscosidade', unidade: 'mPa·s', min: 0.5, max: 20, opcional: true, dica: '3,5', mostrarSe: eModo(['absoluto', 'reynolds']) },
      ],
    },
  ],
  inicial: { ...RELATIVO, raioRel: 50 },
  exemplosPor: 'modo', // só os exemplos do modo escolhido
  saibaMais: {
    titulo: 'Saiba mais: o que as contas não contam',
    secoes: [
      {
        titulo: 'Poiseuille',
        paragrafos: [
          'A lei vale para um tubo rígido, longo e reto, com fluxo constante e laminar de um fluido newtoniano (viscosidade fixa). O sangue no corpo não é nada disso à risca:',
          'Os vasos são elásticos e mudam de raio com a pressão; o coração bombeia em pulsos, e não de forma constante; acima do limite de Reynolds o fluxo deixa de ser laminar; e bifurcações e curvas gastam pressão a mais.',
          'O sangue não é newtoniano: fica mais viscoso quando corre devagar (as hemácias se empilham, em "rouleaux") e menos quando corre rápido. Nos vasos finos, abaixo de uns 300 µm, as hemácias correm pelo centro e a viscosidade aparente cai (efeito Fåhræus-Lindqvist), até uns 5 a 7 µm; nos capilares mais estreitos ela volta a subir, porque as hemácias precisam se deformar para passar.',
          'Mesmo assim, a ideia central vale: o raio pesa na quarta potência, e é por isso que as arteríolas controlam a resistência e o fluxo de cada órgão.',
        ],
      },
      {
        titulo: 'Continuidade e Bernoulli',
        paragrafos: [
          'A continuidade (A₁v₁ = A₂v₂) vale sempre que o sangue não sai do vaso no caminho: o sangue é praticamente incompressível.',
          'O Bernoulli simplificado (ΔP = 4v²) ignora o atrito e a aceleração de cada batimento. Funciona bem para jatos rápidos e curtos, como numa valva estreita. Parte da pressão perdida no estreitamento volta logo depois (recuperação de pressão), e por isso o gradiente do eco pode sair maior que o medido no cateterismo.',
        ],
      },
      {
        titulo: 'Reynolds',
        paragrafos: [
          'Os limites (cerca de 2.000 num trecho reto, 200 a 400 em bifurcações e estenoses) vêm de tubos com fluxo constante e são faixas, não números exatos.',
          'No corpo, o fluxo é pulsátil: no pico da sístole a aorta passa de 2.000 por um instante curto demais para a turbulência se formar por completo. Por isso a calculadora usa a velocidade média nos exemplos de vasos normais.',
        ],
      },
      {
        titulo: 'Laplace',
        paragrafos: [
          'A lei supõe parede fina e formato perfeito, de cilindro ou de esfera. O ventrículo não é nem um nem outro, e a parede é grossa: σ = P·r/2h é uma aproximação que serve para comparar situações (antes e depois da hipertrofia), e não para medir o estresse exato.',
          'No pulmão, os alvéolos não ficam soltos: um apoia o outro pelas paredes que dividem (interdependência), o que também ajuda a não colabar. E a tensão do surfactante não é fixa: cai quando o alvéolo encolhe, e é esse o truque que estabiliza os pequenos.',
        ],
      },
      {
        titulo: 'O tubo animado',
        paragrafos: [
          'É uma ilustração: a largura do tubo e a velocidade das partículas estão em escala logarítmica, para caber do capilar à aorta, e a aceleração no trecho estreito para em 9 vezes. A forma do perfil, o sentido das mudanças e onde a turbulência começa seguem as contas.',
        ],
      },
    ],
  },
  // Resultados conferidos em circulacao.test.js
  exemplos: [
    { nome: 'Raio pela metade', valores: { ...RELATIVO, raioRel: 50 } },
    { nome: 'Vasoconstrição de 10%', valores: { ...RELATIVO, raioRel: 90 } },
    { nome: 'Policitemia', valores: { ...RELATIVO, raioRel: 100, hematocrito: 60 } },
    { nome: 'Anemia', valores: { ...RELATIVO, raioRel: 100, hematocrito: 25 } },
    { nome: 'Carótida', valores: { ...ABSOLUTO, pressao: 0.5, raio: 3, comprimento: 10, viscosidade: 3.5 } },
    { nome: 'Arteríola', valores: { ...ABSOLUTO, pressao: 10, raio: 0.015, comprimento: 0.15, viscosidade: 3.5 } },
    { nome: 'Leito capilar', valores: { ...ABSOLUTO, pressao: 6, raio: 0.003, comprimento: 0.05, viscosidade: 3.5, paralelo: 5e9 } },
    // A via de saída do ventrículo esquerdo tem uns 20 mm, com o sangue a cerca de 1 m/s no pico da sístole.
    // Moderada: 3,4 m/s e 1,13 cm²; grave: 4,9 m/s e 0,64 cm² (as duas coerentes pela velocidade e pela área)
    { nome: 'Estenose aórtica moderada', valores: { modo: 'estenose', velocidade: 1.1, diametro: 21, diametroEstreito: 12 } },
    { nome: 'Estenose aórtica grave', valores: { modo: 'estenose', velocidade: 1, diametro: 20, diametroEstreito: 9 } },
    // Reynolds: velocidades médias (na aorta, o pico da sístole passa de 2.000 por um instante curto demais
    // para a turbulência se formar). A medida da pressão é ilustrativa: um jato de cerca de 2 m/s por uma
    // luz de 2 mm, com o manguito entre a sistólica e a diastólica.
    { nome: 'Aorta em repouso', valores: { modo: 'reynolds', velocidadeRe: 0.2, diametroRe: 25, local: 'reto', viscosidade: 3.5 } },
    { nome: 'Sopro da anemia', valores: { modo: 'reynolds', velocidadeRe: 0.35, diametroRe: 25, local: 'reto', hematocrito: 20 } },
    { nome: 'Estenose de carótida', valores: { modo: 'reynolds', velocidadeRe: 2.5, diametroRe: 3, local: 'jato', viscosidade: 3.5 } },
    { nome: 'Braquial sem manguito', valores: { modo: 'reynolds', velocidadeRe: 0.12, diametroRe: 4, local: 'reto', viscosidade: 3.5 } },
    { nome: 'Medida da pressão', valores: { modo: 'reynolds', velocidadeRe: 2.2, diametroRe: 2, local: 'jato', viscosidade: 3.5 } },
    // Laplace: aorta com PAM de 100 mmHg; aneurisma de 6 cm; capilar com 25 mmHg e 3 µm; ventrículo normal
    // 120/25/10, na hipertensão 180 mmHg com parede de 14 mm, dilatado 110 mmHg, 35 mm e 8 mm;
    // alvéolo médio de 100 µm (Guyton: cerca de 4 cmH₂O com surfactante)
    { nome: 'Aorta normal', valores: { modo: 'laplace', formato: 'vaso', pressaoLp: 100, raioLp: 12.5 } },
    { nome: 'Aneurisma de aorta', valores: { modo: 'laplace', formato: 'vaso', pressaoLp: 100, raioLp: 30 } },
    { nome: 'Capilar', valores: { modo: 'laplace', formato: 'vaso', pressaoLp: 25, raioLp: 0.003 } },
    { nome: 'Hipertrofia na hipertensão', valores: { modo: 'laplace', formato: 'coracao', pressaoLp: 180, raioLp: 25, espessura: 14 } },
    { nome: 'Ventrículo dilatado', valores: { modo: 'laplace', formato: 'coracao', pressaoLp: 110, raioLp: 35, espessura: 8 } },
    { nome: 'Alvéolo com surfactante', valores: { modo: 'laplace', formato: 'alveolo', tensaoSup: 20, raioAlv: 100 } },
    { nome: 'Prematuro sem surfactante', valores: { modo: 'laplace', formato: 'alveolo', tensaoSup: 50, raioAlv: 50 } },
  ],
  calcular: (valores) => calcularCirculacao(valores),
  grafico: (valores) => graficoCirculacao(valores),
  visual: { criar: criarTubo2D, spec: (valores, resultado) => tuboCirculacao(valores, resultado) },
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 14.',
    'Pries AR, Neuhaus D, Gaehtgens P. Blood viscosity in tube flow: dependence on diameter and hematocrit. Am J Physiol. 1992;263(6 Pt 2):H1770-8.',
    'Ku DN. Blood flow in arteries. Annu Rev Fluid Mech. 1997;29:399-434.',
    'Grossman W, Jones D, McLaurin LP. Wall stress and patterns of hypertrophy in the human left ventricle. J Clin Invest. 1975;56(1):56-64.',
    'Otto CM, Nishimura RA, Bonow RO, et al. 2020 ACC/AHA guideline for the management of patients with valvular heart disease. Circulation. 2021;143(5):e72-e227.',
    'Klabunde RE. Cardiovascular physiology concepts. 3. ed. Filadélfia: Wolters Kluwer; 2021.',
  ],
};
