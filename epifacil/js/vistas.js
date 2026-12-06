// Troca entre as ferramentas da sidebar: "Análise ecológica" (as etapas da página), "Assistente"
// (o chat) e "Minhas análises" (a lista das salvas). A aberta fica no endereço (#assistente,
// #minhas), então o botão Voltar e os links funcionam.

const NOMES = { analise: 'Análise ecológica', assistente: 'Assistente', minhas: 'Minhas análises' };

export function iniciarVistas() {
  const raiz = document.documentElement;

  const aplicar = () => {
    const alvo = location.hash.slice(1);
    const vista = alvo === 'assistente' || alvo === 'minhas' ? alvo : 'analise';
    const mudou = raiz.dataset.vista !== vista;
    raiz.dataset.vista = vista;
    document.querySelectorAll('.sidebar-ferramenta[data-vista]').forEach((a) => {
      if (a.dataset.vista === vista) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const caminho = document.getElementById('caminho-atual');
    if (caminho) caminho.textContent = NOMES[vista];
    document.title = vista === 'analise' ? 'EpiFácil' : `${NOMES[vista]} · EpiFácil`;
    if (!mudou) return;
    // Voltando para a análise por um link de etapa (#etapa-dados…), rola até ela; senão, para o topo
    const secao = vista === 'analise' && alvo && alvo !== 'analise' ? document.getElementById(alvo) : null;
    if (secao) requestAnimationFrame(() => secao.scrollIntoView({ block: 'start' }));
    else window.scrollTo({ top: 0 });
    window.dispatchEvent(new CustomEvent('epifacil:vista', { detail: vista }));
  };

  window.addEventListener('hashchange', aplicar);
  aplicar();
}
