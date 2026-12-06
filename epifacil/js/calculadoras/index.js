// Lista das calculadoras. Cada uma vira um item da sidebar (grupo "Calculadoras") e uma página
// com o endereço #id. Para acrescentar uma, importe a definição e ponha na lista.

import { criarLinkSidebar, criarPaginaCalculadora } from './estrutura.js';
import { acidoBase } from './acido-base.js';
import { potencialMembrana } from './potencial-membrana.js';
import { osmolaridade } from './osmolaridade.js';
import { circulacao } from './circulacao.js';
import { cardiovascular } from './cardiovascular.js';
import { respiratorio } from './respiratorio.js';
import { renal } from './renal.js';
import { indicadores } from './indicadores.js';
import { piramide } from './piramide.js';

export const CALCULADORAS = [acidoBase, potencialMembrana, osmolaridade, circulacao, cardiovascular, respiratorio, renal, indicadores, piramide];

export function iniciarCalculadoras() {
  const nav = document.querySelector('#sidebar nav');
  const ondeFicam = document.getElementById('vistas-calculadoras');
  if (!nav || !ondeFicam) return;
  const titulo = document.createElement('p');
  titulo.className = 'sidebar-titulo';
  titulo.textContent = 'Calculadoras';
  nav.append(titulo, ...CALCULADORAS.map(criarLinkSidebar));
  // Uma calculadora com tela própria (como a pirâmide) traz criarPagina; as outras usam a estrutura comum
  ondeFicam.append(...CALCULADORAS.map((def) => (def.criarPagina ? def.criarPagina(def) : criarPaginaCalculadora(def))));
}
