// Pílula da aba aberta na sidebar (como no Portal de Chamados): ao trocar de aba, o destaque
// desliza até a nova com um leve quique no fim, e o ícone da aba nova dá um pulinho.
// Ao abrir o site, recolher a barra ou mudar o tamanho da tela, só reposiciona, sem animar.
// Com "reduzir movimento" ligado no sistema, pula direto.
import { reduzir } from './animar.js';

const DURACAO = 480;
const MOLA = 'cubic-bezier(.34, 1.56, .64, 1)';

export function iniciarPilula() {
  const nav = document.querySelector('.sidebar nav');
  if (!nav) return;
  const pilula = document.createElement('span');
  pilula.className = 'pilula-nav';
  pilula.setAttribute('aria-hidden', 'true');
  nav.prepend(pilula);
  nav.classList.add('com-pilula');

  let atual = null;   // { x, y, w, h } onde a pílula está
  let linkAtual = null;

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

  const ativo = () => nav.querySelector('.sidebar-ferramenta[aria-current="page"]');

  // Reposiciona sem animar (abrir o site, recolher a barra, tela mudou de tamanho)
  const ajustar = () => {
    const a = ativo();
    pilula.hidden = !a || !a.offsetWidth;
    if (pilula.hidden) return;
    pilula.getAnimations().forEach((x) => x.cancel());
    fixar(medir(a));
    linkAtual = a;
  };

  const mover = () => {
    const a = ativo();
    if (!a || !a.offsetWidth) { ajustar(); return; }
    if (a === linkAtual) return;
    const de = atual;
    const para = medir(a);
    linkAtual = a;
    if (!de || pilula.hidden || reduzir.matches) { pilula.hidden = false; fixar(para); return; }

    // Partindo de onde estiver agora (se trocar de aba no meio da animação, segue dali)
    const agora = pilula.getBoundingClientRect();
    const base = nav.getBoundingClientRect();
    const inicio = pilula.getAnimations().length
      ? { x: agora.left - base.left + nav.scrollLeft, y: agora.top - base.top + nav.scrollTop, w: agora.width, h: agora.height }
      : de;
    pilula.getAnimations().forEach((x) => x.cancel());
    fixar(para);

    // Desliza até a nova e passa um pouquinho do ponto antes de assentar (sem esticar nem amassar)
    pilula.animate([pos(inicio), pos(para)], { duration: DURACAO, easing: MOLA });

    // Ícone da aba nova: pulinho com uma leve girada, quando a pílula chega
    const icone = a.querySelector('svg');
    icone?.animate([
      { transform: 'scale(1) rotate(0deg)' },
      { transform: 'scale(1.22) rotate(-8deg)', offset: 0.4 },
      { transform: 'scale(.95) rotate(3deg)', offset: 0.7 },
      { transform: 'scale(1) rotate(0deg)' },
    ], { duration: 480, delay: DURACAO * 0.45, easing: MOLA });
  };

  // A aba aberta muda quando js/vistas.js troca o aria-current
  new MutationObserver(mover).observe(nav, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  // Itens novos (calculadoras), barra recolhida/expandida, gaveta do celular
  new MutationObserver(ajustar).observe(nav, { childList: true });
  new ResizeObserver(ajustar).observe(nav);
  ajustar();
}
