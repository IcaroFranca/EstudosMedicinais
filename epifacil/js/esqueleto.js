// Esqueleto de carregamento (padrão do site): enquanto os dados não chegam, mostra blocos cinza
// com um brilho que passa, no tamanho e no formato do que vai aparecer. Assim a tela não pula
// quando o conteúdo chega. O texto ("Carregando…") fica para o leitor de tela.
// Com "reduzir movimento" ligado no sistema, os blocos ficam parados (estilo.css).
//
// Uso:
//   esqueleto('Carregando a população…', linha('30%'), linha('60%', 'grande'), bloco(240))
//   elemento.replaceChildren(esqueletoDeTexto(3))

const criar = (tag, classe, estilo = {}) => {
  const e = document.createElement(tag);
  e.className = classe;
  Object.assign(e.style, estilo);
  return e;
};

/** Uma linha de texto. `tamanho`: '' (texto comum), 'pequena' (rótulo) ou 'grande' (título). */
export const linha = (largura = '100%', tamanho = '') => criar('span', `esq-peca esq-linha${tamanho ? ` ${tamanho}` : ''}`, { width: largura });

/** Um bloco (gráfico, mapa, imagem) com a altura que o conteúdo vai ter. */
export const bloco = (altura, largura = '100%') => criar('span', 'esq-peca esq-bloco', { height: `${altura}px`, width: largura });

/** Um grupo de peças lado a lado ou empilhadas, para montar formatos (ex.: as barras da pirâmide). */
export const grupo = (classe, ...pecas) => {
  const g = criar('span', `esq-grupo ${classe}`);
  g.append(...pecas);
  return g;
};

/** O esqueleto: avisa o leitor de tela e reserva o espaço com as peças. */
export function esqueleto(rotulo = 'Carregando…', ...pecas) {
  const e = criar('div', 'esqueleto');
  e.setAttribute('role', 'status');
  e.setAttribute('aria-busy', 'true');
  const texto = criar('span', 'visualmente-oculto');
  texto.textContent = rotulo;
  e.append(texto, ...pecas);
  return e;
}

/** Parágrafo(s) de texto ainda não carregado(s): `n` linhas, a última mais curta. */
export function esqueletoDeTexto(n = 3, rotulo = 'Carregando…') {
  return esqueleto(rotulo, ...Array.from({ length: n }, (_, i) => linha(i === n - 1 ? '62%' : '100%')));
}
