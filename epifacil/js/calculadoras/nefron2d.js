// Néfron em 2D, em SVG (fisiologia renal, modo Clearance). O desenho é fixo (glomérulo, túbulo
// proximal, alça de Henle, túbulo distal e ducto coletor, com o capilar peritubular por cima); o que
// muda é a substância: partículas saem do glomérulo filtradas e correm pelo túbulo. No túbulo
// proximal, uma parte sobe para o sangue (reabsorção) e outras descem do sangue (secreção, em âmbar),
// nas proporções da conta. As setas têm a espessura da quantidade. Só anima com o cartão na tela;
// com "reduzir movimento", ficam só as setas.
//
// spec = {
//   titulo, descricao?,
//   filtrada, reabsorvida, secretada, excretada,   // mg/min
//   numeros: [texto, …],                           // linha de números embaixo do desenho
//   legenda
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

const LARGURA = 600;
const ALTURA = 340;
const Y_SANGUE = 40;          // capilar peritubular
// No túbulo proximal; a reabsorção e a secreção não aparecem juntas (a conta dá uma ou outra)
const X_REABSORCAO = 225;
const X_SECRECAO = 225;
const PERCURSO = 7;           // segundos do glomérulo à urina
const POR_SEGUNDO = 6;        // partículas filtradas por segundo
const SECRECAO_MAX = 4;       // na animação, no máximo 4 secretadas para cada filtrada
const SUBIDA = 0.7;           // segundos para ir do túbulo ao sangue (ou voltar)

// O caminho do túbulo: sai da cápsula de Bowman, serpenteia no proximal, desce e sobe na alça de
// Henle, serpenteia no distal e desce pelo ducto coletor até a urina
function caminhoDoTubulo() {
  let d = 'M131,100';
  for (let x = 131; x < 300; x += 1) d += `L${x},${(100 + 9 * Math.sin((x - 131) / 13)).toFixed(1)}`;
  d += 'L300,100L300,272Q300,298 325,298Q350,298 350,272L350,132';
  for (let x = 350; x < 470; x += 1) d += `L${x},${(132 + 7 * Math.sin((x - 350) / 11)).toFixed(1)}`;
  d += 'L482,132L482,322';
  return d;
}

// Seta vertical com a espessura da quantidade
function seta(x, y1, y2, espessura, classe) {
  const g = svg('g', { class: classe });
  const sentido = Math.sign(y2 - y1);
  const ponta = 5 + espessura;
  g.append(svg('line', { x1: x, x2: x, y1, y2: y2 - sentido * ponta, 'stroke-width': espessura }));
  g.append(svg('path', { d: `M${x - ponta * 0.8},${y2 - sentido * ponta}L${x + ponta * 0.8},${y2 - sentido * ponta}L${x},${y2}Z` }));
  return g;
}

