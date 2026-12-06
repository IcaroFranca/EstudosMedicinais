// Modelo 3D da calculadora de potencial de membrana: o canal de potássio KcsA, com os íons K⁺ no
// filtro de seletividade. O arquivo fica em public/moleculas/, tirado do PDB (domínio público).

import { fmt } from './estrutura.js';
import { goldman, nernst, EQUILIBRIO } from './potencial-membrana-calculo.js';

const COR = { a: '#7c9cc9', b: '#9fb3cc', c: '#7c9cc9', d: '#9fb3cc', filtro: '#f2b705', ion: '#8e7cc3', agua: '#4fc3f7' };

// O filtro de seletividade é a sequência TVGYG (resíduos 75 a 79) de cada uma das quatro subunidades
const FILTRO = [75, 76, 77, 78, 79];
const notasDoFiltro = Object.fromEntries(['A', 'B', 'C', 'D'].flatMap((cadeia) => FILTRO.map((resi) => [
  `${cadeia}:${resi}`,
  'Parte do filtro de seletividade (TVGYG): os oxigênios das carbonilas fazem o papel da água em volta do K⁺.',
])));

const canal = {
  id: 'canal-k',
  nome: 'Canal de K⁺',
  cadeias: { A: '1', B: '2', C: '3', D: '4' },
  nomes: { K: 'Íon potássio (K⁺)' },
  notas: { K: 'Na fila do poro, os íons K⁺ passam um atrás do outro, separados por água.', ...notasDoFiltro },
  estados: [
    {
      id: 'aberto', rotulo: 'Canal KcsA com K⁺', arquivo: '/moleculas/canal-potassio.pdb',
      texto: 'As quatro subunidades formam o poro no meio. O filtro de seletividade (amarelo) fica na parte de cima, voltada para fora da célula; os íons K⁺ (roxo) passam por ele em fila, com água (azul) entre eles.',
    },
  ],
  vistas: [
    { rotulo: 'Inteiro', foco: null },
    { rotulo: 'Filtro de seletividade', foco: { within: { distance: 6, sel: { resn: 'K' } } } },
  ],
  legenda: [
    { cor: COR.a, texto: 'Subunidades 1 e 3' },
    { cor: COR.b, texto: 'Subunidades 2 e 4' },
    { cor: COR.filtro, texto: 'Filtro de seletividade (TVGYG)' },
    { cor: COR.ion, texto: 'Íons K⁺' },
    { cor: COR.agua, texto: 'Água entre os íons (na animação)' },
  ],
  desenhar(viewer) {
    const cores = { A: COR.a, B: COR.b, C: COR.c, D: COR.d };
    for (const [cadeia, cor] of Object.entries(cores)) viewer.setStyle({ chain: cadeia, hetflag: false }, { cartoon: { color: cor, opacity: 0.9 } });
    viewer.addStyle({ resi: FILTRO, hetflag: false }, { stick: { radius: 0.2, colorscheme: 'yellowCarbon' } });
    viewer.setStyle({ resn: 'K' }, { sphere: { radius: 0.9, color: COR.ion } });
    // De lado (o poro na vertical, a parte de fora em cima), e não olhando de cima para o poro
    viewer.rotate(-90, 'x');
    return null;
  },
  aoReagir: desenharFluxo,
  afastar: 0.8, // a câmera abre um pouco mais longe, para caber a seta acima do poro
  texto: [
    'Em repouso, a membrana deixa passar muito mais K⁺ do que Na⁺, e é por canais como este que o K⁺ vaza para fora. Por isso o potencial de repouso fica perto do E K⁺ calculado pela equação de Nernst.',
    'O canal escolhe o K⁺ e barra o Na⁺, que é menor. No filtro de seletividade, os oxigênios das carbonilas da sequência TVGYG ficam na distância certa para substituir a água que envolve o K⁺; o Na⁺ não encaixa e não perde a água tão fácil.',
    'Como o K⁺ atravessa: no filtro há quatro posições (S1 a S4), e os íons ficam em posições alternadas, S1 e S3 ou S2 e S4, com uma molécula de água entre eles. Quando um íon chega pela cavidade, ele empurra a fila inteira uma posição, e o íon da outra ponta sai do canal (mecanismo de empurrão, ou "knock-on"). Por isso os íons andam em fila única e nunca passam um pelo outro.',
    'No cristal aparecem 7 posições ocupadas ao mesmo tempo porque a estrutura é a média de milhões de canais; em cada canal, de fato, só há uns dois íons no filtro por vez. Enquanto a animação roda, esses íons do cristal ficam escondidos e a fila animada toma o lugar deles.',
    'A animação é ilustrativa: a direção vem da força motriz, e os saltos ficam mais frequentes quanto maior ela é. Os saltos de verdade são muito mais rápidos (cerca de cem milhões de íons por segundo em cada canal), e este cristal foi resolvido com a comporta interna fechada; a animação mostra o canal como se estivesse aberto.',
    'Este é o KcsA, de uma bactéria, o primeiro canal de K⁺ com a estrutura resolvida, que deu o Nobel de Química de 2003 a Roderick MacKinnon. Os canais de K⁺ humanos têm o mesmo filtro.',
  ],
  credito: 'Estrutura PDB 1K4C: Zhou Y et al., Nature. 2001;414:43-8. Dados do Protein Data Bank (rcsb.org), domínio público.',
};

