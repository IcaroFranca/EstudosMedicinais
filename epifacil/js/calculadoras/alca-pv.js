// Alça pressão-volume do ventrículo esquerdo, em SVG (fisiologia cardiovascular). Sai dos valores da
// calculadora: a largura é o volume sistólico (VDF − VSF), a altura vem da pressão arterial (a valva
// aórtica abre na diastólica, o pico é a sistólica). Uma alça normal tracejada fica atrás para comparar.
// Um ponto percorre a alça no ritmo da FC, com o tempo de cada fase: com a frequência alta, a diástole
// encurta. Só anima com o cartão na tela; com "reduzir movimento", fica sem o ponto.
//
// spec = {
//   titulo, descricao?,
//   alca: { vdf, vsf, pas, pad, pdf?, pesf?, pinicio? },   // volumes em mL, pressões em mmHg
//   referencia?: mesma forma (a alça normal),
//   fc?: bpm (para o ponto que anda),
//   legenda: texto embaixo
// }

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
const fmt = (x, casas = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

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
const M = { cima: 30, direita: 18, baixo: 40, esquerda: 50 };

// Pressões que a calculadora não pede (ilustrativas): enchimento de 5 a 10 mmHg; a valva aórtica
// fecha com cerca de 90% da sistólica (a pressão sistólica final)
export const PDF_PADRAO = 10;
export const PINICIO_PADRAO = 5;
export const FECHAMENTO_AORTICO = 0.9;

/**
 * As quatro fases da alça, cada uma como lista de pontos [volume, pressão], na ordem do ciclo:
 * contração isovolumétrica, ejeção, relaxamento isovolumétrico e enchimento.
 */
export function fasesDaAlca({ vdf, vsf, pas, pad, pdf = PDF_PADRAO, pesf = pas * FECHAMENTO_AORTICO, pinicio = PINICIO_PADRAO }) {
  const N = 40;
  const contracao = [[vdf, pdf], [vdf, pad]];
  // Ejeção: o volume cai rápido no começo; a pressão sobe até a sistólica (perto de 1/3 da ejeção)
  // e cai até a sistólica final, quando a aórtica fecha
  const pico = 0.35;
  const ejecao = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const v = vdf - (vdf - vsf) * (1 - (1 - t) ** 1.6);
    const p = t < pico
      ? pad + (pas - pad) * Math.sin((Math.PI / 2) * (t / pico))
      : pas - (pas - pesf) * (1 - Math.cos((Math.PI / 2) * ((t - pico) / (1 - pico))));
    ejecao.push([v, p]);
  }
  const relaxamento = [[vsf, pesf], [vsf, pinicio]];
  // Enchimento: a pressão sobe devagar e depois mais rápido (a parede fica mais rígida esticada)
  const k = 0.03;
  const enchimento = [];
  const cheio = Math.exp(k * (vdf - vsf)) - 1;
  for (let i = 0; i <= N; i++) {
    const v = vsf + ((vdf - vsf) * i) / N;
    enchimento.push([v, pinicio + ((pdf - pinicio) * (Math.exp(k * (v - vsf)) - 1)) / cheio]);
  }
  return { contracao, ejecao, relaxamento, enchimento };
}

/** Área da alça (mL·mmHg) em joules: o trabalho sistólico de um batimento. 1 mmHg·mL = 1,333 × 10⁻⁴ J. */
export function trabalhoDaAlca(alca) {
  const f = fasesDaAlca(alca);
  const pontos = [...f.contracao, ...f.ejecao, ...f.relaxamento, ...f.enchimento];
  let area = 0;
  for (let i = 0; i < pontos.length; i++) {
    const [x0, y0] = pontos[i];
    const [x1, y1] = pontos[(i + 1) % pontos.length];
    area += x0 * y1 - x1 * y0;
  }
  return (Math.abs(area) / 2) * 1.333e-4;
}

/** Duração de cada fase, em segundos. A sístole encurta pouco com a FC; quem encolhe é a diástole. */
export function temposDoCiclo(fc) {
  const ciclo = 60 / fc;
  const contracao = 0.05;
  const ejecao = Math.max(0.16, 0.27 - 0.0008 * (fc - 75));
  const relaxamento = 0.07;
  const enchimento = Math.max(0.06, ciclo - contracao - ejecao - relaxamento);
  return { contracao, ejecao, relaxamento, enchimento, ciclo: contracao + ejecao + relaxamento + enchimento };
}

// Marca "redonda" para os eixos
function passoRedondo(amplitude, divisoes = 5) {
  const bruto = amplitude / divisoes;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
}

