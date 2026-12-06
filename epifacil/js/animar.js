// Animações do site inteiro, no mesmo espírito das calculadoras: em vez de aparecer de uma vez,
// o conteúdo entra em cascata, com um pequeno "quique".
// - troca de aba (e a entrada depois do login): as partes da aba aberta entram uma a uma;
// - o que estava escondido (classe .oculto ou atributo hidden) e aparece: cartões deslizam,
//   blocos menores se abrem crescendo;
// - quem chama pode animar o que quiser com entrarEmCascata (resultados, itens novos de lista).
// Usa Web Animations, sem classes extras. Com "reduzir movimento" ligado no sistema, nada anima.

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

// O que entra em cascata em cada aba (em ordem de documento)
function partesDaVista(vista) {
  if (vista === 'analise') return '.coluna-principal > .cabecalho-pagina, main > :not(#resultados):not(.oculto), #resultados:not(.oculto) > :not(.oculto)';
  if (vista === 'minhas') return '#vista-minhas .cabecalho-pagina, #vista-minhas .conta-nuvem:not(.oculto), #vista-minhas .item-analise, #vista-minhas .lista-analises > .vazio';
  if (vista === 'assistente') return '#vista-assistente .assistente-barra, #vista-assistente .conversa, #vista-assistente .caixa-entrada';
  const pagina = `.vista-calculadora[data-pagina="${CSS.escape(vista)}"]`;
  return `${pagina} .cabecalho-pagina, ${pagina} .calc-conteudo > *`;
}

function animarVista(vista) {
  entrarEmCascata(document.querySelectorAll(partesDaVista(vista)), { passo: 60 });
}

// Partes que mostram e escondem coisas por conta própria (listas de sugestões, menu, avisos)
const IGNORAR = '.combo-lista, [role="listbox"], .contador, .fundo-menu, .aviso-rapido, .vista-calculadora, #portao, .calc-erro';

const tinhaOculto = (antigo) => (antigo ?? '').split(/\s+/).includes('oculto');

export function iniciarAnimacoes() {
  // Troca de aba
  window.addEventListener('epifacil:vista', (e) => animarVista(e.detail));

  // Entrada depois do login: o portão some e a aba aberta entra
  const raiz = document.documentElement;
  new MutationObserver(() => {
    if (!raiz.hasAttribute('data-portao')) animarVista(raiz.dataset.vista || 'analise');
  }).observe(raiz, { attributes: true, attributeFilter: ['data-portao'] });

  // Coisas que estavam escondidas e aparecem
  const layout = document.querySelector('.layout');
  if (!layout) return;
  new MutationObserver((registros) => {
    if (reduzir.matches) return;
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
