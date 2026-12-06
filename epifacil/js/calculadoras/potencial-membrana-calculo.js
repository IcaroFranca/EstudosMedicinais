// Equações do potencial de membrana, sem nada de tela: usadas pela calculadora
// (potencial-membrana.js) e pelo 3D do canal de K⁺ (potencial-membrana-3d.js).

const R = 8.314462618;    // J/(mol·K)
const F = 96485.33212;    // C/mol

/** RT/F em mV na temperatura dada (°C): 26,7 mV a 37 °C. */
export const rtf = (tempC) => ((R * (tempC + 273.15)) / F) * 1000;

/** Potencial de equilíbrio (Nernst), em mV. */
export function nernst(z, fora, dentro, tempC) {
  return (rtf(tempC) / z) * Math.log(fora / dentro);
}

/** Potencial de membrana (Goldman-Hodgkin-Katz), em mV. Permeabilidades relativas ao K⁺ (pK = 1). */
export function goldman({ temp, kOut, kIn, naOut, naIn, clOut, clIn, pNa, pCl }) {
  const numerador = kOut + pNa * naOut + pCl * clIn;
  const denominador = kIn + pNa * naIn + pCl * clOut;
  return { vm: rtf(temp) * Math.log(numerador / denominador), numerador, denominador };
}

/** Força motriz abaixo da qual o íon está, na prática, em equilíbrio (mV). */
export const EQUILIBRIO = 3;

/** Para onde o íon tende a ir, pela força motriz (Vm − E) e pela carga. */
export function tendencia(z, vm, e) {
  const d = vm - e;
  if (Math.abs(d) < EQUILIBRIO) return 'está praticamente em equilíbrio: quase não há fluxo líquido';
  const sai = z > 0 ? d > 0 : d < 0;
  return sai ? 'tende a sair da célula' : 'tende a entrar na célula';
}
