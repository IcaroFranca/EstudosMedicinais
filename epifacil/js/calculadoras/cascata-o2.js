// Cascata do O₂ em SVG (fisiologia respiratória): a pressão de O₂ caindo em degraus, do ar ao sangue
// arterial. Cada degrau tem um motivo: o vapor d'água nas vias aéreas, o CO₂ no alvéolo e o gradiente
// alvéolo-arterial. A cascata normal fica tracejada atrás, e a queda que explica a hipoxemia aparece
// em destaque. Ao trocar de exemplo, desliza do desenho antigo para o novo (transicao.js).
//
// spec = {
//   titulo, descricao?,
//   degraus: [{ rotulo, valor }],             // em mmHg, na ordem da cascata
//   referencia?: [valor, …],                 // a cascata normal, nos mesmos degraus
//   quedas: [{ rotulo, destaque? }],          // entre um degrau e o seguinte (degraus.length − 1)
//   legenda
// }

import { animarSpec } from './transicao.js';

const fmt = (x, casas = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const n = (x) => fmt(x, Math.abs(x) < 100 && Math.round(x * 10) % 10 ? 1 : 0);

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const el = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};

const ALTURA = 300;
const M = { cima: 24, direita: 12, baixo: 40, esquerda: 50 };

function passoRedondo(amplitude, divisoes = 5) {
  const bruto = amplitude / divisoes;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
}

// Topo do eixo y (redondo), calculado à parte para a transição misturar o antigo com o novo.
// O passo da grade vai em texto (_passo), para não ser misturado e virar um passo quebrado.
function comEixo(spec) {
  const maior = Math.max(...spec.degraus.map((d) => d.valor), ...(spec.referencia ?? [])) * 1.1;
  const passo = passoRedondo(maior);
  return { ...spec, yMax: Math.ceil(maior / passo) * passo, _passo: String(passo) };
}

