// Modelo 3D da calculadora de osmolaridade: a aquaporina-1, o canal de água das hemácias e do túbulo
// proximal, com a fila de água em cada um dos quatro poros. O arquivo fica em public/moleculas/,
// tirado do PDB (domínio público). A água anda no sentido que a tonicidade do plasma manda.

import { fmt } from './estrutura.js';
import { OSM_CELULA, osmEfetiva, classificarTonicidade } from './osmolaridade-calculo.js';

const COR = { a: '#6f9fc8', b: '#a3c0dc', npa: '#f2b705', arR: '#e07b39', agua: '#29a3e0' };
const RAIO_AGUA = 0.95;

// A estrutura é da aquaporina bovina, numerada 2 a mais que a humana (Asn78 aqui é a Asn76 humana)
const NPA = [78, 79, 80, 194, 195, 196];
const AR_R = [58, 182, 191, 197];
const HUMANA = (resi) => resi - 2;
const CADEIAS = ['A', 'B', 'C', 'D'];
const NOTA_NPA = 'Motivo NPA (Asn-Pro-Ala), no meio do poro. As duas asparaginas viram a água e impedem que um H⁺ passe pulando de água em água.';
const NOTAS_AR_R = {
  58: 'Fenilalanina do filtro ar/R: a parede hidrofóbica do ponto mais estreito do poro.',
  182: 'Histidina do filtro ar/R, no ponto mais estreito do poro (2,8 Å, o tamanho de uma água).',
  191: 'Cisteína perto do filtro ar/R: o mercúrio se liga aqui e fecha o poro.',
  197: 'Arginina do filtro ar/R: a carga positiva repele H⁺ e outros cátions.',
};
const notas = Object.fromEntries(CADEIAS.flatMap((cadeia) => [
  ...NPA.map((resi) => [`${cadeia}:${resi}`, `${NOTA_NPA} (${HUMANA(resi)} na humana.)`]),
  ...AR_R.map((resi) => [`${cadeia}:${resi}`, `${NOTAS_AR_R[resi]} (${HUMANA(resi)} na humana.)`]),
]));

