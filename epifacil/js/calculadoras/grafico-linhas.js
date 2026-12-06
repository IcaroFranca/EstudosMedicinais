// Gráfico de linhas em SVG que se redesenha a cada tecla (calculadoras com controle deslizante:
// potencial de membrana, e depois cinética enzimática e lei de Poiseuille). Desenha na largura real
// do quadro, com eixo x linear ou logarítmico, uma série principal, linhas de referência
// tracejadas, o ponto dos valores atuais e uma linha-guia com os valores ao passar o mouse.
//
// spec = {
//   titulo, descricao?,
//   x: { rotulo, min, max, log? }, y: { rotulo, unidade? , min?, max? },
//   series: [{ nome, pontos: [[x, y], …], tipo: 'principal' | 'referencia' }],
//   marcador?: { x, y, rotulo },      // os valores de agora
//   formatarX?(x), formatarY?(y)        // textos do eixo e da dica
// }

import { animarSpec } from './transicao.js';

// Local (e não o de estrutura.js) porque a estrutura importa este arquivo
const fmt = (x, casas) => x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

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

const ALTURA = 280;
const M = { cima: 14, direita: 16, baixo: 40, esquerda: 54 };

// Passo "redondo" para o eixo: 1, 2 ou 5 vezes uma potência de 10
function passoRedondo(amplitude, divisoes = 5) {
  const bruto = amplitude / divisoes;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
}

// Marcas do eixo log: 1, 2, 5, 10, 20, 50… dentro do intervalo
function marcasLog(min, max) {
  const marcas = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= min * 0.999 && v <= max * 1.001) marcas.push(v);
    }
  }
  return marcas;
}

const textoPadrao = (v) => fmt(v, Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0);

/** Cria o cartão do gráfico. Devolve { elemento, desenhar(spec | null) }. */
export function criarGraficoLinhas() {
  const titulo = el('h2', 'grafico-titulo');
  const descricao = el('p', 'grafico-descricao');
  const legenda = el('ul', 'grafico-legenda');
  const quadro = el('div', 'grafico-quadro');
  const dica = el('div', 'grafico-dica');
  dica.hidden = true;
  dica.setAttribute('role', 'status');
  quadro.append(dica);
  const elemento = el('section', 'cartao calc-grafico');
  elemento.hidden = true;
  elemento.append(titulo, descricao, legenda, quadro);

  let atual = null;
  let largura = 0;
  let desenhado = null; // o spec do último quadro (com a faixa do eixo y fixada), para a transição
  let parar = () => {};

  // Ao trocar de exemplo ou de modo ({ animar: true }), as curvas, o ponto e o eixo deslizam do
  // desenho antigo para o novo (transicao.js); ao digitar ou arrastar, o desenho segue direto
  function desenhar(spec, { animar = false } = {}) {
    parar();
    const anterior = elemento.hidden ? null : desenhado;
    atual = spec;
    elemento.hidden = !spec;
    if (!spec) { desenhado = null; return; }
    titulo.textContent = spec.titulo;
    descricao.textContent = spec.descricao ?? '';
    descricao.hidden = !spec.descricao;
    legenda.replaceChildren(...spec.series.map((s) => {
      const li = el('li');
      li.append(el('span', `grafico-amostra ${s.tipo === 'referencia' ? 'referencia' : 'principal'}`), s.nome);
      return li;
    }), ...(spec.marcador ? [(() => { const li = el('li'); li.append(el('span', 'grafico-amostra ponto'), spec.marcador.rotulo); return li; })()] : []));
    largura = Math.max(280, Math.round(quadro.clientWidth || 640));
    const f = faixaY(spec);
    const alvo = { ...spec, _faixa: { min: f.min, max: f.max }, _passo: String(f.passo) };
    const quadroDe = (s) => {
      desenhado = s;
      const antigo = quadro.querySelector('svg');
      const novo = montar(s, largura, dica);
      if (antigo) antigo.replaceWith(novo); else quadro.prepend(novo);
    };
    if (animar && anterior) parar = animarSpec(anterior, alvo, quadroDe);
    else quadroDe(alvo);
  }

  // Quadro mudou de largura (girar o celular, abrir a sidebar): redesenha
  let espera = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(espera);
    espera = requestAnimationFrame(() => {
      if (atual && Math.abs(Math.round(quadro.clientWidth) - largura) > 4) desenhar(atual);
    });
  }).observe(quadro);

  return { elemento, desenhar };
}

