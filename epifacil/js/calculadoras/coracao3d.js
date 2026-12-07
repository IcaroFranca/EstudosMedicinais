// Cartão "Em 3D" do coração (fisiologia cardiovascular), com three.js. O modelo é nosso: sai de
// modelos/coracao/gerar_coracao.py (Blender) em duas versões, "por dentro" (corte de quatro câmaras)
// e "por fora". A biblioteca e o modelo só são baixados quando o cartão chega perto da tela. Abre
// "por fora"; a versão de dentro, quando alguém a escolhe (ou com calma, depois da primeira).
//
// O coração bate no ritmo da FC, com o tempo de cada fase (temposDoCiclo, o mesmo da alça
// pressão-volume): contração isovolumétrica, ejeção, relaxamento, enchimento rápido e, no fim, a
// contração dos átrios. Os shape keys do modelo viram morph targets: sistole (multiplicado pela
// amplitude, que vem da FE), atrio, dilatado e hipertrofia.
//
// config = {
//   titulo, descricao,
//   reagir(valores) → null | { fc, amplitude, dilatado, hipertrofia, titulo, destaque?, conta?, frases }
//   arquivos: { dentro, fora }
// }

import { animarDetalhes } from './animacao.js';
import { cursorDoSite } from './molecula3d.js';
import { temposDoCiclo } from './alca-pv.js';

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

const devagar = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let bibliotecas = null;
const carregarBibliotecas = () => (bibliotecas ??= Promise.all([
  import('three'),
  import('three/addons/loaders/GLTFLoader.js'),
  import('three/addons/controls/OrbitControls.js'),
]).then(([THREE, { GLTFLoader }, { OrbitControls }]) => ({ THREE, GLTFLoader, OrbitControls })));

