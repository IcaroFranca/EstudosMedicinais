// Sidebar: recolher/expandir no computador e virar menu (gaveta) no celular.

const $ = (id) => document.getElementById(id);
const celular = matchMedia('(max-width: 900px)');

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
}
