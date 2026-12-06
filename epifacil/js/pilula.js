// Pílula do item ativo (como no Portal de Chamados): ao trocar, o destaque desliza até o novo item
// e para em cima dele, sem passar do ponto; o ícone do item novo dá um pulinho.
// Vale para a sidebar (aria-current) e para todo seletor de modo/aba (.seletor-segmentado, aria-pressed),
// inclusive os criados depois (calculadoras, 3D, pirâmide): é o padrão de troca de aba do site.
// Ao abrir, mostrar uma página, recolher a barra ou mudar o tamanho da tela, só reposiciona, sem animar.
// Com "reduzir movimento" ligado no sistema, pula direto.
import { reduzir } from './animar.js';

const DURACAO = 340;
const MOLA = 'cubic-bezier(.34, 1.56, .64, 1)';   // pulinho do ícone
const DESLIZE = 'cubic-bezier(.22, 1, .36, 1)';   // pílula: desacelera até parar, sem ultrapassar

/**
 * Liga a pílula num contêiner. `seletorAtivo` acha o item ativo; `atributo` é o que muda quando
 * o item ativo troca. O contêiner precisa ser o offsetParent dos itens (position: relative).
 */
function criarPilula(caixa, { classe, classeCaixa, seletorAtivo, atributo }) {
  const pilula = document.createElement('span');
  pilula.className = classe;
  pilula.setAttribute('aria-hidden', 'true');
  caixa.prepend(pilula);
  caixa.classList.add(classeCaixa);

  let atual = null;   // { x, y, w, h } onde a pílula está
  let itemAtual = null;

  const medir = (a) => ({ x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight });
  // Só transform (deslocar e escalar a partir do tamanho final): roda na placa de vídeo e não trava
  // quando a página está ocupada (ex.: os gráficos da análise se redesenhando ao voltar para ela)
  let tamanho = { w: 1, h: 1 };
  const pos = ({ x, y, w, h }) => ({ transform: `translate(${x}px, ${y}px) scale(${w / tamanho.w}, ${h / tamanho.h})` });
  const fixar = (r) => {
    tamanho = { w: r.w, h: r.h };
    Object.assign(pilula.style, { width: `${r.w}px`, height: `${r.h}px` }, pos(r));
    atual = r;
  };

  const ativo = () => caixa.querySelector(seletorAtivo);

  // Reposiciona sem animar
  const ajustar = () => {
    const a = ativo();
    pilula.hidden = !a || !a.offsetWidth;
    if (pilula.hidden) return;
    pilula.getAnimations().forEach((x) => x.cancel());
    fixar(medir(a));
    itemAtual = a;
  };

  const mover = () => {
    const a = ativo();
    if (!a || !a.offsetWidth) { ajustar(); return; }
    if (a === itemAtual) return;
    const de = atual;
    const para = medir(a);
    itemAtual = a;
    if (!de || pilula.hidden || reduzir.matches) { pilula.hidden = false; fixar(para); return; }

    // Partindo de onde estiver agora (se trocar no meio da animação, segue dali)
    const agora = pilula.getBoundingClientRect();
    const base = caixa.getBoundingClientRect();
    const inicio = pilula.getAnimations().length
      ? { x: agora.left - base.left - caixa.clientLeft + caixa.scrollLeft, y: agora.top - base.top - caixa.clientTop + caixa.scrollTop, w: agora.width, h: agora.height }
      : de;
    pilula.getAnimations().forEach((x) => x.cancel());
    fixar(para);

    // Desliza até o novo item e para nele, sem sair da área do item (mesmo vindo de longe)
    pilula.animate([pos(inicio), pos(para)], { duration: DURACAO, easing: DESLIZE });

    // Ícone do item novo: pulinho com uma leve girada, quando a pílula chega
    const icone = a.querySelector('svg');
    icone?.animate([
      { transform: 'scale(1) rotate(0deg)' },
      { transform: 'scale(1.22) rotate(-8deg)', offset: 0.4 },
      { transform: 'scale(.95) rotate(3deg)', offset: 0.7 },
      { transform: 'scale(1) rotate(0deg)' },
    ], { duration: 380, delay: DURACAO * 0.4, easing: MOLA });
  };

  new MutationObserver(mover).observe(caixa, { subtree: true, attributes: true, attributeFilter: [atributo] });
  // Itens novos, barra recolhida/expandida, página que estava escondida e apareceu, quebra de linha
  new MutationObserver(ajustar).observe(caixa, { childList: true });
  new ResizeObserver(ajustar).observe(caixa);
  ajustar();
}

const SEGMENTADO = {
  classe: 'pilula-seg', classeCaixa: 'com-pilula', seletorAtivo: '.chip-estilo[aria-pressed="true"]', atributo: 'aria-pressed',
};
const ligados = new WeakSet();
function ligarSeletores(raiz) {
  const caixas = raiz.matches?.('.seletor-segmentado') ? [raiz] : [...(raiz.querySelectorAll?.('.seletor-segmentado') ?? [])];
  for (const c of caixas) {
    if (ligados.has(c)) continue;
    ligados.add(c);
    criarPilula(c, SEGMENTADO);
  }
}

export function iniciarPilula() {
  const nav = document.querySelector('.sidebar nav');
  if (nav) {
    criarPilula(nav, {
      classe: 'pilula-nav', classeCaixa: 'com-pilula', seletorAtivo: '.sidebar-ferramenta[aria-current="page"]', atributo: 'aria-current',
    });
  }
  // Seletores de modo/aba: os que já existem e os que as páginas criarem depois
  ligarSeletores(document.body);
  new MutationObserver((mudancas) => {
    for (const m of mudancas) for (const n of m.addedNodes) if (n.nodeType === 1 && !(n instanceof SVGElement)) ligarSeletores(n);
  }).observe(document.body, { childList: true, subtree: true });
}
