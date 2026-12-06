// Cartões retráteis nas páginas das calculadoras: todo cartão com cabeçalho (título h2 ou rótulo
// como "Interpretação"), menos o formulário, ganha um botão no canto que recolhe e expande.
// Recolhido, fica só o cabeçalho (e a conclusão, no cartão do resultado). Liga sozinho nos cartões
// que as páginas criarem, como a pílula dos seletores (padrão do site).
// O conteúdo do resultado é recriado a cada conta (trocarConteudo): o botão volta para o lugar.
import { reduzir } from './animar.js';

const DURACAO = 300;
const CABECALHO = ':scope > h2, :scope > .calc-rotulo';
const SELETOR_CARTAO = '.vista-calculadora .cartao:not(.calc-formulario)';
const SETA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const ligados = new WeakSet();

function ligar(cartao) {
  if (ligados.has(cartao)) return;
  ligados.add(cartao);
  cartao.classList.add('retratil');

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao-retratil';
  botao.innerHTML = SETA;
  const titulo = () => cartao.querySelector(CABECALHO)?.textContent.trim() || 'cartão';
  const marcar = () => {
    const aberto = !cartao.classList.contains('recolhido');
    botao.setAttribute('aria-expanded', String(aberto));
    botao.setAttribute('aria-label', `${aberto ? 'Recolher' : 'Expandir'}: ${titulo()}`);
    botao.title = aberto ? 'Recolher' : 'Expandir';
  };

  let animacao = null;
  const alternar = () => {
    const de = cartao.getBoundingClientRect().height;
    animacao?.cancel();
    cartao.classList.toggle('recolhido');
    marcar();
    if (reduzir.matches) return;
    const para = cartao.getBoundingClientRect().height;
    cartao.style.overflow = 'hidden';
    const esta = cartao.animate({ height: [`${de}px`, `${para}px`] }, { duration: DURACAO, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    animacao = esta;
    const soltar = () => { if (animacao === esta) { cartao.style.overflow = ''; animacao = null; } };
    esta.onfinish = soltar;
    esta.oncancel = soltar;
    // Garantia: com a aba em segundo plano o navegador pode congelar a animação e o fim não chegar
    setTimeout(() => { if (animacao === esta) esta.cancel(); }, DURACAO + 150);
  };
  botao.addEventListener('click', alternar);
  // O título também abre e fecha
  cartao.addEventListener('click', (e) => {
    const h = e.target.closest('h2, .calc-rotulo');
    if (h && h.parentElement === cartao && !botao.hidden) alternar();
  });

  // Só aparece quando há o que recolher: um cabeçalho e algo além dele (o resultado vazio,
  // só com "Preencha os valores…", fica sem a seta)
  const posicionar = () => {
    if (!cartao.contains(botao)) cartao.prepend(botao);
    const temCabecalho = !!cartao.querySelector(CABECALHO);
    const temConteudo = [...cartao.children].some((c) => c !== botao && !c.hidden && !c.matches('h2, .calc-rotulo, .calc-conclusao'));
    botao.hidden = !(temCabecalho && temConteudo);
    cartao.classList.toggle('pode-recolher', !botao.hidden);
    if (botao.hidden) cartao.classList.remove('recolhido');
    marcar();
  };
  new MutationObserver(posicionar).observe(cartao, { childList: true });
  posicionar();
}

function procurar(raiz) {
  if (raiz.matches?.(SELETOR_CARTAO)) ligar(raiz);
  raiz.querySelectorAll?.(SELETOR_CARTAO).forEach(ligar);
}

export function iniciarRetrateis() {
  procurar(document.body);
  new MutationObserver((mudancas) => {
    for (const m of mudancas) for (const n of m.addedNodes) if (n.nodeType === 1 && !(n instanceof SVGElement)) procurar(n);
  }).observe(document.body, { childList: true, subtree: true });
}