export function criarCascataO2() {
  const titulo = el('h2', 'grafico-titulo');
  const descricao = el('p', 'grafico-descricao');
  const chaves = el('ul', 'grafico-legenda');
  const quadro = el('div', 'grafico-quadro');
  const legenda = el('p', 'tubo-legenda');
  const elemento = el('section', 'cartao calc-grafico calc-cascata');
  elemento.hidden = true;
  elemento.append(titulo, descricao, chaves, quadro, legenda);

  let spec = null;
  let largura = 0;
  let desenhado = null; // o spec do último quadro (com yMax), de onde parte a próxima transição
  let parar = () => {};

  function montar(s = comEixo(spec)) {
    desenhado = s;
    largura = Math.max(280, Math.round(quadro.clientWidth || 640));
    const { degraus, referencia, quedas, yMax } = s;
    const passoY = Number(s._passo);
    const larguraUtil = largura - M.esquerda - M.direita;
    const alturaUtil = ALTURA - M.cima - M.baixo;
    const coluna = larguraUtil / degraus.length;
    const folga = Math.min(14, coluna * 0.12);
    const x0 = (i) => M.esquerda + i * coluna + folga;
    const x1 = (i) => M.esquerda + (i + 1) * coluna - folga;
    const py = (p) => M.cima + (1 - p / yMax) * alturaUtil;
    // Escada: cada degrau é uma linha na coluna dele; as verticais ligam um ao seguinte
    const escada = (valores) => valores.map((v, i) => `${i ? `L${x0(i).toFixed(1)},${py(valores[i - 1]).toFixed(1)}L` : 'M'}${x0(i).toFixed(1)},${py(v).toFixed(1)}L${x1(i).toFixed(1)},${py(v).toFixed(1)}`).join('');

    const raiz = svg('svg', { viewBox: `0 0 ${largura} ${ALTURA}`, class: 'grafico-svg', role: 'img' });
    raiz.setAttribute('aria-label', `${spec.titulo}. ${degraus.map((d) => `${d.rotulo}: ${n(d.valor)} mmHg`).join('; ')}. ${spec.legenda ?? ''}`);
    for (let p = 0; p <= yMax + 1e-9; p += passoY) {
      raiz.append(svg('line', { x1: M.esquerda, x2: largura - M.direita, y1: py(p), y2: py(p), class: p === 0 ? 'grafico-zero' : 'grafico-grade' }));
      const t = svg('text', { x: M.esquerda - 8, y: py(p) + 4, class: 'grafico-eixo', 'text-anchor': 'end' });
      t.textContent = fmt(p);
      raiz.append(t);
    }
    const ry = svg('text', { x: 12, y: M.cima + alturaUtil / 2, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle', transform: `rotate(-90 12 ${M.cima + alturaUtil / 2})` });
    ry.textContent = 'Pressão de O₂ (mmHg)';
    raiz.append(ry);
    degraus.forEach((d, i) => {
      const t = svg('text', { x: (x0(i) + x1(i)) / 2, y: ALTURA - M.baixo + 18, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle' });
      t.textContent = d.rotulo;
      raiz.append(t);
    });

    if (referencia) raiz.append(svg('path', { d: escada(referencia), class: 'grafico-linha referencia' }));

    // Quedas: a vertical entre dois degraus, com o tamanho e o motivo; a que explica a hipoxemia em destaque
    raiz.append(svg('path', { d: escada(degraus.map((d) => d.valor)), class: 'grafico-linha principal' }));
    quedas.forEach((q, i) => {
      const de = degraus[i].valor;
      const para = degraus[i + 1].valor;
      const x = x0(i + 1);
      if (q.destaque) raiz.append(svg('line', { x1: x, x2: x, y1: py(de), y2: py(para), class: 'cascata-queda-destaque' }));
      // Queda curta: o rótulo vai à esquerda da vertical, embaixo do degrau de cima; longa: à direita, no meio
      const curta = py(para) - py(de) < 24;
      const t = svg('text', curta
        ? { x: x - 6, y: py(de) + 14, class: `cascata-queda${q.destaque ? ' destaque' : ''}`, 'text-anchor': 'end' }
        : { x: x + 7, y: (py(de) + py(para)) / 2 + 4, class: `cascata-queda${q.destaque ? ' destaque' : ''}` });
      t.textContent = `−${n(de - para)} ${q.rotulo}`;
      raiz.append(t);
    });
    // O valor de cada degrau na ponta direita dele, longe dos rótulos das quedas
    degraus.forEach((d, i) => {
      const t = svg('text', { x: x1(i), y: py(d.valor) - 7, class: 'cascata-valor', 'text-anchor': 'end' });
      t.textContent = n(d.valor);
      raiz.append(t);
    });

    const antigo = quadro.querySelector('svg');
    if (antigo) antigo.replaceWith(raiz); else quadro.append(raiz);
  }

  let espera = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(espera);
    espera = requestAnimationFrame(() => {
      if (spec && Math.abs(Math.round(quadro.clientWidth) - largura) > 4) montar();
    });
  }).observe(quadro);

  function desenhar(novo, { animar = false } = {}) {
    parar();
    const anterior = elemento.hidden ? null : desenhado;
    spec = novo;
    elemento.hidden = !spec;
    if (!spec) { desenhado = null; return; }
    titulo.textContent = spec.titulo;
    descricao.textContent = spec.descricao ?? '';
    descricao.hidden = !spec.descricao;
    legenda.textContent = spec.legenda ?? '';
    chaves.replaceChildren(...[
      ['principal', 'Esta pessoa'],
      ...(spec.referencia ? [['referencia', 'Normal (ar ambiente, nível do mar)']] : []),
      ...(spec.quedas.some((q) => q.destaque) ? [['destaque', 'A queda que explica a hipoxemia']] : []),
    ].map(([classe, texto]) => {
      const li = el('li');
      li.append(el('span', `grafico-amostra ${classe}`), texto);
      return li;
    }));
    const alvo = comEixo(spec);
    if (animar && anterior) parar = animarSpec(anterior, alvo, montar);
    else montar(alvo);
  }

  return { elemento, desenhar };
}