const mv = (x) => `${x < 0 ? '−' : x > 0 ? '+' : ''}${fmt(Math.abs(x), 1)} mV`;

/**
 * Força motriz do K⁺ (Vm − E K⁺) com os valores da calculadora. Positiva: o K⁺ tende a sair
 * (o Vm está acima do E K⁺); negativa: tende a entrar. null se faltar algum valor.
 */
export function forcaMotrizK(v) {
  const campos = ['temp', 'kOut', 'kIn', 'naOut', 'naIn', 'clOut', 'clIn', 'pNa', 'pCl'];
  if (campos.some((c) => v[c] == null)) return null;
  const vm = goldman(v).vm;
  const ek = nernst(1, v.kOut, v.kIn, v.temp);
  return { vm, ek, forca: vm - ek };
}

/** O que os controles dizem sobre o canal: a força motriz do K⁺ e o que ela significa agora. */
export function reagirAoPotencial(v) {
  const f = forcaMotrizK(v);
  if (!f) return null;
  const { vm, ek, forca } = f;
  const base = {
    molecula: 'canal-k', titulo: 'Agora, no canal de K⁺', forca,
    destaque: { rotulo: 'Força motriz do K⁺', valor: mv(forca) },
    conta: `Vm ${mv(vm)} − E K⁺ ${mv(ek)}`,
  };
  if (Math.abs(forca) < EQUILIBRIO) {
    return {
      ...base, selo: { texto: 'Em equilíbrio', tom: 'equilibrio' },
      frases: ['O Vm está praticamente no E K⁺: o K⁺ entra e sai na mesma medida, sem fluxo líquido pelo canal.'],
    };
  }
  if (forca > 0) {
    const frases = ['O Vm está acima do E K⁺, então o K⁺ tende a sair pelo canal.'];
    if (v.pNa > 1) frases.push('É o pico do potencial de ação: a força para o K⁺ sair é enorme, e é essa saída de K⁺ que traz a membrana de volta para o repouso (repolarização).');
    else if (forca < 15) frases.push('A força é pequena: com o K⁺ de fora alto, o E K⁺ sobe e chega perto do Vm. Sai menos K⁺, e a membrana fica despolarizada.');
    return { ...base, selo: { texto: '↑ K⁺ sai', tom: 'sai' }, frases };
  }
  return {
    ...base, selo: { texto: '↓ K⁺ entra', tom: 'entra' },
    frases: ['O Vm está abaixo do E K⁺, então o K⁺ tende a entrar pelo canal.'],
  };
}