const aquaporina = {
  id: 'aquaporina',
  nome: 'Aquaporina-1',
  cadeias: { A: '1', B: '2', C: '3', D: '4' },
  nomes: { HOH: 'Água no poro' },
  notas: { HOH: 'As águas passam em fila única: o poro só cabe uma de cada vez.', ...notas },
  estados: [
    {
      id: 'tetramero', rotulo: 'Aquaporina-1 com água nos poros', arquivo: '/moleculas/aquaporina.pdb',
      texto: 'As quatro subunidades ficam lado a lado na membrana, e cada uma tem o seu próprio poro: são quatro poros, não um no meio como no canal de K⁺. Fora da célula fica em cima.',
    },
  ],
  vistas: [
    { rotulo: 'Inteira', foco: null },
    { rotulo: 'Um poro', foco: { within: { distance: 8, sel: { chain: 'A', resn: 'HOH' } } } },
  ],
  legenda: [
    { cor: COR.a, texto: 'Subunidades 1 e 3' },
    { cor: COR.b, texto: 'Subunidades 2 e 4' },
    { cor: COR.npa, texto: 'Motivo NPA (meio do poro)' },
    { cor: COR.arR, texto: 'Filtro ar/R (ponto mais estreito)' },
    { cor: COR.agua, texto: 'Água em fila no poro' },
  ],
  desenhar(viewer) {
    const cores = { A: COR.a, B: COR.b, C: COR.a, D: COR.b };
    for (const [cadeia, cor] of Object.entries(cores)) viewer.setStyle({ chain: cadeia, hetflag: false }, { cartoon: { color: cor, opacity: 0.6 } });
    viewer.addStyle({ resi: NPA, resn: ['ASN'], hetflag: false }, { stick: { radius: 0.22, colorscheme: 'yellowCarbon' } });
    viewer.addStyle({ resi: AR_R, hetflag: false, not: { atom: ['C', 'N', 'O'] } }, { stick: { radius: 0.22, color: COR.arR } });
    viewer.setStyle({ resn: 'HOH' }, { sphere: { radius: RAIO_AGUA, color: COR.agua } });
    // De lado (a membrana na horizontal, fora da célula em cima)
    viewer.rotate(-90, 'x');
    rotularLados(viewer);
    return null;
  },
  aoReagir: desenharFluxo,
  afastar: 0.8, // a câmera abre um pouco mais longe, para caber os rótulos de cima e de baixo
  texto: [
    'A membrana de lipídios deixa passar pouca água. Nas hemácias e no túbulo proximal do rim, quem faz a água atravessar rápido é a aquaporina-1: cada poro deixa passar uns três bilhões de moléculas de água por segundo.',
    'A água anda em fila única, uma molécula de cada vez. No ponto mais estreito, o filtro ar/R (aromático/arginina), o poro tem 2,8 Å, o diâmetro de uma água: moléculas maiores, como o glicerol e a ureia, não passam pela aquaporina-1.',
    'O H⁺ também não passa, apesar de a água passar. Na água comum, o H⁺ anda pulando de uma molécula para a outra; no meio do poro, as duas asparaginas do motivo NPA viram a água que está ali, e a fila perde o arranjo que o pulo exige. A arginina do filtro ar/R, com carga positiva, ainda repele os cátions. Por isso a aquaporina mexe na água sem mexer no pH.',
    'A aquaporina não empurra a água: ela só abre o caminho. Quem decide o sentido é a diferença de tonicidade entre o plasma e o citoplasma. A animação mostra o fluxo líquido; mesmo em equilíbrio, a água passa nos dois sentidos o tempo todo, na mesma medida.',
    'A aquaporina-1 foi descoberta nas hemácias por Peter Agre, que ganhou o Nobel de Química de 2003 (dividido com Roderick MacKinnon, do canal de K⁺). Este cristal é da aquaporina bovina, quase igual à humana: a numeração dos resíduos aqui é 2 a mais.',
  ],
  credito: 'Estrutura PDB 1J4N: Sui H et al., Nature. 2001;414:872-8. Dados do Protein Data Bank (rcsb.org), domínio público.',
};

const ESTILO_ROTULO = { fontSize: 12, fontColor: 'white', backgroundColor: '#0a1830', backgroundOpacity: 0.75, borderThickness: 0, inFront: true };

// Centro do tetrâmero (x, y) e as alturas de cima e de baixo
function ladosDoTetramero(viewer) {
  const atomos = viewer.getModel()?.selectedAtoms({ hetflag: false }) ?? [];
  if (!atomos.length) return null;
  const zs = atomos.map((a) => a.z);
  return {
    x: atomos.reduce((s, a) => s + a.x, 0) / atomos.length,
    y: atomos.reduce((s, a) => s + a.y, 0) / atomos.length,
    topo: Math.max(...zs), base: Math.min(...zs),
  };
}

// "Fora da célula" em cima e "Dentro da célula" embaixo, no meio do tetrâmero
function rotularLados(viewer) {
  const l = ladosDoTetramero(viewer);
  if (!l) return;
  viewer.addLabel('Fora da célula (plasma)', { ...ESTILO_ROTULO, position: { x: l.x, y: l.y, z: l.topo + 4 } });
  viewer.addLabel('Dentro da célula', { ...ESTILO_ROTULO, position: { x: l.x, y: l.y, z: l.base - 4 } });
}

const osm = (x) => `${fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1)} mOsm/L`;

