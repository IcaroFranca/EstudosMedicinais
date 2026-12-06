// Modelos 3D da calculadora de ácido-base: a hemoglobina (efeito Bohr) e a anidrase carbônica
// (CO₂ + H₂O ⇌ H⁺ + HCO₃⁻). Os arquivos ficam em public/moleculas/, tirados do PDB (domínio público).

import { fmt } from './estrutura.js';

const COR = {
  alfa1: '#c8574b', beta1: '#3d6db0', alfa2: '#eba79f', beta2: '#a2bde3',
  bohr: '#f2b705', o2: '#e53935', ferro: '#b8651b', zinco: '#8e7cc3', agua: '#4fc3f7', his: '#2e9e5b', ponte: '#f2b705',
};

const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** O par de átomos mais próximo entre duas seleções (para medir e ligar com tracejado). */
function maisProximos(modelo, selA, selB) {
  let melhor = null;
  for (const a of modelo.selectedAtoms(selA)) {
    for (const b of modelo.selectedAtoms(selB)) {
      const d = distancia(a, b);
      if (!melhor || d < melhor.d) melhor = { a, b, d };
    }
  }
  return melhor;
}

function tracejado(viewer, par, cor) {
  viewer.addCylinder({
    start: { x: par.a.x, y: par.a.y, z: par.a.z }, end: { x: par.b.x, y: par.b.y, z: par.b.z },
    radius: 0.07, color: cor, dashed: true, dashLength: 0.25, gapLength: 0.2,
  });
}

function rotulo(viewer, texto, atomo) {
  viewer.addLabel(texto, {
    position: { x: atomo.x, y: atomo.y, z: atomo.z }, inFront: true,
    fontSize: 11, fontColor: 'white', backgroundColor: '#0a1830', backgroundOpacity: 0.75, borderThickness: 0,
  });
}