// Seta na boca externa do poro: para cima (fora da célula) quando o K⁺ tende a sair, para baixo
// quando tende a entrar; o comprimento acompanha a força motriz. No modelo, fora da célula é +z.
let desenhado = [];
function desenharSeta(viewer, reacao) {
  for (const { forma, rotulo } of desenhado) {
    try { if (forma) viewer.removeShape(forma); if (rotulo) viewer.removeLabel(rotulo); } catch { /* já saiu com o modelo */ }
  }
  desenhado = [];
  if (!reacao || reacao.forca == null) return;
  const ions = viewer.getModel()?.selectedAtoms({ resn: 'K' }) ?? [];
  if (!ions.length) return;
  const x = ions.reduce((s, a) => s + a.x, 0) / ions.length;
  const y = ions.reduce((s, a) => s + a.y, 0) / ions.length;
  // Um pouco acima da proteína, para a ponta aparecer também quando a seta aponta para dentro
  const topo = Math.max(...ions.map((a) => a.z)) + 7;
  const forca = reacao.forca;
  const estilo = { fontSize: 12, fontColor: 'white', backgroundColor: '#0a1830', backgroundOpacity: 0.8, borderThickness: 0, inFront: true };
  if (Math.abs(forca) < EQUILIBRIO) {
    desenhado.push({ rotulo: viewer.addLabel('K⁺ em equilíbrio', { ...estilo, position: { x, y, z: topo + 4 } }) });
    return;
  }
  // De 6 Å (força pequena) a 20 Å (150 mV ou mais, como no pico do potencial de ação)
  const comprimento = 6 + 14 * Math.min(1, Math.abs(forca) / 150);
  const [de, ate] = forca > 0 ? [topo, topo + comprimento] : [topo + comprimento, topo];
  desenhado.push({
    forma: viewer.addArrow({ start: { x, y, z: de }, end: { x, y, z: ate }, radius: 0.9, radiusRatio: 2, mid: 0.75, color: COR.ion }),
    rotulo: viewer.addLabel(`${forca > 0 ? 'K⁺ sai' : 'K⁺ entra'} · ${mv(forca)}`, { ...estilo, position: { x: x + 6, y, z: topo + comprimento / 2 } }),
  });
}

// Fila de íons no filtro (mecanismo de empurrão, "knock-on"): K⁺ e água se alternam nas posições
// do cristal (cavidade, S4 a S1, S0 e a posição externa). A fila fica parada um tempo e então salta
// em conjunto uma posição: quando um íon entra de um lado, os outros andam e um sai do outro lado.
// Em cada instante há íons em posições alternadas (S1 e S3, ou S2 e S4), nunca dois vizinhos. A
// frequência dos saltos acompanha a força motriz; no equilíbrio, a fila fica parada.
// É ilustração: os saltos reais são milhões de vezes mais rápidos, e este cristal tem a comporta
// interna fechada (a animação mostra o canal como se estivesse aberto).
// Com "reduzir movimento", ficam os íons do cristal e a seta parada.
const fila = { quadro: 0, viewer: null, formas: [], rotulo: null, posicoes: null, forca: 0, inicio: 0 };
const DWELL = 0.55; // fração de cada passo em que a fila fica parada nas posições

function limparFormas(viewer) {
  for (const s of fila.formas) { try { viewer.removeShape(s); } catch { /* saiu com o modelo */ } }
  fila.formas = [];
}

function desenharFluxo(viewer, reacao) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { mostrarIonsDoCristal(viewer, true); desenharSeta(viewer, reacao); return; }
  desenharSeta(viewer, null); // tira a seta, se tinha
  limparFormas(viewer);
  if (fila.rotulo) { try { viewer.removeLabel(fila.rotulo); } catch { /* idem */ } fila.rotulo = null; }
  fila.viewer = viewer;
  const ions = (viewer.getModel()?.selectedAtoms({ resn: 'K' }) ?? []).slice().sort((a, b) => a.z - b.z);
  if (!reacao || reacao.forca == null || ions.length < 3) { pararFila(); mostrarIonsDoCristal(viewer, true); return; }
  // As posições do cristal, de dentro (cavidade) para fora, mais uma entrada abaixo e uma saída acima
  const pos = ions.map((a) => ({ x: a.x, y: a.y, z: a.z }));
  fila.posicoes = [{ ...pos[0], z: pos[0].z - 8 }, ...pos, { ...pos.at(-1), z: pos.at(-1).z + 14 }];
  fila.forca = reacao.forca;
  mostrarIonsDoCristal(viewer, false); // a fila animada toma o lugar deles
  const equilibrio = Math.abs(reacao.forca) < EQUILIBRIO;
  const topo = fila.posicoes.at(-1);
  fila.rotulo = viewer.addLabel(equilibrio ? 'K⁺ em equilíbrio' : `${reacao.forca > 0 ? 'K⁺ sai' : 'K⁺ entra'} · ${mv(reacao.forca)}`, {
    fontSize: 12, fontColor: 'white', backgroundColor: '#0a1830', backgroundOpacity: 0.8, borderThickness: 0, inFront: true,
    position: { x: topo.x + 6, y: topo.y, z: topo.z - 6 },
  });
  if (equilibrio) {
    // Parada: íons nas posições alternadas, sem saltar (entram e saem na mesma medida)
    pararFila();
    desenharFila(0);
    return;
  }
  if (!fila.quadro) { fila.inicio = performance.now(); fila.quadro = requestAnimationFrame(passoDaFila); }
}