/** O que os valores dizem sobre a água na aquaporina: o sentido do fluxo pela tonicidade. */
export function reagirAOsmolaridade(v) {
  if (v.na == null || v.glicose == null) return null;
  const efetiva = osmEfetiva(v.na, v.glicose);
  const tom = classificarTonicidade(efetiva);
  const base = {
    molecula: 'aquaporina', titulo: 'Agora, na aquaporina', cor: COR.agua,
    diferenca: efetiva - OSM_CELULA, tonicidade: tom,
    destaque: { rotulo: 'Tonicidade do plasma', valor: osm(efetiva) },
    conta: `dentro da célula ≈ ${OSM_CELULA} mOsm/L`,
  };
  if (tom === 'hipotonica') {
    return {
      ...base, selo: { texto: '↓ Água entra', tom: 'entra' },
      frases: ['O plasma está mais diluído que o citoplasma: a água entra na célula pelas aquaporinas, e a célula incha. Numa hemácia, se passar do limite, ela estoura (hemólise).'],
    };
  }
  if (tom === 'hipertonica') {
    const frases = ['O plasma está mais concentrado que o citoplasma: a água sai da célula pelas aquaporinas, e a célula murcha. A hemácia fica crenada.'];
    if (v.glicose > 250) frases.push('Quem puxa a água aqui é também a glicose alta: ela não entra na célula sem insulina, então conta para a tonicidade.');
    return { ...base, selo: { texto: '↑ Água sai', tom: 'sai' }, frases };
  }
  const frases = ['Plasma e citoplasma com a mesma tonicidade: a água passa nos dois sentidos na mesma medida, sem fluxo líquido.'];
  const ureiaAlta = (v.ureia != null && v.ureia > 100) || (v.ureia == null && v.bun != null && v.bun > 47);
  if (ureiaAlta) frases.push('A ureia alta não muda isso: ela não passa pela aquaporina-1, mas atravessa a membrana por transportadores próprios e fica igual dos dois lados, sem puxar água.');
  return { ...base, selo: { texto: 'Em equilíbrio', tom: 'equilibrio' }, frases };
}

// Fila de água em cada poro: as águas do cristal marcam a trilha, que continua para fora da proteína
// nas duas pontas. Com fluxo líquido, a fila desliza no sentido da tonicidade, mais rápido quanto
// maior a diferença; em equilíbrio, fica parada. É ilustração: a água de verdade passa a bilhões
// por segundo. Com "reduzir movimento", ficam as águas do cristal e o rótulo.
const fila = { quadro: 0, viewer: null, formas: [], rotulo: null, trilhas: null, sentido: 0, velocidade: 0, inicio: 0 };
const ESPACO = 3.2; // Å entre uma água e a seguinte na fila

function limparFormas(viewer) {
  for (const s of fila.formas) { try { viewer.removeShape(s); } catch { /* saiu com o modelo */ } }
  fila.formas = [];
}

