// Modelo 3D da calculadora de potencial de membrana: o canal de potássio KcsA, com os íons K⁺ no
// filtro de seletividade. O arquivo fica em public/moleculas/, tirado do PDB (domínio público).

import { fmt } from './estrutura.js';
import { goldman, nernst, EQUILIBRIO } from './potencial-membrana-calculo.js';

const COR = { a: '#7c9cc9', b: '#9fb3cc', c: '#7c9cc9', d: '#9fb3cc', filtro: '#f2b705', ion: '#8e7cc3' };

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
      texto: 'As quatro subunidades formam o poro no meio. Os íons K⁺ (roxo) estão na fila do filtro de seletividade (amarelo), na parte de cima, voltada para fora da célula.',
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
    'A animação dos íons atravessando o poro é ilustrativa: mostra a direção e, pela velocidade, o tamanho da força motriz. Os íons de verdade passam muito mais rápido, perto de cem milhões por segundo em cada canal.',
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

// Fluxo animado: íons K⁺ atravessando o poro em loop, de dentro para fora quando o K⁺ tende a sair
// e de fora para dentro quando tende a entrar, mais rápidos quanto maior a força motriz. Aparecem e
// somem aos poucos nas pontas do caminho. É ilustração: os íons reais passam milhões de vezes mais
// rápido. Com "reduzir movimento", fica a seta parada.
const fluxo = { quadro: 0, viewer: null, esferas: [], rotulo: null, caminho: null, forca: 0, inicio: 0 };
const ESFERAS = 4;

function limparFluxo(viewer) {
  for (const s of fluxo.esferas) { try { viewer.removeShape(s); } catch { /* saiu com o modelo */ } }
  fluxo.esferas = [];
  if (fluxo.rotulo) { try { viewer.removeLabel(fluxo.rotulo); } catch { /* idem */ } fluxo.rotulo = null; }
}

function desenharFluxo(viewer, reacao) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { desenharSeta(viewer, reacao); return; }
  limparFluxo(viewer);
  desenharSeta(viewer, null); // tira a seta, se tinha
  fluxo.viewer = viewer;
  const ions = viewer.getModel()?.selectedAtoms({ resn: 'K' }) ?? [];
  if (!reacao || reacao.forca == null || !ions.length) { pararFluxo(); return; }
  const x = ions.reduce((s, a) => s + a.x, 0) / ions.length;
  const y = ions.reduce((s, a) => s + a.y, 0) / ions.length;
  const zs = ions.map((a) => a.z);
  // Da cavidade, abaixo do filtro (dentro da célula), até um pouco acima da boca externa (fora)
  fluxo.caminho = { x, y, dentro: Math.min(...zs) - 6, fora: Math.max(...zs) + 18 };
  fluxo.forca = reacao.forca;
  const estilo = { fontSize: 12, fontColor: 'white', backgroundColor: '#0a1830', backgroundOpacity: 0.8, borderThickness: 0, inFront: true };
  const equilibrio = Math.abs(reacao.forca) < EQUILIBRIO;
  fluxo.rotulo = viewer.addLabel(equilibrio ? 'K⁺ em equilíbrio' : `${reacao.forca > 0 ? 'K⁺ sai' : 'K⁺ entra'} · ${mv(reacao.forca)}`,
    { ...estilo, position: { x: x + 6, y, z: fluxo.caminho.fora - 4 } });
  if (equilibrio) { pararFluxo(); return; }
  if (!fluxo.quadro) { fluxo.inicio = performance.now(); fluxo.quadro = requestAnimationFrame(passoDoFluxo); }
}

function pararFluxo() {
  cancelAnimationFrame(fluxo.quadro);
  fluxo.quadro = 0;
  for (const s of fluxo.esferas) { try { fluxo.viewer?.removeShape(s); } catch { /* saiu com o modelo */ } }
  fluxo.esferas = [];
}

function passoDoFluxo(agora) {
  fluxo.quadro = requestAnimationFrame(passoDoFluxo);
  const { viewer, caminho, forca } = fluxo;
  if (!viewer || !caminho) return;
  // Só desenha com o 3D na tela (a página da calculadora aberta e o quadro visível)
  const tela = viewer.getCanvas?.();
  const r = tela?.getBoundingClientRect();
  if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return;
  // Uma volta a cada 4 s com força pequena, até 1,2 s com 150 mV ou mais
  const volta = 4000 - 2800 * Math.min(1, Math.abs(forca) / 150);
  const fase = ((agora - fluxo.inicio) / volta) % 1;
  for (const s of fluxo.esferas) { try { viewer.removeShape(s); } catch { /* saiu com o modelo */ } }
  fluxo.esferas = [];
  for (let i = 0; i < ESFERAS; i++) {
    const p = (fase + i / ESFERAS) % 1;
    const [de, ate] = forca > 0 ? [caminho.dentro, caminho.fora] : [caminho.fora, caminho.dentro];
    const z = de + (ate - de) * p;
    const alfa = Math.min(1, p / 0.15, (1 - p) / 0.15); // aparece e some nas pontas
    fluxo.esferas.push(viewer.addSphere({ center: { x: caminho.x, y: caminho.y, z }, radius: 1.1, color: COR.ion, alpha: alfa }));
  }
  viewer.render();
}

export const moleculasPotencial = {
  reagir: (valores) => reagirAoPotencial(valores),
  titulo: 'Em 3D',
  descricao: 'O canal por onde o K⁺ vaza na membrana em repouso. Gire com o mouse ou o dedo.',
  moleculas: [canal],
};