const hemoglobina = {
  id: 'hemoglobina',
  nome: 'Hemoglobina',
  cadeias: { A: 'α₁', B: 'β₁', C: 'α₂', D: 'β₂' },
  notas: {
    Fe: 'É aqui que o O₂ se liga.',
    HEM: 'Leva o ferro que segura o O₂. Cada cadeia tem um.',
    OXY: 'Preso ao ferro do heme.',
    'B:146': 'Efeito Bohr: com o pH baixo, faz ponte salina com o Asp94β e segura o estado T.',
    'D:146': 'Efeito Bohr: com o pH baixo, faz ponte salina com o Asp94β e segura o estado T.',
    'B:94': 'Recebe a ponte salina da His146β no estado T.',
    'D:94': 'Recebe a ponte salina da His146β no estado T.',
  },
  estados: [
    {
      id: 'T', rotulo: 'Desoxi · estado T', arquivo: '/moleculas/hemoglobina-desoxi.pdb',
      texto: 'Sem O₂ nos hemes. É o estado favorecido por H⁺, CO₂ e 2,3-BPG, que é o que acontece nos tecidos.',
    },
    {
      id: 'R', rotulo: 'Oxi · estado R', arquivo: '/moleculas/hemoglobina-oxi.pdb',
      texto: 'Com O₂ nos quatro hemes (bolinhas vermelhas). É o estado nos pulmões, onde sai CO₂ e o pH sobe. Compare com o estado T: o par α₂β₂ (cores claras) gira cerca de 15° em relação ao α₁β₁.',
    },
  ],
  vistas: [
    { rotulo: 'Inteira', foco: null },
    { rotulo: 'His146β e Asp94β', foco: { within: { distance: 7, sel: { chain: 'B', resi: [94, 146] } } } },
    { rotulo: 'Um heme', foco: { within: { distance: 5, sel: { chain: 'B', resn: 'HEM' } } } },
  ],
  legenda: [
    { cor: COR.alfa1, texto: 'Cadeia α₁' },
    { cor: COR.beta1, texto: 'Cadeia β₁' },
    { cor: COR.alfa2, texto: 'Cadeia α₂' },
    { cor: COR.beta2, texto: 'Cadeia β₂' },
    { cor: COR.ferro, texto: 'Heme, com o ferro no centro' },
    { cor: COR.o2, texto: 'O₂ ligado ao ferro (só no estado R)' },
    { cor: COR.bohr, texto: 'His146β e Asp94β (efeito Bohr)' },
  ],
  desenhar(viewer) {
    const cores = { A: COR.alfa1, B: COR.beta1, C: COR.alfa2, D: COR.beta2 };
    for (const [cadeia, cor] of Object.entries(cores)) viewer.setStyle({ chain: cadeia, hetflag: false }, { cartoon: { color: cor, opacity: 0.92 } });
    viewer.setStyle({ resn: 'HEM' }, { stick: { radius: 0.18, colorscheme: 'orangeCarbon' } });
    viewer.addStyle({ resn: 'HEM', elem: 'Fe' }, { sphere: { radius: 0.75, color: COR.ferro } });
    viewer.setStyle({ resn: 'OXY' }, { sphere: { radius: 0.62, color: COR.o2 } });
    const bohr = { chain: ['B', 'D'], resi: [94, 146], hetflag: false };
    viewer.addStyle({ ...bohr, not: { atom: ['C', 'N', 'O'] } }, { stick: { radius: 0.24, colorscheme: 'yellowCarbon' } });

    // Ponte salina His146β–Asp94β: a distância entre o anel da histidina e o carboxilato do aspartato
    const modelo = viewer.getModel();
    let medida = null;
    for (const cadeia of ['B', 'D']) {
      const par = maisProximos(modelo, { chain: cadeia, resi: 146, atom: ['ND1', 'NE2'] }, { chain: cadeia, resi: 94, atom: ['OD1', 'OD2'] });
      if (!par) continue;
      tracejado(viewer, par, COR.ponte);
      if (cadeia === 'B') {
        medida = par.d;
        const meio = { x: (par.a.x + par.b.x) / 2, y: (par.a.y + par.b.y) / 2, z: (par.a.z + par.b.z) / 2 };
        rotulo(viewer, `His146β ··· Asp94β  ${fmt(par.d, 1)} Å`, meio);
      }
    }
    if (medida == null) return null;
    return medida < 4
      ? `His146β e Asp94β estão a ${fmt(medida, 1)} Å: perto o bastante para a ponte salina, que segura a proteína no estado T.`
      : `His146β e Asp94β estão a ${fmt(medida, 1)} Å: longe demais para a ponte salina, que só existe no estado T.`;
  },
  texto: [
    'A hemoglobina tem quatro cadeias, duas α e duas β, cada uma com um heme: é o ferro do heme que segura o O₂.',
    'Efeito Bohr: quando o sangue fica mais ácido (mais H⁺) ou com mais CO₂, como no músculo em exercício, a hemoglobina solta o O₂ com mais facilidade. A curva de dissociação desvia para a direita.',
    'Parte disso acontece na His146β, o último aminoácido da cadeia β. Com o pH baixo ela ganha um próton e faz uma ponte salina com o Asp94β, o que trava a proteína no estado T, que segura menos O₂. Troque o estado e veja a distância entre os dois mudar.',
    'Na gasometria: na acidemia a hemoglobina entrega mais O₂ ao tecido; na alcalemia, como na hiperventilação, ela segura o O₂ e entrega menos.',
  ],
  credito: 'Estruturas PDB 2DN2 (desoxi) e 2DN1 (oxi): Park SY et al., J Mol Biol. 2006;360:690-701. Dados do Protein Data Bank (rcsb.org), domínio público.',
};

