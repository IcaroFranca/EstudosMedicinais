// Troca entre as ferramentas da sidebar: "Análise ecológica" (as etapas da página), "Assistente"
// (o chat), "Minhas análises" (a lista das salvas) e as calculadoras (js/calculadoras/). A aberta
// fica no endereço (#assistente, #minhas, #acido-base…), então o botão Voltar e os links funcionam.
// As vistas válidas são os itens da sidebar com data-vista; o nome vem do title do item.

export function iniciarVistas() {
  const raiz = document.documentElement;
  const links = () => [...document.querySelectorAll('.sidebar-ferramenta[data-vista]')];

  const aplicar = () => {
    const alvo = location.hash.slice(1);
    const link = links().find((a) => a.dataset.vista === alvo);
    const vista = link ? alvo : 'analise';
    const nome = (link ?? links().find((a) => a.dataset.vista === 'analise'))?.title ?? 'Análise ecológica';
    const mudou = raiz.dataset.vista !== vista;
    raiz.dataset.vista = vista;
    // Páginas de calculadora: só a aberta aparece
    const paginas = document.querySelectorAll('.vista-calculadora[data-pagina]');
    paginas.forEach((p) => { p.hidden = p.dataset.pagina !== vista; });
    if ([...paginas].some((p) => !p.hidden)) raiz.dataset.vistaTipo = 'calculadora';
    else delete raiz.dataset.vistaTipo;
    links().forEach((a) => {
      if (a.dataset.vista === vista) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const caminho = document.getElementById('caminho-atual');
    if (caminho) caminho.textContent = nome;
    document.title = vista === 'analise' ? 'EpiFácil' : `${nome} · EpiFácil`;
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
