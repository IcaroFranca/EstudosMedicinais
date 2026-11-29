// Sidebar: destaca a seção visível, mostra o andamento e vira menu no celular.

const $ = (id) => document.getElementById(id);
const celular = matchMedia('(max-width: 900px)');

let observador = null;
const visiveis = new Map(); // id da seção -> está na faixa de leitura

export function iniciarNavegacao() {
  const sidebar = $('sidebar');
  const botao = $('botao-menu');
  const fundo = $('fundo-menu');

  const abrir = (sim) => {
    sidebar.classList.toggle('aberta', sim);
    fundo.hidden = !sim;
    botao.setAttribute('aria-expanded', String(sim));
    botao.setAttribute('aria-label', sim ? 'Fechar navegação' : 'Abrir navegação');
    // No celular, a sidebar fechada fica fora do alcance do teclado e do leitor de tela
    if (celular.matches) sidebar.inert = !sim;
  };
  botao.addEventListener('click', () => abrir(!sidebar.classList.contains('aberta')));
  fundo.addEventListener('click', () => abrir(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('aberta')) { abrir(false); botao.focus(); }
  });
  sidebar.addEventListener('click', (e) => {
    if (e.target.closest('a[href^="#"]') && celular.matches) abrir(false);
  });
  const ajustarTela = () => {
    if (celular.matches) { sidebar.inert = !sidebar.classList.contains('aberta'); }
    else { sidebar.inert = false; abrir(false); }
  };
  celular.addEventListener('change', ajustarTela);
  ajustarTela();

  // Recolher/expandir a sidebar no computador (fica lembrado)
  const raiz = document.documentElement;
  const recolher = $('botao-recolher');
  const atualizarRecolher = () => {
    const recolhida = raiz.getAttribute('data-sidebar') === 'recolhida';
    recolher.setAttribute('aria-expanded', String(!recolhida));
    recolher.setAttribute('aria-label', recolhida ? 'Expandir a barra lateral' : 'Recolher a barra lateral');
    recolher.title = recolhida ? 'Expandir' : 'Recolher';
  };
  recolher.addEventListener('click', () => {
    const recolher_ = raiz.getAttribute('data-sidebar') !== 'recolhida';
    if (recolher_) raiz.setAttribute('data-sidebar', 'recolhida');
    else raiz.removeAttribute('data-sidebar');
    try { localStorage.setItem('epifacil-sidebar', recolher_ ? 'recolhida' : 'aberta'); } catch { /* sem armazenamento */ }
    atualizarRecolher();
    // Gráficos se ajustam à nova largura depois da transição
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  });
  atualizarRecolher();

  // Seção ativa: a primeira seção (na ordem da página) que está na faixa superior da tela
  observador = new IntersectionObserver((entradas) => {
    for (const e of entradas) visiveis.set(e.target.id, e.isIntersecting);
    marcarAtiva();
  }, { rootMargin: '-60px 0px -55% 0px' });
  for (const id of secoes()) {
    const el = $(id);
    if (el) observador.observe(el);
  }
}

function secoes() {
  return [...new Set([...document.querySelectorAll('#sidebar-etapas a[data-secao]')].map((a) => a.dataset.secao))];
}

function marcarAtiva() {
  const ordem = secoes().filter((id) => {
    const el = $(id);
    return el && !el.closest('.oculto') && !el.classList.contains('oculto');
  });
  const ativa = ordem.find((id) => visiveis.get(id)) || null;
  document.querySelectorAll('#sidebar-etapas a').forEach((a) => {
    const eh = a.dataset.secao === ativa;
    a.classList.toggle('ativa', eh);
    if (eh) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
  // "Resultados" fica ativo quando qualquer subitem está ativo
  const pai = document.querySelector('#sidebar-etapas > li > a[data-resultado]');
  const subAtivo = document.querySelector('.sidebar-subitens a.ativa');
  if (pai && subAtivo) pai.classList.add('ativa');
}

// Atualiza andamento e disponibilidade. info = { temDados, analisado }
export function atualizarNavegacao({ temDados, analisado }) {
  const link = (secao) => document.querySelector(`#sidebar-etapas > li > a[data-secao="${secao}"]`);
  link('etapa-dados')?.classList.toggle('concluida', !!temDados);
  link('etapa-estudo')?.classList.toggle('concluida', !!analisado);
  link('etapa-estudo')?.classList.toggle('indisponivel', !temDados);

  document.querySelectorAll('#sidebar-etapas a[data-resultado]').forEach((a) => {
    a.classList.toggle('indisponivel', !analisado);
    a.setAttribute('aria-disabled', String(!analisado));
  });
  // Subitens de análises que não foram feitas somem
  document.querySelectorAll('.sidebar-subitens a').forEach((a) => {
    const el = $(a.dataset.secao);
    a.parentElement.classList.toggle('oculto-nav', analisado && (!el || el.classList.contains('oculto')));
  });
  marcarAtiva();
}
