// Caixa de busca com lista de sugestões (combobox acessível).
// - abre ao focar no campo (com sugestões iniciais) e filtra a cada letra digitada;
// - setas para navegar, Enter para escolher, Esc para fechar;
// - destaca no texto o trecho digitado.

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Envolve com <mark> as partes do texto que batem com as palavras digitadas (sem considerar acentos)
function destacar(texto, termo) {
  const palavras = semAcento(termo).split(/\s+/).filter((p) => p.length >= 1);
  if (!palavras.length) return escapar(texto);
  const base = semAcento(texto);
  const marcas = new Array(texto.length).fill(false);
  for (const p of palavras) {
    let i = base.indexOf(p);
    while (i >= 0) { for (let k = i; k < i + p.length; k++) marcas[k] = true; i = base.indexOf(p, i + p.length); }
  }
  let html = '';
  let aberto = false;
  [...texto].forEach((ch, i) => {
    if (marcas[i] && !aberto) { html += '<mark>'; aberto = true; }
    if (!marcas[i] && aberto) { html += '</mark>'; aberto = false; }
    html += escapar(ch);
  });
  return aberto ? `${html}</mark>` : html;
}

let contador = 0;

// opcoes = { input, buscar: async (termo) => [{ id, rotulo, detalhe }], aoEscolher: (item) => {}, vazio: 'texto' }
export function criarCombo({ input, buscar, aoEscolher, vazio = 'Nada encontrado.' }) {
  const id = `combo-${++contador}`;
  const caixa = document.createElement('div');
  caixa.className = 'combo';
  input.parentNode.insertBefore(caixa, input);
  caixa.appendChild(input);
  const lista = document.createElement('div');
  lista.className = 'combo-lista';
  lista.id = `${id}-lista`;
  lista.setAttribute('role', 'listbox');
  lista.hidden = true;
  caixa.appendChild(lista);

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', lista.id);
  input.setAttribute('aria-expanded', 'false');

  let itens = [];
  let ativo = -1;
  let pedido = 0;
  let espera = null;

  const fechar = () => {
    lista.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    ativo = -1;
  };

  const marcarAtivo = (i) => {
    ativo = i;
    lista.querySelectorAll('[role="option"]').forEach((el, k) => {
      el.classList.toggle('ativo', k === i);
      el.setAttribute('aria-selected', String(k === i));
    });
    const el = lista.querySelector(`#${id}-op-${i}`);
    if (el) { input.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); }
  };

  const atualizar = async () => {
    const termo = input.value.trim();
    const meu = ++pedido;
    lista.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (!itens.length) lista.innerHTML = '<p class="combo-aviso">Carregando…</p>';
    let achados;
    try {
      achados = await buscar(termo);
    } catch (e) {
      if (meu === pedido) lista.innerHTML = `<p class="combo-aviso">${escapar(e.message || 'Erro ao buscar.')}</p>`;
      return;
    }
    if (meu !== pedido) return; // chegou uma busca mais nova
    itens = achados;
    lista.innerHTML = itens.length
      ? itens.map((it, i) => `<div class="combo-opcao" role="option" id="${id}-op-${i}" data-i="${i}" aria-selected="false">
          <span>${destacar(it.rotulo, termo)}</span>${it.detalhe ? `<small>${destacar(it.detalhe, termo)}</small>` : ''}
        </div>`).join('')
      : `<p class="combo-aviso">${escapar(vazio)}</p>`;
    ativo = -1;
  };

  const escolher = (i) => {
    const item = itens[i];
    if (!item) return;
    fechar();
    aoEscolher(item);
  };

  // Busca em andamento: setas e Enter esperam a lista do texto atual (sem isso, um Enter
  // logo após digitar escolheria um item da lista anterior)
  let emAndamento = Promise.resolve();
  let termoDaLista = null;
  const atualizarAgora = () => {
    clearTimeout(espera);
    espera = null;
    emAndamento = atualizar().then(() => { termoDaLista = input.value.trim(); });
    return emAndamento;
  };
  const garantirAtual = async () => {
    if (espera || termoDaLista !== input.value.trim()) await atualizarAgora();
    else await emAndamento;
  };

  input.addEventListener('focus', atualizarAgora);
  input.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(atualizarAgora, 120);
  });
  input.addEventListener('keydown', async (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      await garantirAtual();
      marcarAtivo(Math.min(itens.length - 1, ativo + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      await garantirAtual();
      marcarAtivo(Math.max(0, ativo - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const escolhido = ativo;
      const mudou = espera || termoDaLista !== input.value.trim();
      await garantirAtual();
      if (itens.length) escolher(!mudou && escolhido >= 0 ? escolhido : Math.max(0, ativo));
    } else if (e.key === 'Escape') {
      if (!lista.hidden) { e.preventDefault(); fechar(); }
    }
  });
  // mousedown (e não click) para escolher antes de o campo perder o foco
  lista.addEventListener('mousedown', (e) => {
    const op = e.target.closest('[role="option"]');
    if (!op) return;
    e.preventDefault();
    escolher(Number(op.dataset.i));
  });
  input.addEventListener('blur', () => setTimeout(fechar, 120));

  return { fechar, atualizar };
}
