// "Reescrever com IA" nos textos de Métodos e Resultados.
// A IA (api/reescrever.ts) muda a redação e, se o aluno pedir, acrescenta valores das tabelas de
// resultado da tela, que vão junto no pedido. Antes de mostrar a versão nova, conferimos aqui
// que todos os números do original continuam e que os novos estão nessas tabelas; senão, a
// versão é recusada. O texto escolhido vai para a tela, e daí para o Copiar e o PDF.
import { cabecalhoDeLogin } from './sessao.js';
import { esqueletoDeTexto } from './esqueleto.js';

const ESTILOS = [
  { id: 'conciso', rotulo: 'Mais conciso' },
  { id: 'formal', rotulo: 'Mais formal' },
  { id: 'outra', rotulo: 'Outra redação' },
];

// Mesmo limite de api/reescrever.ts (os alunos às vezes colam trechos inteiros no pedido)
export const MAX_INSTRUCAO = 3000;

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Números do texto, como aparecem (com vírgula decimal e ponto de milhar): "923.051", "-3,25", "0,001"
const numerosDe = (texto) => new Set(String(texto).match(/\d+(?:[.,]\d+)*/g) || []);

// Todo número do texto original continua no novo, a não ser os que o aluno citou no pedido
// (ex.: colou o trecho "Antunes e Cardoso (2015)" pedindo para tirar a citação): esses podem sair
// e são mostrados como "tirados". Número novo só vale se estiver nos dados da análise (as tabelas
// de resultado da tela), escrito do mesmo jeito. Um número alterado ("3,25" → "3,3") aparece
// sempre como novo, então é sempre recusado.
export function conferirNumeros(original, novo, dados = '', instrucao = '') {
  const antes = numerosDe(original);
  const depois = numerosDe(novo);
  const daTabela = numerosDe(dados);
  const citados = numerosDe(instrucao);
  const sairam = [...antes].filter((n) => !depois.has(n));
  return {
    faltaram: sairam.filter((n) => !citados.has(n)),
    tirados: sairam.filter((n) => citados.has(n)),
    sobraram: [...depois].filter((n) => !antes.has(n) && !daTabela.has(n)),
  };
}

// Dados da análise que vão junto para a IA: as tabelas e explicações de resultado que estão
// na tela, com os números formatados como o aluno vê (assim ela pode citá-los, por exemplo
// "inclua as taxas de cada região por ano", e a conferência reconhece os valores).
const FONTES_DE_DADOS = ['tabela-taxas', 'tabela-tendencia', 'explica-tendencia', 'explica-correlacao', 'tabela-comparacao', 'explica-comparacao'];
export const MAX_DADOS = 60000;

function textoDaTabela(el) {
  return [...el.querySelectorAll('tr')]
    .map((tr) => [...tr.children].map((c) => c.innerText.trim().replace(/\s+/g, ' ')).join(' | '))
    .join('\n');
}

export function dadosDaAnalise() {
  const partes = [];
  for (const id of FONTES_DE_DADOS) {
    const el = document.getElementById(id);
    if (!el || el.closest('.oculto') || !el.innerText.trim()) continue;
    const titulo = el.closest('section')?.querySelector('h2')?.innerText.replace(/^\d+\s*/, '').trim() || '';
    const conteudo = el.querySelector('table') ? textoDaTabela(el) : el.innerText.trim();
    partes.push(`## ${titulo}\n${conteudo}`);
  }
  return partes.join('\n\n').slice(0, MAX_DADOS);
}

const ICONE_IA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';

