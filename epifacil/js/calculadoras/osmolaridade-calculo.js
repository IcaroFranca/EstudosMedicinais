// Contas da osmolaridade, sem nada de tela: usadas pela calculadora (osmolaridade.js) e pelo 3D
// da aquaporina (osmolaridade-3d.js), para os dois concordarem sobre o que é hipo e hipertônico.

// Divisores que transformam mg/dL em mmol/L (massa molar ÷ 10)
export const DIVISOR = { glicose: 18, ureia: 6, bun: 2.8, etanol: 4.6 };

export const OSM_NORMAL = [275, 295]; // mOsm/kg
export const OSM_CELULA = 285;        // dentro da célula, igual ao plasma normal

/** Osmolaridade efetiva (tonicidade), em mOsm/L: 2 × Na⁺ + glicose ÷ 18. */
export const osmEfetiva = (na, glicose) => 2 * na + glicose / DIVISOR.glicose;

/** 'hipotonica' abaixo de 270, 'hipertonica' acima de 295, senão 'normal'. */
export function classificarTonicidade(efetiva) {
  if (efetiva < OSM_NORMAL[0] - 5) return 'hipotonica';
  if (efetiva > OSM_NORMAL[1]) return 'hipertonica';
  return 'normal';
}