const anidrase = {
  id: 'anidrase',
  nome: 'Anidrase carbônica',
  nomes: { HOH: 'Água ligada ao zinco' },
  notas: {
    ZN: 'Ajuda a água a perder um H⁺; o OH⁻ que sobra ataca o CO₂.',
    HOH: 'Vira OH⁻ e ataca o carbono do CO₂.',
    CO2: 'O substrato, ao lado do zinco, pronto para virar HCO₃⁻.',
    'X:94': 'Uma das três histidinas que prendem o zinco.',
    'X:96': 'Uma das três histidinas que prendem o zinco.',
    'X:119': 'Uma das três histidinas que prendem o zinco.',
  },
  estados: [
    {
      id: 'co2', rotulo: 'Com CO₂ no sítio ativo', arquivo: '/moleculas/anidrase-carbonica.pdb',
      texto: 'Esta estrutura foi cristalizada com o CO₂ já no sítio ativo, ao lado da água presa ao zinco, pronto para a reação.',
    },
  ],
  vistas: [
    { rotulo: 'Inteira', foco: null },
    { rotulo: 'Sítio ativo', foco: { within: { distance: 9, sel: { resn: 'ZN' } } } },
  ],
  legenda: [
    { cor: '#9fb3cc', texto: 'Proteína (anidrase carbônica II)' },
    { cor: COR.zinco, texto: 'Zinco (Zn²⁺)' },
    { cor: COR.his, texto: 'His94, His96 e His119, que prendem o zinco' },
    { cor: COR.agua, texto: 'Água ligada ao zinco' },
    { cor: '#909090', texto: 'CO₂ (carbono cinza, oxigênios vermelhos)' },
  ],
  desenhar(viewer) {
    viewer.setStyle({ hetflag: false }, { cartoon: { color: '#9fb3cc', opacity: 0.85 } });
    const his = { resi: [94, 96, 119], hetflag: false };
    viewer.addStyle({ ...his, not: { atom: ['C', 'N', 'O'] } }, { stick: { radius: 0.22, colorscheme: 'greenCarbon' } });
    viewer.setStyle({ resn: 'ZN' }, { sphere: { radius: 0.9, color: COR.zinco } });
    viewer.setStyle({ resn: 'HOH' }, { sphere: { radius: 0.45, color: COR.agua } });
    viewer.setStyle({ resn: 'CO2' }, { stick: { radius: 0.2 }, sphere: { scale: 0.28 } });

    const modelo = viewer.getModel();
    const zn = modelo.selectedAtoms({ resn: 'ZN' })[0];
    if (!zn) return null;
    for (const resi of [94, 96, 119]) {
      const par = maisProximos(modelo, { resn: 'ZN' }, { resi, atom: ['ND1', 'NE2'], hetflag: false });
      if (par) tracejado(viewer, par, COR.zinco);
    }
    const agua = maisProximos(modelo, { resn: 'ZN' }, { resn: 'HOH' });
    if (agua) tracejado(viewer, agua, COR.zinco);
    rotulo(viewer, 'Zn²⁺', zn);
    const co2 = modelo.selectedAtoms({ resn: 'CO2', atom: 'C' })[0];
    if (co2) rotulo(viewer, 'CO₂', co2);
    return co2 ? `O carbono do CO₂ está a ${fmt(distancia(co2, zn), 1)} Å do zinco.` : null;
  },
  texto: [
    'A anidrase carbônica faz a reação CO₂ + H₂O ⇌ H₂CO₃ ⇌ H⁺ + HCO₃⁻. Sozinha ela é lenta; com a enzima, cada molécula converte cerca de um milhão de CO₂ por segundo.',
    'É essa reação que está por trás da equação de Henderson-Hasselbalch do passo 1: o termo 0,03 × pCO₂ é o CO₂ dissolvido no plasma (em mmol/L), que a enzima transforma em H⁺ e bicarbonato.',
    'No sítio ativo, o zinco fica preso a três histidinas e a uma molécula de água. Ele ajuda a água a perder um H⁺, e o OH⁻ que sobra ataca o carbono do CO₂, formando o HCO₃⁻.',
    'A enzima está nas hemácias, onde o CO₂ dos tecidos vira bicarbonato para chegar ao pulmão, e no túbulo renal, onde ajuda a reabsorver o bicarbonato. Por isso a acetazolamida, que bloqueia a enzima, causa acidose metabólica hiperclorêmica: o bicarbonato se perde na urina.',
  ],
  credito: 'Estrutura PDB 2VVA: Domsic JF et al., J Biol Chem. 2008;283:30766-71. Dados do Protein Data Bank (rcsb.org), domínio público.',
};