// Uma trilha por poro: as águas do cristal em ordem, com entrada e saída fora da proteína
function trilhasDosPoros(viewer) {
  const modelo = viewer.getModel();
  if (!modelo) return [];
  return CADEIAS.map((cadeia) => {
    const aguas = modelo.selectedAtoms({ chain: cadeia, resn: 'HOH' }).slice().sort((a, b) => a.z - b.z);
    if (aguas.length < 2) return null;
    const pontos = aguas.map((a) => ({ x: a.x, y: a.y, z: a.z }));
    pontos.unshift({ ...pontos[0], z: pontos[0].z - 14 });
    pontos.push({ ...pontos.at(-1), z: pontos.at(-1).z + 16 });
    // Comprimento acumulado, para andar pela trilha em Å
    const acumulado = [0];
    for (let i = 1; i < pontos.length; i++) {
      const [p, q] = [pontos[i - 1], pontos[i]];
      acumulado.push(acumulado[i - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
    }
    return { pontos, acumulado, total: acumulado.at(-1) };
  }).filter(Boolean);
}

function pontoNaTrilha(t, d) {
  let i = 1;
  while (i < t.acumulado.length - 1 && t.acumulado[i] < d) i++;
  const [p, q] = [t.pontos[i - 1], t.pontos[i]];
  const f = (d - t.acumulado[i - 1]) / (t.acumulado[i] - t.acumulado[i - 1] || 1);
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f };
}

// Esconde as águas do cristal enquanto a fila animada está na tela (só muda o estilo quando precisa)
function mostrarAguasDoCristal(viewer, mostrar) {
  const atomo = viewer.getModel()?.selectedAtoms({ resn: 'HOH' })[0];
  if (!atomo || !!atomo.style?.sphere === mostrar) return;
  viewer.setStyle({ resn: 'HOH' }, mostrar ? { sphere: { radius: RAIO_AGUA, color: COR.agua } } : {});
}

function pararFila() {
  cancelAnimationFrame(fila.quadro);
  fila.quadro = 0;
  if (fila.viewer) limparFormas(fila.viewer);
}

function desenharFluxo(viewer, reacao) {
  limparFormas(viewer);
  if (fila.rotulo) { try { viewer.removeLabel(fila.rotulo); } catch { /* idem */ } fila.rotulo = null; }
  fila.viewer = viewer;
  if (!reacao) { pararFila(); mostrarAguasDoCristal(viewer, true); viewer.render(); return; }
  fila.trilhas = trilhasDosPoros(viewer);
  const texto = reacao.tonicidade === 'hipotonica' ? '↓ Água entra na célula' : reacao.tonicidade === 'hipertonica' ? '↑ Água sai da célula' : 'Água em equilíbrio';
  // Acima do "Fora da célula", para não cobrir os poros nem sair pela lateral
  const lados = ladosDoTetramero(viewer);
  if (lados) fila.rotulo = viewer.addLabel(texto, { ...ESTILO_ROTULO, position: { x: lados.x, y: lados.y, z: lados.topo + 10 } });
  const parada = reacao.tonicidade === 'normal' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (parada || !fila.trilhas.length) {
    pararFila();
    mostrarAguasDoCristal(viewer, true);
    viewer.render();
    return;
  }
  // Entra: de fora (em cima) para dentro; sai: de dentro para fora. De 3 a 12 Å/s, até 60 mOsm/L de diferença
  fila.sentido = reacao.tonicidade === 'hipotonica' ? -1 : 1;
  fila.velocidade = 3 + 9 * Math.min(1, Math.abs(reacao.diferenca) / 60);
  mostrarAguasDoCristal(viewer, false);
  if (!fila.quadro) { fila.inicio = performance.now(); fila.quadro = requestAnimationFrame(passoDaFila); }
}

function passoDaFila(agora) {
  fila.quadro = requestAnimationFrame(passoDaFila);
  const { viewer, trilhas, sentido, velocidade } = fila;
  if (!viewer || !trilhas?.length) return;
  // Só desenha com o 3D na tela
  const r = viewer.getCanvas?.()?.getBoundingClientRect();
  if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return;
  const desloc = ((((agora - fila.inicio) / 1000) * velocidade) % ESPACO) * sentido;
  limparFormas(viewer);
  for (const t of trilhas) {
    for (let d = ((desloc % ESPACO) + ESPACO) % ESPACO; d <= t.total; d += ESPACO) {
      // Aparece numa ponta e some na outra
      const alfa = Math.min(1, d / 5, (t.total - d) / 5);
      if (alfa <= 0.03) continue;
      fila.formas.push(viewer.addSphere({ center: pontoNaTrilha(t, d), radius: RAIO_AGUA, color: COR.agua, alpha: alfa }));
    }
  }
  viewer.render();
}

export const moleculasOsmolaridade = {
  reagir: (valores) => reagirAOsmolaridade(valores),
  titulo: 'Em 3D',
  descricao: 'A aquaporina-1, o canal por onde a água entra e sai das hemácias. Gire com o mouse ou o dedo.',
  moleculas: [aquaporina],
};
