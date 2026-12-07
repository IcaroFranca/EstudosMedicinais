// Mapa de calor do local da pirâmide etária, num popup: o mundo, um país com os estados ou um
// estado do Brasil com os municípios, com cada área pintada pelo indicador escolhido (idosos,
// menores de 15, envelhecimento ou população). Clicar numa área escolhe esse lugar na pirâmide, e o
// mapa se aproxima dela; voltar afasta. A troca de um mapa para outro (Brasil → Goiás) é um zoom
// contínuo: o mapa de fora se aproxima da área e o de dentro aparece por cima, já no mesmo lugar.
//
// As malhas do Brasil vêm da API do IBGE na hora, em GeoJSON de qualidade mínima (o Brasil pesa uns
// 100 kB; um estado, de 20 a 600 kB); as do mundo e dos outros países, de public/dados/mapas
// (Natural Earth, geradas por scripts/gerar-mapas.py). Ficam guardadas enquanto a página está aberta.
// Quem sabe o que é cada lugar e de onde vêm os números é piramide.js, que entrega uma "vista".

const SVG = 'http://www.w3.org/2000/svg';
const API = 'https://servicodados.ibge.gov.br/api/v3/malhas';
const FORMATO = 'formato=application/vnd.geo%2Bjson&qualidade=minima';
const LARGURA = 800;  // largura do desenho, em unidades do SVG
const CLASSES = 5;    // faixas de cor do mapa de calor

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

const malhas = new Map(); // endereço → Promise das áreas (features do GeoJSON)
function buscarMalha(endereco) {
  if (!malhas.has(endereco)) {
    const promessa = fetch(endereco)
      .then((r) => { if (!r.ok) throw new Error('malha'); return r.json(); })
      .then((geo) => geo.features);
    promessa.catch(() => malhas.delete(endereco));
    malhas.set(endereco, promessa);
  }
  return malhas.get(endereco);
}
/** Brasil com os estados (codarea: código do IBGE da UF, 2 dígitos). */
export const malhaDoBrasil = () => buscarMalha(`${API}/paises/BR?${FORMATO}&intrarregiao=UF`);
/** Um estado com os municípios (codarea: código do IBGE do município, 7 dígitos). */
export const malhaDoEstado = (codigoUF) => buscarMalha(`${API}/estados/${codigoUF}?${FORMATO}&intrarregiao=municipio`);
/** 'mundo' (codarea: id do país na pirâmide, ou vazio) ou o id de um país (codarea: nome da subdivisão). */
export const malhaDoArquivo = (id) => buscarMalha(`/dados/mapas/${id}.json`);

// Polígonos de uma área (Polygon ou MultiPolygon), cada um com os seus anéis
const poligonosDe = (geometria) => (geometria.type === 'Polygon' ? [geometria.coordinates] : geometria.coordinates);

/**
 * Projeta as áreas do GeoJSON numa caixa com a largura pedida e devolve o desenho de cada uma.
 * Projeção equirretangular com a longitude encolhida pelo cosseno da latitude do meio: simples e,
 * no tamanho de um país ou de um estado, sem distorção que incomode.
 * → { largura, altura, areas: [{ codigo, nome, d, caixa: [x0, y0, x1, y1] }] }
 */