export function criarAlcaPV() {
  const titulo = el('h2', 'grafico-titulo');
  const descricao = el('p', 'grafico-descricao');
  const chaves = el('ul', 'grafico-legenda');
  const quadro = el('div', 'grafico-quadro');
  const legenda = el('p', 'tubo-legenda');
  const elemento = el('section', 'cartao calc-grafico calc-alca');
  elemento.hidden = true;
  elemento.append(titulo, descricao, chaves, quadro, legenda);

  let spec = null;
  let largura = 0;
  let caminho = null;     // [{ fase, pontos em px }], para o ponto que anda
  let ponto = null;
  let quadroAnim = 0;
  let inicio = 0;
  let naTela = false;

  function montar() {
    largura = Math.max(280, Math.round(quadro.clientWidth || 640));
    const { alca, referencia } = spec;
    const todas = [alca, referencia].filter(Boolean);
    const passoX = passoRedondo(Math.max(...todas.map((a) => a.vdf)) * 1.1);
    const xMax = Math.ceil((Math.max(...todas.map((a) => a.vdf)) * 1.08) / passoX) * passoX;
    const passoY = passoRedondo(Math.max(...todas.map((a) => a.pas)) * 1.1);
    const yMax = Math.ceil((Math.max(...todas.map((a) => a.pas)) * 1.08) / passoY) * passoY;
    const larguraUtil = largura - M.esquerda - M.direita;
    const alturaUtil = ALTURA - M.cima - M.baixo;
    const px = (v) => M.esquerda + (v / xMax) * larguraUtil;
    const py = (p) => M.cima + (1 - p / yMax) * alturaUtil;
    const d = (pontos) => pontos.map(([v, p], i) => `${i ? 'L' : 'M'}${px(v).toFixed(1)},${py(p).toFixed(1)}`).join('');

    const raiz = svg('svg', { viewBox: `0 0 ${largura} ${ALTURA}`, class: 'grafico-svg', role: 'img' });
    raiz.setAttribute('aria-label', `${spec.titulo}. ${spec.legenda ?? ''}`);
    for (let p = 0; p <= yMax + 1e-9; p += passoY) {
      raiz.append(svg('line', { x1: M.esquerda, x2: largura - M.direita, y1: py(p), y2: py(p), class: p === 0 ? 'grafico-zero' : 'grafico-grade' }));
      const t = svg('text', { x: M.esquerda - 8, y: py(p) + 4, class: 'grafico-eixo', 'text-anchor': 'end' });
      t.textContent = fmt(p);
      raiz.append(t);
    }
    const cabe = Math.max(2, Math.floor(larguraUtil / 44));
    const marcas = [];
    for (let v = 0; v <= xMax + 1e-9; v += passoX) marcas.push(v);
    const pulo = Math.ceil(marcas.length / cabe);
    marcas.forEach((v, i) => {
      raiz.append(svg('line', { x1: px(v), x2: px(v), y1: M.cima, y2: ALTURA - M.baixo, class: 'grafico-grade' }));
      if (i % pulo) return;
      const t = svg('text', { x: px(v), y: ALTURA - M.baixo + 16, class: 'grafico-eixo', 'text-anchor': 'middle' });
      t.textContent = fmt(v);
      raiz.append(t);
    });
    const rx = svg('text', { x: M.esquerda + larguraUtil / 2, y: ALTURA - 6, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle' });
    rx.textContent = 'Volume do ventrículo (mL)';
    const ry = svg('text', { x: 12, y: M.cima + alturaUtil / 2, class: 'grafico-rotulo-eixo', 'text-anchor': 'middle', transform: `rotate(-90 12 ${M.cima + alturaUtil / 2})` });
    ry.textContent = 'Pressão (mmHg)';
    raiz.append(rx, ry);

    if (referencia) {
      const f = fasesDaAlca(referencia);
      raiz.append(svg('path', { d: `${d([...f.contracao, ...f.ejecao, ...f.relaxamento, ...f.enchimento])}Z`, class: 'grafico-linha referencia' }));
    }
    const f = fasesDaAlca(alca);
    raiz.append(svg('path', { d: `${d([...f.contracao, ...f.ejecao, ...f.relaxamento, ...f.enchimento])}Z`, class: 'alca-area' }));
    raiz.append(svg('path', { d: `${d([...f.contracao, ...f.ejecao, ...f.relaxamento, ...f.enchimento])}Z`, class: 'grafico-linha principal' }));

    // Os quatro momentos das valvas, nos cantos da alça
    const pesf = alca.pesf ?? alca.pas * FECHAMENTO_AORTICO;
    const eventos = [
      { v: alca.vdf, p: alca.pdf ?? PDF_PADRAO, texto: 'mitral fecha', lado: 'direita', dy: 4 },
      { v: alca.vdf, p: alca.pad, texto: 'aórtica abre', lado: 'direita', dy: 4 },
      { v: alca.vsf, p: pesf, texto: 'aórtica fecha', lado: 'esquerda', dy: 4 },
      { v: alca.vsf, p: alca.pinicio ?? PINICIO_PADRAO, texto: 'mitral abre', lado: 'esquerda', dy: 4 },
    ];
    for (const e of eventos) {
      raiz.append(svg('circle', { cx: px(e.v), cy: py(e.p), r: 3.5, class: 'alca-evento' }));
      // Perto da borda, o rótulo vai para o outro lado
      let lado = e.lado;
      if (lado === 'direita' && px(e.v) + 90 > largura) lado = 'esquerda';
      if (lado === 'esquerda' && px(e.v) - 90 < M.esquerda) lado = 'direita';
      const t = svg('text', { x: px(e.v) + (lado === 'direita' ? 8 : -8), y: py(e.p) + e.dy, class: 'alca-rotulo', 'text-anchor': lado === 'direita' ? 'start' : 'end' });
      t.textContent = e.texto;
      raiz.append(t);
    }
    // A largura da alça é o volume sistólico, numa cota acima dela
    const yVs = py(alca.pas) - 12;
    raiz.append(svg('line', { x1: px(alca.vsf), x2: px(alca.vdf), y1: yVs, y2: yVs, class: 'alca-cota' }));
    for (const v of [alca.vsf, alca.vdf]) raiz.append(svg('line', { x1: px(v), x2: px(v), y1: yVs - 4, y2: yVs + 4, class: 'alca-cota' }));
    const tVs = svg('text', { x: (px(alca.vsf) + px(alca.vdf)) / 2, y: yVs - 6, class: 'alca-rotulo', 'text-anchor': 'middle' });
    tVs.textContent = `VS ${fmt(alca.vdf - alca.vsf)} mL`;
    raiz.append(tVs);

    ponto = svg('circle', { r: 6, class: 'grafico-ponto', visibility: 'hidden' });
    raiz.append(ponto);
    caminho = ['contracao', 'ejecao', 'relaxamento', 'enchimento'].map((fase) => ({ fase, pontos: f[fase].map(([v, p]) => [px(v), py(p)]) }));

    const antigo = quadro.querySelector('svg');
    if (antigo) antigo.replaceWith(raiz); else quadro.append(raiz);
  }

  // Posição do ponto num instante do ciclo: cada fase leva o seu tempo, e dentro dela anda por igual
  function posicao(segundos) {
    const tempos = temposDoCiclo(spec.fc);
    let t = segundos % tempos.ciclo;
    for (const { fase, pontos } of caminho) {
      if (t > tempos[fase]) { t -= tempos[fase]; continue; }
      const u = (t / tempos[fase]) * (pontos.length - 1);
      const i = Math.min(pontos.length - 2, Math.floor(u));
      const r = u - i;
      return [pontos[i][0] + (pontos[i + 1][0] - pontos[i][0]) * r, pontos[i][1] + (pontos[i + 1][1] - pontos[i][1]) * r];
    }
    return caminho[0].pontos[0];
  }

  function animar(agora) {
    if (!inicio) inicio = agora;
    const [x, y] = posicao((agora - inicio) / 1000);
    ponto.setAttribute('cx', x.toFixed(1));
    ponto.setAttribute('cy', y.toFixed(1));
    ponto.setAttribute('visibility', 'visible');
    quadroAnim = requestAnimationFrame(animar);
  }

  function parar() {
    cancelAnimationFrame(quadroAnim);
    quadroAnim = 0;
    ponto?.setAttribute('visibility', 'hidden');
  }

  function talvezAnimar() {
    if (!spec || elemento.hidden || !spec.fc || reduzir.matches || !naTela || document.hidden) { parar(); return; }
    if (!quadroAnim) quadroAnim = requestAnimationFrame(animar);
  }

  new IntersectionObserver((entradas) => {
    naTela = entradas.some((e) => e.isIntersecting);
    talvezAnimar();
  }).observe(quadro);
  document.addEventListener('visibilitychange', talvezAnimar);
  reduzir.addEventListener?.('change', talvezAnimar);
  let espera = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(espera);
    espera = requestAnimationFrame(() => {
      if (spec && Math.abs(Math.round(quadro.clientWidth) - largura) > 4) { parar(); montar(); talvezAnimar(); }
    });
  }).observe(quadro);

  function desenhar(novo) {
    spec = novo;
    elemento.hidden = !spec;
    parar();
    if (!spec) return;
    titulo.textContent = spec.titulo;
    descricao.textContent = spec.descricao ?? '';
    descricao.hidden = !spec.descricao;
    legenda.textContent = spec.legenda ?? '';
    chaves.replaceChildren(...[
      ['principal', 'Este ventrículo'],
      ...(spec.referencia ? [['referencia', 'Normal']] : []),
      ...(spec.fc ? [['ponto', `Um batimento (${fmt(spec.fc)} bpm)`]] : []),
    ].map(([classe, texto]) => {
      const li = el('li');
      li.append(el('span', `grafico-amostra ${classe}`), texto);
      return li;
    }));
    montar();
    talvezAnimar();
  }

  return { elemento, desenhar };
}
