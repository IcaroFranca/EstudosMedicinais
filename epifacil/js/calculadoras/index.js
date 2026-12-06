// Lista das calculadoras. Cada uma vira um item da sidebar (grupo "Calculadoras") e uma página
// com o endereço #id. Para acrescentar uma, importe a definição e ponha na lista.

import { criarLinkSidebar, criarPaginaCalculadora } from './estrutura.js';
import { acidoBase } from './acido-base.js';
import { indicadores } from './indicadores.js';

export const CALCULADORAS = [acidoBase, indicadores];

export function iniciarCalculadoras() {
  const nav = document.querySelector('#sidebar nav');
  const ondeFicam = document.getElementById('vistas-calculadoras');
  if (!nav || !ondeFicam) return;
  const titulo = document.createElement('p');
  titulo.className = 'sidebar-titulo';
  titulo.textContent = 'Calculadoras';
  nav.append(titulo, ...CALCULADORAS.map(criarLinkSidebar));
  ondeFicam.append(...CALCULADORAS.map(criarPaginaCalculadora));
}