// Faixa do eixo y (redonda), à parte para a transição misturar a antiga com a nova
function faixaY(spec) {
  const ey = spec.y;
  const todos = spec.series.flatMap((s) => s.pontos.map((p) => p[1])).concat(spec.marcador ? [spec.marcador.y] : []);
  const passo = passoRedondo((ey.max ?? Math.max(...todos)) - (ey.min ?? Math.min(...todos)) || 1);
  return { min: ey.min ?? Math.floor(Math.min(...todos) / passo) * passo, max: ey.max ?? Math.ceil(Math.max(...todos) / passo) * passo, passo };
}

function montar(spec, LARGURA, dica) {
  const { x: ex, y: ey } = spec;
  const fx = spec.formatarX ?? textoPadrao;
  const fy = spec.formatarY ?? textoPadrao;
  // Na transição, a faixa vem misturada (_faixa) e o passo da grade é o do desenho novo (_passo, em
  // texto para não ser misturado e virar um passo quebrado)
  const { min: yMin, max: yMax, passo } = spec._faixa ?? faixaY(spec);
  const passoY = spec._passo ? Number(spec._passo) : passo;
  const larguraUtil = LARGURA - M.esquerda - M.direita;
  const alturaUtil = ALTURA - M.cima - M.baixo;
  const px = ex.log
    ? (v) => M.esquerda + ((Math.log10(v) - Math.log10(ex.min)) / (Math.log10(ex.max) - Math.log10(ex.min))) * larguraUtil
    : (v) => M.esquerda + ((v - ex.min) / (ex.max - ex.min)) * larguraUtil;
  const deX = ex.log
    ? (p) => 10 ** (Math.log10(ex.min) + ((p - M.esquerda) / larguraUtil) * (Math.log10(ex.max) - Math.log10(ex.min)))
    : (p) => ex.min + ((p - M.esquerda) / larguraUtil) * (ex.max - ex.min);
  const py = (v) => M.cima + (1 - (v - yMin) / (yMax - yMin)) * alturaUtil;

  const raiz = svg('svg', { viewBox: `0 0 ${LARGURA} ${ALTURA}`, class: 'grafico-svg', role: 'img' });
  raiz.setAttribute('aria-label', `${spec.titulo}. ${spec.descricao ?? ''}`);

  // Grade e eixos (recessivos)
  for (let v = yMin; v <= yMax + 1e-9; v += passoY) {
    const y = py(v);
    raiz.append(svg('line', { x1: M.esquerda, x2: LARGURA - M.direita, y1: y, y2: y, class: Math.abs(v) < 1e-9 ? 'grafico-zero' : 'grafico-grade' }));
    const t = svg('text', { x: M.esquerda - 8, y: y + 4, class: 'grafico-eixo', 'text-anchor': 'end' });
    t.textContent = fy(v);
    raiz.append(t);
  }
  const marcasX = ex.log ? marcasLog(ex.min, ex.max) : (() => {
    const p = passoRedondo(ex.max - ex.min);
    const m = [];
    for (let v = Math.ceil(ex.min / p) * p; v <= ex.max + 1e-9; v += p) m.push(v);
    return m;
  })();
  // Em telas estreitas, menos rótulos no eixo x
  const cabe = Math.max(2, Math.floor(larguraUtil / 44));
  const pulo = Math.ceil(marcasX.length / cabe);
  marcasX.forEach((v, i) => {
    const x = px(v);
    raiz.append(svg('line', { x1: x, x2: x, y1: M.cima, y2: ALTURA - M.baixo, class: 'grafico-grade' }));
    if (i % pulo) return;
    const t = svg('text', { x, y: ALTURA - M.baixo + 16, class: 'grafico-eixo', 'text-anchor': 'middle' });
    t.textContent = fx(v);
    raiz.append(t);
  });
  const rx = svg('text', { x: M.esquerda + larguraUtil / 2, y: ALTURA - 6, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle' });
  rx.textContent = ex.rotulo;
  const ry = svg('text', { x: 12, y: M.cima + alturaUtil / 2, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle', transform: `rotate(-90 12 ${M.cima + alturaUtil / 2})` });
  ry.textContent = ey.rotulo;
  raiz.append(rx, ry);

  // Séries: referências primeiro, a principal por cima
  const ordem = [...spec.series].sort((a, b) => (a.tipo === 'referencia' ? -1 : 0) - (b.tipo === 'referencia' ? -1 : 0));
  const recorte = svg('clipPath', { id: `recorte-${Math.random().toString(36).slice(2)}` });
  recorte.append(svg('rect', { x: M.esquerda, y: M.cima, width: larguraUtil, height: alturaUtil }));
  raiz.append(recorte);
  for (const s of ordem) {
    const d = s.pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)},${py(y).toFixed(1)}`).join('');
    raiz.append(svg('path', { d, class: `grafico-linha ${s.tipo === 'referencia' ? 'referencia' : 'principal'}`, 'clip-path': `url(#${recorte.id})` }));
  }

  // Ponto de agora, com um anel da cor do fundo para destacar das linhas
  if (spec.marcador && spec.marcador.x >= ex.min && spec.marcador.x <= ex.max) {
    raiz.append(svg('circle', { cx: px(spec.marcador.x), cy: py(spec.marcador.y), r: 6, class: 'grafico-ponto' }));
  }

  // Linha-guia e dica ao passar o mouse (o alvo é a área toda do gráfico)
  const guia = svg('line', { y1: M.cima, y2: ALTURA - M.baixo, class: 'grafico-guia', visibility: 'hidden' });
  const alvo = svg('rect', { x: M.esquerda, y: M.cima, width: larguraUtil, height: alturaUtil, class: 'grafico-alvo' });
  raiz.append(guia, alvo);
  const valorEm = (pontos, x) => {
    for (let i = 1; i < pontos.length; i++) {
      const [x0, y0] = pontos[i - 1];
      const [x1, y1] = pontos[i];
      if (x >= x0 && x <= x1) {
        const t = ex.log ? (Math.log10(x) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0)) : (x - x0) / (x1 - x0);
        return y0 + t * (y1 - y0);
      }
    }
    return null;
  };
  alvo.addEventListener('pointermove', (e) => {
    const caixa = raiz.getBoundingClientRect();
    const p = ((e.clientX - caixa.left) / caixa.width) * LARGURA;
    const x = deX(Math.min(Math.max(p, M.esquerda), LARGURA - M.direita));
    guia.setAttribute('x1', px(x));
    guia.setAttribute('x2', px(x));
    guia.setAttribute('visibility', 'visible');
    const linhas = spec.series.map((s) => {
      const v = valorEm(s.pontos, x);
      return v == null ? null : `${s.nome}: ${fy(v)}${ey.unidade ? ` ${ey.unidade}` : ''}`;
    }).filter(Boolean);
    dica.replaceChildren(el('strong', null, `${ex.rotulo}: ${fx(x)}`), ...linhas.map((l) => el('span', null, l)));
    dica.hidden = false;
    const xTela = (px(x) / LARGURA) * caixa.width;
    dica.style.left = `${Math.min(Math.max(xTela, 90), caixa.width - 90)}px`;
  });
  alvo.addEventListener('pointerleave', () => {
    guia.setAttribute('visibility', 'hidden');
    dica.hidden = true;
  });
  return raiz;
}
