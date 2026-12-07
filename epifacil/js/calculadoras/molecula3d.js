// Cartão "Em 3D" das calculadoras: moléculas e proteínas do PDB num visualizador 3Dmol.js.
// A biblioteca (~600 KB) só é baixada quando o cartão aparece na tela.
//
// Definição (def.moleculas3d na calculadora):
//   { titulo, descricao,
//     reagir?(valores, contexto) → null | { molecula, estado?, rotulo?, titulo?, frases: [],
//       selo?: { texto, tom }, destaque?: { rotulo, valor }, conta?, cor? }  (selo: etiqueta no canto; destaque: número grande;
//       cor: a do ponto do selo)
//       (o que o resultado da calculadora diz: abre essa molécula nesse estado e mostra as frases)
//     moleculas: [{
//       id, nome,
//       cadeias?: { A: 'α₁', … }   nome de cada cadeia no rótulo que aparece ao clicar
//       nomes?: { HOH: 'Água ligada ao zinco' }   nomes próprios desta molécula, por resíduo
//       notas?: { 'B:146': '…', HEM: '…', Fe: '…' }   frase curta na etiqueta (ver nomeDoAtomo)
//       estados: [{ id, rotulo, arquivo ('/moleculas/x.pdb'), texto }]   (um só, se não houver troca)
//       vistas?: [{ rotulo, foco (seleção do 3Dmol) | null para a molécula inteira }]
//       legenda: [{ cor, texto }]
//       desenhar(viewer, estado) → texto extra do estado (medidas etc.) ou nada
//       afastar?: fator de zoom depois de enquadrar a molécula (0,8 = um pouco mais longe; para caber setas e rótulos)
//       aoReagir?(viewer, reacao, estado): redesenha o que depende dos valores (chamado a cada mudança
//         e depois de desenhar; reacao é o que config.reagir devolveu, ou null)
//       texto: parágrafos que explicam a molécula
//       credito: fonte da estrutura
//   }] }

import { animarDetalhes } from './animacao.js';

const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f);
  return e;
};

// Cursores do 3D: SVG de 24 px com o traço dos ícones do site (2 px, pontas arredondadas) e um
// contorno mais largo da cor oposta por baixo. O ponto ativo fica no centro (12 12).
const DESENHOS_CURSOR = {
  girar: '<path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3M4.5 12a7.5 7.5 0 0 1 12.8-5.3"/><path d="M17.6 3.2v3.6H14M6.4 20.8v-3.6H10"/>',
  girando: '<path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3M4.5 12a7.5 7.5 0 0 1 12.8-5.3"/><path d="M17.6 3.2v3.6H14M6.4 20.8v-3.6H10"/><circle cx="12" cy="12" r="2.2" fill="COR"/>',
  mover: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
};
const RESERVA_CURSOR = { girar: 'grab', girando: 'grabbing', mover: 'move' };
const cacheCursor = new Map();
export function cursorDoSite(estado, escuro) {
  const chave = `${estado}:${escuro}`;
  if (!cacheCursor.has(chave)) {
    const cor = escuro ? '#e8eef6' : '#16305b';
    const contorno = escuro ? '#091628' : '#ffffff';
    const desenho = DESENHOS_CURSOR[estado];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">`
      + `<g stroke="${contorno}" stroke-width="4.5">${desenho.replaceAll('COR', contorno)}</g>`
      + `<g stroke="${cor}" stroke-width="2">${desenho.replaceAll('COR', cor)}</g></svg>`;
    cacheCursor.set(chave, `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, ${RESERVA_CURSOR[estado]}`);
  }
  return cacheCursor.get(chave);
}

let biblioteca = null;
// Quadros intermediários entre dois estados da mesma proteína (ex.: hemoglobina T → R), para a
// troca ser uma mudança de forma e não um corte. Usa só os átomos presentes nos dois arquivos
// (mesma cadeia, resíduo e nome), na ordem do estado novo; null se forem diferentes demais.
// As posições seguem uma curva que desacelera no fim (o último quadro é o estado novo).
const QUADROS_MORFOSE = 14;
function quadrosEntre(textoDe, textoPara, n = QUADROS_MORFOSE) {
  const atomos = (t) => t.split(/\r?\n/).filter((l) => l.startsWith('ATOM') || l.startsWith('HETATM'));
  const chave = (l) => l.slice(12, 27);
  const xyz = (l) => [30, 38, 46].map((i) => Number(l.slice(i, i + 8)));
  const de = new Map(atomos(textoDe).map((l) => [chave(l), xyz(l)]));
  const para = atomos(textoPara);
  const pares = para.filter((l) => de.has(chave(l))).map((l) => ({ l, a: de.get(chave(l)), b: xyz(l) }));
  if (pares.length < 0.9 * Math.max(de.size, para.length)) return null;
  const quadros = [];
  for (let i = 0; i < n; i++) {
    const t = 1 - (1 - i / (n - 1)) ** 3;
    quadros.push('MODEL', ...pares.map(({ l, a, b }) =>
      l.slice(0, 30) + a.map((v, k) => (v + (b[k] - v) * t).toFixed(3).padStart(8)).join('') + l.slice(54)), 'ENDMDL');
  }
  return quadros.join('\n');
}