// Inteiro sem vírgula (40), senão uma casa (46,2)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);

/**
 * O que a gasometria diz sobre as moléculas. Quem decide o estado da hemoglobina é o pH (não o
 * tipo de distúrbio): acidemia favorece o T, alcalemia o R, pH normal não muda nada. O T é o
 * estado favorecido nos tecidos, não o do paciente: o sangue arterial segue quase todo oxigenado.
 */
export function reagirAGasometria({ ph = null, pco2 = null } = {}, contexto = []) {
  const ids = new Set(contexto.map((c) => c.id).filter(Boolean));
  const hemoglobina = efeitoNaHemoglobina(ph, pco2, ids);
  // Com acetazolamida, o cartão abre na anidrase; se o pH estiver alterado, o efeito Bohr
  // continua na caixa (a hemoglobina está na outra aba)
  if (ids.has('acetazolamida')) {
    return {
      molecula: 'anidrase', titulo: hemoglobina ? 'Nesta gasometria' : 'No contexto informado',
      frases: [
        'A acetazolamida bloqueia esta enzima no túbulo proximal. Sem ela, o bicarbonato filtrado não é reabsorvido e se perde na urina: vem a acidose metabólica hiperclorêmica.',
        ...(hemoglobina ? [...hemoglobina.frases, 'Veja o efeito na aba Hemoglobina.'] : []),
      ],
    };
  }
  return hemoglobina;
}

// Efeito do pH (e da pCO₂) na hemoglobina: null com pH normal ou sem pH
function efeitoNaHemoglobina(ph, pco2, ids) {
  if (ph == null) return null;
  if (ph < 7.35) {
    const frases = [`Com pH ${fmt(ph, 2)}, a hemoglobina solta O₂ mais fácil nos tecidos: a acidemia favorece o estado T (efeito Bohr) e a curva de dissociação desvia para a direita. No sangue arterial ela continua quase toda oxigenada, no estado R.`];
    if (pco2 != null && pco2 > 45) frases.push(`A pCO₂ de ${n(pco2)} mmHg reforça o efeito: o CO₂ também se liga à hemoglobina e favorece o estado T.`);
    if (ids.has('cad')) frases.push('Na cetoacidose que dura horas, o 2,3-BPG cai e puxa a curva de volta para a esquerda. Ao corrigir o pH rápido, a curva desvia para a esquerda e a entrega de O₂ aos tecidos piora até o 2,3-BPG se refazer.');
    return { molecula: 'hemoglobina', estado: 'T', rotulo: 'Estado favorecido pela acidemia nos tecidos.', frases };
  }
  if (ph > 7.45) {
    const frases = [`Com pH ${fmt(ph, 2)}, a hemoglobina segura mais o O₂ e entrega menos aos tecidos: a alcalemia favorece o estado R e a curva de dissociação desvia para a esquerda.`];
    if (pco2 != null && pco2 < 35) frases.push(`A pCO₂ baixa, de ${n(pco2)} mmHg, reforça o efeito: com menos CO₂, o estado R fica ainda mais favorecido.`);
    return { molecula: 'hemoglobina', estado: 'R', rotulo: 'Estado favorecido pela alcalemia: mais afinidade pelo O₂.', frases };
  }
  return null;
}

export const moleculasAcidoBase = {
  reagir: reagirAGasometria,
  titulo: 'Em 3D',
  descricao: 'As duas proteínas que ligam a gasometria ao corpo. Gire com o mouse ou o dedo.',
  moleculas: [hemoglobina, anidrase],
};