function montar(bloco, secao, paragrafo) {
  const estado = { original: null, sugestao: null, escrito: null, pedindo: false };

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao copiar botao-reescrever';
  botao.innerHTML = `${ICONE_IA}<span>Reescrever com IA</span>`;
  botao.setAttribute('aria-expanded', 'false');
  const copiar = bloco.querySelector('[data-copiar]');
  const acoes = document.createElement('div');
  acoes.className = 'bloco-acoes';
  copiar.replaceWith(acoes);
  acoes.append(botao, copiar);

  const painel = document.createElement('div');
  painel.className = 'reescrita oculto';
  painel.innerHTML = `
    <div class="reescrita-pedido">
      <p class="reescrita-rotulo">Como reescrever? Os números e as conclusões continuam os mesmos. Para mexer só num trecho, cole o trecho no pedido.</p>
      <div class="reescrita-estilos" role="group" aria-label="Estilo">
        ${ESTILOS.map((e) => `<button type="button" class="chip-estilo" data-estilo="${e.id}" aria-pressed="false">${e.rotulo}</button>`).join('')}
      </div>
      <div class="reescrita-campo">
        <textarea class="reescrita-instrucao" rows="2" maxlength="${MAX_INSTRUCAO}" placeholder="Ou descreva o que quer (opcional): ex.: enfatize a região Nordeste. Enter envia; Shift+Enter desce uma linha." aria-label="Pedido para a IA (opcional)"></textarea>
        <span class="reescrita-contador oculto" aria-live="polite"></span>
      </div>
      <div class="reescrita-botoes">
        <button type="button" class="botao principal reescrita-enviar">Reescrever</button>
        <button type="button" class="botao copiar reescrita-fechar">Cancelar</button>
      </div>
    </div>
    <div class="reescrita-resultado oculto" aria-live="polite"></div>`;
  paragrafo.after(painel);

  const nota = document.createElement('p');
  nota.className = 'reescrita-nota oculto';
  nota.innerHTML = 'Texto reescrito pela IA, com os mesmos números. <button type="button" class="link-acao">Voltar ao original</button>';
  painel.after(nota);

  const $p = (sel) => painel.querySelector(sel);
  const resultado = $p('.reescrita-resultado');
  const estiloEscolhido = () => painel.querySelector('.chip-estilo[aria-pressed="true"]')?.dataset.estilo || '';

  function abrir(sim) {
    painel.classList.toggle('oculto', !sim);
    botao.setAttribute('aria-expanded', String(sim));
    if (!sim) { resultado.classList.add('oculto'); resultado.innerHTML = ''; estado.sugestao = null; }
    else $p('.reescrita-instrucao').focus();
  }

  // O observador abaixo roda depois da troca; guardar o texto escrito aqui é o que o deixa
  // distinguir esta troca de um texto novo vindo da análise
  function escrever(texto) {
    estado.escrito = texto;
    paragrafo.textContent = texto;
  }

  // Texto novo vindo do EpiFácil (outra análise, Nova análise): esquece a reescrita anterior
  new MutationObserver(() => {
    if (paragrafo.textContent === estado.escrito) return;
    estado.escrito = null;
    estado.original = null;
    nota.classList.add('oculto');
    $p('.reescrita-instrucao').value = '';
    ajustarCampo();
    painel.querySelectorAll('.chip-estilo').forEach((c) => c.setAttribute('aria-pressed', 'false'));
    abrir(false);
  }).observe(paragrafo, { childList: true, characterData: true, subtree: true });

  function mostrarErro(mensagem) {
    resultado.innerHTML = `<p class="reescrita-erro">${mensagem}</p>`;
    resultado.classList.remove('oculto');
  }

  async function pedir() {
    const estilo = estiloEscolhido();
    const instrucao = $p('.reescrita-instrucao').value.trim();
    if (!estilo && !instrucao) {
      mostrarErro('Escolha um dos estilos ou descreva o que quer.');
      return;
    }
    if (estado.pedindo) return;
    estado.pedindo = true;
    const base = estado.original ?? paragrafo.textContent;
    const dados = dadosDaAnalise();
    const enviar = $p('.reescrita-enviar');
    enviar.disabled = true;
    enviar.textContent = 'Reescrevendo…';
    // Esqueleto com o tamanho aproximado do texto original (o reescrito costuma ter o mesmo porte)
    const linhas = Math.min(8, Math.max(2, Math.round(base.length / 110)));
    resultado.replaceChildren(esqueletoDeTexto(linhas, 'A IA está reescrevendo o texto…'));
    resultado.classList.remove('oculto');
    try {
      const resposta = await fetch('api/reescrever', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await cabecalhoDeLogin()) },
        body: JSON.stringify({ secao, texto: base, estilo, instrucao, dados }),
      });
      const retorno = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(retorno.erro || `Erro ${resposta.status}.`);
      const { faltaram, tirados, sobraram } = conferirNumeros(base, retorno.texto, dados, instrucao);
      if (faltaram.length || sobraram.length) {
        const partes = [
          faltaram.length ? `sumiram ${faltaram.map(escapar).join(', ')}` : '',
          sobraram.length ? `apareceram ${sobraram.map(escapar).join(', ')}` : '',
        ].filter(Boolean).join(' e ');
        const dica = faltaram.length ? ' Se quer mesmo tirar um número, copie no pedido o trecho onde ele está.' : '';
        mostrarErro(`A versão da IA mudou os números (${partes}), então não vou usá-la. Tente de novo.${dica}`);
        return;
      }
      estado.sugestao = retorno.texto;
      // O que a IA não conseguiu fazer (por exemplo, um dado que não está na análise) vem à parte,
      // nunca dentro do texto do artigo
      const aviso = [
        tirados.length ? `Saíram do texto, como você pediu: ${tirados.map(escapar).join(', ')}.` : '',
        retorno.aviso ? escapar(retorno.aviso) : '',
      ].filter(Boolean).map((t) => `<p class="reescrita-aviso">${t}</p>`).join('');
      resultado.innerHTML = `
        <p class="reescrita-rotulo">Versão da IA · números conferidos</p>
        <p class="reescrita-texto">${escapar(retorno.texto)}</p>
        ${aviso}
        <div class="reescrita-botoes">
          <button type="button" class="botao principal reescrita-usar">Usar esta</button>
          <button type="button" class="botao copiar reescrita-de-novo">Tentar de novo</button>
          <button type="button" class="botao copiar reescrita-fechar">Descartar</button>
        </div>`;
    } catch (e) {
      mostrarErro(escapar(e.message || 'Não consegui falar com a IA. Tente de novo.'));
    } finally {
      estado.pedindo = false;
      enviar.disabled = false;
      enviar.textContent = 'Reescrever';
    }
  }

  botao.addEventListener('click', () => abrir(painel.classList.contains('oculto')));
  painel.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip-estilo');
    if (chip) {
      const ligar = chip.getAttribute('aria-pressed') !== 'true';
      painel.querySelectorAll('.chip-estilo').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      chip.setAttribute('aria-pressed', String(ligar));
      return;
    }
    if (e.target.closest('.reescrita-enviar, .reescrita-de-novo')) pedir();
    else if (e.target.closest('.reescrita-fechar')) abrir(false);
    else if (e.target.closest('.reescrita-usar') && estado.sugestao) {
      estado.original ??= paragrafo.textContent;
      escrever(estado.sugestao);
      nota.classList.remove('oculto');
      abrir(false);
    }
  });
  // Enter envia; Shift+Enter desce uma linha (e Enter durante a composição de acentos não envia)
  const campo = $p('.reescrita-instrucao');
  const contador = $p('.reescrita-contador');
  function ajustarCampo() {
    campo.style.height = 'auto';
    campo.style.height = `${Math.min(campo.scrollHeight + 2, 260)}px`;
    const usado = campo.value.length;
    contador.textContent = `${usado.toLocaleString('pt-BR')} de ${MAX_INSTRUCAO.toLocaleString('pt-BR')} caracteres`;
    contador.classList.toggle('oculto', usado < MAX_INSTRUCAO * 0.8);
    contador.classList.toggle('no-limite', usado >= MAX_INSTRUCAO);
  }
  campo.addEventListener('input', ajustarCampo);
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); pedir(); }
  });
  nota.addEventListener('click', (e) => {
    if (!e.target.closest('.link-acao') || estado.original === null) return;
    escrever(estado.original);
    estado.original = null;
    nota.classList.add('oculto');
  });
}

// Em teste: escondido no site até a redação ficar boa. Para ver no seu navegador, rode no console
// localStorage.setItem('epifacil-reescrita', '1') e recarregue (removeItem para esconder de novo).
// No servidor, a rota só atende administradores enquanto REESCRITA_LIGADA não for "1" (api/reescrever.ts).
export const reescritaLigada = () => {
  try { return localStorage.getItem('epifacil-reescrita') === '1'; } catch { return false; }
};

export function iniciarReescrita() {
  if (!reescritaLigada()) return;
  for (const [id, secao] of [['texto-metodos', 'metodos'], ['texto-resultados', 'resultados']]) {
    const paragrafo = document.getElementById(id);
    const bloco = paragrafo?.closest('.bloco-texto');
    if (bloco) montar(bloco, secao, paragrafo);
  }
}