const carregarBiblioteca = () => (biblioteca ??= import('3dmol/build/3Dmol.es6-min.js'));

// Nomes em português para o rótulo que aparece ao clicar
const AMINOACIDOS = {
  ALA: 'Alanina', ARG: 'Arginina', ASN: 'Asparagina', ASP: 'Aspartato', CYS: 'Cisteína',
  GLN: 'Glutamina', GLU: 'Glutamato', GLY: 'Glicina', HIS: 'Histidina', ILE: 'Isoleucina',
  LEU: 'Leucina', LYS: 'Lisina', MET: 'Metionina', PHE: 'Fenilalanina', PRO: 'Prolina',
  SER: 'Serina', THR: 'Treonina', TRP: 'Triptofano', TYR: 'Tirosina', VAL: 'Valina',
};
const OUTROS = { HEM: 'Heme', OXY: 'O₂', ZN: 'Zinco (Zn²⁺)', CO2: 'CO₂', HOH: 'Água' };

const ABREVIACOES = {
  ALA: 'Ala', ARG: 'Arg', ASN: 'Asn', ASP: 'Asp', CYS: 'Cys', GLN: 'Gln', GLU: 'Glu', GLY: 'Gly', HIS: 'His', ILE: 'Ile',
  LEU: 'Leu', LYS: 'Lys', MET: 'Met', PHE: 'Phe', PRO: 'Pro', SER: 'Ser', THR: 'Thr', TRP: 'Trp', TYR: 'Tyr', VAL: 'Val',
};

/**
 * O que mostrar ao clicar num átomo: { titulo: 'Histidina 146', detalhe: 'His · cadeia β₁', nota? }.
 * molecula.nomes troca o nome de um resíduo; molecula.notas acrescenta uma frase sobre ele
 * (chaves 'B:146' para cadeia e número, 'HEM' para o tipo de resíduo, 'Fe' para o elemento).
 */
export function nomeDoAtomo(atomo, molecula = {}) {
  const cadeia = molecula.cadeias?.[atomo.chain];
  const deCadeia = cadeia ? `Cadeia ${cadeia}` : '';
  const ferro = atomo.resn === 'HEM' && atomo.elem === 'Fe';
  const notas = molecula.notas ?? {};
  const nota = (ferro && notas.Fe) || notas[`${atomo.chain}:${atomo.resi}`] || notas[atomo.resn] || null;
  const proprio = molecula.nomes?.[atomo.resn] ?? (ferro ? 'Ferro do heme' : OUTROS[atomo.resn]);
  if (proprio) return { titulo: proprio, detalhe: deCadeia, nota };
  const abrev = ABREVIACOES[atomo.resn];
  return {
    titulo: `${AMINOACIDOS[atomo.resn] ?? atomo.resn} ${atomo.resi}`,
    detalhe: [abrev ? `${abrev}${atomo.resi}` : null, deCadeia].filter(Boolean).join(' · '),
    nota,
  };
}

const arquivos = new Map();
const lerArquivo = (url) => {
  if (!arquivos.has(url)) {
    arquivos.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.text();
    }).catch((e) => { arquivos.delete(url); throw e; }));
  }
  return arquivos.get(url);
};

/**
 * Botões que funcionam como um seletor de uma opção só (aria-pressed). O elemento devolvido tem
 * marcar(i), que muda o botão marcado sem chamar aoEscolher (para quando o código escolhe).
 */
