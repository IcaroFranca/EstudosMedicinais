// Física da circulação (Biofísica, 1º ano). Este é o bloco da lei de Poiseuille: a resistência de
// um vaso, R = 8ηL / (πr⁴), e o fluxo, Q = ΔP / R. Dois modos:
//   relativo (o principal): "raio a 50% → fluxo a 6,25%", sem unidades do SI, como a prova cobra;
//   com números: ΔP em mmHg, raio em mm, comprimento em cm e viscosidade em mPa·s (= cP).
// A viscosidade pode sair do hematócrito, e há vasos iguais em paralelo (o leito capilar).
// O Reynolds fica no modo com números, porque precisa da velocidade de verdade.
// O modo estenose é o da continuidade (A₁v₁ = A₂v₂) e do Bernoulli simplificado (ΔP = 4v²), a conta
// que o ecocardiograma usa para estimar o gradiente de uma estenose valvar.

import { fmt } from './estrutura.js';

const MMHG = 133.322;      // Pa
const DENSIDADE = 1060;    // kg/m³, sangue
const RE_BIFURCACAO = 200; // a partir daqui, turbulência em bifurcações e estenoses (Guyton)
const RE_TUBO_RETO = 2000; // a partir daqui, turbulência mesmo num tubo reto e liso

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

/** 'laminar' (< 200), 'bifurcacoes' (200 a 2.000) ou 'turbulento' (> 2.000). */
export function regime(reynolds) {
  if (reynolds < RE_BIFURCACAO) return 'laminar';
  if (reynolds <= RE_TUBO_RETO) return 'bifurcacoes';
  return 'turbulento';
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
  const tipo = regime(r.reynolds);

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
  const textoRegime = {
    laminar: `Abaixo de ${RE_BIFURCACAO}: fluxo laminar. O sangue corre em camadas, mais rápido no centro e parado junto à parede, e não faz barulho.`,
    bifurcacoes: `Entre ${RE_BIFURCACAO} e ${fmt(RE_TUBO_RETO, 0)}: laminar nos trechos retos, mas já pode virar turbulento nas bifurcações e logo depois de uma estenose, onde a parede muda de direção.`,
    turbulento: `Acima de ${fmt(RE_TUBO_RETO, 0)}: fluxo turbulento, com redemoinhos mesmo num vaso reto. A turbulência faz vibrar a parede, e é isso que se ouve como sopro no estetoscópio.`,
  }[tipo];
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
    detalhe: `Resistência de ${n(r.resistenciaTotal)} mmHg·min/mL${paralelo > 1 ? ` (${fmt(paralelo, 0)} vasos em paralelo)` : ''}; fluxo ${{ laminar: 'laminar', bifurcacoes: 'laminar, com risco de turbulência nas bifurcações', turbulento: 'turbulento' }[tipo]} (Reynolds ${n(r.reynolds)}).`,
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

export function calcularCirculacao(v) {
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

const RELATIVO = { modo: 'relativo' };
const ABSOLUTO = { modo: 'absoluto' };
const eModo = (valor) => ({ campo: 'modo', valor });

export const circulacao = {
  id: 'circulacao',
  titulo: 'Física da circulação',
  disciplina: 'Biofísica · 1º ano',
  descricao: 'Mexa no raio do vaso e veja a resistência e o fluxo mudarem pela lei de Poiseuille. Comece pelo modo relativo; o modo com números serve para os exercícios.',
  icone: '<path d="M3 7c4 0 6-2 9-2s5 2 9 2M3 17c4 0 6 2 9 2s5-2 9-2"/><path d="M6 12h10m-3-3 3 3-3 3"/>',
  grupos: [
    {
      campos: [{
        id: 'modo', rotulo: 'Modo',
        escolha: [{ id: 'relativo', rotulo: 'Relativo (% do normal)' }, { id: 'absoluto', rotulo: 'Com números' }, { id: 'estenose', rotulo: 'Estenose' }],
      }],
    },
    {
      titulo: 'O vaso, comparado ao normal',
      mostrarSe: eModo('relativo'),
      campos: [
        { id: 'raioRel', rotulo: 'Raio', unidade: '% do normal', min: 5, max: 150, dica: '50', deslizante: {} },
        { id: 'comprimentoRel', rotulo: 'Comprimento', unidade: '% do normal', min: 10, max: 500, opcional: true, dica: '100' },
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
      titulo: 'O sangue',
      mostrarSe: eModo(['relativo', 'absoluto']),
      campos: [
        { id: 'hematocrito', rotulo: 'Hematócrito', unidade: '%', min: 5, max: 80, opcional: true, dica: '45' },
        { id: 'viscosidade', rotulo: 'Viscosidade', unidade: 'mPa·s', min: 0.5, max: 20, opcional: true, dica: '3,5', mostrarSe: eModo('absoluto') },
      ],
    },
  ],
  inicial: { ...RELATIVO, raioRel: 50 },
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
  ],
  calcular: (valores) => calcularCirculacao(valores),
  grafico: (valores) => graficoCirculacao(valores),
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 14.',
    'Pries AR, Neuhaus D, Gaehtgens P. Blood viscosity in tube flow: dependence on diameter and hematocrit. Am J Physiol. 1992;263(6 Pt 2):H1770-8.',
    'Ku DN. Blood flow in arteries. Annu Rev Fluid Mech. 1997;29:399-434.',
    'Otto CM, Nishimura RA, Bonow RO, et al. 2020 ACC/AHA guideline for the management of patients with valvular heart disease. Circulation. 2021;143(5):e72-e227.',
    'Klabunde RE. Cardiovascular physiology concepts. 3. ed. Filadélfia: Wolters Kluwer; 2021.',
  ],
};