export function projetarAreas(features, largura, margem = 6) {
  let [oeste, sul, leste, norte] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of features) {
    for (const aneis of poligonosDe(f.geometry)) {
      for (const [lon, lat] of aneis[0]) {
        if (lon < oeste) oeste = lon;
        if (lon > leste) leste = lon;
        if (lat < sul) sul = lat;
        if (lat > norte) norte = lat;
      }
    }
  }
  const k = Math.cos((((sul + norte) / 2) * Math.PI) / 180);
  const escala = (largura - 2 * margem) / Math.max((leste - oeste) * k, 1e-9);
  const altura = Math.max(1, Math.round((norte - sul) * escala + 2 * margem));
  const n = (x) => Math.round(x * 10) / 10;
  const areas = features.map((f) => {
    const caixa = [Infinity, Infinity, -Infinity, -Infinity];
    const ponto = ([lon, lat]) => {
      const x = n(margem + (lon - oeste) * k * escala);
      const y = n(margem + (norte - lat) * escala);
      if (x < caixa[0]) caixa[0] = x;
      if (y < caixa[1]) caixa[1] = y;
      if (x > caixa[2]) caixa[2] = x;
      if (y > caixa[3]) caixa[3] = y;
      return `${x},${y}`;
    };
    const d = poligonosDe(f.geometry).map((aneis) => aneis.map((anel) => `M${anel.map(ponto).join('L')}Z`).join('')).join('');
    return { codigo: String(f.properties?.codarea ?? ''), nome: f.properties?.nome ?? null, d, caixa };
  });
  return { largura, altura, areas };
}

/**
 * Limites das faixas de cor: quantis, para cada faixa ter mais ou menos o mesmo número de áreas
 * (com a população, que é muito desigual, faixas de mesma largura deixariam quase tudo na primeira).
 * → até n − 1 limites em ordem crescente, sem repetição; a faixa i vai até limites[i], inclusive.
 */
export function limitesDeClasses(valores, n = CLASSES) {
  const v = valores.filter(Number.isFinite).sort((a, b) => a - b);
  const limites = [];
  for (let i = 1; i < n; i++) {
    const corte = v[Math.ceil((i * v.length) / n) - 1];
    // Um limite igual ao maior valor deixaria as faixas de cima vazias
    if (corte != null && corte < v.at(-1) && corte !== limites.at(-1)) limites.push(corte);
  }
  return limites;
}

/** Faixa (0 = a mais baixa) de um valor, pelos limites de limitesDeClasses. */
export const classeDe = (valor, limites) => {
  const i = limites.findIndex((l) => valor <= l);
  return i < 0 ? limites.length : i;
};

// ---- Enquadramento: [x, y, largura, altura] do viewBox

// Caixa de uma área (a união das partes com o mesmo código), com folga em volta
function caixaDaArea(camada, codigo, folga) {
  const partes = camada.areas.filter((a) => a.codigo === codigo && Number.isFinite(a.caixa[0]));
  if (!codigo || !partes.length) return null;
  const x0 = Math.min(...partes.map((a) => a.caixa[0]));
  const y0 = Math.min(...partes.map((a) => a.caixa[1]));
  const x1 = Math.max(...partes.map((a) => a.caixa[2]));
  const y1 = Math.max(...partes.map((a) => a.caixa[3]));
  const [w, h] = [x1 - x0, y1 - y0];
  // A caixa toma a proporção do quadro, para o zoom terminar exatamente onde o mapa seguinte começa
  const lado = Math.max(w, h * camada.proporcao, 1) * (1 + folga);
  const [cw, ch] = [lado, lado / camada.proporcao];
  return [x0 + w / 2 - cw / 2, y0 + h / 2 - ch / 2, cw, ch];
}
// Enquadra a área escolhida com os vizinhos em volta (nunca mais perto que um terço do mapa)
function caixaDeFoco(camada, codigo) {
  const justa = caixaDaArea(camada, codigo, 0);
  if (!justa) return null;
  const lado = Math.min(camada.inteiro[2], Math.max(justa[2] * 2.6, camada.inteiro[2] / 3));
  const [cw, ch] = [lado, lado / camada.proporcao];
  return [justa[0] + justa[2] / 2 - cw / 2, justa[1] + justa[3] / 2 - ch / 2, cw, ch];
}

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Leva o viewBox da camada até a caixa pedida: o centro anda em linha reta e o tamanho muda em
// proporção (zoom constante), acelerando e freando
function enquadrar(camada, alvo, duracao = 560) {
  const vez = (camada.animacao = (camada.animacao ?? 0) + 1);
  const de = camada.vb;
  const aplicar = (vb) => { camada.vb = vb; camada.svg.setAttribute('viewBox', vb.map((x) => Math.round(x * 100) / 100).join(' ')); };
  if (semMovimento() || duracao <= 0 || de.every((x, i) => Math.abs(x - alvo[i]) < 0.5)) { aplicar(alvo); return Promise.resolve(); }
  return new Promise((pronto) => {
    const inicio = performance.now();
    const quadro = (agora) => {
      if (camada.animacao !== vez) { pronto(); return; }
      const t = Math.min(1, (agora - inicio) / duracao);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      const w = de[2] * (alvo[2] / de[2]) ** e;
      const h = de[3] * (alvo[3] / de[3]) ** e;
      const cx = de[0] + de[2] / 2 + (alvo[0] + alvo[2] / 2 - de[0] - de[2] / 2) * e;
      const cy = de[1] + de[3] / 2 + (alvo[1] + alvo[3] / 2 - de[1] - de[3] / 2) * e;
      aplicar([cx - w / 2, cy - h / 2, w, h]);
      if (t < 1) requestAnimationFrame(quadro); else pronto();
    };
    requestAnimationFrame(quadro);
    // Com a aba em segundo plano o quadro pode não vir: termina no enquadramento final
    setTimeout(() => { if (camada.animacao === vez && camada.vb !== alvo) { camada.animacao += 1; aplicar(alvo); pronto(); } }, duracao + 200);
  });
}