function seletor(rotulo, opcoes, aoEscolher, inicial = 0) {
  const marcar = (i) => botoes.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  const botoes = opcoes.map((o, i) => el('button', {
    type: 'button', class: 'chip-estilo', 'aria-pressed': String(i === inicial),
    onclick: () => { marcar(i); aoEscolher(o, i); },
  }, o.rotulo ?? o.nome));
  const grupo = el('div', { class: 'mol-seletor seletor-segmentado', role: 'group', 'aria-label': rotulo }, botoes);
  grupo.marcar = marcar;
  return grupo;
}

export function criarCartao3D(config) {
  const palco = el('div', { class: 'mol-palco', role: 'img' });
  const aviso = el('p', { class: 'mol-aviso' }, 'Carregando o modelo 3D…');
  const botaoTelaCheia = el('button', { type: 'button', class: 'mol-tela-cheia', onclick: () => alternarTelaCheia() });
  // Volta à orientação com que a molécula abriu (depois de girar, mover ou aproximar)
  const botaoReorientar = el('button', {
    type: 'button', class: 'mol-tela-cheia mol-reorientar', 'aria-label': 'Voltar à orientação original', 'data-dica': 'Voltar à orientação original',
    onclick: () => reorientar(),
  });
  botaoReorientar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>';
  const moldura = el('div', { class: 'mol-moldura' }, palco, aviso,
    el('p', { class: 'mol-dica', 'aria-hidden': 'true' }, 'Arraste para girar · botão direito move · clique para ver o nome'),
    botaoReorientar, botaoTelaCheia);
  const etiqueta = el('div', { class: 'mol-etiqueta', hidden: true, role: 'status' });
  moldura.append(etiqueta);

  // Tela cheia: a API do navegador; onde ela não existe ou é recusada (iPhone, páginas embutidas),
  // a moldura cobre a janela
  const nativa = !!(moldura.requestFullscreen && document.fullscreenEnabled);
  const cobrindo = () => moldura.classList.contains('cobrindo');
  const emTelaCheia = () => document.fullscreenElement === moldura || cobrindo();
  function cobrir(sim) {
    moldura.classList.toggle('cobrindo', sim);
    document.documentElement.classList.toggle('mol-sem-rolagem', sim);
    desenharBotaoTelaCheia();
  }
  function desenharBotaoTelaCheia() {
    const cheia = emTelaCheia();
    botaoTelaCheia.setAttribute('aria-label', cheia ? 'Sair da tela cheia' : 'Ver em tela cheia');
    botaoTelaCheia.dataset.dica = cheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia';
    botaoTelaCheia.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cheia
      ? '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>'
      : '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>'}</svg>`;
  }
  function alternarTelaCheia() {
    if (cobrindo()) return cobrir(false);
    if (document.fullscreenElement === moldura) return void document.exitFullscreen();
    if (!nativa) return cobrir(true);
    // Alguns navegadores embutidos deixam o pedido sem resposta: depois de um tempo, cobre a janela
    const espera = setTimeout(() => { if (!document.fullscreenElement) cobrir(true); }, 800);
    moldura.requestFullscreen().catch(() => { clearTimeout(espera); cobrir(true); });
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === moldura && cobrindo()) cobrir(false);
    desenharBotaoTelaCheia();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cobrindo()) cobrir(false); });
  desenharBotaoTelaCheia();
  const controles = el('div', { class: 'mol-controles' });
  const legenda = el('ul', { class: 'mol-legenda' });
  const textoEstado = el('div', { class: 'mol-estado', 'aria-live': 'polite' });
  const explicacao = el('div', { class: 'mol-texto' });
  // No celular, a explicação fica num "Saiba mais" fechado; no computador, sempre aberta
  const saibaMais = el('details', { class: 'mol-saiba-mais' }, el('summary', {}, 'Saiba mais'), explicacao);
  animarDetalhes(saibaMais);
  const celular = matchMedia('(max-width: 760px)');
  const ajustarSaibaMais = () => { saibaMais.open = !celular.matches; };
  ajustarSaibaMais();
  celular.addEventListener('change', ajustarSaibaMais);
  // O que o resultado da calculadora diz sobre a molécula (config.reagir)
  const caixaReacao = el('div', { class: 'mol-reacao', hidden: true, 'aria-live': 'polite' });
  const credito = el('p', { class: 'mol-credito' });

  const abas = config.moleculas.length > 1
    ? seletor('Molécula', config.moleculas, (m) => abrir(m))
    : null;

  const cartao = el('section', { class: 'cartao calc-3d' },
    el('h2', {}, config.titulo),
    config.descricao ? el('p', { class: 'mol-descricao' }, config.descricao) : null,
    // As abas vêm antes da caixa da reação, que aparece e some: assim não mudam de lugar
    abas,
    caixaReacao,
    el('div', { class: 'mol-corpo' },
      moldura,
      // O texto fica ao lado do modelo (padrão dos cartões 3D), para a coluna da direita não sobrar vazia
      el('div', { class: 'mol-lado' }, controles, legenda, textoEstado, saibaMais)),
    credito);

  let viewer = null;
  let lib = null;
  let atual = null; // { molecula, estado }
  let pedido = 0;

  function criarViewer() {
    viewer = lib.createViewer(palco, {
      backgroundColor: 'white', backgroundAlpha: 0,
      // Antialias sem upscale: com upscale o 3Dmol desenha em 2× nas telas comuns (4× mais pixels)
      antialias: true, upscale: false,
      // Afastar até 1.500 Å: dá para ver a molécula pequena no meio do quadro, sem sumir
      lowerZoomLimit: 8, upperZoomLimit: 1500,
      // Sem isto o 3Dmol ignora o mouse fora do canvas e o giro para quando ele sai do quadro
      control_all: true,
      id: `mol-${Math.random().toString(36).slice(2)}`,
    });
    let redimensionar = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(redimensionar);
      redimensionar = requestAnimationFrame(() => { viewer.resize(); viewer.render(); });
    }).observe(palco);
    ligarZoomPelaRoda();
    ligarArrasteDireito();
    ligarCursores();
    ligarCliqueDireito();
    ligarInercia();
    viewer.setViewChangeCallback(() => posicionarEtiqueta());
    pintarFundo();
    new MutationObserver(pintarFundo).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema-efetivo', 'data-theme'] });
  }

  // Cursores no estilo dos ícones do site: girar (parado), girando (botão esquerdo apertado) e mover
  // (botão direito apertado), com contorno para aparecer sobre qualquer parte do modelo
  function ligarCursores() {
    let estado = 'girar';
    const aplicar = () => {
      const escuro = document.documentElement.dataset.temaEfetivo === 'dark';
      palco.style.cursor = cursorDoSite(estado, escuro);
    };
    palco.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      estado = e.button === 2 || e.button === 1 ? 'mover' : 'girando';
      aplicar();
    }, true);
    window.addEventListener('pointerup', () => { if (estado !== 'girar') { estado = 'girar'; aplicar(); } });
    new MutationObserver(aplicar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema-efetivo'] });
    aplicar();
  }

  // Botão direito: o 3Dmol usa para zoom (que aqui já fica na roda). Arrastar com ele passa a mover
  // o objeto na tela, como o botão do meio: o clique é trocado, antes de chegar ao 3Dmol, por um do
  // botão do meio (que ele lê como which = 2, mover).
  function ligarArrasteDireito() {
    palco.addEventListener('mousedown', (e) => {
      if (e.button !== 2 || e.__trocado) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      const meio = new MouseEvent('mousedown', {
        bubbles: true, cancelable: true, view: window, button: 1, buttons: 4,
        clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY,
      });
      meio.__trocado = true;
      e.target.dispatchEvent(meio);
    }, true);
  }

  // Inércia: ao soltar depois de arrastar, o modelo continua girando e para devagar. A rotação
  // repete a conta do 3Dmol ao arrastar (_handleMouseMove), aplicada a cada quadro.
  let pararInercia = () => {};
  function girar(dx, dy) {
    const r = Math.hypot(dx, dy);
    if (!r) return;
    const rs = Math.sin(r * Math.PI) / r;
    const dq = new lib.Quaternion(Math.cos(r * Math.PI), 0, rs * dx, -rs * dy);
    const q = viewer.rotationGroup.quaternion;
    q.copy(new lib.Quaternion(1, 0, 0, 0).multiply(dq).multiply(q));
    if (viewer.requestInteractiveRender) viewer.requestInteractiveRender();
    else viewer.render();
  }
  function ligarInercia() {
    let rastro = [];
    let arrastando = false;
    let quadro = 0;
    pararInercia = () => { cancelAnimationFrame(quadro); quadro = 0; };
    palco.addEventListener('pointerdown', (e) => {
      pararInercia();
      // Prende o mouse ao canvas: o arraste continua mesmo fora do quadro, até soltar o botão
      if (e.pointerType === 'mouse' && e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId);
      const soGirar = e.isPrimary && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey;
      arrastando = soGirar;
      rastro = soGirar ? [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] : [];
    }, true);
    palco.addEventListener('pointermove', (e) => {
      if (!arrastando || !e.isPrimary) return;
      rastro.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      if (rastro.length > 8) rastro.shift();
    }, true);
    // Um segundo dedo (pinça) cancela o giro
    palco.addEventListener('pointerdown', (e) => { if (!e.isPrimary) arrastando = false; }, true);
    palco.addEventListener('wheel', pararInercia, true);
    const soltar = (e) => {
      if (!arrastando) return;
      arrastando = false;
      const fim = rastro.at(-1);
      if (!fim) return;
      const inicio = rastro.find((p) => fim.t - p.t <= 80) ?? fim;
      const dt = fim.t - inicio.t;
      if (devagar() || dt <= 0 || e.timeStamp - fim.t > 60) return;
      let vx = (fim.x - inicio.x) / dt / palco.clientWidth; // fração da largura por ms
      let vy = (fim.y - inicio.y) / dt / palco.clientHeight;
      if (Math.hypot(vx, vy) < 0.0002) return;
      let antes = performance.now();
      const passo = (agora) => {
        const t = Math.min(agora - antes, 100);
        antes = agora;
        girar(vx * t, vy * t);
        const freio = Math.exp(-t / 320);
        vx *= freio;
        vy *= freio;
        quadro = Math.hypot(vx, vy) > 0.00002 ? requestAnimationFrame(passo) : 0;
      };
      quadro = requestAnimationFrame(passo);
    };
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', () => { arrastando = false; });
  }

  // Clique num átomo (ou no trecho de fita dele): uma etiqueta em HTML aponta para o ponto
  // clicado e acompanha o modelo quando ele gira. Outro clique troca; no mesmo resíduo, fecha.
  let alvo = null; // { pos, chave }
  function ligarCliques(molecula) {
    esconderEtiqueta();
    viewer.setClickable({}, true, (atomo, _viewer, evento) => {
      // O 3Dmol chama isto em qualquer clique; o do botão direito é para esconder o balão, não abrir
      if (evento?.button === 2) return;
      const chave = `${atomo.chain}:${atomo.resi}:${atomo.resn}`;
      if (alvo?.chave === chave) return esconderEtiqueta();
      const { titulo, detalhe, nota } = nomeDoAtomo(atomo, molecula);
      etiqueta.replaceChildren(...[
        el('strong', {}, titulo),
        detalhe ? el('span', { class: 'mol-etiqueta-detalhe' }, detalhe) : null,
        nota ? el('span', { class: 'mol-etiqueta-nota' }, nota) : null,
      ].filter(Boolean));
      alvo = { chave, pos: { x: atomo.x, y: atomo.y, z: atomo.z } };
      etiqueta.hidden = false;
      etiqueta.classList.remove('nova');
      void etiqueta.offsetWidth;
      etiqueta.classList.add('nova');
      posicionarEtiqueta();
    });
  }
  // Clique com o botão direito (sem arrastar, que move o objeto) esconde o balão do nome
  function ligarCliqueDireito() {
    let inicio = null;
    palco.addEventListener('pointerdown', (e) => {
      inicio = e.pointerType === 'mouse' && e.button === 2 ? { x: e.clientX, y: e.clientY } : null;
    }, true);
    window.addEventListener('pointerup', (e) => {
      if (!inicio || e.button !== 2) return;
      const parado = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 4;
      inicio = null;
      if (parado) esconderEtiqueta();
    });
  }

  function esconderEtiqueta() {
    alvo = null;
    etiqueta.hidden = true;
  }
  function posicionarEtiqueta() {
    if (!alvo || !viewer) return;
    const p = viewer.modelToScreen(alvo.pos);
    const o = viewer.canvasOffset();
    const x = p.x - o.left;
    const y = p.y - o.top;
    const fora = x < 0 || y < 0 || x > palco.clientWidth || y > palco.clientHeight;
    etiqueta.style.visibility = fora ? 'hidden' : '';
    // Perto do topo, a etiqueta vai para baixo do ponto
    etiqueta.classList.toggle('embaixo', y < etiqueta.offsetHeight + 16);
    const meia = etiqueta.offsetWidth / 2;
    const xx = Math.max(meia + 6, Math.min(palco.clientWidth - meia - 6, x));
    etiqueta.style.setProperty('--x', `${xx}px`);
    etiqueta.style.setProperty('--y', `${y}px`);
    etiqueta.style.setProperty('--seta', `${x - xx}px`);
  }

  // Fundo opaco com a cor da moldura no tema atual. A névoa de profundidade do 3Dmol usa a mesma
  // cor: com o fundo transparente ela ficava branca e embranquecia o modelo no modo escuro.
  function pintarFundo() {
    const [r, g, b] = getComputedStyle(moldura).backgroundColor.match(/\d+(\.\d+)?/g).map(Number);
    viewer.setBackgroundColor((r << 16) | (g << 8) | b, 1);
    viewer.render();
  }

  // Zoom pela roda do mouse: o do 3Dmol aproxima ao rolar para baixo. Aqui rolar para cima aproxima
  // (como nos mapas), e o zoom desliza em vez de pular. A pinça do trackpad chega como roda com Ctrl
  // e segue o mesmo sentido (abrir os dedos aproxima).
  function ligarZoomPelaRoda() {
    let falta = 0; // quanto ainda falta aplicar, em log do fator de zoom
    let quadro = 0;
    const passo = () => {
      const agora = falta * 0.3;
      falta -= agora;
      viewer.zoom(Math.exp(agora));
      quadro = Math.abs(falta) > 0.0005 ? requestAnimationFrame(passo) : 0;
    };
    // Na captura, antes de chegar ao canvas, onde o 3Dmol escuta
    palco.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const linhas = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? palco.clientHeight : 1;
      const delta = Math.max(-200, Math.min(200, e.deltaY * linhas));
      falta -= delta * (e.ctrlKey ? 0.01 : 0.0018);
      quadro ||= requestAnimationFrame(passo);
    }, { passive: false, capture: true });
  }

  const devagar = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  // Troca o modelo e os painéis no mesmo instante, só depois que o arquivo chegou. Com outra
  // molécula (nova = true), a imagem some e volta rapidamente em vez de pular de câmera.
  async function mostrar(molecula, estado, { nova = false, antes = null } = {}) {
    const meu = ++pedido;
    // O aviso só aparece se demorar: numa troca rápida ele piscaria por cima do modelo
    const avisoAtrasado = setTimeout(() => {
      if (meu !== pedido) return;
      aviso.textContent = 'Carregando o modelo 3D…';
      aviso.hidden = false;
    }, 250);
    try {
      lib ??= await carregarBiblioteca();
      const texto = await lerArquivo(estado.arquivo);
      if (meu !== pedido) return;
      const primeira = !viewer;
      if (primeira) criarViewer();
      if (nova && !primeira && !devagar()) {
        palco.classList.add('trocando');
        await esperar(140);
        if (meu !== pedido) return;
      }
      if (nova) pararInercia();
      const camera = nova ? null : viewer.getView();
      // Outro estado da mesma molécula (hemoglobina T ⇄ R): a forma muda aos poucos antes de o
      // modelo novo entrar no lugar
      if (!nova && !primeira && !devagar() && atual?.molecula === molecula && atual.estado.arquivo !== estado.arquivo) {
        const quadros = quadrosEntre(await lerArquivo(atual.estado.arquivo), texto);
        if (meu !== pedido) return;
        if (quadros) {
          viewer.removeAllLabels();
          viewer.removeAllShapes();
          viewer.removeAllModels();
          viewer.addModelsAsFrames(quadros, 'pdb');
          molecula.desenhar(viewer, estado, lib);
          viewer.setView(camera);
          for (let i = 0; i < QUADROS_MORFOSE; i++) {
            await viewer.setFrame(i);
            viewer.render();
            await esperar(45);
            if (meu !== pedido) return;
          }
        }
      }
      // Rótulos primeiro: removeAllLabels já redesenha, e sem o modelo sairia um quadro vazio
      viewer.removeAllLabels();
      viewer.removeAllShapes();
      viewer.removeAllModels();
      viewer.addModel(texto, 'pdb');
      const extra = molecula.desenhar(viewer, estado, lib);
      ligarCliques(molecula);
      molecula.aoReagir?.(viewer, reacao, estado);
      if (camera) viewer.setView(camera);
      else {
        viewer.zoomTo();
        if (molecula.afastar) viewer.zoom(molecula.afastar);
        vistaInicial = viewer.getView();
      }
      viewer.render();
      antes?.();
      atual = { molecula, estado };
      palco.setAttribute('aria-label', `${molecula.nome}, ${estado.rotulo ?? ''}. Modelo 3D que pode ser girado com o mouse ou o dedo.`);
      const favorecido = reacao && reacao.molecula === molecula.id && reacao.estado === estado.id ? reacao.rotulo : null;
      textoEstado.replaceChildren(
        ...(molecula.estados.length > 1 ? [el('p', { class: 'mol-estado-titulo' }, estado.rotulo)] : []),
        ...(favorecido ? [el('p', { class: 'mol-estado-favorecido' }, favorecido)] : []),
        ...[estado.texto, extra].filter(Boolean).map((t) => el('p', {}, t)));
      aviso.hidden = true;
      palco.classList.remove('trocando');
      if (primeira) baixarAsOutras();
    } catch (e) {
      if (meu !== pedido) return;
      console.error(e);
      palco.classList.remove('trocando');
      aviso.hidden = false;
      aviso.textContent = semWebGL()
        ? 'Este navegador não consegue mostrar modelos 3D (WebGL desligado).'
        : 'Não foi possível carregar o modelo 3D. Verifique a conexão e tente de novo.';
    } finally {
      clearTimeout(avisoAtrasado);
    }
  }

  // Depois do primeiro modelo, baixa os outros arquivos com calma, para a troca ser imediata
  function baixarAsOutras() {
    const todos = config.moleculas.flatMap((m) => m.estados.map((e) => e.arquivo));
    const baixar = () => todos.forEach((a) => lerArquivo(a).catch(() => {}));
    if ('requestIdleCallback' in window) requestIdleCallback(baixar);
    else setTimeout(baixar, 1500);
  }

  function abrir(molecula, estado = molecula.estados[0]) {
    // Os painéis só mudam junto com o modelo (em mostrar), para não ficarem um tempo desencontrados
    const paineis = () => {
      controles.replaceChildren(...[
        molecula.estados.length > 1
          ? el('div', { class: 'mol-grupo' }, el('span', { class: 'calc-exemplos-titulo' }, 'Estado'),
            (seletorEstado = seletor('Estado', molecula.estados, (e) => mostrar(molecula, e), molecula.estados.indexOf(estado))))
          : null,
        molecula.vistas?.length
          ? el('div', { class: 'mol-grupo' }, el('span', { class: 'calc-exemplos-titulo' }, 'Vista'),
            (seletorVista = seletor('Vista', molecula.vistas, (v) => focar(v))))
          : null,
      ].filter(Boolean));
      legenda.replaceChildren(...molecula.legenda.map((l) => el('li', {},
        el('span', { class: 'mol-cor', style: `background:${l.cor}` }), l.texto)));
      explicacao.replaceChildren(...molecula.texto.map((t) => el('p', {}, t)));
      credito.textContent = molecula.credito;
    };
    mostrar(molecula, estado, { nova: true, antes: paineis });
  }

  // Reação ao resultado: config.reagir(valores, contexto) devolve null ou
  // { molecula: id, estado?: id, rotulo?: texto ao lado do estado, frases: [] }.
  // Só troca de molécula ou de estado quando o alvo muda (não a cada tecla), para não desfazer
  // a escolha de quem está explorando.
  // Caixa da reação: montada uma vez e depois só os textos que mudaram são trocados. Recriar tudo a
  // cada tecla (ou a cada passo do controle deslizante) fazia a caixa piscar.
  // reacao: { titulo, frases, selo?: { texto, tom }, destaque?: { rotulo, valor }, conta?, cor? }
  // (cor: a do ponto do selo, a mesma do que se move no 3D; sem ela, o roxo dos íons)
  const pecas = {};
  const escreverSe = (e, texto) => { if (e.textContent !== texto) e.textContent = texto; };
  function desenharReacao(r) {
    caixaReacao.hidden = !r;
    if (!r) return;
    if (!pecas.titulo) {
      pecas.titulo = el('p', { class: 'calc-rotulo' });
      pecas.selo = el('span', { class: 'mol-reacao-selo' });
      pecas.rotuloDestaque = el('span', { class: 'mol-reacao-rotulo' });
      pecas.valor = el('strong', { class: 'mol-reacao-valor' });
      pecas.conta = el('span', { class: 'mol-reacao-conta' });
      pecas.destaque = el('div', { class: 'mol-reacao-destaque' },
        el('div', { class: 'mol-reacao-numero' }, pecas.rotuloDestaque, pecas.valor), pecas.conta);
      pecas.textos = el('div', { class: 'mol-reacao-textos' });
      caixaReacao.replaceChildren(el('div', { class: 'mol-reacao-topo' }, pecas.titulo, pecas.selo), pecas.destaque, pecas.textos);
    }
    escreverSe(pecas.titulo, r.titulo ?? 'Nesta gasometria');
    if (r.cor) caixaReacao.style.setProperty('--cor-ion', r.cor); else caixaReacao.style.removeProperty('--cor-ion');
    pecas.selo.hidden = !r.selo;
    if (r.selo) {
      escreverSe(pecas.selo, r.selo.texto);
      if (pecas.selo.dataset.tom !== r.selo.tom) pecas.selo.dataset.tom = r.selo.tom ?? '';
    }
    pecas.destaque.hidden = !r.destaque;
    if (r.destaque) {
      escreverSe(pecas.rotuloDestaque, r.destaque.rotulo);
      escreverSe(pecas.valor, r.destaque.valor);
      escreverSe(pecas.conta, r.conta ?? '');
    }
    const paragrafos = [...pecas.textos.children];
    r.frases.forEach((f, i) => escreverSe(paragrafos[i] ?? pecas.textos.appendChild(el('p')), f));
    paragrafos.slice(r.frases.length).forEach((p) => p.remove());
  }

  let reacao = null;
  let seletorEstado = null;
  let seletorVista = null;
  let vistaInicial = null;

  // Desliza a câmera de volta à vista com que a molécula abriu: posição e zoom em linha reta, giro
  // pelo caminho mais curto (quaternion normalizado)
  function reorientar() {
    if (!viewer || !vistaInicial) return;
    pararInercia();
    seletorVista?.marcar(0);
    const de = viewer.getView();
    const para = [...vistaInicial];
    if (de[4] * para[4] + de[5] * para[5] + de[6] * para[6] + de[7] * para[7] < 0) for (let i = 4; i < 8; i++) para[i] = -para[i];
    if (devagar()) { viewer.setView(para); viewer.render(); return; }
    const inicio = performance.now();
    const quadro = (agora) => {
      const t = Math.min(1, (agora - inicio) / 550);
      const e = 1 - (1 - t) ** 3;
      const v = de.map((x, i) => x + (para[i] - x) * e);
      const n = Math.hypot(v[4], v[5], v[6], v[7]) || 1;
      for (let i = 4; i < 8; i++) v[i] /= n;
      viewer.setView(v);
      viewer.render();
      if (t < 1) requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }
  let iniciado = false;
  const alvoDe = (r) => (r ? `${r.molecula}:${r.estado ?? ''}` : '');
  function reagir(valores, contexto) {
    const nova = config.reagir?.(valores, contexto) ?? null;
    const mudouAlvo = alvoDe(nova) !== alvoDe(reacao);
    reacao = nova;
    desenharReacao(nova);
    // A molécula aberta pode redesenhar o que depende dos valores (uma seta, uma medida) sem recarregar
    if (viewer && atual?.molecula.aoReagir) {
      atual.molecula.aoReagir(viewer, nova, atual.estado);
      viewer.render();
    }
    if (!iniciado || !nova || !mudouAlvo) return;
    const molecula = config.moleculas.find((m) => m.id === nova.molecula);
    const estado = molecula?.estados.find((e) => e.id === nova.estado) ?? molecula?.estados[0];
    if (!molecula) return;
    if (atual?.molecula !== molecula) {
      abas?.marcar(config.moleculas.indexOf(molecula));
      abrir(molecula, estado);
    } else if (atual.estado !== estado) {
      seletorEstado?.marcar(molecula.estados.indexOf(estado));
      mostrar(molecula, estado);
    }
  }
  cartao.reagir = reagir;

  function focar(vista) {
    if (!viewer || !atual) return;
    const lento = devagar() ? 0 : 700;
    viewer.zoomTo(vista.foco ?? {}, lento);
  }

  // Só baixa a biblioteca quando o cartão chega perto da tela
  const observador = new IntersectionObserver((entradas) => {
    if (entradas.some((e) => e.isIntersecting)) {
      observador.disconnect();
      iniciado = true;
      const molecula = config.moleculas.find((m) => m.id === reacao?.molecula) ?? config.moleculas[0];
      abas?.marcar(config.moleculas.indexOf(molecula));
      abrir(molecula, molecula.estados.find((e) => e.id === reacao?.estado) ?? molecula.estados[0]);
    }
  }, { rootMargin: '200px' });
  observador.observe(cartao);

  return cartao;
}

function semWebGL() {
  try {
    const c = document.createElement('canvas');
    return !(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return true; }
}
