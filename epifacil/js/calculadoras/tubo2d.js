// Tubo visto de lado, animado em <canvas> (física da circulação). Partículas de sangue andam pelo tubo:
// no fluxo laminar, em camadas, com o perfil parabólico (rápidas no centro, quase paradas na parede);
// num trecho estreito, aceleram (continuidade); no fluxo turbulento, fazem redemoinhos. É leve:
// algumas centenas de pontos num canvas, só enquanto o cartão está na tela.
//
// spec = {
//   titulo, descricao?,
//   estreitamento: raio no trecho estreito ÷ raio do tubo (1 = sem estreitamento; até 1,5 = dilatado),
//   turbulencia: 'nenhuma' | 'depois' (depois do trecho estreito) | 'toda' (no tubo inteiro),
//   calibre?: largura do tubo inteiro, 1 = normal (0,3 a 1,45), para o raio que muda no vaso todo,
//   ritmo?: velocidade do sangue antes do estreitamento, 1 = normal (0,03 a 2,5),
//   forca?: força da turbulência, de 0,35 (logo acima do limite) a 1 (dez vezes acima),
//   legenda: texto embaixo do tubo
// }
// Com "reduzir movimento" ligado no sistema, desenha um quadro parado, com as linhas de corrente.
// Ao trocar de exemplo ou de modo, o tubo muda de forma aos poucos (calibre, estreitamento, ritmo e
// turbulência deslizam do antigo para o novo, com transicao.js), sem as partículas recomeçarem.

import { animarSpec } from './transicao.js';

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

const ALTURA = 200;
const R0 = 62;              // raio do tubo normal, em px (calibre 1)
const VELOCIDADE = 70;      // px/s no centro do tubo, antes do estreitamento
const ACELERACAO_MAX = 9;   // na animação, o trecho estreito acelera no máximo 9 vezes (raio a 1/3)
const MAX_VORTICES = 7;     // redemoinhos ao mesmo tempo

const el = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};