export function criarNefron2D() {
  const titulo = el('h2', 'grafico-titulo');
  const descricao = el('p', 'grafico-descricao');
  const quadro = el('div', 'grafico-quadro');
  const numeros = el('ul', 'grafico-legenda nefron-numeros');
  const legenda = el('p', 'tubo-legenda');
  const elemento = el('section', 'cartao calc-grafico calc-nefron');
  elemento.hidden = true;
  elemento.append(titulo, descricao, quadro, numeros, legenda);

  const raiz = svg('svg', { viewBox: `0 0 ${LARGURA} ${ALTURA}`, class: 'grafico-svg nefron-svg', role: 'img' });
  const d = caminhoDoTubulo();
  // Sangue: arteríolas e o capilar peritubular
  raiz.append(svg('path', { d: `M8,104L70,100`, class: 'nefron-vaso' }));
  raiz.append(svg('path', { d: `M92,66Q104,${Y_SANGUE} 140,${Y_SANGUE}L585,${Y_SANGUE}`, class: 'nefron-vaso' }));
  // Túbulo: borda e luz
  raiz.append(svg('path', { d, class: 'nefron-tubulo-borda' }), svg('path', { d, class: 'nefron-tubulo-luz' }));
  // Glomérulo: a cápsula de Bowman (aberta para o túbulo) e o novelo de capilares
  raiz.append(svg('path', { d: 'M131,90A37,37 0 1 0 131,110', class: 'nefron-capsula' }));
  raiz.append(svg('circle', { cx: 95, cy: 100, r: 21, class: 'nefron-novelo' }));
  const rotulos = [
    [18, 94, 'aferente', 'start'], [150, Y_SANGUE - 10, 'eferente → capilar peritubular (sangue)', 'start'],
    [95, 160, 'glomérulo', 'middle'], [215, 132, 'túbulo proximal', 'middle'],
    [292, 230, 'alça de Henle', 'end'], [410, 158, 'túbulo distal', 'middle'],
    [494, 240, 'ducto coletor', 'start'], [482, 336, 'urina', 'middle'],
  ];
  for (const [x, y, texto, ancora] of rotulos) {
    const t = svg('text', { x, y, class: 'nefron-rotulo', 'text-anchor': ancora });
    t.textContent = texto;
    raiz.append(t);
  }
  const caminho = svg('path', { d, fill: 'none', stroke: 'none' });
  const setas = svg('g');
  const particulas = svg('g');
  raiz.append(caminho, setas, particulas);
  quadro.append(raiz);

  let spec = null;
  let total = 0;
  let sReabsorcao = 0;
  let sSecrecao = 0;
  let vivas = [];
  let quadroAnim = 0;
  let ultimo = 0;
  let acumuladoFiltro = 0;
  let acumuladoSecrecao = 0;
  let naTela = false;

  // Posição no caminho mais perto de um x, procurando só no túbulo proximal
  function posicaoEm(x) {
    let melhor = 0;
    let erro = Infinity;
    for (let s = 0; s < total * 0.35; s += 1) {
      const e = Math.abs(caminho.getPointAtLength(s).x - x);
      if (e < erro) { erro = e; melhor = s; }
    }
    return melhor;
  }

  const fracaoReabsorvida = () => (spec.filtrada > 0 ? Math.min(1, spec.reabsorvida / spec.filtrada) : 0);
  const secretadasPorFiltrada = () => (spec.filtrada > 0 ? Math.min(SECRECAO_MAX, spec.secretada / spec.filtrada) : SECRECAO_MAX);

  function desenharSetas() {
    setas.replaceChildren();
    const pr = fracaoReabsorvida();
    const ps = spec.secretada > 0 ? Math.max(0.15, secretadasPorFiltrada() / SECRECAO_MAX) : 0;
    const yTubulo = (x) => caminho.getPointAtLength(posicaoEm(x)).y;
    if (pr > 0) {
      setas.append(seta(X_REABSORCAO, yTubulo(X_REABSORCAO) - 10, Y_SANGUE + 6, 2 + 8 * pr, 'nefron-seta reabsorcao'));
      const t = svg('text', { x: X_REABSORCAO + 12, y: 70, class: 'nefron-rotulo reabsorcao' });
      t.textContent = `reabsorção ${fmt(pr * 100)}%`;
      setas.append(t);
    }
    if (ps > 0) {
      setas.append(seta(X_SECRECAO, Y_SANGUE + 6, yTubulo(X_SECRECAO) - 10, 2 + 8 * ps, 'nefron-seta secrecao'));
      const t = svg('text', { x: X_SECRECAO + 10, y: 70, class: 'nefron-rotulo secrecao' });
      t.textContent = 'secreção';
      setas.append(t);
    }
  }

  function nova(tipo) {
    const c = svg('circle', { r: 3.2, class: `nefron-particula${tipo === 'secretada' ? ' secretada' : ''}` });
    particulas.append(c);
    if (tipo === 'secretada') {
      const fim = caminho.getPointAtLength(sSecrecao);
      const x = X_SECRECAO + (Math.random() - 0.5) * 14;
      return { c, fase: 'descendo', t: 0, de: [x, Y_SANGUE], para: [fim.x, fim.y], s: sSecrecao };
    }
    return { c, fase: 'tubulo', s: 0, volta: Math.random() < fracaoReabsorvida() };
  }

  function passo(dt) {
    const velocidade = total / PERCURSO;
    acumuladoFiltro += dt * POR_SEGUNDO;
    while (acumuladoFiltro >= 1) { acumuladoFiltro -= 1; vivas.push(nova('filtrada')); }
    acumuladoSecrecao += dt * POR_SEGUNDO * (spec.secretada > 0 ? secretadasPorFiltrada() : 0);
    while (acumuladoSecrecao >= 1) { acumuladoSecrecao -= 1; vivas.push(nova('secretada')); }
    for (const p of vivas) {
      if (p.fase === 'tubulo') {
        const antes = p.s;
        p.s += velocidade * dt;
        // Chegou ao ponto da reabsorção: sobe para o sangue
        if (p.volta && antes < sReabsorcao && p.s >= sReabsorcao) {
          const a = caminho.getPointAtLength(sReabsorcao);
          Object.assign(p, { fase: 'subindo', t: 0, de: [a.x + (Math.random() - 0.5) * 14, a.y], para: [X_REABSORCAO + (Math.random() - 0.5) * 14, Y_SANGUE] });
        } else if (p.s >= total) p.fim = true;
      } else {
        p.t += dt / SUBIDA;
        if (p.t >= 1) {
          if (p.fase === 'descendo') Object.assign(p, { fase: 'tubulo', volta: false });
          else p.fim = true;
        }
      }
    }
    for (const p of vivas) if (p.fim) p.c.remove();
    vivas = vivas.filter((p) => !p.fim);
  }

  function pintar() {
    for (const p of vivas) {
      let x;
      let y;
      if (p.fase === 'tubulo') ({ x, y } = caminho.getPointAtLength(p.s));
      else {
        const t = Math.min(1, p.t);
        x = p.de[0] + (p.para[0] - p.de[0]) * t;
        y = p.de[1] + (p.para[1] - p.de[1]) * t;
      }
      p.c.setAttribute('cx', x.toFixed(1));
      p.c.setAttribute('cy', y.toFixed(1));
      p.c.setAttribute('opacity', p.fase === 'subindo' ? (1 - 0.6 * p.t).toFixed(2) : '1');
    }
  }

  function animar(agora) {
    const dt = ultimo ? Math.min(0.05, (agora - ultimo) / 1000) : 0;
    ultimo = agora;
    passo(dt);
    pintar();
    quadroAnim = requestAnimationFrame(animar);
  }

  function parar() {
    cancelAnimationFrame(quadroAnim);
    quadroAnim = 0;
    ultimo = 0;
  }

  function limpar() {
    vivas = [];
    particulas.replaceChildren();
    acumuladoFiltro = 0;
    acumuladoSecrecao = 0;
  }

  // Já começa com o túbulo cheio, como se estivesse correndo havia um tempo
  function encher() {
    limpar();
    for (let i = 0; i < PERCURSO * 10; i++) passo(0.1);
    pintar();
  }

  function talvezAnimar() {
    if (!spec || elemento.hidden || reduzir.matches || !naTela || document.hidden) {
      parar();
      if (reduzir.matches) limpar();
      return;
    }
    if (!quadroAnim) quadroAnim = requestAnimationFrame(animar);
  }

  new IntersectionObserver((entradas) => {
    naTela = entradas.some((e) => e.isIntersecting);
    talvezAnimar();
  }).observe(quadro);
  document.addEventListener('visibilitychange', talvezAnimar);
  reduzir.addEventListener?.('change', talvezAnimar);

  function desenhar(novo) {
    const mudou = JSON.stringify(novo) !== JSON.stringify(spec);
    spec = novo;
    elemento.hidden = !spec;
    if (!spec) { parar(); limpar(); return; }
    if (!mudou) return;
    titulo.textContent = spec.titulo;
    descricao.textContent = spec.descricao ?? '';
    descricao.hidden = !spec.descricao;
    legenda.textContent = spec.legenda ?? '';
    raiz.setAttribute('aria-label', `${spec.titulo}. ${spec.numeros.join('. ')}. ${spec.legenda ?? ''}`);
    numeros.replaceChildren(...spec.numeros.map((t) => el('li', null, t)));
    // O caminho só tem medida quando o SVG está na página
    total = caminho.getTotalLength();
    sReabsorcao = posicaoEm(X_REABSORCAO);
    sSecrecao = posicaoEm(X_SECRECAO);
    desenharSetas();
    if (reduzir.matches) limpar(); else encher();
    talvezAnimar();
  }

  return { elemento, desenhar };
}
