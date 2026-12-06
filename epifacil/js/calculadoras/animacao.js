// Troca do conteúdo do resultado com animação, em vez de piscar de uma vez:
// - nada mudou no texto: não mexe em nada;
// - mesma estrutura (mesmos passos, mesma conclusão), só números diferentes: só troca, sem
//   animação (o resultado acompanha a digitação em tempo real, e animar a cada tecla cansa);
// - estrutura nova: a caixa cresce ou encolhe suavemente e as peças entram em cascata,
//   com a conclusão "saltando" e os passos de alerta pulsando.
// Com "reduzir movimento" ligado no sistema, só troca.

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

// Peças que entram uma a uma: o que está solto na caixa, cada passo e o cabeçalho de cada seção
// (o botão de recolher, js/retratil.js, não é peça do resultado)
const SELETOR = [
  ':scope > :not(ol):not(.calc-secao):not(.botao-retratil)',
  ':scope > ol > li',
  ':scope > .calc-secao > :not(ol)',
  ':scope > .calc-secao > ol > li',
].join(', ');
const pecas = (caixa) => [...caixa.querySelectorAll(SELETOR)];

// Assinatura da estrutura: tipo de cada peça e, nos passos, o título sem os números
// ("Incidência: 33,3 por 100 mil" e "Incidência: 33,4 por 100 mil" são o mesmo passo)
// (sem as classes da própria animação, que só as peças antigas têm)
const classes = (p) => [...p.classList].filter((c) => c !== 'calc-entra').join('.');
const semNumeros = (texto) => texto.replace(/\d[\d.,]*/g, '#');
const estrutura = (lista) => lista.map((p) => {
  if (p.matches('li')) return `li:${semNumeros(p.querySelector(':scope > strong')?.textContent ?? '')}`;
  if (p.matches('.calc-conclusao, .calc-rotulo, h3')) return `${classes(p)}:${semNumeros(p.textContent)}`;
  return `${p.tagName}.${classes(p)}`;
}).join('|');

const ATRASO = 45;      // ms entre uma peça e a próxima
const MAX_ATRASO = 14;  // depois disso, as peças entram juntas (a cascata não fica arrastada)

export function trocarConteudo(caixa, filhos) {
  const novo = document.createDocumentFragment();
  novo.append(...filhos);
  const textoNovo = [...novo.childNodes].map((n) => n.textContent).join('');
  if (textoNovo === caixa.textContent && caixa.childNodes.length) return;

  const antes = pecas(caixa);
  const estruturaAntes = estrutura(antes);
  const alturaAntes = caixa.getBoundingClientRect().height;

  const primeiraVez = !caixa.childNodes.length;
  caixa.getAnimations().forEach((a) => a.cancel());
  caixa.replaceChildren(novo);
  if (reduzir.matches || primeiraVez) return; // a página acabou de ser montada: nada aconteceu ainda

  const depois = pecas(caixa);
  if (antes.length && estrutura(depois) === estruturaAntes) return;

  depois.forEach((p, i) => {
    p.style.setProperty('--atraso', `${Math.min(i, MAX_ATRASO) * ATRASO}ms`);
    p.classList.add('calc-entra');
  });

  // Altura: do tamanho antigo para o novo, sem pulo
  const alturaDepois = caixa.getBoundingClientRect().height;
  if (alturaAntes > 0 && Math.abs(alturaDepois - alturaAntes) > 2) {
    caixa.style.overflow = 'hidden';
    const anim = caixa.animate(
      [{ height: `${alturaAntes}px` }, { height: `${alturaDepois}px` }],
      { duration: 480, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    );
    const soltar = () => { caixa.style.overflow = ''; };
    anim.onfinish = soltar;
    anim.oncancel = soltar;
  }
}

/** Some com o elemento (encolhendo) e depois chama `depois`. */
export function sumir(elemento, depois) {
  if (reduzir.matches) { depois(); return; }
  let feito = false;
  const fim = () => { if (!feito) { feito = true; depois(); } };
  elemento.style.animation = '';
  elemento.classList.remove('novo');
  elemento.classList.add('saindo');
  elemento.addEventListener('animationend', fim, { once: true });
  setTimeout(fim, 260); // garantia, se o navegador não avisar o fim (aba em segundo plano)
}

/**
 * Abre e fecha um <details> deslizando a altura, em vez de pular. Escuta no próprio <details>,
 * então continua valendo quando o conteúdo (e o <summary>) é recriado. Com "reduzir movimento",
 * fica o comportamento normal do navegador.
 */
export function animarDetalhes(detalhes, duracao = 300) {
  // flow-root: a margem do conteúdo fica dentro do bloco, aberto ou animando (senão a altura
  // final da animação passaria da de repouso e o bloco "assentaria" no fim)
  detalhes.classList.add('detalhes-animados');
  let animacao = null;
  detalhes.addEventListener('click', (e) => {
    const resumo = e.target.closest('summary');
    if (!resumo || resumo.parentElement !== detalhes || reduzir.matches) return;
    e.preventDefault();
    const de = detalhes.getBoundingClientRect().height;
    animacao?.cancel();
    const abrir = !detalhes.open || detalhes.classList.contains('fechando');
    detalhes.classList.remove('fechando');
    detalhes.open = true;
    const para = abrir ? detalhes.getBoundingClientRect().height : resumo.getBoundingClientRect().height;
    if (!abrir) detalhes.classList.add('fechando');
    detalhes.style.overflow = 'hidden';
    animacao = detalhes.animate({ height: [`${de}px`, `${para}px`] }, { duration: duracao, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    const esta = animacao;
    const fim = () => {
      if (animacao !== esta) return; // outra animação começou no meio
      clearTimeout(garantia);
      esta.cancel();
      detalhes.style.overflow = '';
      if (detalhes.classList.contains('fechando')) {
        detalhes.classList.remove('fechando');
        detalhes.open = false;
      }
      animacao = null;
    };
    esta.onfinish = fim;
    esta.oncancel = () => { if (animacao !== esta) return; detalhes.style.overflow = ''; };
    // Garantia: com a aba em segundo plano o navegador pode congelar a animação e o fim não chegar
    const garantia = setTimeout(fim, duracao + 150);
  });
}