export function criarTubo2D() {
  const titulo = el('h2', 'grafico-titulo');
  const descricao = el('p', 'grafico-descricao');
  const canvas = el('canvas', 'tubo-canvas');
  canvas.setAttribute('role', 'img');
  const legenda = el('p', 'tubo-legenda');
  const chaves = el('ul', 'grafico-legenda tubo-chaves');
  for (const [classe, texto] of [['laminar', 'Fluxo laminar'], ['turbulento', 'Fluxo turbulento'], ['perfil', 'Perfil de velocidade']]) {
    const li = el('li');
    li.append(el('span', `tubo-amostra ${classe}`), texto);
    chaves.append(li);
  }
  const elemento = el('section', 'cartao calc-tubo');
  elemento.hidden = true;
  elemento.append(titulo, descricao, chaves, canvas, legenda);

  const ctx = canvas.getContext('2d');
  let spec = null;
  let largura = 0;
  let particulas = [];
  let vortices = [];
  let quadro = 0;
  let ultimo = 0;
  let naTela = false;
  let ateProximoVortice = 0;
  let cores = null;
  // Forma do tubo em números (o que a geometria lê), para a transição misturar a antiga com a nova
  let forma = null;
  let pararTransicao = () => {};
  const formaDe = (s) => ({
    estreitamento: s.estreitamento ?? 1, calibre: s.calibre ?? 1, ritmo: s.ritmo ?? 1, forca: s.forca ?? 1,
    depois: s.turbulencia === 'depois' ? 1 : 0, toda: s.turbulencia === 'toda' ? 1 : 0,
  });

  // ---- Geometria ----
  const xc = () => 0.38 * largura;           // centro do trecho estreito
  const meio = () => 0.09 * largura;         // metade do comprimento do trecho estreito
  const f = () => forma?.estreitamento ?? 1;
  const raioBase = () => R0 * Math.max(0.3, Math.min(1.45, forma?.calibre ?? 1));
  const ritmo = () => Math.max(0.03, Math.min(2.5, forma?.ritmo ?? 1));
  const forcaTurbulencia = () => Math.max(0.35, Math.min(1, forma?.forca ?? 1));
  function raio(x) {
    const d = Math.abs(x - xc());
    if (f() === 1 || d >= meio()) return raioBase();
    return raioBase() * (1 - (1 - f()) * (1 + Math.cos((Math.PI * d) / meio())) / 2);
  }
  // Velocidade no centro da seção: o fluxo é o mesmo, então cresce com (R / R estreito)²
  const centro = (x) => VELOCIDADE * ritmo() * Math.min(ACELERACAO_MAX, (raioBase() / raio(x)) ** 2);
  const inicioTurbulencia = () => xc() + 0.6 * meio();
  // Pesos de cada tipo de turbulência (0 ou 1; no meio de uma troca, entre os dois)
  function intensidade(x) {
    if (!forma) return 0;
    let depois = 0;
    if (forma.depois > 0 && x >= inicioTurbulencia()) {
      const d = x - inicioTurbulencia();
      // Turbulência mais forte vai mais longe antes de se desfazer
      depois = Math.min(1, d / 25) * Math.exp(-d / ((0.2 + 0.4 * forcaTurbulencia()) * largura));
    }
    return Math.min(1, forma.toda + forma.depois * depois);
  }

  function lerCores() {
    const css = getComputedStyle(elemento);
    const v = (nome, reserva) => css.getPropertyValue(nome).trim() || reserva;
    cores = {
      fundo: v('--cartao', '#ffffff'),
      parede: v('--texto-suave', '#666666'),
      fora: v('--superficie', '#f4f4f4'),
      laminar: v('--cor-laminar', '#3d6db0'),
      turbulento: v('--cor-turbulento', '#c27a0e'),
      perfil: v('--texto', '#111111'),
    };
  }

  function redimensionar() {
    const novaLargura = Math.max(280, Math.round(canvas.clientWidth || elemento.clientWidth || 640));
    if (novaLargura === largura) return;
    largura = novaLargura;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = largura * dpr;
    canvas.height = ALTURA * dpr;
    canvas.style.height = `${ALTURA}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    semear();
  }

  // Partículas espalhadas pelo tubo; cada uma segue a sua "camada" (eta: -1 na parede de cima, 1 na de baixo)
  function semear() {
    const n = Math.round(largura * 0.22);
    particulas = Array.from({ length: n }, () => ({ x: Math.random() * largura, eta: (Math.random() * 2 - 1) * 0.93 }));
    vortices = [];
  }

  // ---- Movimento ----
  function passo(dt) {
    // Redemoinhos: nascem logo depois do trecho estreito (ou em qualquer lugar, se o tubo todo é
    // turbulento), giram para um lado ou para o outro, crescem e se desfazem em poucos segundos
    if (spec.turbulencia !== 'nenhuma') {
      ateProximoVortice -= dt;
      if (ateProximoVortice <= 0 && vortices.length < MAX_VORTICES) {
        ateProximoVortice = (0.35 + Math.random() * 0.3) / (0.5 + forcaTurbulencia());
        const x = spec.turbulencia === 'toda' ? Math.random() * largura : inicioTurbulencia() + 10 + Math.random() * 40;
        vortices.push({
          x, eta: (Math.random() * 2 - 1) * 0.55, idade: 0, vida: 2 + Math.random() * 1.5,
          giro: (Math.random() < 0.5 ? -1 : 1) * (700 + Math.random() * 500) * forcaTurbulencia() * Math.sqrt(ritmo()),
        });
      }
    }
    for (const v of vortices) { v.x += 0.45 * centro(v.x) * dt; v.idade += dt; }
    vortices = vortices.filter((v) => v.idade < v.vida && v.x < largura + 40);

    const meioAltura = ALTURA / 2;
    for (const p of particulas) {
      const I = intensidade(p.x);
      const R = raio(p.x);
      const laminar = 1 - p.eta ** 2;
      const plano = 0.8 * (1 - Math.abs(p.eta) ** 6); // perfil achatado do turbulento
      let u = centro(p.x) * ((1 - I) * laminar + I * plano);
      let y = meioAltura + p.eta * R;
      if (I > 0) {
        let du = 0;
        let dv = 0;
        for (const v of vortices) {
          const vy = meioAltura + v.eta * raio(v.x);
          const dx = p.x - v.x;
          const dy = y - vy;
          const r2 = dx * dx + dy * dy + 160;
          const forca = v.giro * intensidade(v.x) * Math.sin((Math.PI * v.idade) / v.vida);
          du += (-forca * dy) / r2;
          dv += (forca * dx) / r2;
        }
        u += du;
        y += dv * dt + I * 26 * forcaTurbulencia() * Math.sqrt(dt * ritmo()) * (Math.random() * 2 - 1);
      }
      p.x += Math.max(0.4, u) * dt;
      const R2 = raio(p.x);
      // Na parede, a partícula volta para dentro (reflete), em vez de ficar grudada nela
      let eta = (y - meioAltura) / R2;
      if (eta > 0.95) eta = 1.9 - eta;
      if (eta < -0.95) eta = -1.9 - eta;
      p.eta = Math.max(-0.95, Math.min(0.95, eta));
      if (p.x > largura) {
        p.x -= largura;
        p.eta = (Math.random() * 2 - 1) * 0.93;
      }
    }
  }

  // ---- Desenho ----
  function contornoDoTubo(lado) {
    const meioAltura = ALTURA / 2;
    ctx.beginPath();
    for (let x = 0; x <= largura; x += 4) {
      const y = meioAltura + lado * raio(x);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }

  function desenharParedes() {
    // Fora do tubo: a parede do vaso
    ctx.fillStyle = cores.fora;
    for (const lado of [-1, 1]) {
      contornoDoTubo(lado);
      ctx.lineTo(largura, lado < 0 ? 0 : ALTURA);
      ctx.lineTo(0, lado < 0 ? 0 : ALTURA);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = cores.parede;
    ctx.lineWidth = 1.5;
    for (const lado of [-1, 1]) { contornoDoTubo(lado); ctx.stroke(); }
    ctx.lineWidth = 1;
  }

  // Setas do perfil de velocidade numa seção do tubo
  function perfil(x, escala) {
    const meioAltura = ALTURA / 2;
    const R = raio(x);
    const I = intensidade(x);
    // O comprimento das setas acompanha a velocidade do sangue (sem passar do quadro)
    const comprimentoMax = Math.min(0.11 * largura, 70) * escala * Math.max(0.15, Math.min(1.8, ritmo()));
    ctx.strokeStyle = cores.perfil;
    ctx.fillStyle = cores.perfil;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(x, meioAltura - R + 2);
    ctx.lineTo(x, meioAltura + R - 2);
    ctx.stroke();
    for (let i = -4; i <= 4; i++) {
      const eta = (i / 4.6);
      const forma = (1 - I) * (1 - eta ** 2) + I * 0.8 * (1 - Math.abs(eta) ** 6);
      const comprimento = comprimentoMax * forma;
      if (comprimento < 4) continue;
      const y = meioAltura + eta * R;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + comprimento, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + comprimento, y);
      ctx.lineTo(x + comprimento - 5, y - 3);
      ctx.lineTo(x + comprimento - 5, y + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function desenharPerfis() {
    perfil(0.06 * largura, 1);
    if (f() < 0.95) perfil(xc() - 6, Math.min(1.6, Math.sqrt(Math.min(ACELERACAO_MAX, 1 / f() ** 2)) * 0.8));
    if (spec.turbulencia !== 'nenhuma') perfil(Math.min(largura - 90, inicioTurbulencia() + 0.2 * largura), 1);
  }

  function desenharParticulas(rastro) {
    const meioAltura = ALTURA / 2;
    // Rastro: em vez de apagar, cobre o quadro anterior com o fundo meio transparente
    ctx.globalAlpha = rastro ? 0.3 : 1;
    ctx.fillStyle = cores.fundo;
    ctx.fillRect(0, 0, largura, ALTURA);
    ctx.globalAlpha = 1;
    for (const p of particulas) {
      const I = intensidade(p.x);
      ctx.fillStyle = I > 0.15 ? cores.turbulento : cores.laminar;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(p.x, meioAltura + p.eta * raio(p.x), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function quadroParado() {
    // Linhas de corrente: no laminar, retas que acompanham a parede; no turbulento, onduladas
    ctx.fillStyle = cores.fundo;
    ctx.fillRect(0, 0, largura, ALTURA);
    const meioAltura = ALTURA / 2;
    for (let i = -5; i <= 5; i++) {
      const eta = i / 5.6;
      ctx.beginPath();
      for (let x = 0; x <= largura; x += 3) {
        const I = intensidade(x);
        const onda = I * 0.18 * Math.sin(x / 9 + i * 1.7) * Math.cos(x / 23 + i);
        const y = meioAltura + Math.max(-0.95, Math.min(0.95, eta + onda)) * raio(x);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = cores.laminar;
      ctx.globalAlpha = 0.6;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    desenharParedes();
    desenharPerfis();
  }

  function animar(agora) {
    quadro = requestAnimationFrame(animar);
    const dt = Math.min(0.05, (agora - (ultimo || agora)) / 1000);
    ultimo = agora;
    passo(dt);
    desenharParticulas(true);
    desenharParedes();
    desenharPerfis();
  }

  function parar() {
    cancelAnimationFrame(quadro);
    quadro = 0;
    ultimo = 0;
  }

  function talvezAnimar() {
    if (!spec || elemento.hidden) { parar(); return; }
    redimensionar();
    lerCores();
    if (reduzir.matches || !naTela || document.hidden) {
      parar();
      quadroParado();
      return;
    }
    if (!quadro) {
      desenharParticulas(false);
      quadro = requestAnimationFrame(animar);
    }
  }

  // Só anima com o cartão na tela e a aba visível
  new IntersectionObserver((entradas) => {
    naTela = entradas.some((e) => e.isIntersecting);
    talvezAnimar();
  }).observe(canvas);
  document.addEventListener('visibilitychange', talvezAnimar);
  reduzir.addEventListener?.('change', talvezAnimar);
  new ResizeObserver(() => { if (spec) { redimensionar(); talvezAnimar(); } }).observe(elemento);
  // O tema claro ou escuro muda as cores
  new MutationObserver(() => { if (spec) { lerCores(); if (!quadro) quadroParado(); } })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema-efetivo'] });

  function desenhar(novo, { animar = false } = {}) {
    pararTransicao();
    const visivel = !elemento.hidden;
    spec = novo;
    elemento.hidden = !spec;
    if (!spec) { parar(); forma = null; return; }
    const alvo = formaDe(spec);
    if (animar && visivel && forma) {
      pararTransicao = animarSpec(forma, alvo, (g) => { forma = g; if (!quadro) quadroParado(); }, 700);
    } else forma = alvo;
    titulo.textContent = spec.titulo;
    descricao.textContent = spec.descricao ?? '';
    descricao.hidden = !spec.descricao;
    legenda.textContent = spec.legenda ?? '';
    canvas.setAttribute('aria-label', `${spec.titulo}. ${spec.legenda ?? ''}`);
    chaves.querySelector('.turbulento').parentElement.hidden = spec.turbulencia === 'nenhuma';
    if (spec.turbulencia === 'nenhuma') vortices = [];
    talvezAnimar();
  }

  return { elemento, desenhar };
}