// Nome e frase de cada parte (os ids vêm do modelo: atributo _parte e userData.partes, gravados
// por gerar_coracao.py)
const veiaPulmonar = { titulo: 'Veia pulmonar', nota: 'Traz dos pulmões ao átrio esquerdo o sangue já oxigenado. São quatro, duas de cada pulmão.' };
export const PARTES = {
  parede_ve: { titulo: 'Parede do ventrículo esquerdo', nota: 'A mais grossa do coração (cerca de 1 cm): bombeia o sangue para o corpo todo, contra a pressão da aorta.' },
  parede_vd: { titulo: 'Parede do ventrículo direito', nota: 'Mais fina (3 a 5 mm): só manda o sangue aos pulmões, onde a pressão é baixa.' },
  parede_ae: { titulo: 'Parede do átrio esquerdo', nota: 'Recebe o sangue oxigenado das quatro veias pulmonares.' },
  parede_ad: { titulo: 'Parede do átrio direito', nota: 'Recebe o sangue venoso das cavas e do seio coronário. Nela fica o nó sinusal, o marca-passo do coração.' },
  apice: { titulo: 'Ápice', nota: 'A ponta do ventrículo esquerdo: é o ictus que se palpa no 5º espaço intercostal.' },
  septo_interventricular: { titulo: 'Septo interventricular', nota: 'Separa os dois ventrículos. Por ele desce o feixe de His, que leva o impulso elétrico aos ventrículos.' },
  septo_interatrial: { titulo: 'Septo interatrial', nota: 'Separa os dois átrios. Nele fica a fossa oval, o que sobra do forame oval do feto.' },
  musculo_papilar: { titulo: 'Músculo papilar', nota: 'Segura as cordas tendíneas dos folhetos e se contrai na sístole, para a valva não virar para dentro do átrio.' },
  banda_moderadora: { titulo: 'Banda moderadora', nota: 'Trave de músculo do ventrículo direito, que leva um ramo do feixe de His do septo até a parede da frente.' },
  aorta: { titulo: 'Aorta', nota: 'Sai do ventrículo esquerdo e leva o sangue arterial ao corpo: sobe, faz o arco e desce atrás do coração.' },
  tronco_pulmonar: { titulo: 'Tronco pulmonar', nota: 'Sai do ventrículo direito e leva o sangue aos pulmões. É uma artéria, mas o sangue dela é venoso.' },
  pulmonar_direita: { titulo: 'Artéria pulmonar direita', nota: 'Ramo do tronco pulmonar para o pulmão direito. Passa por trás da aorta ascendente.' },
  pulmonar_esquerda: { titulo: 'Artéria pulmonar esquerda', nota: 'Ramo do tronco pulmonar para o pulmão esquerdo.' },
  cava_superior: { titulo: 'Veia cava superior', nota: 'Traz ao átrio direito o sangue da cabeça, do pescoço e dos braços.' },
  cava_inferior: { titulo: 'Veia cava inferior', nota: 'Traz ao átrio direito o sangue do abdome e das pernas.' },
  veia_pulmonar_1: veiaPulmonar, veia_pulmonar_2: veiaPulmonar, veia_pulmonar_3: veiaPulmonar, veia_pulmonar_4: veiaPulmonar,
  descendente_anterior: { titulo: 'Artéria descendente anterior', nota: 'Ramo da coronária esquerda, no sulco entre os ventrículos. Irriga a parede da frente e o septo: a obstrução dela dá o infarto anterior.' },
  circunflexa: { titulo: 'Artéria circunflexa', nota: 'Ramo da coronária esquerda, no sulco entre o átrio e o ventrículo esquerdos. Irriga a parede lateral do ventrículo esquerdo.' },
  coronaria_direita: { titulo: 'Artéria coronária direita', nota: 'Corre no sulco entre o átrio e o ventrículo direitos. Irriga o ventrículo direito e, na maioria das pessoas, a parede de baixo e o nó sinusal.' },
  seio_coronario: { titulo: 'Seio coronário', nota: 'Junta o sangue venoso do próprio músculo do coração e o devolve ao átrio direito.' },
  auricula_direita: { titulo: 'Aurícula direita', nota: 'Bolsa do átrio direito, que abraça a raiz da aorta.' },
  auricula_esquerda: { titulo: 'Aurícula esquerda', nota: 'Bolsa do átrio esquerdo. Na fibrilação atrial o sangue fica parado nela e pode formar coágulos (a causa de AVC).' },
  valva_mitral: { titulo: 'Valva mitral', nota: 'Dois folhetos entre o átrio e o ventrículo esquerdos. Fecha no começo da sístole: é a 1ª bulha.' },
  valva_tricuspide: { titulo: 'Valva tricúspide', nota: 'Três folhetos entre o átrio e o ventrículo direitos. Fecha junto com a mitral, na 1ª bulha.' },
  valva_aortica: { titulo: 'Valva aórtica', nota: 'Na saída do ventrículo esquerdo. Fecha no fim da sístole: é a 2ª bulha.' },
  valva_pulmonar: { titulo: 'Valva pulmonar', nota: 'Na saída do ventrículo direito. Fecha junto com a aórtica, na 2ª bulha.' },
  sangue_ve: { titulo: 'Ventrículo esquerdo', detalhe: 'Sangue arterial', nota: 'Recebe o sangue do átrio esquerdo pela valva mitral e o ejeta na aorta.' },
  sangue_vd: { titulo: 'Ventrículo direito', detalhe: 'Sangue venoso', nota: 'Recebe o sangue do átrio direito pela tricúspide e o ejeta no tronco pulmonar.' },
  sangue_ae: { titulo: 'Átrio esquerdo', detalhe: 'Sangue arterial', nota: 'Recebe o sangue oxigenado dos pulmões e o passa ao ventrículo esquerdo.' },
  sangue_ad: { titulo: 'Átrio direito', detalhe: 'Sangue venoso', nota: 'Recebe o sangue venoso do corpo e o passa ao ventrículo direito.' },
};

