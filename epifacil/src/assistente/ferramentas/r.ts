// R dentro do navegador (webR), com as mesmas funções de análise do EpiFácil.
import codigoAnalises from '../../../r/analises.R?raw';

const WEBR_URL = 'https://webr.r-wasm.org/v0.6.1/webr.mjs';

type ObjetoR = { type?: string; names?: string[] | null; values?: unknown[] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WebR = any;

let promessa: Promise<WebR> | null = null;

// Usa o R que o EpiFácil já carrega na página; se não houver, carrega um (leva alguns segundos)
export function carregarR(): Promise<WebR> {
  const doEpiFacil = (window as unknown as { epifacilWebR?: Promise<WebR> }).epifacilWebR;
  if (doEpiFacil) return doEpiFacil;
  promessa ??= (async () => {
    const { WebR } = await import(/* @vite-ignore */ WEBR_URL);
    const webR = new WebR();
    await webR.init();
    await webR.evalRVoid(codigoAnalises);
    return webR;
  })();
  promessa.catch(() => { promessa = null; });
  return promessa;
}

// Converte o resultado do webR (toJs) em objetos JavaScript simples (igual ao EpiFácil)
function converter(o: unknown): unknown {
  if (!o || typeof o !== 'object') return o;
  const r = o as ObjetoR;
  if (r.type === 'null') return null;
  if (r.type === 'list' && r.values) {
    const valores = r.values.map(converter);
    if (r.names && r.names.length) return Object.fromEntries(r.names.map((n, i) => [n, valores[i]]));
    return valores;
  }
  if (Array.isArray(r.values)) {
    const v = r.values.map((x) => (x === null ? NaN : x));
    return v.length === 1 ? v[0] : v;
  }
  return o;
}

export async function rodarR(codigo: string): Promise<unknown> {
  const webR = await carregarR();
  const abrigo = await new webR.Shelter();
  try {
    const resultado = await abrigo.evalR(codigo);
    return converter(await resultado.toJs());
  } finally {
    abrigo.purge();
  }
}

export const rTexto = (s: string) => JSON.stringify(String(s));
export const rVetor = (lista: (number | string)[], texto = false) =>
  `c(${lista.map((v) => (texto ? rTexto(String(v)) : Number.isFinite(v) ? String(v) : 'NA')).join(', ')})`;