/**
 * Abre o popup do mapa.
 *   indicadores: [{ id, rotulo, icone (o miolo de um <svg> 24×24), legenda, texto(valor) → 'frase do valor', curto(valor) → 'número da legenda' }]
 *   obterVista() → a vista do local de agora:
 *     chave: identifica a malha ('mundo', 'pais:eua', 'br', 'uf:52'); com a mesma chave o mapa só se move
 *     titulo, dica (o que o clique faz)
 *     malha() → Promise das áreas, com properties.codarea e properties.nome
 *     dentroDe?: { chave, codigo }: a área do mapa de fora onde esta malha fica (para o zoom entre os dois)
 *     foco?: código da área escolhida dentro desta malha (o mapa se aproxima dela e a contorna)
 *     clicavel(codigo) → se a área pode ser escolhida; aoClicar(codigo) → escolhe (pode devolver Promise)
 *     voltar?: { rotulo, acao() } (pode devolver Promise)
 *     calor() → Promise de { valores: Map(codigo → { idDoIndicador: número }), nota }
 */
export function abrirMapaDoLocal({ obterVista, indicadores }) {
  const titulo = el('h2', { id: 'mapa-titulo' });
  const botaoVoltar = el('button', { type: 'button', class: 'botao fantasma pequeno mapa-voltar', hidden: true });
  const dica = el('p', { class: 'mapa-dica', 'aria-live': 'polite' });
  const palco = el('div', { class: 'mapa-palco' }, el('p', { class: 'mapa-aviso' }, 'Carregando o mapa…'));
  let indicador = indicadores[0];
  // Só o ícone, como na escala da pirâmide; o nome fica na dica do site (data-dica) e no aria-label, e a legenda
  // embaixo do mapa diz por extenso o indicador que está valendo
  const chips = indicadores.map((ind) => {
    const b = el('button', {
      type: 'button', class: 'chip-estilo so-icone', 'aria-pressed': String(ind === indicador), 'aria-label': ind.rotulo, 'data-dica': ind.rotulo,
      onclick: () => { indicador = ind; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(indicadores[i] === ind))); pintar(); },
    });
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ind.icone}</svg>`;
    return b;
  });
  const escala = el('div', { class: 'mapa-escala', 'aria-live': 'polite' });
  const nota = el('p', { class: 'mol-credito' });
  const botaoFechar = el('button', { type: 'button', class: 'botao secundario', onclick: () => fechar() }, 'Fechar');
  const botaoTelaCheia = el('button', { type: 'button', class: 'mol-tela-cheia', onclick: () => alternarTelaCheia() });
  const corpo = el('div', { class: 'popup-corpo' },
    el('div', { class: 'mapa-topo' }, titulo, botaoVoltar),
    el('div', { class: 'mapa-indicadores seletor-segmentado', role: 'group', 'aria-label': 'Indicador do mapa' }, chips),
    dica,
    el('div', { class: 'mapa-moldura' }, palco, botaoTelaCheia),
    escala,
    nota,
    el('div', { class: 'popup-acoes' }, botaoFechar));
  const dialogo = el('dialog', { class: 'popup popup-mapa', 'aria-labelledby': 'mapa-titulo' }, corpo);
  let aberto = true;
  const fechar = () => {
    aberto = false;
    observador.disconnect();
    document.removeEventListener('fullscreenchange', aoMudarTelaCheia);
    if (document.fullscreenElement === corpo) document.exitFullscreen().catch(() => {});
    dialogo.close();
    dialogo.remove();
  };

  // Tela cheia, como nos cartões 3D: a API do navegador no conteúdo do popup (título, indicadores e
  // legenda vão junto; um <dialog> não pode ir, só o que está dentro dele); onde ela não existe ou
  // é recusada (iPhone, páginas embutidas), o popup cobre a janela
  const nativa = !!(corpo.requestFullscreen && document.fullscreenEnabled);
  const cobrindo = () => dialogo.classList.contains('cobrindo');
  const emTelaCheia = () => document.fullscreenElement === corpo || cobrindo();
  function desenharBotaoTelaCheia() {
    const cheia = emTelaCheia();
    botaoTelaCheia.setAttribute('aria-label', cheia ? 'Sair da tela cheia' : 'Ver em tela cheia');
    botaoTelaCheia.dataset.dica = cheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia';
    botaoTelaCheia.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cheia
      ? '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>'
      : '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>'}</svg>`;
  }
  function cobrir(sim) { dialogo.classList.toggle('cobrindo', sim); desenharBotaoTelaCheia(); }
  function alternarTelaCheia() {
    if (cobrindo()) return cobrir(false);
    if (document.fullscreenElement === corpo) return void document.exitFullscreen();
    if (!nativa) return cobrir(true);
    // Alguns navegadores embutidos deixam o pedido sem resposta: depois de um tempo, cobre a janela
    const espera = setTimeout(() => { if (aberto && !document.fullscreenElement) cobrir(true); }, 800);
    corpo.requestFullscreen().catch(() => { clearTimeout(espera); cobrir(true); });
  }
  const aoMudarTelaCheia = () => {
    if (document.fullscreenElement === corpo && cobrindo()) cobrir(false);
    desenharBotaoTelaCheia();
  };
  document.addEventListener('fullscreenchange', aoMudarTelaCheia);
  desenharBotaoTelaCheia();
  // Esc: cobrindo a janela, só volta ao tamanho normal; senão, fecha
  dialogo.addEventListener('cancel', (e) => { e.preventDefault(); if (cobrindo()) cobrir(false); else fechar(); });
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) fechar(); });

  let camada = null;  // o mapa na tela: { chave, vista, svg, areas, caminhos, inteiro, vb, proporcao }
  let calor = null;   // { valores, nota } da vista de agora
  let pedido = 0;
  let ocupado = false;

  // O mapa inteiro, centrado num quadro com a proporção do palco
  const quadroInteiro = (largura, altura, proporcao) => {
    const lado = Math.max(largura, altura * proporcao);
    return [(largura - lado) / 2, (altura - lado / proporcao) / 2, lado, lado / proporcao];
  };
  const alvoDaVista = () => (camada.vista.foco && caixaDeFoco(camada, camada.vista.foco)) || camada.inteiro;
  // O palco mudou de formato (tela cheia, janela redimensionada): o mapa se reenquadra no novo quadro
  const observador = new ResizeObserver(() => {
    if (!camada || !palco.clientHeight) return;
    const proporcao = palco.clientWidth / palco.clientHeight;
    if (Math.abs(proporcao - camada.proporcao) < 0.01) return;
    camada.proporcao = proporcao;
    camada.inteiro = quadroInteiro(camada.largura, camada.altura, proporcao);
    enquadrar(camada, alvoDaVista(), 0);
  });
  observador.observe(palco);

  function criarCamada(vista, features) {
    const proporcao = palco.clientWidth / Math.max(palco.clientHeight, 1) || 4 / 3;
    const { largura, altura, areas } = projetarAreas(features, LARGURA);
    const inteiro = quadroInteiro(largura, altura, proporcao);
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'mapa-svg');
    svg.setAttribute('viewBox', inteiro.join(' '));
    svg.setAttribute('role', 'img');
    const caminhos = areas.map((a) => {
      const caminho = document.createElementNS(SVG, 'path');
      caminho.setAttribute('d', a.d);
      caminho.setAttribute('fill-rule', 'evenodd');
      caminho.addEventListener('pointerenter', () => { dica.textContent = textoDaArea(a) ?? nova.vista.dica; });
      caminho.addEventListener('pointerleave', () => { dica.textContent = nova.vista.dica; });
      caminho.addEventListener('click', () => clicar(a.codigo));
      svg.append(caminho);
      return caminho;
    });
    const nova = { chave: vista.chave, vista, svg, areas, caminhos, largura, altura, inteiro, vb: inteiro, proporcao };
    return nova;
  }

  function textoDaArea(a) {
    if (!a.nome) return null;
    const v = calor?.valores.get(a.codigo)?.[indicador.id];
    return `${a.nome}: ${Number.isFinite(v) ? indicador.texto(v) : 'sem dados'}`;
  }

  // Classes de cada área: a faixa de cor, se é a escolhida e se dá para clicar
  function pintar() {
    if (!camada) return;
    const { vista } = camada;
    const valorDe = (a) => calor?.valores.get(a.codigo)?.[indicador.id];
    const limites = limitesDeClasses(camada.areas.map(valorDe));
    let escolhida = null;
    camada.areas.forEach((a, i) => {
      const v = valorDe(a);
      const foco = !!vista.foco && a.codigo === vista.foco;
      camada.caminhos[i].setAttribute('class', [
        'mapa-area',
        Number.isFinite(v) ? `calor-${classeDe(v, limites)}` : 'sem-dado',
        foco ? 'escolhida' : '',
        a.codigo && vista.clicavel(a.codigo) ? 'clicavel' : '',
      ].filter(Boolean).join(' '));
      if (foco) escolhida = camada.caminhos[i];
    });
    // A escolhida por último, para o contorno dela ficar por cima dos vizinhos
    if (escolhida) camada.svg.append(...camada.caminhos.filter((c) => c.classList.contains('escolhida')));
    desenharEscala(limites);
  }

  function desenharEscala(limites) {
    if (!calor) { escala.replaceChildren(el('span', { class: 'mapa-escala-texto' }, 'Buscando os números do mapa…')); return; }
    const valores = camada.areas.map((a) => calor.valores.get(a.codigo)?.[indicador.id]).filter(Number.isFinite);
    if (!valores.length) { escala.replaceChildren(el('span', { class: 'mapa-escala-texto' }, 'Sem números para pintar este mapa.')); return; }
    const pontas = [Math.min(...valores), ...limites, Math.max(...valores)];
    const faixas = pontas.slice(1).map((ate, i) => el('span', { class: 'mapa-escala-faixa' },
      el('span', { class: `mapa-amostra calor-${i}`, 'aria-hidden': 'true' }),
      i === 0 ? `até ${indicador.curto(ate)}` : i === pontas.length - 2 ? `acima de ${indicador.curto(pontas[i])}` : `até ${indicador.curto(ate)}`));
    const semDado = camada.areas.some((a) => a.nome && !Number.isFinite(calor.valores.get(a.codigo)?.[indicador.id]))
      ? el('span', { class: 'mapa-escala-faixa' }, el('span', { class: 'mapa-amostra sem-dado', 'aria-hidden': 'true' }), 'sem dados') : null;
    escala.replaceChildren(el('span', { class: 'mapa-escala-texto' }, `${indicador.legenda}:`), ...faixas, semDado ?? '');
  }

  // Troca a camada na tela pela nova, uma aparecendo enquanto a outra some
  function cruzar(nova) {
    const antiga = camada;
    palco.querySelector('.mapa-aviso')?.remove();
    palco.append(nova.svg);
    camada = nova;
    if (!antiga) return;
    const duracao = semMovimento() ? 0 : 260;
    nova.svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duracao, easing: 'ease-out' });
    antiga.svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duracao, easing: 'ease-in', fill: 'forwards' })
      .finished.finally(() => antiga.svg.remove());
    setTimeout(() => antiga.svg.remove(), duracao + 100);
  }

  async function clicar(codigo) {
    if (ocupado || !camada || !codigo || !camada.vista.clicavel(codigo) || codigo === camada.vista.foco) return;
    ocupado = true;
    try {
      // O mapa já começa a se aproximar enquanto a pirâmide busca os dados do lugar
      const aproximar = enquadrar(camada, caixaDeFoco(camada, codigo) ?? camada.inteiro);
      await Promise.all([camada.vista.aoClicar(codigo), aproximar]);
    } finally { ocupado = false; }
    if (aberto) desenhar();
  }

  async function desenhar() {
    const meu = ++pedido;
    const vista = obterVista();
    titulo.textContent = vista.titulo;
    dica.textContent = vista.dica;
    botaoVoltar.hidden = !vista.voltar;
    botaoVoltar.textContent = vista.voltar?.rotulo ?? '';
    const trocaDeMalha = !camada || camada.chave !== vista.chave;
    // Entrando numa área do mapa de agora: ele se aproxima dela enquanto a malha de dentro chega
    const entrando = trocaDeMalha && camada && vista.dentroDe?.chave === camada.chave
      ? caixaDaArea(camada, vista.dentroDe.codigo, 0.02) : null;
    const aproximar = entrando ? enquadrar(camada, entrando) : null;
    if (trocaDeMalha) { calor = null; escala.replaceChildren(); nota.textContent = ''; }
    let features;
    try {
      [features] = await Promise.all([vista.malha(), aproximar]);
    } catch {
      if (meu !== pedido || !aberto) return;
      camada?.svg.remove();
      camada = null;
      palco.replaceChildren(el('p', { class: 'mapa-aviso' }, 'Não foi possível buscar o mapa. Verifique a conexão e tente de novo.'));
      return;
    }
    if (meu !== pedido || !aberto) return;
    if (trocaDeMalha) {
      const nova = criarCamada(vista, features);
      nova.svg.setAttribute('aria-label', `Mapa de ${vista.titulo}`);
      // Saindo para o mapa de fora: ele aparece já em cima da área de onde viemos e depois se afasta
      const saindo = camada?.vista.dentroDe?.chave === vista.chave ? caixaDaArea(nova, camada.vista.dentroDe.codigo, 0.02) : null;
      if (saindo) enquadrar(nova, saindo, 0);
      cruzar(nova);
    }
    camada.vista = vista;
    pintar();
    enquadrar(camada, alvoDaVista());
    try {
      const numeros = await vista.calor();
      if (meu !== pedido || !aberto) return;
      calor = numeros;
      nota.textContent = numeros.nota;
    } catch {
      if (meu !== pedido || !aberto) return;
      calor = { valores: new Map(), nota: 'Não foi possível buscar os números deste mapa.' };
      nota.textContent = calor.nota;
    }
    pintar();
  }

  botaoVoltar.addEventListener('click', async () => {
    if (ocupado || !camada?.vista.voltar) return;
    ocupado = true;
    try { await camada.vista.voltar.acao(); } finally { ocupado = false; }
    if (aberto) desenhar();
  });

  document.body.append(dialogo);
  dialogo.showModal();
  botaoFechar.focus();
  desenhar();
}