const LEGENDA = {
  dentro: [
    { cor: '#8a3a37', texto: 'Músculo (miocárdio)' },
    { cor: '#c98a7e', texto: 'Parede cortada' },
    { cor: '#d23a3a', texto: 'Sangue arterial (lado esquerdo)' },
    { cor: '#3f63c0', texto: 'Sangue venoso (lado direito)' },
    { cor: '#e8dcc4', texto: 'Valvas' },
  ],
  fora: [
    { cor: '#8a3a37', texto: 'Músculo (miocárdio)' },
    { cor: '#c9514a', texto: 'Aorta, coronárias e veias pulmonares (sangue arterial)' },
    { cor: '#4d5f9e', texto: 'Cavas, tronco pulmonar e seio coronário (sangue venoso)' },
  ],
};

const TEXTO = {
  dentro: [
    'O corte é o de quatro câmaras, o mesmo do ecocardiograma: à esquerda da tela ficam o átrio e o ventrículo direitos (sangue venoso, em azul), e à direita os esquerdos (sangue arterial, em vermelho). O septo separa os dois lados; as valvas tricúspide e mitral ficam entre cada átrio e o seu ventrículo.',
    'A parede do ventrículo esquerdo é a mais grossa: ele empurra o sangue para o corpo todo, contra a pressão da aorta. O direito só manda o sangue aos pulmões, onde a pressão é bem menor.',
    'Na sístole, o ventrículo encolhe, a parede engrossa (o músculo não muda de volume) e a base desce em direção ao ápice, puxando os átrios: é assim que eles se enchem enquanto o ventrículo esvazia.',
  ],
  fora: [
    'Por fora aparecem os grandes vasos: a aorta, que sai do ventrículo esquerdo e faz o arco; o tronco pulmonar, que sai do direito e se divide; as veias cavas, que chegam ao átrio direito; e as veias pulmonares, que chegam ao esquerdo.',
    'As coronárias correm nos sulcos: a descendente anterior, entre os ventrículos; a circunflexa e a coronária direita, entre os átrios e os ventrículos. O seio coronário, atrás, devolve ao átrio direito o sangue do próprio coração.',
    'As cores seguem o sangue que cada vaso leva, não o nome: o tronco pulmonar é uma artéria, mas leva sangue venoso, e as veias pulmonares levam sangue arterial.',
  ],
};

