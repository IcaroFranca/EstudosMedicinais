// Troca do conteúdo do resultado com animação, em vez de piscar de uma vez:
// - nada mudou no texto: não mexe em nada;
// - mesma estrutura (mesmos passos, mesma conclusão), só números diferentes: só troca, sem
//   animação (o resultado acompanha a digitação em tempo real, e animar a cada tecla cansa);
// - estrutura nova: a caixa cresce ou encolhe suavemente e as peças entram em cascata,
//   com a conclusão "saltando" e os passos de alerta pulsando.
// Com "reduzir movimento" ligado no sistema, só troca.

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

// Peças que entram uma a uma: o que está solto na caixa, cada passo e o cabeçalho de cada seção
const SELETOR = [
  ':scope > :not(ol):not(.calc-secao)',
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
