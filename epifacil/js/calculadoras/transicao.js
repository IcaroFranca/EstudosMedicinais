// Transição fluida dos gráficos das calculadoras (padrão do site): ao trocar de exemplo ou de modo,
// o gráfico desliza do desenho antigo para o novo, em vez de ser trocado de uma vez.
// Funciona com qualquer "spec" de gráfico: os números são misturados (do antigo ao novo) e o resto
// (textos, classes, funções) vem do novo. Só anima quando os dois têm o mesmo formato (mesmas
// séries, mesmo número de pontos); senão, troca direto.
// Com "reduzir movimento" ligado no sistema, troca direto.

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
export const DURACAO = 520;

/** Os dois têm o mesmo formato? (listas do mesmo tamanho e números onde havia números) */
export function compativel(a, b) {
  if (typeof a === 'number' || typeof b === 'number') return typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b);
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => compativel(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys(b).every((k) => !(k in a) || compativel(a[k], b[k])) && Object.keys(b).every((k) => k in a || typeof b[k] !== 'number');
  return true; // textos, booleanos, funções: vêm do novo
}

/** Mistura `a` e `b` em `t` (0 = a, 1 = b): números interpolados, o resto de `b`. */
export function misturar(a, b, t) {
  if (typeof b === 'number') return typeof a === 'number' ? a + (b - a) * t : b;
  if (Array.isArray(b)) return b.map((x, i) => misturar(a?.[i], x, t));
  if (b && typeof b === 'object' && typeof b !== 'function') {
    const r = {};
    for (const k of Object.keys(b)) r[k] = misturar(a?.[k], b[k], t);
    return r;
  }
  return b;
}

/**
 * Anima de `de` até `para` chamando `quadro(spec)` a cada frame; o último quadro é `para` exato.
 * Devolve uma função que cancela. Garante o desenho final mesmo com a aba em segundo plano.
 */
export function animarSpec(de, para, quadro, duracao = DURACAO) {
  if (reduzir.matches || !de || !compativel(de, para)) { quadro(para); return () => {}; }
  let vivo = true;
  const inicio = performance.now();
  const passo = (agora) => {
    if (!vivo) return;
    const t = Math.min(1, (agora - inicio) / duracao);
    quadro(t < 1 ? misturar(de, para, 1 - (1 - t) ** 3) : para); // desacelera até parar
    if (t < 1) requestAnimationFrame(passo); else vivo = false;
  };
  quadro(misturar(de, para, 0));
  requestAnimationFrame(passo);
  const garantia = setTimeout(() => { if (vivo) { vivo = false; quadro(para); } }, duracao + 150);
  return () => { vivo = false; clearTimeout(garantia); };
}