export function criarCartaoCoracao(config) {
  const palco = el('div', { class: 'mol-palco', role: 'img', 'aria-label': 'Coração em 3D, que pode ser girado com o mouse ou o dedo.' });
  const aviso = el('p', { class: 'mol-aviso' }, 'Carregando o modelo 3D…');
  const botaoTelaCheia = el('button', { type: 'button', class: 'mol-tela-cheia', onclick: () => alternarTelaCheia() });
  const botaoReorientar = el('button', {
    type: 'button', class: 'mol-tela-cheia mol-reorientar', 'aria-label': 'Voltar à orientação original', 'data-dica': 'Voltar à orientação original',
    onclick: () => reorientar(),
  });
  botaoReorientar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>';
  const botaoPausa = el('button', { type: 'button', class: 'mol-tela-cheia coracao-pausa', onclick: () => alternarPausa() });
  const moldura = el('div', { class: 'mol-moldura' }, palco, aviso,
    el('p', { class: 'mol-dica', 'aria-hidden': 'true' }, 'Arraste para girar · botão direito move · clique para ver o nome'),
    botaoPausa, botaoReorientar, botaoTelaCheia);
  const etiqueta = el('div', { class: 'mol-etiqueta', hidden: true, role: 'status' });
  moldura.append(etiqueta);

  // Tela cheia (como no cartão das moléculas): a API do navegador ou, sem ela, a moldura cobre a janela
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
    const espera = setTimeout(() => { if (!document.fullscreenElement) cobrir(true); }, 800);
    moldura.requestFullscreen().catch(() => { clearTimeout(espera); cobrir(true); });
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === moldura && cobrindo()) cobrir(false);
    desenharBotaoTelaCheia();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cobrindo()) cobrir(false); });
  desenharBotaoTelaCheia();

  // Pausa: começa parado com "reduzir movimento"
  let pausado = devagar();
  function desenharBotaoPausa() {
    botaoPausa.setAttribute('aria-label', pausado ? 'Fazer o coração bater' : 'Pausar o coração');
    botaoPausa.dataset.dica = pausado ? 'Bater' : 'Pausar';
    botaoPausa.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pausado
      ? '<path d="M7 4.5v15l12-7.5z"/>'
      : '<path d="M8 5v14M16 5v14"/>'}</svg>`;
  }
  function alternarPausa() {
    pausado = !pausado;
    desenharBotaoPausa();
    talvezAnimar();
  }
  desenharBotaoPausa();

  // Vista: por fora (a que abre) ou por dentro (o corte)
  let vista = 'fora';
  const botoesVista = [['fora', 'Por fora'], ['dentro', 'Por dentro']].map(([id, rotulo]) => el('button', {
    type: 'button', class: 'chip-estilo', 'aria-pressed': String(id === vista), 'data-vista': id,
    onclick: () => trocarVista(id),
  }, rotulo));
  const seletorVista = el('div', { class: 'mol-seletor seletor-segmentado', role: 'group', 'aria-label': 'Vista' }, botoesVista);
  const legenda = el('ul', { class: 'mol-legenda' });
  const textoEstado = el('div', { class: 'mol-estado', 'aria-live': 'polite' });
  const explicacao = el('div', { class: 'mol-texto' });
  const saibaMais = el('details', { class: 'mol-saiba-mais' }, el('summary', {}, 'Saiba mais'), explicacao);
  animarDetalhes(saibaMais);
  const celular = matchMedia('(max-width: 760px)');
  const ajustarSaibaMais = () => { saibaMais.open = !celular.matches; };
  ajustarSaibaMais();
  celular.addEventListener('change', ajustarSaibaMais);
  const caixaReacao = el('div', { class: 'mol-reacao', hidden: true, 'aria-live': 'polite' });
  const credito = el('p', { class: 'mol-credito' }, 'Modelo próprio do EpiFácil, gerado do zero no Blender (modelos/coracao/gerar_coracao.py). Didático: as formas são simplificadas.');

  const cartao = el('section', { class: 'cartao calc-3d calc-coracao' },
    el('h2', {}, config.titulo),
    config.descricao ? el('p', { class: 'mol-descricao' }, config.descricao) : null,
    seletorVista,
    caixaReacao,
    el('div', { class: 'mol-corpo' },
      moldura,
      // O texto fica ao lado do modelo, para a coluna da direita não sobrar vazia
      el('div', { class: 'mol-lado' }, legenda, textoEstado, saibaMais)),
    credito);

  function desenharPaineis() {
    legenda.replaceChildren(...LEGENDA[vista].map((l) => el('li', {},
      el('span', { class: 'mol-cor', style: `background:${l.cor}` }), l.texto)));
    explicacao.replaceChildren(...TEXTO[vista].map((t) => el('p', {}, t)));
  }
  desenharPaineis();

  // ---- three.js
  let lib = null;
  let renderer = null;
  let cena = null;
  let camera = null;
  let controles = null;
  const modelos = {};          // vista → Promise<grupo>
  let atual = null;            // o grupo na cena
  let malhas = [];             // as malhas do grupo atual, com morph targets
  let vistaInicial = null;     // { posicao, alvo }
  let iniciado = false;

  function criarRenderer() {
    const { THREE, OrbitControls } = lib;
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    // Neutral: preserva a saturação das cores didáticas (o AgX, do Blender, as deixava lavadas aqui)
    renderer.toneMapping = THREE.NeutralToneMapping;
    palco.append(renderer.domElement);
    cena = new THREE.Scene();
    cena.add(new THREE.HemisphereLight(0xffffff, 0x2a3442, 1.0));
    const chave = new THREE.DirectionalLight(0xffffff, 1.7);
    chave.position.set(-0.6, 1, 1.2);
    const contra = new THREE.DirectionalLight(0xffffff, 1.1);
    contra.position.set(1, 0.4, -1);
    cena.add(chave, contra);
    camera = new THREE.PerspectiveCamera(30, 1, 0.005, 10);
    controles = new OrbitControls(camera, renderer.domElement);
    controles.enableDamping = true;   // inércia ao soltar
    controles.dampingFactor = 0.08;
    controles.addEventListener('change', pedirQuadro);
    new ResizeObserver(redimensionar).observe(palco);
    redimensionar();
    pintarFundo();
    new MutationObserver(pintarFundo).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema-efetivo', 'data-theme'] });
    ligarCursores();
  }

  function redimensionar() {
    if (!renderer) return;
    const w = palco.clientWidth || 1;
    const h = palco.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pedirQuadro();
  }

  // Fundo com a cor da moldura no tema atual
  function pintarFundo() {
    if (!renderer) return;
    const [r, g, b] = getComputedStyle(moldura).backgroundColor.match(/\d+(\.\d+)?/g).map(Number);
    renderer.setClearColor(new lib.THREE.Color(`rgb(${r}, ${g}, ${b})`), 1);
    pedirQuadro();
  }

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

  function carregarModelo(qual) {
    modelos[qual] ??= new Promise((resolver, rejeitar) => {
      new lib.GLTFLoader().load(config.arquivos[qual], (gltf) => {
        const grupo = gltf.scene;
        grupo.traverse((o) => {
          if (!o.isMesh) return;
          // O sangue é translúcido: sem escrever profundidade, para não esconder a parede de trás
          if (o.material.transparent) {
            o.material.depthWrite = false;
            // Um pouco para trás na profundidade: sem isso, onde o sangue encosta na parede ou na
            // valva, as duas faces disputam o mesmo lugar e piscam
            o.material.polygonOffset = true;
            o.material.polygonOffsetFactor = 2;
            o.material.polygonOffsetUnits = 2;
            o.renderOrder = 1;
          }
        });
        resolver(grupo);
      }, undefined, (e) => { delete modelos[qual]; rejeitar(e); });
    });
    return modelos[qual];
  }

  // Enquadra o modelo: a câmera olha de onde o modelo pede (userData.frente, gravado pelo Blender)
  function enquadrar(grupo) {
    const { THREE } = lib;
    const esfera = new THREE.Box3().setFromObject(grupo).getBoundingSphere(new THREE.Sphere());
    const malha = grupo.getObjectByProperty('isMesh', true);
    const frente = new THREE.Vector3(...(malha?.userData?.frente ?? [0, 0, 1])).normalize();
    // A esfera em volta de um coração alongado (e com os vasos) sobra muito: 0,62 dela enche o quadro
    const distancia = esfera.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.62;
    vistaInicial = { posicao: esfera.center.clone().add(frente.multiplyScalar(distancia)), alvo: esfera.center.clone() };
    camera.position.copy(vistaInicial.posicao);
    controles.target.copy(vistaInicial.alvo);
    controles.minDistance = esfera.radius * 0.6;
    controles.maxDistance = esfera.radius * 8;
    controles.update();
  }

  async function mostrar(qual, { primeira = false } = {}) {
    const avisoAtrasado = setTimeout(() => { aviso.textContent = 'Carregando o modelo 3D…'; aviso.hidden = false; }, 250);
    try {
      lib ??= await carregarBibliotecas();
      if (!renderer) criarRenderer();
      const grupo = await carregarModelo(qual);
      if (qual !== vista) return;
      if (atual) cena.remove(atual);
      esconderEtiqueta();
      atual = grupo;
      cena.add(grupo);
      malhas = [];
      grupo.traverse((o) => { if (o.isMesh && o.morphTargetDictionary) malhas.push(o); });
      // A primeira vez enquadra; ao trocar de vista, a câmera fica onde a pessoa deixou
      if (primeira || !vistaInicial) enquadrar(grupo);
      aplicarFormas(0);
      aviso.hidden = true;
      pedirQuadro();
      talvezAnimar();
      // Depois da primeira, baixa a outra vista com calma, para a troca ser imediata
      if (primeira) {
        const outra = qual === 'dentro' ? 'fora' : 'dentro';
        const baixar = () => carregarModelo(outra).catch(() => {});
        if ('requestIdleCallback' in window) requestIdleCallback(baixar); else setTimeout(baixar, 1500);
      }
    } catch (e) {
      console.error(e);
      aviso.hidden = false;
      aviso.textContent = semWebGL()
        ? 'Este navegador não consegue mostrar modelos 3D (WebGL desligado).'
        : 'Não foi possível carregar o modelo 3D. Verifique a conexão e tente de novo.';
    } finally {
      clearTimeout(avisoAtrasado);
    }
  }

  function trocarVista(qual) {
    if (qual === vista) return;
    vista = qual;
    botoesVista.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vista === qual)));
    desenharPaineis();
    if (iniciado) mostrar(qual);
  }

  // Desliza a câmera de volta à vista inicial
  function reorientar() {
    if (!vistaInicial) return;
    const dePos = camera.position.clone();
    const deAlvo = controles.target.clone();
    if (devagar()) {
      camera.position.copy(vistaInicial.posicao);
      controles.target.copy(vistaInicial.alvo);
      controles.update();
      return;
    }
    const inicio = performance.now();
    const quadro = (agora) => {
      const t = Math.min(1, (agora - inicio) / 550);
      const e = 1 - (1 - t) ** 3;
      camera.position.lerpVectors(dePos, vistaInicial.posicao, e);
      controles.target.lerpVectors(deAlvo, vistaInicial.alvo, e);
      controles.update();
      if (t < 1) requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  // ---- o batimento
  let reacao = null;
  const parametros = () => ({
    fc: reacao?.fc ?? 72, amplitude: reacao?.amplitude ?? 1,
    dilatado: reacao?.dilatado ?? 0, hipertrofia: reacao?.hipertrofia ?? 0,
  });

  /**
   * Pesos dos morph targets num instante t (segundos) do ciclo. O ventrículo fica cheio na contração
   * isovolumétrica, esvazia na ejeção (mais rápido no começo), fica vazio no relaxamento, enche
   * rápido no começo da diástole e completa com a contração dos átrios no fim.
   */
  function pesos(t) {
    const p = parametros();
    const f = temposDoCiclo(p.fc);
    let s = t % f.ciclo;
    let sistole;
    let atrio = 0;
    const kick = Math.min(0.12, f.enchimento * 0.3);
    if (s < f.contracao) sistole = 0;
    else if ((s -= f.contracao) < f.ejecao) sistole = 1 - (1 - s / f.ejecao) ** 1.8;
    else if ((s -= f.ejecao) < f.relaxamento) sistole = 1;
    else {
      s -= f.relaxamento;
      const passivo = f.enchimento - kick;
      if (s < passivo) sistole = 0.2 + 0.8 * (1 - s / passivo) ** 3;
      else {
        const u = (s - passivo) / kick;
        sistole = 0.2 * (1 - u);
        atrio = Math.sin(Math.PI * u);
      }
    }
    return { sistole: sistole * p.amplitude, atrio, dilatado: p.dilatado, hipertrofia: p.hipertrofia };
  }

  // ---- clique: o nome da parte, numa etiqueta que acompanha o ponto clicado
  let alvo = null;   // { malha, local (ponto nas coordenadas da malha), id }
  function parteEm(x, y) {
    const { THREE } = lib;
    const caixa = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - caixa.left) / caixa.width) * 2 - 1, -((y - caixa.top) / caixa.height) * 2 + 1);
    const raio = new THREE.Raycaster();
    raio.setFromCamera(ndc, camera);
    const [hit] = raio.intersectObjects(malhas, false);
    if (!hit?.face) return null;
    const geo = hit.object.geometry;
    const attr = geo.getAttribute('_parte') ?? geo.getAttribute('_PARTE');
    const ids = hit.object.userData?.partes;
    if (!attr || !ids) return null;
    const id = ids[Math.round(attr.getX(hit.face.a))];
    return id && PARTES[id] ? { malha: hit.object, local: hit.object.worldToLocal(hit.point.clone()), id } : null;
  }
  function mostrarEtiqueta(achado) {
    const p = PARTES[achado.id];
    etiqueta.replaceChildren(...[
      el('strong', {}, p.titulo),
      p.detalhe ? el('span', { class: 'mol-etiqueta-detalhe' }, p.detalhe) : null,
      el('span', { class: 'mol-etiqueta-nota' }, p.nota),
    ].filter(Boolean));
    alvo = achado;
    etiqueta.hidden = false;
    etiqueta.classList.remove('nova');
    void etiqueta.offsetWidth;
    etiqueta.classList.add('nova');
    posicionarEtiqueta();
  }
  function esconderEtiqueta() {
    alvo = null;
    etiqueta.hidden = true;
  }
  function posicionarEtiqueta() {
    if (!alvo || !camera) return;
    const p = alvo.malha.localToWorld(alvo.local.clone()).project(camera);
    const x = (p.x + 1) / 2 * palco.clientWidth;
    const y = (1 - p.y) / 2 * palco.clientHeight;
    const fora = p.z > 1 || x < 0 || y < 0 || x > palco.clientWidth || y > palco.clientHeight;
    etiqueta.style.visibility = fora ? 'hidden' : '';
    etiqueta.classList.toggle('embaixo', y < etiqueta.offsetHeight + 16);
    const meia = etiqueta.offsetWidth / 2;
    const xx = Math.max(meia + 6, Math.min(palco.clientWidth - meia - 6, x));
    etiqueta.style.setProperty('--x', `${xx}px`);
    etiqueta.style.setProperty('--y', `${y}px`);
    etiqueta.style.setProperty('--seta', `${x - xx}px`);
  }
  // Clique sem arrastar: esquerdo mostra (ou, na mesma parte, fecha); direito ou no vazio fecha
  let apertou = null;
  palco.addEventListener('pointerdown', (e) => { apertou = { x: e.clientX, y: e.clientY, botao: e.button }; });
  palco.addEventListener('pointerup', (e) => {
    if (!apertou || !renderer || Math.hypot(e.clientX - apertou.x, e.clientY - apertou.y) > 4) { apertou = null; return; }
    const botao = apertou.botao;
    apertou = null;
    if (botao === 2) return esconderEtiqueta();
    if (botao !== 0) return;
    const achado = parteEm(e.clientX, e.clientY);
    if (!achado || achado.id === alvo?.id) return esconderEtiqueta();
    mostrarEtiqueta(achado);
  });
  palco.addEventListener('contextmenu', (e) => e.preventDefault());

  function aplicarFormas(t) {
    const w = pesos(t);
    for (const m of malhas) {
      for (const [nome, i] of Object.entries(m.morphTargetDictionary)) m.morphTargetInfluences[i] = w[nome] ?? 0;
    }
  }

  let quadroAnim = 0;
  let pedido = 0;
  let naTela = false;
  const inicioRelogio = performance.now();
  function pedirQuadro() {
    if (quadroAnim || pedido || !renderer) return;
    pedido = requestAnimationFrame(() => {
      pedido = 0;
      const deslizando = controles.update();   // a inércia do giro continua com o coração parado
      renderer.render(cena, camera);
      posicionarEtiqueta();
      if (deslizando) pedirQuadro();
    });
  }
  function animar(agora) {
    aplicarFormas((agora - inicioRelogio) / 1000);
    controles.update();
    renderer.render(cena, camera);
    posicionarEtiqueta();
    quadroAnim = requestAnimationFrame(animar);
  }
  function talvezAnimar() {
    const deve = renderer && atual && !pausado && naTela && !document.hidden;
    if (deve && !quadroAnim) quadroAnim = requestAnimationFrame(animar);
    if (!deve && quadroAnim) {
      cancelAnimationFrame(quadroAnim);
      quadroAnim = 0;
      // Parado, o coração fica na diástole (cheio), com a dilatação e a hipertrofia de agora
      if (atual) { aplicarFormas(0); pedirQuadro(); }
    }
  }
  document.addEventListener('visibilitychange', talvezAnimar);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
    pausado = devagar();
    desenharBotaoPausa();
    talvezAnimar();
  });

  // ---- reação aos valores (a mesma caixa do cartão das moléculas)
  const pecas = {};
  const escreverSe = (e, texto) => { if (e.textContent !== texto) e.textContent = texto; };
  function desenharReacao(r) {
    caixaReacao.hidden = !r;
    if (!r) return;
    if (!pecas.titulo) {
      pecas.titulo = el('p', { class: 'calc-rotulo' });
      pecas.rotuloDestaque = el('span', { class: 'mol-reacao-rotulo' });
      pecas.valor = el('strong', { class: 'mol-reacao-valor' });
      pecas.conta = el('span', { class: 'mol-reacao-conta' });
      pecas.destaque = el('div', { class: 'mol-reacao-destaque' },
        el('div', { class: 'mol-reacao-numero' }, pecas.rotuloDestaque, pecas.valor), pecas.conta);
      pecas.textos = el('div', { class: 'mol-reacao-textos' });
      caixaReacao.replaceChildren(el('div', { class: 'mol-reacao-topo' }, pecas.titulo), pecas.destaque, pecas.textos);
    }
    escreverSe(pecas.titulo, r.titulo ?? 'Neste coração');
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

  function textoDoEstado() {
    const p = parametros();
    const t = temposDoCiclo(p.fc);
    textoEstado.replaceChildren(
      el('p', { class: 'mol-estado-titulo' }, reacao ? 'Com os valores digitados' : 'Adulto em repouso'),
      el('p', {}, `${Math.round(p.fc)} bpm: sístole de ${(t.contracao + t.ejecao).toFixed(2).replace('.', ',')} s e diástole de ${(t.relaxamento + t.enchimento).toFixed(2).replace('.', ',')} s.`));
  }
  textoDoEstado();

  cartao.reagir = (valores, contexto) => {
    reacao = config.reagir?.(valores, contexto) ?? null;
    desenharReacao(reacao);
    textoDoEstado();
    if (atual && !quadroAnim) { aplicarFormas(0); pedirQuadro(); }
  };

  // Só baixa a biblioteca e o modelo quando o cartão chega perto da tela; só anima com ele na tela
  const observador = new IntersectionObserver((entradas) => {
    if (!iniciado && entradas.some((e) => e.isIntersecting)) {
      iniciado = true;
      mostrar(vista, { primeira: true });
    }
  }, { rootMargin: '200px' });
  observador.observe(cartao);
  new IntersectionObserver((entradas) => {
    naTela = entradas.some((e) => e.isIntersecting);
    talvezAnimar();
  }).observe(moldura);

  return cartao;
}

function semWebGL() {
  try {
    const c = document.createElement('canvas');
    return !(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return true;
  }
}