// Esconde os íons do cristal (7 posições, a média de muitos canais) enquanto a fila animada roda
// (confere no próprio modelo: ao redesenhar, ele volta com os íons à mostra; e mudar o estilo à toa a
// cada passo do controle deslizante faria o 3Dmol refazer a geometria toda)
function mostrarIonsDoCristal(viewer, mostrar) {
  const atomo = viewer.getModel()?.selectedAtoms({ resn: 'K' })[0];
  if (!atomo || !!atomo.style?.sphere === mostrar) return;
  viewer.setStyle({ resn: 'K' }, mostrar ? { sphere: { radius: 0.9, color: COR.ion } } : {});
}

function pararFila() {
  cancelAnimationFrame(fila.quadro);
  fila.quadro = 0;
  if (fila.viewer) limparFormas(fila.viewer);
}

// Posição (x, y, z) num ponto contínuo da trilha (0 = entrada, último = saída)
function pontoNaTrilha(q) {
  const P = fila.posicoes;
  const i = Math.max(0, Math.min(P.length - 2, Math.floor(q)));
  const f = Math.max(0, Math.min(1, q - i));
  return { x: P[i].x + (P[i + 1].x - P[i].x) * f, y: P[i].y + (P[i + 1].y - P[i].y) * f, z: P[i].z + (P[i + 1].z - P[i].z) * f };
}

// Desenha a fila deslocada de "avanco" posições: inteiros = parada; entre eles = no meio do salto
function desenharFila(avanco) {
  const { viewer, posicoes, forca } = fila;
  limparFormas(viewer);
  const ultimo = posicoes.length - 1;
  const sentido = forca >= 0 ? 1 : -1; // sai: de dentro para fora; entra: de fora para dentro
  for (let e = -ultimo - 4; e <= ultimo + 4; e++) {
    const q = sentido > 0 ? e + avanco : ultimo - (e + avanco);
    if (q < 0 || q > ultimo) continue;
    // Aparece na entrada e some na saída (as duas pontas ficam fora da proteína)
    const alfa = Math.min(1, q, ultimo - q);
    if (alfa <= 0.02) continue;
    const ion = ((e % 2) + 2) % 2 === 0;
    fila.formas.push(viewer.addSphere({
      center: pontoNaTrilha(q), radius: ion ? 1.15 : 0.6,
      color: ion ? COR.ion : COR.agua, alpha: ion ? alfa : alfa * 0.8,
    }));
  }
  viewer.render();
}

function passoDaFila(agora) {
  fila.quadro = requestAnimationFrame(passoDaFila);
  const { viewer, posicoes, forca } = fila;
  if (!viewer || !posicoes) return;
  // Só desenha com o 3D na tela
  const r = viewer.getCanvas?.()?.getBoundingClientRect();
  if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return;
  // Um salto a cada 1,6 s com força pequena, até 0,5 s com 150 mV ou mais
  const passo = 1600 - 1100 * Math.min(1, Math.abs(forca) / 150);
  const s = (agora - fila.inicio) / passo;
  const base = Math.floor(s);
  const f = s - base;
  const salto = f < DWELL ? 0 : (() => { const u = (f - DWELL) / (1 - DWELL); return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; })();
  // Volta a zero a cada dois passos (o padrão íon, água, íon se repete), para os números não crescerem
  desenharFila((base % 2) + salto);
}

export const moleculasPotencial = {
  reagir: (valores) => reagirAoPotencial(valores),
  titulo: 'Em 3D',
  descricao: 'O canal por onde o K⁺ vaza na membrana em repouso. Gire com o mouse ou o dedo.',
  moleculas: [canal],
};
