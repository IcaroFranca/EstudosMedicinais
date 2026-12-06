// Animações do site inteiro, no mesmo espírito das calculadoras. Só anima quando algo acontece
// na tela; abrir uma aba ou entrar no site não anima nada.
// - o que estava escondido (classe .oculto ou atributo hidden) e aparece: cartões deslizam,
//   blocos menores se abrem crescendo;
// - quem chama pode animar o que quiser com entrarEmCascata (resultados, itens novos de lista).
// Usa Web Animations, que não se repetem ao voltar para uma aba. As animações de CSS (calculadoras,
// Assistente) se repetiriam ao reaparecer; por isso, ao terminar, ficam desligadas no elemento.
// Com "reduzir movimento" ligado no sistema, nada anima.

export const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

const MOLA = 'cubic-bezier(.34, 1.56, .64, 1)';   // passa um pouco do ponto e volta
const SUAVE = 'cubic-bezier(.22, 1, .36, 1)';

const ENTRADA = [
  { opacity: 0, transform: 'translateY(14px) scale(.985)', filter: 'blur(4px)' },
  { opacity: 1, transform: 'none', filter: 'none' },
];

const visivel = (el) => el.getClientRects().length > 0;

/** Faz os elementos entrarem um a um. Os que já estão animando recomeçam. */
export function entrarEmCascata(elementos, { passo = 55, max = 10, duracao = 560, atrasoInicial = 0 } = {}) {
  if (reduzir.matches) return;
  [...elementos].filter(visivel).forEach((el, i) => {
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(ENTRADA, { duration: duracao, delay: atrasoInicial + Math.min(i, max) * passo, easing: MOLA, fill: 'backwards' });
  });
}

/** Abre o elemento crescendo de altura zero até a dele (para blocos que surgem no meio da página). */
function abrir(el) {
  const altura = el.getBoundingClientRect().height;
  if (!altura || altura > 600) { entrarEmCascata([el], { duracao: 460 }); return; }
  const overflow = el.style.overflow;
  el.style.overflow = 'hidden';
  const anim = el.animate(
    [{ height: '0px', opacity: 0, transform: 'translateY(-4px)' }, { height: `${altura}px`, opacity: 1, transform: 'none' }],
    { duration: 380, easing: SUAVE },
  );
  const soltar = () => { el.style.overflow = overflow; };
  anim.onfinish = soltar;
  anim.oncancel = soltar;
}

/** Fecha o elemento (encolhe e some). Resolve quando acabar, para então tirá-lo da página. */
export function sairAnimando(el) {
  if (reduzir.matches || !visivel(el)) return Promise.resolve();
  const altura = el.getBoundingClientRect().height;
  el.style.overflow = 'hidden';
  const anim = el.animate(
    [{ height: `${altura}px`, opacity: 1, transform: 'none' }, { height: '0px', opacity: 0, transform: 'translateX(-12px)' }],
    { duration: 260, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' },
  );
  // Garantia: se o navegador atrasar o fim (aba em segundo plano), segue mesmo assim
  return Promise.race([anim.finished.catch(() => {}), new Promise((ok) => setTimeout(ok, 400))]);
}

// Partes que mostram e escondem coisas por conta própria (listas de sugestões, menu, avisos)
const IGNORAR = '.combo-lista, [role="listbox"], .contador, .fundo-menu, .aviso-rapido, .vista-calculadora, #portao, .calc-erro';

const tinhaOculto = (antigo) => (antigo ?? '').split(/\s+/).includes('oculto');

// Animações de CSS de entrada: ao terminarem, ficam desligadas no elemento, para não recomeçarem
// quando a aba é escondida e mostrada de novo (o navegador reinicia animações de CSS nesse caso)
const ENTRADAS_CSS = new Set(['calc-entra', 'calc-pop', 'calc-mudou', 'chip-pop', 'assistente-entra', 'assistente-entra-direita', 'assistente-pop']);

export function iniciarAnimacoes() {
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'calc-pulso') e.target.classList.add('animou-antes'); // o pulso é do ::before
    else if (ENTRADAS_CSS.has(e.animationName) && !e.pseudoElement) e.target.style.animation = 'none';
  }, true);

  // Coisas que estavam escondidas e aparecem (enquanto a página ainda carrega e na tela de login, não)
  const layout = document.querySelector('.layout');
  if (!layout) return;
  new MutationObserver((registros) => {
    if (reduzir.matches || document.documentElement.hasAttribute('data-portao') || document.readyState !== 'complete') return;
    const apareceram = new Set();
    for (const r of registros) {
      const el = r.target;
      if (!(el instanceof HTMLElement) || el.closest(IGNORAR)) continue;
      const estavaEscondido = r.attributeName === 'hidden' ? r.oldValue !== null : tinhaOculto(r.oldValue);
      const agoraVisivel = !el.hidden && !el.classList.contains('oculto');
      if (estavaEscondido && agoraVisivel) apareceram.add(el);
    }
    // Se o pai e o filho aparecem juntos, anima só o pai (ele leva os cartões em cascata)
    const lista = [...apareceram].filter((el) => ![...apareceram].some((o) => o !== el && o.contains(el)));
    const cartoes = [];
    for (const el of lista) {
      if (el.matches('.cartao')) cartoes.push(el);
      else if (el.querySelector(':scope > .cartao')) cartoes.push(...el.querySelectorAll(':scope > :not(.oculto)'));
      else abrir(el);
    }
    entrarEmCascata(cartoes);
  }).observe(layout, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'], attributeOldValue: true });
}
