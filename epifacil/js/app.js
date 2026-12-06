import {
  lerArquivo, lerTextoCSV, interpretarTabela, registrosDoFormatoLongo, consolidar, preencherPopulacao, buscarMalha,
  perfilColunas, sugerirModo, parearIC, registrosDeIndicador, traduzirRotulo,
  colunasDeCategoria, rotuladorColuna, registrosDeMicrodados, criarLeitorNumerico,
} from './dados.js';
import { identificarLocal, idhmDaUF, REGIOES, UFS } from './referencias.js';
import * as T from './textos.js';
import { iniciarNavegacao } from './navegacao.js';
import { iniciarVistas } from './vistas.js';
import { iniciarPilula } from './pilula.js';
import { iniciarRetrateis } from './retratil.js';
import { esqueleto, linha, bloco, grupo } from './esqueleto.js';
import { iniciarCalculadoras } from './calculadoras/index.js';
import { iniciarAnimacoes, entrarEmCascata, sairAnimando } from './animar.js';
import { listarAnalises, salvarAnalise, renomearAnalise, excluirAnalise, vaiParaNuvem } from './historico.js';
import { nuvemLigada, situacaoNuvem, sair as sairDaConta } from './nuvem.js';
import { confirmar, pedirTexto, avisar, notificar } from './dialogo.js';
import { salvarRascunho, lerRascunho, apagarRascunho } from './rascunho.js';
import { carregarIndicadores, buscarIndicadores, carregarLocais, buscarLocais, buscarDados } from './oms.js';
import { criarCombo } from './combo.js';
import { iniciarReescrita } from './reescrever.js';
import codigoAnalisesR from '../r/analises.R?raw';
import { CATALOGO, FONTE_POR_SISTEMA, sistemaDaTabela, defDoEndereco, carregarFormulario, tabular } from './tabnet.js';

iniciarNavegacao();
iniciarAnimacoes();
iniciarCalculadoras(); // antes das vistas: cria os itens da sidebar que elas reconhecem
iniciarVistas();
iniciarPilula();
iniciarRetrateis();
iniciarReescrita();

const WEBR_URL = 'https://webr.r-wasm.org/v0.6.1/webr.mjs';
const $ = (id) => document.getElementById(id);

const estado = {
  registros: null,      // [{ ano, local, casos, populacao?, idhm? }]
  tabelaLonga: null,    // tabela aguardando o mapeamento de colunas
  ignorados: [],
  codigoR: '',
  versaoR: 'R',
  ultimo: null,         // última análise (para downloads)
};

// ---------------------------------------------------------------------------
// R no navegador
// ---------------------------------------------------------------------------
let webR = null;
const rPronto = iniciarR();
// O assistente (aba de chat) usa este mesmo R, já com as funções de análise carregadas
window.epifacilWebR = rPronto.then(() => webR);

async function iniciarR() {
  const status = $('status-r');
  try {
    const { WebR } = await import(WEBR_URL);
    webR = new WebR();
    await webR.init();
    // O código R vem junto do site (o Vite embute o arquivo no build)
    estado.codigoR = codigoAnalisesR;
    await webR.evalRVoid(estado.codigoR);
    const versao = await webR.evalRString('R.version.string');
    estado.versaoR = `versão ${(versao.match(/\d+\.\d+\.\d+/) || ['?'])[0]}`;
    status.className = 'status pronto';
    $('status-r-texto').textContent = 'R pronto';
  } catch (e) {
    console.error(e);
    status.className = 'status erro';
    $('status-r-texto').textContent = 'Não foi possível carregar o R. Verifique a internet e recarregue a página.';
    throw e;
  }
}

// Converte o resultado do webR (toJs) em objetos JavaScript simples.
function converterR(o) {
  if (!o || typeof o !== 'object') return o;
  if (o.type === 'null') return null;
  if (o.type === 'list') {
    const valores = o.values.map(converterR);
    if (o.names && o.names.length) {
      const obj = {};
      o.names.forEach((n, i) => { obj[n] = valores[i]; });
      return obj;
    }
    return valores;
  }
  if (Array.isArray(o.values)) {
    const v = o.values.map((x) => (x === null ? NaN : x));
    return v.length === 1 ? v[0] : v;
  }
  return o;
}

async function rodarR(codigo) {
  await rPronto;
  const abrigo = await new webR.Shelter();
  try {
    const resultado = await abrigo.evalR(codigo);
    return converterR(await resultado.toJs());
  } finally {
    abrigo.purge();
  }
}

const rStr = (s) => JSON.stringify(String(s));
const rVetor = (lista, texto = false) =>
  `c(${lista.map((v) => (texto ? rStr(v) : (Number.isFinite(v) ? String(v) : 'NA'))).join(', ')})`;

// ---------------------------------------------------------------------------
// Etapa 1: dados
// ---------------------------------------------------------------------------
$('arquivo').addEventListener('change', (e) => {
  const arquivo = e.target.files[0];
  // Limpa a escolha para que escolher o mesmo arquivo de novo também funcione
  e.target.value = '';
  if (arquivo) abrirArquivo(arquivo);
});

// Mostra na área de envio o que está carregado (ou lendo, ou o erro)
const fmtLinhas = (n) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'linha' : 'linhas'}`;
function fmtTamanho(bytes) {
  if (!Number.isFinite(bytes)) return null;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toLocaleString('pt-BR', { maximumFractionDigits: kb < 10 ? 1 : 0 })} KB`;
  return `${(kb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}
function marcarAreaArquivo(situacao, titulo = '', detalhe = '') {
  area.classList.remove('carregado', 'carregando', 'falhou');
  if (situacao) area.classList.add(situacao);
  $('arquivo-titulo').textContent = situacao ? titulo : 'Arraste a planilha para cá';
  $('arquivo-detalhe').textContent = situacao ? detalhe : 'ou clique para escolher · CSV, XLSX';
  $('arquivo-trocar').textContent = situacao === 'falhou' ? 'Escolher outro arquivo' : 'Trocar arquivo';
  $('arquivo-status').textContent = situacao === 'carregando' ? '' : situacao ? `${titulo}. ${detalhe}` : '';
}

const area = $('area-arquivo');
// A saída do modo "arrastando" espera um instante: se o ponteiro voltar logo (por exemplo,
// ao raspar na borda), o aviso nem chega a sumir, e a área não pisca.
let saidaDoArrasto = null;
function entrarArrasto() {
  clearTimeout(saidaDoArrasto);
  area.classList.add('arrastando');
}
function sairArrasto(imediato = false) {
  clearTimeout(saidaDoArrasto);
  if (imediato) area.classList.remove('arrastando');
  else saidaDoArrasto = setTimeout(() => area.classList.remove('arrastando'), 80);
}
area.addEventListener('dragover', (e) => { e.preventDefault(); entrarArrasto(); });
// Só sai do modo "arrastando" quando o ponteiro deixa a área de fato. O Chrome nem sempre diz
// para onde o ponteiro foi (relatedTarget vazio), então confere pela posição.
area.addEventListener('dragleave', (e) => {
  if (e.relatedTarget && area.contains(e.relatedTarget)) return;
  const r = area.getBoundingClientRect();
  const dentro = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
  if (!dentro) sairArrasto();
});
// Arquivo solto fora da área: sem isto o navegador abriria o arquivo no lugar do site,
// e o trabalho em andamento se perderia. Fora da área o cursor mostra que não dá para soltar.
const arrastandoArquivo = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
// (Quem aceita arquivos, como esta área e o chat do Assistente, já chamou preventDefault antes.)
window.addEventListener('dragover', (e) => {
  if (!arrastandoArquivo(e) || e.defaultPrevented) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'none';
});
window.addEventListener('drop', (e) => {
  sairArrasto(true);
  if (arrastandoArquivo(e) && !e.defaultPrevented) e.preventDefault();
});
// Arrasto cancelado (Esc)
window.addEventListener('dragend', () => sairArrasto(true));
area.addEventListener('drop', (e) => {
  e.preventDefault();
  sairArrasto(true);
  const arquivo = e.dataTransfer.files[0];
  if (arquivo) abrirArquivo(arquivo);
});

$('usar-exemplo').addEventListener('click', async () => {
  const resposta = await fetch('exemplos/exemplo_tabnet_ficticio.csv');
  const blob = await resposta.blob();
  await abrirArquivo(new File([blob], 'exemplo_tabnet_ficticio.csv'));
  if (!$('agravo').value) $('agravo').value = 'dengue (dados fictícios)';
});

async function abrirArquivo(arquivo) {
  marcarAreaArquivo('carregando', arquivo.name, 'Lendo o arquivo…');
  try {
    const { abas } = await lerArquivo(arquivo);
    carregarAbas(abas, arquivo.name, arquivo.size);
  } catch (e) {
    console.error(e);
    marcarAreaArquivo('falhou', `Não consegui ler ${arquivo.name}`, /vazia/.test(e.message) ? 'A planilha está vazia' : 'Confira se é um CSV ou Excel válido');
    mostrarResumo(`<strong>Não consegui ler esse arquivo.</strong> ${escapar(e.message || '')}`);
  }
}

// Usado tanto por arquivos quanto pelos dados baixados da OMS
function carregarAbas(abas, nome, tamanho) {
  {
    if (!abas.some((a) => a.tabela.length)) throw new Error('A planilha está vazia.');
    estado.arquivo = { abas };
    estado.nomeArquivo = nome;
    estado.tamanhoArquivo = tamanho;
    const linhas = abas.reduce((t, a) => t + a.tabela.length, 0);
    const partes = [abas.length > 1 ? `${abas.length} abas` : null, fmtLinhas(linhas), fmtTamanho(tamanho)];
    marcarAreaArquivo('carregado', nome, partes.filter(Boolean).join(' · '));
    // Aba com mais linhas é a sugestão inicial
    const maior = abas.reduce((m, a, i) => (a.tabela.length > abas[m].tabela.length ? i : m), 0);
    $('aba').innerHTML = abas.map((a, i) => `<option value="${i}">${escapar(a.nome)} (${a.tabela.length} linhas)</option>`).join('');
    $('aba').value = String(maior);
    $('campo-aba').classList.toggle('oculto', abas.length < 2);
    $('cabecalho-duplo').checked = false;
    prepararLinhasCabecalho(null);
    $('opcoes-leitura').classList.remove('oculto');
    processarTabela();
    agendarRascunho();
  }
}

// ---------------------------------------------------------------------------
// Busca no DATASUS (TabNet)
// ---------------------------------------------------------------------------
const tn = { tabela: null, formulario: null };

$('abrir-tabnet').addEventListener('click', () => {
  const painel = $('painel-tabnet');
  const abrir = painel.classList.contains('oculto');
  painel.classList.toggle('oculto', !abrir);
  $('abrir-tabnet').setAttribute('aria-expanded', String(abrir));
  if (abrir) $('tn-tabela').focus();
});

// Lista de tabelas; aceita também o endereço de qualquer página do TabNet colado no campo
criarCombo({
  input: $('tn-tabela'),
  vazio: 'Nenhuma tabela com esse nome. Você pode colar o endereço de uma página do TabNet.',
  buscar: async (termo) => {
    const def = defDoEndereco(termo);
    if (def) return [{ id: def, rotulo: 'Usar o endereço colado', detalhe: def, dados: { def, nome: def, sistema: sistemaDaTabela(def) } }];
    const t = semAcentoTexto(termo);
    return CATALOGO
      .filter((c) => !t || semAcentoTexto(`${c.nome} ${c.sistema}`).includes(t))
      .map((c) => ({ id: c.def, rotulo: c.nome, detalhe: c.sistema, dados: c }));
  },
  aoEscolher: (item) => escolherTabelaTabnet(item.dados),
});

async function escolherTabelaTabnet(tabela) {
  tn.tabela = tabela;
  tn.formulario = null;
  $('tn-tabela').value = '';
  $('tn-escolhida').innerHTML = `Tabela: <strong>${escapar(tabela.nome)}</strong> <small>(${escapar(tabela.sistema || 'TabNet')})</small>`;
  $('tn-escolhida').classList.remove('oculto');
  $('tn-campos').classList.add('oculto');
  // Esqueleto no lugar dos campos (três seletores e os períodos), até o formulário chegar
  $('tn-carregando')?.remove();
  const campos = () => grupo('esq-campo', linha('40%', 'pequena'), bloco(38));
  $('tn-campos').before(Object.assign(esqueleto('Carregando o formulário do TabNet…',
    grupo('grade-campos', campos(), campos(), campos()),
    linha('28%', 'pequena'),
    grupo('esq-chips', ...Array.from({ length: 10 }, () => bloco(30, '62px')))), { id: 'tn-carregando' }));
  $('tn-buscar').disabled = true;
  $('tn-status').textContent = 'Carregando o formulário do TabNet… (o DATASUS às vezes demora alguns segundos)';
  try {
    const f = await carregarFormulario(tabela.def);
    if (tn.tabela !== tabela) return; // escolheu outra no meio do caminho
    tn.formulario = f;
    if (tabela.nome === tabela.def) $('tn-escolhida').innerHTML = `Tabela: <strong>${escapar(f.titulo)}</strong>`;
    const opcoesSelect = (lista) => lista.map((o) => `<option value="${escapar(o.valor)}">${escapar(o.rotulo)}</option>`).join('');
    $('tn-linha').innerHTML = opcoesSelect(f.linha);
    $('tn-coluna').innerHTML = opcoesSelect(f.coluna);
    $('tn-incremento').innerHTML = opcoesSelect(f.incremento);
    // Linha: UF (de residência, se houver); Coluna: o primeiro "Ano…"
    const linhaUF = f.linha.find((o) => /^uf.*resid|unidade da federa.*resid/i.test(o.rotulo))
      || f.linha.find((o) => /^(uf|unidade da federa)/i.test(o.rotulo));
    if (linhaUF) $('tn-linha').value = linhaUF.valor;
    const colunaAno = f.coluna.find((o) => /^ano/i.test(o.rotulo) && !/m[eê]s/i.test(o.rotulo)) || f.coluna.find((o) => /ano/i.test(o.rotulo));
    if (colunaAno) $('tn-coluna').value = colunaAno.valor;
    // Ano corrente vem desmarcado (dados ainda incompletos); marca os 10 anteriores
    const anoAtual = String(new Date().getFullYear());
    const inicio = f.arquivos[0]?.rotulo.includes(anoAtual) ? 1 : 0;
    $('tn-anos').innerHTML = f.arquivos.map((a, i) => `<label class="tn-ano"><input type="checkbox" value="${escapar(a.valor)}" ${i >= inicio && i < inicio + 10 ? 'checked' : ''}>${escapar(a.rotulo)}</label>`).join('');
    $('tn-carregando')?.remove();
    $('tn-campos').classList.remove('oculto');
    $('tn-status').textContent = '';
    atualizarBotaoTabnet();
  } catch (e) {
    if (tn.tabela === tabela) $('tn-carregando')?.remove();
    $('tn-status').textContent = e.message;
  }
}

// Remove colunas de anos que não foram pedidos (só quando a coluna do TabNet é de ano)
function filtrarColunasDeAno(tabela, anos) {
  if (!anos.size || !tabela.length) return tabela;
  const cab = tabela[0];
  const colunasAno = cab.map((c, i) => (/^(19|20)\d{2}$/.test(String(c).trim()) ? i : -1)).filter((i) => i >= 0);
  if (colunasAno.length < 2) return tabela;
  const manter = cab.map((c, i) => !colunasAno.includes(i) || anos.has(String(c).trim()));
  return tabela.map((linha) => linha.filter((_, i) => manter[i]));
}

const anosMarcados = () => [...document.querySelectorAll('#tn-anos input:checked')].map((i) => i.value);
function atualizarBotaoTabnet() {
  $('tn-buscar').disabled = !(tn.formulario && anosMarcados().length);
}
$('tn-anos').addEventListener('change', atualizarBotaoTabnet);
const marcarAnos = (quantos) => {
  const caixas = [...document.querySelectorAll('#tn-anos input')];
  const anoAtual = String(new Date().getFullYear());
  const inicio = quantos !== Infinity && caixas[0]?.parentElement.textContent.includes(anoAtual) ? 1 : 0;
  caixas.forEach((i, k) => { i.checked = k >= inicio && k < inicio + quantos; });
  atualizarBotaoTabnet();
};
$('tn-anos-todos').addEventListener('click', () => marcarAnos(Infinity));
$('tn-anos-10').addEventListener('click', () => marcarAnos(10));
$('tn-anos-nenhum').addEventListener('click', () => marcarAnos(0));

$('tn-buscar').addEventListener('click', async () => {
  const botao = $('tn-buscar');
  botao.disabled = true;
  $('tn-status').textContent = 'Buscando no TabNet…';
  try {
    const csv = await tabular(tn.formulario, {
      linha: $('tn-linha').value,
      coluna: $('tn-coluna').value,
      incremento: $('tn-incremento').value,
      arquivos: anosMarcados(),
    });
    // Fica só com os anos marcados (o TabNet pode devolver anos parciais de outros arquivos)
    const anosEscolhidos = new Set([...document.querySelectorAll('#tn-anos input:checked')]
      .map((i) => (i.parentElement.textContent.match(/(19|20)\d{2}/) || [])[0]).filter(Boolean));
    const tabela = filtrarColunasDeAno(lerTextoCSV(csv), anosEscolhidos);
    if (tabela.length < 2) throw new Error('O TabNet devolveu uma tabela vazia para essa combinação.');
    const nome = tn.tabela.nome === tn.tabela.def ? tn.formulario.titulo : tn.tabela.nome;
    carregarAbas([{ nome: 'TabNet', tabela }], `TabNet – ${nome}`);
    // Etapa 2 já preenchida com a fonte e o que foi estudado
    const sistema = tn.tabela.sistema || sistemaDaTabela(tn.tabela.def);
    if (FONTE_POR_SISTEMA[sistema]) { $('fonte').value = FONTE_POR_SISTEMA[sistema]; $('campo-fonte-outra').classList.add('oculto'); }
    if (sistema === 'SIM') $('indicador').value = 'mortalidade';
    if (sistema === 'SIH/SUS') $('indicador').value = 'internação';
    if (sistema === 'SINAN' && !$('agravo').value) $('agravo').value = nome.replace(/\s*\(.*\)$/, '').toLowerCase();
    const descricao = `${$('tn-incremento').selectedOptions[0]?.text || ''} por ${$('tn-linha').selectedOptions[0]?.text || ''}`;
    $('resumo-dados').insertAdjacentHTML('beforeend', `<br><span class="ajuda">TabNet: ${escapar(nome)}, ${escapar(descricao.toLowerCase())}.</span>`);
    $('tn-status').textContent = '';
    $('etapa-estudo').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    $('tn-status').textContent = e.message;
  } finally {
    atualizarBotaoTabnet();
  }
});

// ---------------------------------------------------------------------------
// Busca na OMS (Global Health Observatory)
// ---------------------------------------------------------------------------
const oms = { indicador: null, locais: [] };

$('abrir-oms').addEventListener('click', async () => {
  const painel = $('painel-oms');
  const abrir = painel.classList.contains('oculto');
  painel.classList.toggle('oculto', !abrir);
  $('abrir-oms').setAttribute('aria-expanded', String(abrir));
  if (!abrir) return;
  $('oms-busca').focus();
  try {
    $('oms-status').textContent = 'Carregando a lista de indicadores da OMS…';
    const [, todos] = await Promise.all([carregarIndicadores(), carregarLocais()]);
    if (!oms.locais.length) { const br = todos.find((l) => l.codigo === 'BRA'); if (br) oms.locais.push(br); }
    desenharLocaisOms();
    $('oms-status').textContent = '';
  } catch (e) {
    $('oms-status').textContent = e.message;
  }
});

// Indicador: lista dos mais usados ao clicar; filtra a cada letra
criarCombo({
  input: $('oms-busca'),
  vazio: 'Nenhum indicador encontrado. Tente outra palavra, em português ou inglês.',
  buscar: async (termo) => (await buscarIndicadores(termo)).map((i) => ({
    id: i.codigo, rotulo: i.nomePt ? `${i.nomePt.charAt(0).toUpperCase()}${i.nomePt.slice(1)}` : i.nome,
    detalhe: i.nomePt ? `${i.nome} · ${i.codigo}` : i.codigo, dados: i,
  })),
  aoEscolher: (item) => {
    oms.indicador = item.dados;
    $('oms-escolhido').innerHTML = `Indicador: <strong>${escapar(item.rotulo)}</strong>`;
    $('oms-escolhido').classList.remove('oculto');
    $('oms-busca').value = '';
    atualizarBotaoOms();
    $('oms-local-busca').focus();
  },
});

// Países e regiões: lista completa ao clicar; filtra a cada letra
criarCombo({
  input: $('oms-local-busca'),
  vazio: 'Nenhum país ou região com esse nome.',
  buscar: async (termo) => (await buscarLocais(termo, oms.locais.map((l) => l.codigo))).map((l) => ({
    id: l.codigo, rotulo: l.nome, detalhe: l.tipo === 'COUNTRY' ? '' : 'Região', dados: l,
  })),
  aoEscolher: (item) => {
    oms.locais.push(item.dados);
    $('oms-local-busca').value = '';
    desenharLocaisOms();
  },
});

$('oms-locais').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-remover]');
  if (!b) return;
  oms.locais = oms.locais.filter((l) => l.codigo !== b.dataset.remover);
  desenharLocaisOms();
});

function desenharLocaisOms() {
  $('oms-locais').innerHTML = oms.locais.map((l) => `<span class="chip-escolhido">${escapar(l.nome)}<button type="button" data-remover="${escapar(l.codigo)}" aria-label="Tirar ${escapar(l.nome)}">×</button></span>`).join('');
  atualizarBotaoOms();
}
function atualizarBotaoOms() {
  $('oms-buscar').disabled = !(oms.indicador && oms.locais.length);
}

$('oms-buscar').addEventListener('click', async () => {
  const botao = $('oms-buscar');
  botao.disabled = true;
  $('oms-status').textContent = 'Buscando os dados na OMS…';
  try {
    const { tabela, total } = await buscarDados(oms.indicador.codigo, oms.locais);
    if (!total) {
      $('oms-status').textContent = 'A OMS não tem dados desse indicador para os locais escolhidos.';
      return;
    }
    // Indicadores em porcentagem: a coluna de valor leva "(%)" para a unidade sair certa no texto
    if (/\(%\)|prevalence|coverage|proportion|percent/i.test(oms.indicador.nome)) {
      tabela[0] = tabela[0].map((c) => (c.startsWith('Valor') ? c.replace('Valor', 'Valor (%)') : c));
    }
    carregarAbas([{ nome: 'OMS', tabela }], `OMS – ${oms.indicador.codigo}`);
    // Vai direto para o modo de valores prontos
    document.querySelector('input[name="modo-dados"][value="indicador"]').checked = true;
    atualizarModoMapeamento();
    const nomeTexto = oms.indicador.nomePt || oms.indicador.nome;
    $('nome-indicador').value = nomeTexto;
    $('aplicar-colunas').click();
    $('nome-indicador').value = nomeTexto;
    $('fonte').value = 'Organização Mundial da Saúde (OMS)';
    $('campo-fonte-outra').classList.add('oculto');
    $('resumo-dados').insertAdjacentHTML('beforeend',
      `<br><span class="ajuda">Dados da OMS (${escapar(oms.indicador.codigo)}), ${total.toLocaleString('pt-BR')} linhas. ${oms.indicador.nomePt ? 'O nome em português já foi preenchido na etapa 2.' : 'O nome do indicador está em inglês: troque por um nome em português na etapa 2 para o texto do artigo.'} <button type="button" class="link-acao" id="revisar-colunas">Revisar colunas</button>.</span>`);
    $('oms-status').textContent = '';
    $('etapa-estudo').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    $('oms-status').textContent = e.message;
  } finally {
    atualizarBotaoOms();
  }
});

const tabelaAtual = () => estado.arquivo.abas[Number($('aba').value)].tabela;

// Opções da linha do cabeçalho com um trecho de cada linha, para ele reconhecer
function prepararLinhasCabecalho(selecionada) {
  const tabela = tabelaAtual();
  $('linha-cabecalho').innerHTML = tabela.slice(0, 25).map((l, i) => {
    const trecho = l.filter((c) => c !== '').slice(0, 4).join(' | ').slice(0, 60);
    return `<option value="${i}">Linha ${i + 1}: ${escapar(trecho)}</option>`;
  }).join('');
  if (selecionada !== null) $('linha-cabecalho').value = String(selecionada);
}

function processarTabela(linhaEscolhida = null) {
  const tab = interpretarTabela(tabelaAtual(), {
    linhaCabecalho: linhaEscolhida,
    cabecalhoDuplo: $('cabecalho-duplo').checked,
  });
  $('linha-cabecalho').value = String(tab.linhaCabecalho);
  $('cabecalho-duplo').checked = !!tab.cabecalhoDuplo;
  estado.tabelaLonga = tab;
  estado.ignorados = tab.ignorados;
  // Exportação do TabNet (local + anos nas colunas + contagens): segue direto, como antes
  if (tab.formato === 'largo' && tab.inteiros && tab.cabecalho.length === 3) {
    $('mapeamento').classList.add('oculto');
    const registros = registrosDoFormatoLongo(tab, { local: 0, ano: 1, casos: 2, populacao: -1, idhm: -1 });
    definirRegistros(consolidar(registros), estado.nomeArquivo);
    $('resumo-dados').insertAdjacentHTML('beforeend',
      '<br><span class="ajuda">Li como <strong>número de casos</strong>. Se forem taxas ou prevalências, <button type="button" class="link-acao" id="revisar-colunas">revise as colunas</button>.</span>');
    return;
  }
  mostrarMapeamento(tab);
}

document.addEventListener('click', (e) => {
  if (e.target.id === 'revisar-colunas') mostrarMapeamento(estado.tabelaLonga);
});

$('aba').addEventListener('change', () => { prepararLinhasCabecalho(null); processarTabela(); });
$('linha-cabecalho').addEventListener('change', () => processarTabela(Number($('linha-cabecalho').value)));
$('cabecalho-duplo').addEventListener('change', () => processarTabela(Number($('linha-cabecalho').value)));

function mostrarMapeamento(tab) {
  const perfil = perfilColunas(tab.cabecalho, tab.linhas);
  estado.perfil = perfil;
  const opcoes = (lista, incluirNenhuma) =>
    (incluirNenhuma ? '<option value="-1">(não tem)</option>' : '') +
    lista.map((p) => `<option value="${p.indice}">${escapar(p.nome)}</option>`).join('');

  // Modo "números de casos"
  const campos = { ano: false, local: true, casos: false, populacao: true, idhm: true };
  for (const [campo, opcional] of Object.entries(campos)) {
    const sel = $(`col-${campo}`);
    sel.innerHTML = opcoes(perfil, opcional);
    const sugestao = tab.sugestao[campo];
    sel.value = String(sugestao >= 0 ? sugestao : (opcional ? -1 : 0));
  }
  // Sem coluna chamada "ano": usa a primeira coluna de ano ou de data
  const colunaTempo = perfil.find((p) => p.ano) || perfil.find((p) => p.data);
  if (tab.sugestao.ano < 0 && colunaTempo) $('col-ano').value = String(colunaTempo.indice);

  // Modo "valores já calculados"
  const anos = perfil.filter((p) => p.ano || p.data);
  const numericas = perfil.filter((p) => p.numerico && !p.ano);
  // Ano é opcional: sem ele, os dados são de um único momento (estudo transversal)
  $('ind-ano').innerHTML = '<option value="-1">(não tem: dados de um único momento)</option>' + opcoes(anos, false);
  $('ind-ano').value = anos.length ? String(anos[0].indice) : '-1';
  $('ind-valor').innerHTML = opcoes(numericas.length ? numericas : perfil, false);
  $('ind-ic-inf').innerHTML = opcoes(numericas, true);
  $('ind-ic-sup').innerHTML = opcoes(numericas, true);
  const indicadorInicial = numericas.find((p) => !p.ic) || numericas[0];
  if (indicadorInicial) $('ind-valor').value = String(indicadorInicial.indice);
  aoTrocarIndicador();

  // Colunas de texto: comparar grupos ou filtrar um valor; as que não variam viram contexto
  const categorias = perfil.filter((p) => !p.numerico && !p.constante && !p.codigo);
  $('colunas-categoria').innerHTML = categorias.map((p) => `
    <label>${escapar(p.nome)}
      <select data-coluna="${p.indice}">
        <option value="__separar">Comparar todos (${p.distintos.length})</option>
        ${p.distintos.slice(0, 300).map((v) => `<option value="${escapar(v)}">Só ${escapar(traduzirRotulo(v))}</option>`).join('')}
      </select>
    </label>`).join('');
  const constantes = perfil.filter((p) => p.constante && !p.numerico && !p.codigo && p.distintos[0] && !/^(na|n\/a)$/i.test(p.distintos[0]));
  estado.contextoColunas = constantes.map((p) => traduzirRotulo(p.distintos[0]));
  $('contexto-colunas').classList.toggle('oculto', !constantes.length);
  $('contexto-colunas').innerHTML = constantes.length
    ? `Valem para a planilha toda: ${constantes.map((p) => `<strong>${escapar(p.nome)}</strong> = ${escapar(traduzirRotulo(p.distintos[0]))}`).join('; ')}.`
    : '';

  // Modo "uma linha por caso"
  const tempos = perfil.filter((p) => p.ano || p.data);
  $('mic-tempo').innerHTML = opcoes(tempos.length ? tempos : perfil, false);
  $('mic-local').innerHTML = opcoes(perfil.filter((p) => !p.numerico || p.distintos.length <= 60), true);
  const localSugerido = perfil.find((p) => /(^uf|sg_uf|estado|regiao|municip|local|id_mn_resi|co_mun)/.test(semAcentoTexto(p.nome)));
  if (localSugerido) $('mic-local').value = String(localSugerido.indice);
  montarColunasMicrodados();

  // Modo "comparar grupos"
  const candidatosGrupo = colunasDeCategoria(perfil, -1);
  $('cmp-desfecho').innerHTML = opcoes(perfil.filter((p) => !p.constante), false);
  $('cmp-grupo').innerHTML = opcoes(candidatosGrupo.length ? candidatosGrupo : perfil, false);
  const desfechoInicial = perfil.find((p) => p.numerico && !p.ano && !p.constante && p.distintos.length > 12 && !/^(id|cod|nu_not)/.test(semAcentoTexto(p.nome)))
    || perfil.find((p) => !p.constante && p.distintos.length === 2);
  if (desfechoInicial) $('cmp-desfecho').value = String(desfechoInicial.indice);
  const grupoInicial = candidatosGrupo.find((p) => String(p.indice) !== $('cmp-desfecho').value);
  if (grupoInicial) $('cmp-grupo').value = String(grupoInicial.indice);
  ajustarTipoDesfecho();

  const modo = sugerirModo(perfil, tab.linhas.length);
  document.querySelector(`input[name="modo-dados"][value="${modo}"]`).checked = true;
  atualizarModoMapeamento();
  $('mapeamento').classList.remove('oculto');
  mostrarResumo(modo === 'indicador'
    ? 'Esta planilha parece trazer <strong>valores já calculados</strong>. Confira abaixo as colunas e clique em <strong>Usar estas colunas</strong>.'
    : 'Escolha abaixo qual coluna corresponde a cada informação e clique em <strong>Usar estas colunas</strong>.');
}

const modoMapeamento = () => document.querySelector('input[name="modo-dados"]:checked')?.value || 'contagens';
function atualizarModoMapeamento() {
  const indicador = modoMapeamento() === 'indicador';
  const microdados = modoMapeamento() === 'microdados';
  $('campos-contagens').classList.toggle('oculto', indicador || microdados);
  $('campos-indicador').classList.toggle('oculto', !indicador);
  $('campos-microdados').classList.toggle('oculto', !microdados);
  $('campos-comparacao').classList.toggle('oculto', modoMapeamento() !== 'comparacao');
  if (modoMapeamento() === 'comparacao') $('campos-contagens').classList.add('oculto');
}

// Desfecho numérico com muitos valores diferentes vira "número"; o resto, "categoria"
function ajustarTipoDesfecho() {
  const p = estado.perfil?.[Number($('cmp-desfecho').value)];
  if (p) $('cmp-tipo').value = p.numerico && p.distintos.length > 12 ? 'numerico' : 'categorico';
}
$('cmp-desfecho').addEventListener('change', ajustarTipoDesfecho);

const semAcentoTexto = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Grupos e filtros para dados por paciente
function montarColunasMicrodados() {
  const perfil = estado.perfil;
  const tempo = Number($('mic-tempo').value);
  const local = Number($('mic-local').value);
  const colunas = colunasDeCategoria(perfil, tempo).filter((p) => p.indice !== local);
  $('colunas-microdados').innerHTML = colunas.map((p) => {
    const rotular = rotuladorColuna(p);
    const valores = [...new Set(estado.tabelaLonga.linhas.map((l) => rotular(l[p.indice])))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    return `<label>${escapar(p.nome)}
      <select data-coluna="${p.indice}">
        <option value="__ignorar">Não usar</option>
        <option value="__separar">Separar por grupos (${valores.length})</option>
        ${valores.slice(0, 60).map((v) => `<option value="${escapar(v)}">Só ${escapar(v)}</option>`).join('')}
      </select>
    </label>`;
  }).join('') || '<p class="ajuda">Nenhuma coluna de categoria encontrada.</p>';
}
$('mic-tempo').addEventListener('change', montarColunasMicrodados);
$('mic-local').addEventListener('change', montarColunasMicrodados);
document.querySelectorAll('input[name="modo-dados"]').forEach((r) => r.addEventListener('change', atualizarModoMapeamento));

// Ao escolher o indicador: acha as colunas de IC e sugere a escala
function aoTrocarIndicador() {
  const perfil = estado.perfil;
  const i = Number($('ind-valor').value);
  if (!perfil || !perfil[i]) return;
  const ic = parearIC(perfil, i);
  $('ind-ic-inf').value = String(ic.inf);
  $('ind-ic-sup').value = String(ic.sup);
  $('ind-escala').value = perfil[i].entre0e1 ? '100' : '1';
}
$('ind-valor').addEventListener('change', aoTrocarIndicador);

$('aplicar-colunas').addEventListener('click', () => {
  estado.ignorados = [];
  if (modoMapeamento() === 'microdados') { aplicarMicrodados(); return; }
  if (modoMapeamento() === 'comparacao') { aplicarComparacao(); return; }
  if (modoMapeamento() === 'indicador') {
    const perfil = estado.perfil;
    const cfg = {
      ano: Number($('ind-ano').value),
      valor: Number($('ind-valor').value),
      icInf: Number($('ind-ic-inf').value),
      icSup: Number($('ind-ic-sup').value),
      escala: Number($('ind-escala').value),
      colunas: [...document.querySelectorAll('#colunas-categoria select')].map((s) => ({
        indice: Number(s.dataset.coluna),
        modo: s.value === '__separar' ? 'separar' : 'filtrar',
        valor: s.value,
      })),
      rotuloUnico: estado.contextoColunas.join(' · ') || 'Total',
    };
    const { registros, repetidos } = registrosDeIndicador(estado.tabelaLonga, perfil, cfg);
    const nomeColuna = perfil[cfg.valor].nome;
    definirRegistrosIndicador(registros, {
      nomeColuna,
      unidade: cfg.escala === 100 || /%|percent|porcent/i.test(nomeColuna) ? '%' : '',
      temIC: registros.some((r) => Number.isFinite(r.ic_inf) && Number.isFinite(r.ic_sup)),
      contexto: estado.contextoColunas,
      repetidos,
      datas: cfg.ano >= 0 && !!perfil[cfg.ano].data,
      filtros: cfg.colunas.filter((c) => c.modo === 'filtrar').map((c) => `${perfil[c.indice].nome} = ${traduzirRotulo(c.valor)}`),
      gruposPor: cfg.colunas.filter((c) => c.modo === 'separar').map((c) => nomeColunaTexto(perfil[c.indice].nome)),
      semTempo: cfg.ano < 0,
    }, estado.nomeArquivo);
    return;
  }
  const colunas = {};
  for (const campo of ['ano', 'local', 'casos', 'populacao', 'idhm']) colunas[campo] = Number($(`col-${campo}`).value);
  const registros = registrosDoFormatoLongo(estado.tabelaLonga, colunas);
  definirRegistros(consolidar(registros), estado.nomeArquivo);
  if (estado.perfil?.[colunas.ano]?.data) $('resumo-dados').insertAdjacentHTML('beforeend', '<br>A coluna de tempo tinha datas; somei os casos de cada ano.');
});

// Nome da coluna como aparece no texto do artigo ("CS_SEXO" vira "sexo")
function nomeColunaTexto(nome) {
  const c = semAcentoTexto(nome).replace(/[^a-z0-9]+/g, '_');
  if (/sexo|^sex$|gender|genero/.test(c)) return 'sexo';
  if (/idade|^age/.test(c)) return 'faixa etária';
  if (/raca|cor|race|ethnic/.test(c)) return 'raça/cor';
  if (/escolar|educat/.test(c)) return 'escolaridade';
  if (/^country|pais|region_world|country_region/.test(c)) return 'país';
  if (/regiao|region/.test(c)) return 'região';
  if (/(^|_)uf(_|$)|estado|state/.test(c)) return 'unidade da federação';
  if (/municip/.test(c)) return 'município';
  return String(nome).trim().toLowerCase();
}

// Uma linha por caso: conta e segue como casos (com população) ou como série de contagens
function aplicarMicrodados() {
  const perfil = estado.perfil;
  const cfg = {
    tempo: Number($('mic-tempo').value),
    local: Number($('mic-local').value),
    colunas: [...document.querySelectorAll('#colunas-microdados select')].map((s) => ({
      indice: Number(s.dataset.coluna),
      modo: s.value === '__ignorar' ? 'ignorar' : s.value === '__separar' ? 'separar' : 'filtrar',
      valor: s.value,
    })),
  };
  const { registros, semAno, filtradas, total } = registrosDeMicrodados(estado.tabelaLonga, perfil, cfg);
  if (!registros.length) {
    mostrarResumo('<strong>Nenhum caso com data válida.</strong> Confira a coluna de data ou ano e os filtros.');
    return;
  }
  const separouGrupos = cfg.colunas.some((c) => c.modo === 'separar');
  const filtros = cfg.colunas.filter((c) => c.modo === 'filtrar').map((c) => `${perfil[c.indice].nome} = ${c.valor}`);
  const nota = `<br>Contei ${(total - semAno - filtradas).toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} linhas`
    + (filtradas ? ` (${filtradas.toLocaleString('pt-BR')} ficaram fora pelos filtros)` : '')
    + (semAno ? `; ${semAno.toLocaleString('pt-BR')} sem data válida` : '') + '.';
  // Só local reconhecido (UF/região), sem outros grupos: dá para calcular taxas com a população do IBGE
  if (cfg.local >= 0 && !separouGrupos) {
    definirRegistros(registros, estado.nomeArquivo);
    $('resumo-dados').insertAdjacentHTML('beforeend', nota + (filtros.length ? `<br>Filtros: ${filtros.map(escapar).join('; ')}.` : ''));
    return;
  }
  // Com grupos (sexo, idade…) não há população por grupo: analisa o número de casos
  definirRegistrosIndicador(registros.map((r) => ({ ano: r.ano, local: r.local, taxa: r.casos })), {
    nomeColuna: 'número de casos',
    unidade: '',
    temIC: false,
    contexto: estado.contextoColunas || [],
    repetidos: 0,
    filtros,
    contagem: true,
    gruposPor: [
      ...(cfg.local >= 0 ? [nomeColunaTexto(perfil[cfg.local].nome)] : []),
      ...cfg.colunas.filter((c) => c.modo === 'separar').map((c) => nomeColunaTexto(perfil[c.indice].nome)),
    ],
  }, estado.nomeArquivo);
  $('resumo-dados').insertAdjacentHTML('beforeend', nota + '<br>Como há grupos sem população conhecida, vou analisar o <strong>número de casos</strong> de cada grupo.');
}

// Comparar grupos: guarda os pares (desfecho, grupo) de cada pessoa
function aplicarComparacao() {
  const perfil = estado.perfil;
  const iy = Number($('cmp-desfecho').value);
  const ig = Number($('cmp-grupo').value);
  if (iy === ig) { mostrarResumo('<strong>Escolha colunas diferentes</strong> para o desfecho e para os grupos.'); return; }
  const tipo = $('cmp-tipo').value;
  const rotularGrupo = rotuladorColuna(perfil[ig]);
  const rotularY = tipo === 'categorico' ? rotuladorColuna(perfil[iy]) : (v) => v;
  const pares = estado.tabelaLonga.linhas
    .map((l) => ({ y: String(rotularY(l[iy]) ?? '').trim(), g: String(rotularGrupo(l[ig]) ?? '').trim() }))
    .filter((r) => r.y !== '' && r.g !== '');
  definirComparacao(pares, {
    desfecho: perfil[iy].nome,
    grupo: perfil[ig].nome,
    tipo,
  }, estado.nomeArquivo);
}

function definirComparacao(pares, meta, nomeArquivo = '') {
  if (!pares.length) { mostrarResumo('<strong>Nenhuma linha com desfecho e grupo preenchidos.</strong>'); return; }
  estado.modo = 'comparacao';
  estado.meta = meta;
  estado.registros = pares;
  estado.nomeArquivo = nomeArquivo;
  estado.analiseAtualId = null;
  desenharListaAnalises();
  const porGrupo = agrupar(pares, (r) => r.g);
  let html = `<strong>${nomeArquivo ? escapar(nomeArquivo) + ': ' : ''}${pares.length.toLocaleString('pt-BR')} registros.</strong> `;
  html += `Vou comparar <strong>${escapar(meta.desfecho)}</strong> (${meta.tipo === 'numerico' ? 'número' : 'categoria'}) entre ${porGrupo.size} grupos de <strong>${escapar(meta.grupo)}</strong>: `;
  html += [...porGrupo].map(([g, l]) => `${escapar(g)} (${l.length.toLocaleString('pt-BR')})`).join(', ') + '.';
  if (porGrupo.size > 12) html += '<br><strong>Atenção:</strong> são muitos grupos. Confira se escolheu a coluna certa.';
  mostrarResumo(html);
  $('previa').classList.add('oculto');
  if (!meta.nomesEditados) {
    $('cmp-nome-desfecho').value = nomeColunaTexto(meta.desfecho);
    $('cmp-nome-grupo').value = nomeColunaTexto(meta.grupo);
  }
  prepararEtapaEstudo();
}

// Valores já calculados: guarda, mostra resumo e prévia, e prepara a etapa 2
function definirRegistrosIndicador(registros, meta, nomeArquivo = '') {
  if (!registros.length) {
    mostrarResumo('<strong>Não encontrei valores por ano.</strong> Confira as colunas de ano e de indicador.');
    return;
  }
  for (const r of registros) {
    r.id = identificarLocal(r.local);
    if (r.id) r.local = r.id.nome;
  }
  estado.modo = 'indicador';
  estado.meta = meta;
  estado.registros = registros;
  estado.nomeArquivo = nomeArquivo;
  estado.analiseAtualId = null;
  desenharListaAnalises();

  const grupos = [...new Set(registros.map((r) => r.local))];
  const anos = registros.map((r) => r.ano);
  let html = `<strong>${nomeArquivo ? escapar(nomeArquivo) + ': ' : ''}valores carregados.</strong> `;
  html += meta.semTempo ? `${escapar(meta.nomeColuna)}, dados de um único momento, ` : `${escapar(meta.nomeColuna)}, de ${Math.min(...anos)} a ${Math.max(...anos)}, `;
  html += `${grupos.length} ${grupos.length === 1 ? 'série' : 'séries'} (${grupos.slice(0, 6).map(escapar).join(', ')}${grupos.length > 6 ? '…' : ''})`;
  html += meta.temIC ? ', com intervalo de confiança.' : '.';
  if (meta.contexto.length) html += `<br>Recorte: ${meta.contexto.map(escapar).join('; ')}.`;
  if (meta.filtros.length) html += `<br>Filtros: ${meta.filtros.map(escapar).join('; ')}.`;
  if (meta.datas) html += '<br>A coluna de tempo tinha datas; agrupei os valores por ano.';
  if (meta.repetidos) html += `<br><strong>Atenção:</strong> havia ${meta.repetidos} valor(es) a mais para o mesmo ano e grupo${meta.datas ? ' (datas do mesmo ano)' : ''}; usei a média de cada ano. Se não era isso, separe ou filtre outra coluna.`;
  mostrarResumo(html);
  mostrarPrevia(registros);

  if (!$('nome-indicador').value) $('nome-indicador').value = meta.nomeColuna;
  prepararEtapaEstudo();
}

// Mostra só os campos da etapa 2 que fazem sentido para o tipo de dado
function prepararEtapaEstudo() {
  const indicador = estado.modo === 'indicador';
  $('campo-nome-indicador').classList.toggle('oculto', !indicador);
  // Sem ano não há tendência temporal
  const semTempo = indicador && !!estado.meta?.semTempo;
  $('fazer-tendencia').closest('label').classList.toggle('oculto', semTempo);
  // Comparação de grupos: só o que foi estudado e a fonte
  const comparacao = estado.modo === 'comparacao';
  $('grupo-analises').classList.toggle('oculto', comparacao);
  $('campo-nome-desfecho').classList.toggle('oculto', !comparacao);
  $('campo-nome-grupo').classList.toggle('oculto', !comparacao);
  if (comparacao) {
    $('campo-nome-indicador').classList.add('oculto');
    $('campo-tipo-taxa').classList.add('oculto');
    $('grupo-denominador').classList.add('oculto');
  }
  $('campo-tipo-taxa').classList.toggle('oculto', indicador);
  $('grupo-denominador').classList.toggle('oculto', indicador);
  $('etapa-estudo').classList.remove('desativado');
  $('analisar').disabled = false;
  $('resultados').classList.add('oculto');
  agendarRascunho();
}

function definirRegistros(registros, nomeArquivo = '') {
  if (!registros.length) {
    mostrarResumo('<strong>Não encontrei dados de casos por ano.</strong> Confira se a planilha tem os anos e os números de casos.');
    return;
  }
  // Nomes padronizados ("52 Goiás" vira "Goiás"); locais não reconhecidos mantêm o nome original.
  for (const r of registros) {
    r.id = identificarLocal(r.local);
    if (r.id) r.local = r.id.nome;
  }
  registros = consolidar(registros);
  estado.modo = 'contagens';
  estado.meta = null;
  estado.registros = registros;
  estado.nomeArquivo = nomeArquivo;
  estado.analiseAtualId = null; // dados novos = análise nova na lista
  desenharListaAnalises();

  const locais = [...new Set(registros.map((r) => r.local))];
  const anos = registros.map((r) => r.ano);
  const total = registros.reduce((s, r) => s + r.casos, 0);
  const niveis = new Set(registros.map((r) => r.id?.nivel).filter(Boolean));
  const nomesNivel = { uf: 'unidades da federação', regiao: 'regiões', brasil: 'Brasil' };
  const naoReconhecidos = [...new Set(registros.filter((r) => !r.id).map((r) => r.local))];

  let html = `<strong>${nomeArquivo ? escapar(nomeArquivo) + ': ' : ''}dados carregados.</strong> `;
  html += `${locais.length} ${locais.length === 1 ? 'local' : 'locais'}`;
  if (niveis.size) html += ` (${[...niveis].map((n) => nomesNivel[n]).join(', ')})`;
  html += `, de ${Math.min(...anos)} a ${Math.max(...anos)}, total de ${T.fmtInt(total)} casos.`;
  if (estado.ignorados.length) html += `<br>Linhas ignoradas: ${estado.ignorados.map(escapar).join(', ')}.`;
  if (naoReconhecidos.length) {
    html += `<br>Não reconheci como UF ou região: ${naoReconhecidos.slice(0, 8).map(escapar).join(', ')}${naoReconhecidos.length > 8 ? '…' : ''}. Para esses locais, a população precisa vir de uma coluna da planilha.`;
  }
  mostrarResumo(html);
  mostrarPrevia(registros);

  const temPop = registros.some((r) => Number.isFinite(r.populacao));
  $('opcao-coluna').classList.toggle('oculto', !temPop);
  document.querySelector(`input[name="denominador"][value="${temPop ? 'coluna' : 'ibge'}"]`).checked = true;
  atualizarDenominador();
  // Dados novos: resultados antigos deixam de valer
  prepararEtapaEstudo();
}

function mostrarResumo(html) {
  const el = $('resumo-dados');
  el.innerHTML = html;
  el.classList.remove('oculto');
}

function mostrarPrevia(registros) {
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  const locais = [...new Set(registros.map((r) => r.local))];
  const indicador = estado.modo === 'indicador';
  const valor = new Map(registros.map((r) => [`${r.local}|${r.ano}`, indicador ? r.taxa : r.casos]));
  const formatar = (v) => (indicador && !estado.meta?.contagem ? T.fmt(v) : T.fmtInt(v));
  let html = `<table><thead><tr><th>${indicador ? 'Série' : 'Local'}</th>` + anos.map((a) => `<th>${a}</th>`).join('') + '</tr></thead><tbody>';
  for (const l of locais.slice(0, 8)) {
    html += `<tr><td>${escapar(l)}</td>` + anos.map((a) => `<td>${formatar(valor.get(`${l}|${a}`))}</td>`).join('') + '</tr>';
  }
  html += '</tbody></table>';
  const unidade = indicador ? (estado.meta?.unidade ? `valores em ${estado.meta.unidade}` : 'valores') : 'número de casos';
  if (locais.length > 8) html += `<p class="ajuda">Mostrando 8 de ${locais.length} (${unidade}).</p>`;
  const el = $('previa');
  el.innerHTML = html;
  el.classList.remove('oculto');
}

// ---------------------------------------------------------------------------
// Etapa 2: opções do estudo
// ---------------------------------------------------------------------------
document.querySelectorAll('input[name="denominador"]').forEach((el) => el.addEventListener('change', atualizarDenominador));
function atualizarDenominador() {
  const coluna = denominadorEscolhido() === 'coluna';
  $('campo-rotulo-denominador').classList.toggle('oculto', !coluna);
}
const denominadorEscolhido = () => document.querySelector('input[name="denominador"]:checked').value;

$('fonte').addEventListener('change', () => {
  $('campo-fonte-outra').classList.toggle('oculto', $('fonte').value !== 'outra');
});

$('analisar').addEventListener('click', analisar);

// ---------------------------------------------------------------------------
// Etapa 3: análise
// ---------------------------------------------------------------------------
async function analisar() {
  if (estado.modo === 'comparacao') { await analisarComparacao(); return; }
  $('cartao-comparacao').classList.add('oculto');
  $('cartao-taxas').classList.remove('oculto');
  const botao = $('analisar');
  botao.disabled = true;
  botao.textContent = webR ? 'Analisando…' : 'Esperando o R carregar…';
  const avisos = [];
  try {
    await rPronto;
    botao.textContent = 'Analisando…';

    const modoIndicador = estado.modo === 'indicador';
    const usarIBGE = !modoIndicador && denominadorEscolhido() === 'ibge';
    const multiplicador = modoIndicador ? null : Number($('multiplicador').value);
    const rotuloDenominador = modoIndicador || usarIBGE ? '' : $('rotulo-denominador').value.trim();
    let registros = estado.registros.map((r) => ({ ...r }));
    let resumoPop = { anosInterpolados: new Set(), semPopulacao: [], usouIBGE: false };
    const nomeIndicador = modoIndicador ? ($('nome-indicador').value.trim() || estado.meta.nomeColuna) : '';
    const unidade = modoIndicador ? estado.meta.unidade : '';
    const rotuloY = modoIndicador
      ? `${nomeIndicador.charAt(0).toUpperCase()}${nomeIndicador.slice(1)}${unidade ? ` (${unidade})` : ''}`
      : `Taxa por ${T.textoMultiplicador(multiplicador, rotuloDenominador)}`;

    if (usarIBGE) {
      registros.forEach((r) => { delete r.populacao; });
      botao.textContent = 'Buscando população no IBGE…';
      try {
        resumoPop = await preencherPopulacao(registros);
      } catch (e) {
        throw new Error(`Não consegui buscar a população no IBGE (${e.message}). Verifique a internet ou use uma coluna de população.`);
      }
      botao.textContent = 'Analisando…';
    }

    if (!modoIndicador) {
      const semPop = registros.filter((r) => !(r.populacao > 0));
      if (semPop.length) {
        const locais = [...new Set(semPop.map((r) => `${r.local} (${r.ano})`))];
        avisos.push(`Sem população para ${semPop.length} registro(s), que ficaram de fora: ${locais.slice(0, 10).map(escapar).join(', ')}${locais.length > 10 ? '…' : ''}. O IBGE tem estimativas a partir de 2001.`);
      }
      registros = registros.filter((r) => r.populacao > 0);
      if (!registros.length) throw new Error('Nenhum registro tem população para calcular a taxa.');
      for (const r of registros) r.taxa = (r.casos / r.populacao) * multiplicador;
    }

    const anosInterpolados = [...resumoPop.anosInterpolados].sort((a, b) => a - b);
    if (anosInterpolados.length) {
      avisos.push(`O IBGE não publicou estimativa de população para ${anosInterpolados.join(', ')}. Para ${anosInterpolados.length > 1 ? 'esses anos' : 'esse ano'}, usei interpolação linear entre os anos vizinhos (isso já está descrito no texto de métodos).`);
    }

    // Taxa média do período por local (total de casos / soma das populações)
    const porLocal = agrupar(registros, (r) => r.local);
    // (valores já calculados: média simples dos valores anuais)
    const medias = [...porLocal].map(([local, lista]) => ({
      local,
      id: lista[0].id,
      casos: modoIndicador ? NaN : soma(lista, 'casos'),
      taxa: modoIndicador
        ? media(lista.map((r) => r.taxa))
        : (soma(lista, 'casos') / soma(lista, 'populacao')) * multiplicador,
      idhmColuna: media(lista.map((r) => r.idhm).filter(Number.isFinite)),
      primeiro: lista.reduce((a, b) => (b.ano < a.ano ? b : a)),
      ultimo: lista.reduce((a, b) => (b.ano > a.ano ? b : a)),
    }));
    // Brasil total não entra na comparação entre locais
    // "Brasil (total)" só sai da comparação quando as outras séries são estados ou regiões do próprio Brasil
    const temSubdivisoes = medias.some((m) => m.id?.nivel === 'uf' || m.id?.nivel === 'regiao');
    const mediasComparaveis = medias.length > 1 && temSubdivisoes ? medias.filter((m) => m.id?.nivel !== 'brasil') : medias;

    // Correlação com IDHM: coluna da planilha ou IDHM 2010 embutido (só UFs)
    let paresCorrelacao = [];
    let idhmEmbutido = false;
    if ($('fazer-correlacao').checked) {
      const comColuna = mediasComparaveis.filter((m) => Number.isFinite(m.idhmColuna));
      if (comColuna.length >= 4) {
        paresCorrelacao = comColuna.map((m) => ({ local: m.local, x: m.idhmColuna, y: m.taxa }));
      } else {
        paresCorrelacao = mediasComparaveis
          .filter((m) => m.id?.nivel === 'uf')
          .map((m) => ({ local: m.local, sigla: m.id.sigla, x: idhmDaUF(m.id.codigo), y: m.taxa }));
        idhmEmbutido = true;
      }
      // Só avisa quando os grupos são lugares (em séries por sexo, idade etc. a correlação com IDHM não se aplica)
      if (paresCorrelacao.length < 4 && mediasComparaveis.some((m) => m.id)) {
        avisos.push('A correlação com o IDHM precisa de pelo menos 4 locais com IDHM. A ferramenta já tem o IDHM 2010 das UFs; para regiões ou municípios, inclua uma coluna de IDHM na planilha.');
        paresCorrelacao = [];
      }
    }

    // Código R
    const semTempo = modoIndicador && !!estado.meta.semTempo;
    const fazerTendencia = $('fazer-tendencia').checked && !semTempo;
    let codigo = montarCodigoDados(registros, multiplicador);
    codigo += 'res <- list()\n';
    if (fazerTendencia) codigo += 'res$tendencias <- tendencia_por_local(taxas)\n';
    if (paresCorrelacao.length) {
      codigo += `idhm <- ${rVetor(paresCorrelacao.map((p) => p.x))}\n`;
      codigo += `taxa_media <- ${rVetor(paresCorrelacao.map((p) => p.y))}\n`;
      codigo += 'res$correlacao <- correlacao(idhm, taxa_media, "auto")\n';
    }
    codigo += 'res';
    const resultado = await rodarR(codigo);

    const tendencias = fazerTendencia
      ? Object.entries(resultado.tendencias || {}).map(([local, t]) => ({ ...t, local }))
      : [];
    for (const t of tendencias) {
      if (t.ajuste_zero) avisos.push(`${escapar(t.local)}: há anos com taxa zero. Para calcular o logaritmo, somei metade da menor taxa positiva a todos os anos.`);
    }
    const correlacao = resultado.correlacao || null;

    const indicador = modoIndicador ? nomeIndicador : $('indicador').value;
    const ctx = {
      modo: estado.modo,
      nomeIndicador,
      unidade,
      rotuloY,
      temIC: modoIndicador && estado.meta.temIC,
      contagem: modoIndicador && !!estado.meta.contagem,
      semTempo,
      gruposPor: modoIndicador ? (estado.meta.gruposPor || []) : [],
      totalContagem: modoIndicador ? soma(registros.filter((r) => mediasComparaveis.some((m) => m.local === r.local)), 'taxa') : NaN,
      contexto: modoIndicador ? estado.meta.contexto : [],
      filtros: modoIndicador ? estado.meta.filtros : [],
      agravo: $('agravo').value.trim() || (modoIndicador ? nomeIndicador : 'o agravo estudado'),
      indicador,
      fonte: $('fonte').value === 'outra' ? ($('fonte-outra').value.trim() || 'fonte não informada') : $('fonte').value,
      nivelTexto: textoNivel(registros),
      anoInicio: Math.min(...registros.map((r) => r.ano)),
      anoFim: Math.max(...registros.map((r) => r.ano)),
      usouIBGE: resumoPop.usouIBGE,
      anosInterpolados,
      multiplicador,
      rotuloDenominador,
      temTendencia: fazerTendencia && tendencias.some((t) => !t.erro),
      tendencias: tendencias.filter((t) => medias.length === 1 || t.local !== 'Brasil' || mediasComparaveis.length === medias.length),
      correlacao,
      idhmEmbutido,
      versaoR: estado.versaoR,
      totalCasos: soma(registros.filter((r) => mediasComparaveis.some((m) => m.local === r.local)), 'casos'),
      medias: mediasComparaveis,
    };

    estado.ultimo = { registros, multiplicador, paresCorrelacao, fazerTendencia, ctx };
    guardarAnaliseAtual(ctx);

    mostrarAvisos(avisos);
    $('resultados').classList.remove('oculto');
    const nomeNoTexto = modoIndicador ? nomeIndicador : `taxa de ${indicador}`;
    desenharTaxas(registros, medias, rotuloY);
    desenharTendencias(tendencias, nomeNoTexto);
    desenharCorrelacao(correlacao, paresCorrelacao, nomeNoTexto);
    await desenharMapa(mediasComparaveis, modoIndicador ? (semTempo ? rotuloY : `${rotuloY}, média do período`) : `Taxa média por ${T.textoMultiplicador(multiplicador, rotuloDenominador)}`, avisos);
    escreverTextos(ctx);
    entrarEmCascata(document.querySelectorAll('#resultados > :not(.oculto)'));
    $('resultados').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    console.error(e);
    mostrarAvisos([...avisos, `<strong>Erro:</strong> ${escapar(e.message || String(e))}`], true);
    $('resultados').classList.remove('oculto');
  } finally {
    botao.disabled = false;
    botao.textContent = 'Analisar';
  }
}

function montarCodigoDados(registros, multiplicador) {
  if (multiplicador === null) {
    // Valores já calculados: a "taxa" é o próprio valor do indicador
    return [
      'taxas <- data.frame(',
      `  ano = ${rVetor(registros.map((r) => r.ano))},`,
      `  local = ${rVetor(registros.map((r) => r.local), true)},`,
      `  taxa = ${rVetor(registros.map((r) => r.taxa))},`,
      '  stringsAsFactors = FALSE',
      ')',
      '',
    ].join('\n');
  }
  return [
    'dados <- data.frame(',
    `  ano = ${rVetor(registros.map((r) => r.ano))},`,
    `  local = ${rVetor(registros.map((r) => r.local), true)},`,
    `  casos = ${rVetor(registros.map((r) => r.casos))},`,
    `  populacao = ${rVetor(registros.map((r) => r.populacao))},`,
    '  stringsAsFactors = FALSE',
    ')',
    `taxas <- calcular_taxas(dados, multiplicador = ${multiplicador})`,
    '',
  ].join('\n');
}

function textoNivel(registros) {
  const niveis = new Set(registros.map((r) => r.id?.nivel || 'outro'));
  niveis.delete('brasil');
  if (niveis.size === 0) return 'o Brasil como um todo';
  if (niveis.size > 1) return 'local de ocorrência';
  return { uf: 'unidade da federação', regiao: 'região geográfica', outro: 'local' }[[...niveis][0]];
}

// ---------------------------------------------------------------------------
// Desenho dos resultados
// ---------------------------------------------------------------------------
const CORES = ['#35639b', '#d1495b', '#edae49', '#00798c', '#30638e', '#8d6a9f', '#6a994e', '#bc4749', '#3d405b', '#e07a5f'];
const graficos = {};

// Paleta de 27 cores: matizes espaçados pelo ângulo de ouro (~137,5°), alternando saturação e
// luminosidade. Como as UFs estão em ordem de região, estados vizinhos na lista (mesma região)
// ficam com matizes bem diferentes. Cada UF tem sempre a mesma cor, em qualquer análise.
function corPorIndice(i) {
  const matiz = (i * 137.508 + 12) % 360;
  const saturacao = [72, 58, 66][i % 3];
  const luz = [52, 62, 45][Math.floor(i / 3) % 3];
  return `hsl(${matiz.toFixed(1)}, ${saturacao}%, ${luz}%)`;
}
function corDoLocal(id, indiceNaLista) {
  if (id?.nivel === 'uf') return corPorIndice(UFS.findIndex((u) => u.codigo === id.codigo));
  if (id?.nivel === 'regiao') return corPorIndice((id.codigo - 1) * 5);
  return corPorIndice(indiceNaLista);
}

function corDoTexto() {
  return getComputedStyle(document.documentElement).getPropertyValue('--texto-suave').trim() || '#5b6675';
}

// Faixa do intervalo de confiança atrás de cada linha (quando a série tem IC)
let faixaRegistrada = false;
function registrarFaixaIC() {
  if (faixaRegistrada) return;
  faixaRegistrada = true;
  Chart.register({
    id: 'faixaIC',
    beforeDatasetsDraw(chart) {
      const { ctx, scales: { x, y } } = chart;
      if (chart.config.type === 'bar') return;
      chart.data.datasets.forEach((d, i) => {
        if (!d.icInf || !chart.isDatasetVisible(i)) return;
        const pontos = d.data.map((_, k) => k).filter((k) => Number.isFinite(d.icInf[k]) && Number.isFinite(d.icSup[k]));
        if (pontos.length < 2) return;
        ctx.save();
        ctx.beginPath();
        pontos.forEach((k, n) => { const px = x.getPixelForValue(k); const py = y.getPixelForValue(d.icSup[k]); n ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        [...pontos].reverse().forEach((k) => ctx.lineTo(x.getPixelForValue(k), y.getPixelForValue(d.icInf[k])));
        ctx.closePath();
        ctx.fillStyle = d.borderColor;
        ctx.globalAlpha = 0.14;
        ctx.fill();
        ctx.restore();
      });
    },
    // Barras: linha vertical do IC com traços nas pontas
    afterDatasetsDraw(chart) {
      if (chart.config.type !== 'bar') return;
      const { ctx, scales: { x, y } } = chart;
      const d = chart.data.datasets[0];
      if (!d?.icInf) return;
      const cor = getComputedStyle(document.documentElement).getPropertyValue('--texto').trim() || '#0a1830';
      ctx.save();
      ctx.strokeStyle = chart.$corBigode || cor;
      ctx.lineWidth = 1.5;
      d.data.forEach((_, k) => {
        if (!Number.isFinite(d.icInf[k]) || !Number.isFinite(d.icSup[k])) return;
        const px = x.getPixelForValue(k);
        const [y1, y2] = [y.getPixelForValue(d.icInf[k]), y.getPixelForValue(d.icSup[k])];
        ctx.beginPath();
        ctx.moveTo(px, y1); ctx.lineTo(px, y2);
        ctx.moveTo(px - 5, y1); ctx.lineTo(px + 5, y1);
        ctx.moveTo(px - 5, y2); ctx.lineTo(px + 5, y2);
        ctx.stroke();
      });
      ctx.restore();
    },
  });
}

// Dados de um único momento: barras ordenadas, com IC quando houver
function desenharBarras(registros, medias, rotuloY) {
  const ordem = [...medias].sort((a, b) => b.taxa - a.taxa);
  const reg = new Map(registros.map((r) => [r.local, r]));
  const temIC = registros.some((r) => Number.isFinite(r.ic_inf));
  registrarFaixaIC();
  graficos.taxas?.destroy();
  Chart.defaults.color = corDoTexto();
  Chart.defaults.font.family = 'Geist, system-ui, sans-serif';
  graficos.taxas = criarGrafico('grafico-taxas', {
    type: 'bar',
    data: {
      labels: ordem.map((m) => m.local),
      datasets: [{
        label: rotuloY,
        data: ordem.map((m) => m.taxa),
        backgroundColor: ordem.map((m, i) => corDoLocal(m.id, i)),
        borderRadius: 4,
        ...(temIC ? { icInf: ordem.map((m) => reg.get(m.local)?.ic_inf ?? null), icSup: ordem.map((m) => reg.get(m.local)?.ic_sup ?? null) } : {}),
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => {
              const inf = c.dataset.icInf?.[c.dataIndex];
              const sup = c.dataset.icSup?.[c.dataIndex];
              const ic = Number.isFinite(inf) && Number.isFinite(sup) ? ` (IC95%: ${T.fmt(inf)} a ${T.fmt(sup)})` : '';
              return `${T.fmt(c.parsed.y)}${ic}`;
            },
          },
        },
      },
      scales: { y: { title: { display: true, text: rotuloY }, beginAtZero: true } },
    },
  });
  $('legenda-taxas').innerHTML = '';
  $('ajuda-legenda').classList.add('oculto');
  document.querySelector('.acoes-grafico').classList.add('oculto');
  let html = `<table><thead><tr><th>Série</th><th>Valor</th>${temIC ? '<th>IC95%</th>' : ''}</tr></thead><tbody>`;
  for (const m of ordem) {
    const r = reg.get(m.local);
    html += `<tr><td>${escapar(m.local)}</td><td>${T.fmt(m.taxa)}</td>${temIC ? `<td>${T.fmt(r?.ic_inf)} a ${T.fmt(r?.ic_sup)}</td>` : ''}</tr>`;
  }
  $('tabela-taxas').innerHTML = html + '</tbody></table>';
}

function desenharTaxas(registros, medias, rotuloY) {
  if (estado.modo === 'indicador' && estado.meta?.semTempo) { desenharBarras(registros, medias, rotuloY); return; }
  $('ajuda-legenda').classList.remove('oculto');
  document.querySelector('.acoes-grafico').classList.remove('oculto');
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  const ordem = [...medias].sort((a, b) => b.taxa - a.taxa).map((m) => m.local);
  const valor = new Map(registros.map((r) => [`${r.local}|${r.ano}`, r]));
  const temIC = registros.some((r) => Number.isFinite(r.ic_inf));
  const fmtValor = (v) => (estado.meta?.contagem ? T.fmtInt(v) : T.fmt(v));
  registrarFaixaIC();

  graficos.taxas?.destroy();
  Chart.defaults.color = corDoTexto();
  Chart.defaults.font.family = 'Geist, system-ui, sans-serif';
  graficos.taxas = criarGrafico('grafico-taxas', {
    type: 'line',
    data: {
      labels: anos,
      datasets: ordem.map((local, i) => ({
        label: local,
        data: anos.map((a) => valor.get(`${local}|${a}`)?.taxa ?? null),
        borderColor: corDoLocal(medias.find((m) => m.local === local)?.id, i),
        backgroundColor: corDoLocal(medias.find((m) => m.local === local)?.id, i),
        tension: 0.25,
        pointRadius: 3,
        hidden: ordem.length > 6 && i >= 6,
        ...(temIC ? {
          icInf: anos.map((a) => valor.get(`${local}|${a}`)?.ic_inf ?? null),
          icSup: anos.map((a) => valor.get(`${local}|${a}`)?.ic_sup ?? null),
        } : {}),
      })),
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        // Na tela a legenda é a lista agrupada por região (abaixo do gráfico); no PNG ela volta.
        legend: { display: false, position: 'bottom', labels: { boxWidth: 12 } },
        tooltip: {
          callbacks: {
            label: (c) => {
              const inf = c.dataset.icInf?.[c.dataIndex];
              const sup = c.dataset.icSup?.[c.dataIndex];
              const ic = Number.isFinite(inf) && Number.isFinite(sup) ? ` (IC95%: ${T.fmt(inf)} a ${T.fmt(sup)})` : '';
              return `${c.dataset.label}: ${T.fmt(c.parsed.y)}${ic}`;
            },
          },
        },
      },
      scales: { y: { title: { display: true, text: rotuloY }, beginAtZero: true } },
    },
  });
  desenharLegendaTaxas(medias);

  let html = `<table><thead><tr><th>${estado.modo === 'indicador' ? 'Série' : 'Local'}</th>` + anos.map((a) => `<th>${a}</th>`).join('') + '<th>Média do período</th></tr></thead><tbody>';
  for (const local of ordem) {
    const m = medias.find((x) => x.local === local);
    html += `<tr><td>${escapar(local)}</td>` + anos.map((a) => `<td>${fmtValor(valor.get(`${local}|${a}`)?.taxa)}</td>`).join('') + `<td><strong>${T.fmt(m.taxa)}</strong></td></tr>`;
  }
  html += '</tbody></table>';
  $('tabela-taxas').innerHTML = html;
}

// Guarda a configuração original para poder redesenhar o gráfico em alta resolução no PNG.
function criarGrafico(idCanvas, config) {
  const grafico = new Chart($(idCanvas), config);
  grafico.$configOriginal = config;
  return grafico;
}

// PNG para artigo: fundo branco, texto escuro (mesmo no tema escuro) e 3x a resolução.
const PNG_ESCALA = 3;
const TEXTO_PNG = '#0a1830';

async function exportarGraficoPNG(grafico, nomeArquivo, largura = 1000, altura = 600) {
  if (!grafico) return;
  if (!grafico.data.datasets.some((_, i) => grafico.isDatasetVisible(i))) {
    avisar({ titulo: 'Nenhuma série marcada', mensagem: 'Marque pelo menos uma série no gráfico antes de baixar a imagem.' });
    return;
  }
  const blob = await renderizarGraficoPNG(grafico, largura, altura);
  baixar(blob, nomeArquivo, 'image/png');
}

// Redesenha o gráfico fora da tela em alta resolução e devolve o PNG (Blob).
// Cores da imagem exportada: iguais às da tela (tema claro ou escuro).
// O relatório em PDF pede sempre a versão clara (claro = true).
function coresExportacao(claro = false) {
  if (claro || temaEfetivo() !== 'dark') {
    return { fundo: '#ffffff', texto: TEXTO_PNG, grade: 'rgba(0, 0, 0, 0.1)', bordaMapa: '#ffffff' };
  }
  const estilo = getComputedStyle(document.documentElement);
  const v = (nome) => estilo.getPropertyValue(nome).trim();
  return { fundo: v('--cartao'), texto: v('--texto'), grade: 'rgba(255, 255, 255, 0.09)', bordaMapa: v('--cartao') };
}

async function renderizarGraficoPNG(grafico, largura, altura, { claro = false } = {}) {
  const cores = coresExportacao(claro);
  const original = grafico.$configOriginal;
  const caixa = document.createElement('div');
  caixa.style.cssText = `position:fixed;left:-10000px;top:0;width:${largura}px;height:${altura}px;`;
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  caixa.appendChild(canvas);
  document.body.appendChild(caixa);

  const corAnterior = Chart.defaults.color;
  const bordaAnterior = Chart.defaults.borderColor;
  const fonteAnterior = Chart.defaults.font.size;
  Chart.defaults.color = cores.texto;
  Chart.defaults.borderColor = cores.grade;
  Chart.defaults.font.size = 15;
  // Eixos com texto escuro explícito (os eixos não herdam a cor padrão alterada depois)
  const escalas = {};
  for (const [nome, escala] of Object.entries(original.options.scales || {})) {
    escalas[nome] = {
      ...escala,
      ticks: { ...(escala.ticks || {}), color: cores.texto },
      title: { ...(escala.title || {}), color: cores.texto, font: { size: 16, weight: '600' } },
      grid: { ...(escala.grid || {}), color: cores.grade },
    };
  }
  const fundoBranco = {
    id: 'fundoBranco',
    beforeDraw: (c) => {
      const ctx = c.ctx;
      ctx.save();
      ctx.fillStyle = cores.fundo;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.restore();
    },
  };
  let copia;
  try {
    copia = new Chart(canvas, {
      type: original.type,
      data: {
        labels: original.data.labels,
        // Só entram os locais marcados na tela (os desmarcados nem aparecem na legenda)
        datasets: original.data.datasets.filter((_, i) => grafico.isDatasetVisible(i)).map((d) => ({ ...d, hidden: false })),
      },
      options: {
        ...original.options,
        responsive: false,
        maintainAspectRatio: false,
        animation: false,
        devicePixelRatio: PNG_ESCALA,
        scales: escalas,
        plugins: {
          ...original.options.plugins,
          tooltip: { enabled: false },
          legend: { ...(original.options.plugins?.legend || {}), display: true, labels: { boxWidth: 14, color: cores.texto } },
          ...(original.options.plugins?.title ? { title: { ...original.options.plugins.title, color: cores.texto } } : {}),
        },
      },
      plugins: [fundoBranco],
    });
    copia.$corBigode = cores.texto;
    copia.update('none');
    return await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  } finally {
    copia?.destroy();
    caixa.remove();
    Chart.defaults.color = corAnterior;
    Chart.defaults.borderColor = bordaAnterior;
    Chart.defaults.font.size = fonteAnterior;
  }
}

$('baixar-grafico-taxas').addEventListener('click', () => exportarGraficoPNG(graficos.taxas, 'grafico_taxas.png', 1100, 650));
$('baixar-grafico-correlacao').addEventListener('click', () => exportarGraficoPNG(graficos.correlacao, 'grafico_correlacao_idhm.png', 900, 650));

// Lista de locais para marcar/desmarcar. Quando os locais são UFs, agrupa nas 5 regiões;
// clicar no nome da região marca ou desmarca todos os estados dela.
function desenharLegendaTaxas(medias) {
  const g = graficos.taxas;
  const el = $('legenda-taxas');
  const indice = new Map(g.data.datasets.map((d, i) => [d.label, i]));
  const chip = (local) => {
    const i = indice.get(local);
    const cor = g.data.datasets[i].borderColor;
    return `<button type="button" class="chip" data-i="${i}"><span class="cor" style="background:${cor}"></span>${escapar(local)}</button>`;
  };
  const ehUF = medias.length > 1 && medias.every((m) => m.id?.nivel === 'uf');
  if (ehUF) {
    el.className = 'legenda';
    el.innerHTML = REGIOES.map((r) => {
      const ufs = medias
        .filter((m) => UFS.find((u) => u.codigo === m.id.codigo)?.regiao === r.codigo)
        .sort((a, b) => a.local.localeCompare(b.local, 'pt-BR'));
      if (!ufs.length) return '';
      const indices = ufs.map((m) => indice.get(m.local)).join(',');
      return `<div class="grupo-regiao"><button type="button" class="titulo-regiao" data-grupo="${indices}">${r.nome} <span></span></button>${ufs.map((m) => chip(m.local)).join('')}</div>`;
    }).join('');
    $('ajuda-legenda').textContent = 'Clique em um estado para mostrar ou esconder a linha, ou no nome da região para marcar ou desmarcar a região inteira.';
  } else {
    el.className = 'legenda plana';
    el.innerHTML = g.data.datasets.map((d) => chip(d.label)).join('');
    $('ajuda-legenda').textContent = 'Clique em um local para mostrar ou esconder a linha.';
  }

  el.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    g.setDatasetVisibility(i, !g.isDatasetVisible(i));
    g.update();
    atualizarLegendaTaxas();
  }));
  el.querySelectorAll('.titulo-regiao').forEach((b) => b.addEventListener('click', () => {
    const indices = b.dataset.grupo.split(',').map(Number);
    const todosVisiveis = indices.every((i) => g.isDatasetVisible(i));
    indices.forEach((i) => g.setDatasetVisibility(i, !todosVisiveis));
    g.update();
    atualizarLegendaTaxas();
  }));
  atualizarLegendaTaxas();
}

function atualizarLegendaTaxas() {
  const g = graficos.taxas;
  const el = $('legenda-taxas');
  el.querySelectorAll('.chip').forEach((b) => b.classList.toggle('desligado', !g.isDatasetVisible(Number(b.dataset.i))));
  el.querySelectorAll('.titulo-regiao').forEach((b) => {
    const indices = b.dataset.grupo.split(',').map(Number);
    const visiveis = indices.filter((i) => g.isDatasetVisible(i)).length;
    b.querySelector('span').textContent = `${visiveis}/${indices.length}`;
  });
}

function mostrarTodasAsLinhas(visivel) {
  const g = graficos.taxas;
  if (!g) return;
  g.data.datasets.forEach((_, i) => g.setDatasetVisibility(i, visivel));
  g.update();
  atualizarLegendaTaxas();
}
$('marcar-todos').addEventListener('click', () => mostrarTodasAsLinhas(true));
$('desmarcar-todos').addEventListener('click', () => mostrarTodasAsLinhas(false));

function desenharTendencias(tendencias, indicador) {
  const cartao = $('cartao-tendencia');
  if (!tendencias.length) { cartao.classList.add('oculto'); return; }
  cartao.classList.remove('oculto');
  const ordem = [...tendencias].sort((a, b) => (b.vpa ?? -Infinity) - (a.vpa ?? -Infinity));
  let html = `<table><thead><tr><th>${estado.modo === 'indicador' ? 'Série' : 'Local'}</th><th>Período</th><th>VPA (%)</th><th>IC95%</th><th>p</th><th>Tendência</th></tr></thead><tbody>`;
  ordem.forEach((t, i) => {
    if (t.erro) {
      html += `<tr class="clicavel" data-i="${i}"><td>${escapar(t.local)}</td><td colspan="5">${escapar(t.erro)}</td></tr>`;
      return;
    }
    const classe = t.tendencia === 'estacionária' ? 'estacionaria' : t.tendencia;
    html += `<tr class="clicavel" data-i="${i}"><td>${escapar(t.local)}</td><td>${t.ano_inicio}–${t.ano_fim}</td><td>${T.fmt(t.vpa)}</td><td>${T.fmt(t.ic_inf)} a ${T.fmt(t.ic_sup)}</td><td>${T.fmtP(t.p).replace('p ', '').replace('= ', '')}</td><td><span class="selo ${classe}">${t.tendencia}</span></td></tr>`;
  });
  html += '</tbody></table>';
  const tabela = $('tabela-tendencia');
  tabela.innerHTML = html;
  const explicar = (i) => {
    tabela.querySelectorAll('tr').forEach((tr) => tr.classList.toggle('selecionado', tr.dataset.i === String(i)));
    const t = ordem[i];
    $('explica-tendencia').innerHTML = `<strong>${escapar(t.local)}:</strong> ${escapar(T.interpretarTendencia(t, indicador))}`;
    desenharGraficoTendencia(t, indicador);
  };
  tabela.querySelectorAll('tr.clicavel').forEach((tr) => tr.addEventListener('click', () => explicar(Number(tr.dataset.i))));
  explicar(0);
}

// ---------------------------------------------------------------------------
// Comparação entre grupos
// ---------------------------------------------------------------------------
async function analisarComparacao() {
  const botao = $('analisar');
  botao.disabled = true;
  botao.textContent = webR ? 'Analisando…' : 'Esperando o R carregar…';
  try {
    await rPronto;
    const meta = estado.meta;
    const pares = estado.registros;
    let y;
    if (meta.tipo === 'numerico') {
      const ler = criarLeitorNumerico(pares.map((r) => r.y));
      y = rVetor(pares.map((r) => ler(r.y)));
    } else {
      y = rVetor(pares.map((r) => r.y), true);
    }
    const codigo = `y <- ${y}\ng <- ${rVetor(pares.map((r) => r.g), true)}\ncomparar_grupos(y, g, "${meta.tipo}")`;
    const c = await rodarR(codigo);
    // Vetores de tamanho 1 voltam como número solto; normaliza para lista
    for (const k of ['grupos', 'categorias', 'contagens', 'n_grupo', 'media', 'dp', 'mediana', 'q1', 'q3']) {
      if (c[k] !== undefined && !Array.isArray(c[k])) c[k] = [c[k]];
    }
    if (c.erro) throw new Error(c.erro);
    const ctx = {
      modo: 'comparacao',
      agravo: $('agravo').value.trim(),
      fonte: $('fonte').value === 'outra' ? $('fonte-outra').value.trim() : $('fonte').value,
      desfecho: $('cmp-nome-desfecho').value.trim() || nomeColunaTexto(meta.desfecho),
      grupo: $('cmp-nome-grupo').value.trim() || nomeColunaTexto(meta.grupo),
      versaoR: estado.versaoR,
      anoInicio: '', anoFim: '',
    };
    estado.ultimo = { registros: pares, comparacao: c, ctx, codigo };
    guardarAnaliseAtual(ctx);
    mostrarAvisos([]);
    $('resultados').classList.remove('oculto');
    for (const id of ['cartao-taxas', 'cartao-tendencia', 'cartao-correlacao', 'cartao-mapa']) $(id).classList.add('oculto');
    $('cartao-comparacao').classList.remove('oculto');
    desenharComparacao(c, ctx);
    $('texto-metodos').textContent = T.textoMetodosComparacao(ctx, c);
    $('texto-resultados').textContent = T.textoResultadosComparacao(ctx, c);
    $('texto-referencias').innerHTML = '<ol><li>R Core Team. R: A language and environment for statistical computing. Vienna: R Foundation for Statistical Computing.</li></ol>';
    entrarEmCascata(document.querySelectorAll('#resultados > :not(.oculto)'));
    $('resultados').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    console.error(e);
    mostrarAvisos([`<strong>Erro:</strong> ${escapar(e.message || String(e))}`], true);
    $('resultados').classList.remove('oculto');
  } finally {
    botao.disabled = false;
    botao.textContent = 'Analisar';
  }
}

function desenharComparacao(c, ctx) {
  registrarFaixaIC();
  graficos.comparacao?.destroy();
  Chart.defaults.color = corDoTexto();
  let html;
  if (c.tipo === 'categorico') {
    const linhas = T.tabelaCategorica(c);
    graficos.comparacao = criarGrafico('grafico-comparacao', {
      type: 'bar',
      data: {
        labels: c.grupos,
        datasets: c.categorias.map((cat, j) => ({
          label: cat,
          data: linhas.map((l) => l.valores[j].pct),
          backgroundColor: corPorIndice(j * 4),
          borderRadius: 3,
        })),
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12 } },
          tooltip: { callbacks: { label: (x) => `${x.dataset.label}: ${T.fmt(x.parsed.y, 1)}%` } },
        },
        scales: { x: { stacked: true }, y: { stacked: true, max: 100, title: { display: true, text: `% dentro de cada grupo` } } },
      },
    });
    html = `<table><thead><tr><th>${escapar(estado.meta.grupo)}</th>${c.categorias.map((k) => `<th>${escapar(k)}</th>`).join('')}<th>Total</th></tr></thead><tbody>`;
    html += linhas.map((l) => `<tr><td>${escapar(l.grupo)}</td>${l.valores.map((v) => `<td>${T.fmtInt(v.n)} (${T.fmt(v.pct, 1)}%)</td>`).join('')}<td>${T.fmtInt(l.total)}</td></tr>`).join('');
  } else {
    const centro = c.normal ? c.media : c.mediana;
    const inf = c.normal ? c.media.map((m, i) => m - c.dp[i]) : c.q1;
    const sup = c.normal ? c.media.map((m, i) => m + c.dp[i]) : c.q3;
    graficos.comparacao = criarGrafico('grafico-comparacao', {
      type: 'bar',
      data: {
        labels: c.grupos,
        datasets: [{
          label: c.normal ? 'Média (barras: ± 1 DP)' : 'Mediana (barras: IIQ)',
          data: centro, icInf: inf, icSup: sup,
          backgroundColor: c.grupos.map((_, i) => corPorIndice(i * 4)),
          borderRadius: 4,
        }],
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
        scales: { y: { beginAtZero: true, title: { display: true, text: `${estado.meta.desfecho} (${c.normal ? 'média ± DP' : 'mediana e IIQ'})` } } },
      },
    });
    html = `<table><thead><tr><th>${escapar(estado.meta.grupo)}</th><th>n</th><th>Média (DP)</th><th>Mediana (IIQ)</th></tr></thead><tbody>`;
    html += c.grupos.map((g, i) => `<tr><td>${escapar(g)}</td><td>${T.fmtInt(c.n_grupo[i])}</td><td>${T.fmt(c.media[i])} (${T.fmt(c.dp[i])})</td><td>${T.fmt(c.mediana[i])} (${T.fmt(c.q1[i])} a ${T.fmt(c.q3[i])})</td></tr>`).join('');
  }
  $('tabela-comparacao').innerHTML = html + '</tbody></table>';
  $('explica-comparacao').textContent = T.interpretarComparacao(c, ctx);
}

$('baixar-grafico-comparacao').addEventListener('click', () => exportarGraficoPNG(graficos.comparacao, 'grafico_comparacao.png', 900, 600));

// Pontos de cada ano e a reta da regressão de Prais-Winsten (taxa = 10^(b0 + b1·ano)).
function desenharGraficoTendencia(t, indicador) {
  graficos.tendencia?.destroy();
  graficos.tendencia = null;
  const caixa = $('grafico-tendencia').parentElement;
  caixa.classList.toggle('oculto', !!t.erro);
  $('baixar-grafico-tendencia').classList.toggle('oculto', !!t.erro);
  if (t.erro) return;

  const u = estado.ultimo;
  const serie = u.registros.filter((r) => r.local === t.local).sort((a, b) => a.ano - b.ano);
  const anos = serie.map((r) => r.ano);
  const estilo = getComputedStyle(document.documentElement);
  const corTendencia = {
    crescente: estilo.getPropertyValue('--cresce').trim(),
    decrescente: estilo.getPropertyValue('--cai').trim(),
  }[t.tendencia] || estilo.getPropertyValue('--estavel').trim();
  const ajustada = anos.map((a) => Math.max(0, 10 ** (t.b0 + t.b1 * a) - (t.deslocamento || 0)));

  graficos.tendencia = criarGrafico('grafico-tendencia', {
    type: 'line',
    data: {
      labels: anos,
      datasets: [
        {
          label: `${indicador.charAt(0).toUpperCase()}${indicador.slice(1)} observada`,
          data: serie.map((r) => r.taxa),
          ...(serie.some((r) => Number.isFinite(r.ic_inf)) ? { icInf: serie.map((r) => r.ic_inf ?? null), icSup: serie.map((r) => r.ic_sup ?? null) } : {}),
          showLine: false,
          pointRadius: 5,
          pointHoverRadius: 7,
          borderColor: CORES[0],
          backgroundColor: CORES[0],
        },
        {
          label: `Tendência ${t.tendencia} (Prais-Winsten)`,
          data: ajustada,
          borderColor: corTendencia,
          backgroundColor: corTendencia,
          borderDash: [6, 4],
          borderWidth: 2.5,
          pointRadius: 0,
          tension: 0,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        title: {
          display: true,
          text: `${t.local}: VPA ${T.fmt(t.vpa)}% (IC95%: ${T.fmt(t.ic_inf)} a ${T.fmt(t.ic_sup)}; ${T.fmtP(t.p)})`,
          font: { size: 14, weight: '600' },
        },
        legend: { position: 'bottom', labels: { boxWidth: 12 } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${T.fmt(c.parsed.y)}` } },
      },
      scales: { y: { title: { display: true, text: u.ctx.rotuloY }, beginAtZero: true } },
    },
  });
}

$('baixar-grafico-tendencia').addEventListener('click', () => {
  const titulo = graficos.tendencia?.$configOriginal.options.plugins.title.text || 'tendencia';
  const nome = titulo.split(':')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').toLowerCase();
  exportarGraficoPNG(graficos.tendencia, `tendencia_${nome}.png`, 1000, 620);
});

function desenharCorrelacao(correlacao, pares, indicador) {
  const cartao = $('cartao-correlacao');
  if (!correlacao || !pares.length) { cartao.classList.add('oculto'); return; }
  cartao.classList.remove('oculto');
  graficos.correlacao?.destroy();
  graficos.correlacao = criarGrafico('grafico-correlacao', {
    type: 'scatter',
    data: {
      datasets: [{
        label: 'Locais',
        data: pares.map((p) => ({ x: p.x, y: p.y, nome: p.sigla || p.local })),
        backgroundColor: CORES[0],
        pointRadius: 5,
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${c.raw.nome}: IDHM ${T.fmt(c.raw.x, 3)}, taxa ${T.fmt(c.raw.y)}` } },
      },
      scales: {
        x: { title: { display: true, text: 'IDHM' } },
        y: { title: { display: true, text: `${indicador.charAt(0).toUpperCase()}${indicador.slice(1)} (média do período)` }, beginAtZero: true },
      },
    },
  });
  $('explica-correlacao').textContent = T.interpretarCorrelacao(correlacao, 'IDHM', `taxa de ${indicador}`);
}

async function desenharMapa(medias, legendaMapa, avisos) {
  const cartao = $('cartao-mapa');
  const niveis = new Set(medias.map((m) => m.id?.nivel));
  const nivel = niveis.size === 1 ? [...niveis][0] : null;
  if (!$('fazer-mapa').checked || !(nivel === 'uf' || nivel === 'regiao') || medias.length < 2) {
    cartao.classList.add('oculto');
    return;
  }
  cartao.classList.remove('oculto');
  const el = $('mapa');
  // Esqueleto do tamanho do mapa (640 × 600, como o SVG abaixo), para o cartão não crescer depois
  const reserva = bloco(600);
  Object.assign(reserva.style, { height: 'auto', aspectRatio: '640 / 600', maxHeight: '600px' });
  el.replaceChildren(esqueleto('Carregando o mapa do IBGE…', reserva));
  let geo;
  try {
    geo = await buscarMalha(nivel);
  } catch (e) {
    el.innerHTML = `<p class="ajuda">Não foi possível carregar o mapa do IBGE (${escapar(e.message)}).</p>`;
    return;
  }
  corrigirOrientacao(geo);
  const valores = new Map(medias.map((m) => [String(m.id.codigo), m]));
  const largura = 640;
  const altura = 600;
  const projecao = d3.geoMercator().fitExtent([[10, 10], [largura - 10, altura - 80]], geo);
  const caminho = d3.geoPath(projecao);
  const taxas = medias.map((m) => m.taxa);
  const escala = d3.scaleSequential([Math.min(...taxas), Math.max(...taxas)], d3.interpolateYlOrRd);

  const svg = d3.create('svg').attr('viewBox', `0 0 ${largura} ${altura}`).attr('xmlns', 'http://www.w3.org/2000/svg');
  svg.append('g').selectAll('path').data(geo.features).join('path')
    .attr('class', 'uf')
    .attr('d', caminho)
    .attr('fill', (f) => (valores.has(f.properties.codarea) ? escala(valores.get(f.properties.codarea).taxa) : '#cccccc'))
    .append('title')
    .text((f) => {
      const m = valores.get(f.properties.codarea);
      return m ? `${m.local}: ${T.fmt(m.taxa)}` : 'Sem dados';
    });
  if (nivel === 'uf') {
    svg.append('g').selectAll('text').data(geo.features).join('text')
      .attr('transform', (f) => `translate(${caminho.centroid(f)})`)
      .attr('text-anchor', 'middle').attr('dy', '0.35em')
      .style('font-size', '10px').style('font-weight', '600')
      // Sigla branca sobre estados com cor escura, escura sobre os claros
      .style('fill', (f) => {
        const m = valores.get(f.properties.codarea);
        return m && d3.hsl(escala(m.taxa)).l < 0.45 ? '#ffffff' : '#0a1830';
      })
      .text((f) => valores.get(f.properties.codarea)?.id?.sigla || '');
  }

  // Legenda
  const legenda = svg.append('g').attr('transform', `translate(${largura / 2 - 150}, ${altura - 55})`);
  const grad = svg.append('defs').append('linearGradient').attr('id', 'grad-mapa');
  d3.range(0, 1.01, 0.1).forEach((t) => {
    grad.append('stop').attr('offset', `${t * 100}%`).attr('stop-color', escala(escala.domain()[0] + t * (escala.domain()[1] - escala.domain()[0])));
  });
  legenda.append('rect').attr('width', 300).attr('height', 12).attr('fill', 'url(#grad-mapa)').attr('rx', 3);
  legenda.append('text').attr('y', 28).text(T.fmt(escala.domain()[0]));
  legenda.append('text').attr('x', 300).attr('y', 28).attr('text-anchor', 'end').text(T.fmt(escala.domain()[1]));
  legenda.append('text').attr('x', 150).attr('y', 44).attr('text-anchor', 'middle')
    .text(legendaMapa);

  el.innerHTML = '';
  el.appendChild(svg.node());
}

// O GeoJSON do IBGE segue a regra do padrão RFC 7946 (anel externo anti-horário), mas o d3
// espera o contrário e, sem isso, pinta o "mundo inteiro menos o estado". Inverte os anéis
// de qualquer polígono cuja área esférica passe de meia esfera.
function corrigirOrientacao(geo) {
  for (const f of geo.features) {
    const g = f.geometry;
    const poligonos = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const aneis of poligonos) {
      if (d3.geoArea({ type: 'Polygon', coordinates: aneis }) > 2 * Math.PI) {
        aneis.forEach((anel) => anel.reverse());
      }
    }
  }
}

function escreverTextos(ctx) {
  $('texto-metodos').textContent = T.textoMetodos(ctx);
  $('texto-resultados').textContent = T.textoResultados(ctx);
  $('texto-referencias').innerHTML = '<ol>' + T.referencias(ctx).map((r) => `<li>${escapar(r)}</li>`).join('') + '</ol>';
}

function mostrarAvisos(avisos, erro = false) {
  $('avisos').innerHTML = avisos.length
    ? `<div class="alerta ${erro ? 'erro' : ''}"><strong>Atenção</strong><ul>${avisos.map((a) => `<li>${a}</li>`).join('')}</ul></div>`
    : '';
}

// ---------------------------------------------------------------------------
// Copiar e baixar
// ---------------------------------------------------------------------------
document.querySelectorAll('[data-copiar]').forEach((botao) => {
  botao.addEventListener('click', async () => {
    const texto = $(botao.dataset.copiar).innerText;
    try {
      await navigator.clipboard.writeText(texto);
      botao.textContent = 'Copiado!';
    } catch {
      botao.textContent = 'Selecione e copie';
    }
    setTimeout(() => { botao.textContent = 'Copiar'; }, 1800);
  });
});

$('baixar-taxas').addEventListener('click', () => {
  const u = estado.ultimo;
  if (!u) return;
  const num = (v, casas = 4) => (Number.isFinite(v) ? v.toFixed(casas).replace('.', ',') : '');
  let linhas;
  if (u.ctx.modo === 'comparacao') {
    linhas = [['desfecho', 'grupo'].join(';')];
    for (const r of u.registros) linhas.push([r.y, r.g].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));
  } else if (u.ctx.modo === 'indicador') {
    linhas = [['ano', 'serie', 'valor', 'ic95_inf', 'ic95_sup'].join(';')];
    for (const r of u.registros) linhas.push([u.ctx.semTempo ? '' : r.ano, r.local, num(r.taxa), num(r.ic_inf), num(r.ic_sup)].join(';'));
  } else {
    linhas = [['ano', 'local', 'casos', 'populacao', 'taxa'].join(';')];
    for (const r of u.registros) linhas.push([r.ano, r.local, r.casos, r.populacao, num(r.taxa)].join(';'));
  }
  baixar('\uFEFF' + linhas.join('\r\n'), u.ctx.modo === 'indicador' ? 'valores.csv' : 'taxas.csv', 'text/csv;charset=utf-8');
});

// SVG do mapa independente do CSS da página, com as cores do tema da tela.
function svgDoMapaParaArquivo({ claro = false } = {}) {
  const cores = coresExportacao(claro);
  const original = $('mapa').querySelector('svg');
  if (!original) return null;
  const svg = original.cloneNode(true);
  const [, , largura, altura] = svg.getAttribute('viewBox').split(' ').map(Number);
  svg.setAttribute('width', largura);
  svg.setAttribute('height', altura);
  const estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  estilo.textContent = `.uf{stroke:${cores.bordaMapa};stroke-width:.8} text{fill:${cores.texto};font-family:Geist,Arial,Helvetica,sans-serif;font-size:11px}`;
  const fundo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  fundo.setAttribute('width', largura);
  fundo.setAttribute('height', altura);
  fundo.setAttribute('fill', cores.fundo);
  svg.insertBefore(fundo, svg.firstChild);
  svg.insertBefore(estilo, svg.firstChild);
  return { texto: new XMLSerializer().serializeToString(svg), largura, altura };
}

$('baixar-mapa').addEventListener('click', () => {
  const svg = svgDoMapaParaArquivo();
  if (svg) baixar(svg.texto, 'mapa.svg', 'image/svg+xml');
});

$('baixar-mapa-png').addEventListener('click', async () => {
  const svg = svgDoMapaParaArquivo();
  if (!svg) return;
  const url = URL.createObjectURL(new Blob([svg.texto], { type: 'image/svg+xml' }));
  try {
    const imagem = new Image();
    await new Promise((ok, falha) => { imagem.onload = ok; imagem.onerror = falha; imagem.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = svg.largura * PNG_ESCALA;
    canvas.height = svg.altura * PNG_ESCALA;
    canvas.getContext('2d').drawImage(imagem, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    baixar(blob, 'mapa.png', 'image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
});

$('baixar-script').addEventListener('click', () => {
  const u = estado.ultimo;
  if (!u) return;
  let s = '# Script gerado pelo EpiFácil\n';
  s += `# Gerado em ${new Date().toLocaleString('pt-BR')}\n`;
  s += '# Rode no R ou no RStudio para conferir ou reproduzir os resultados.\n\n';
  s += '# ---- Funções ----\n' + estado.codigoR + '\n\n# ---- Dados ----\n';
  if (u.ctx.modo === 'comparacao') {
    s += '# Comparação entre grupos\n' + u.codigo.replace(/comparar_grupos\(/, 'resultado <- comparar_grupos(') + '\nstr(resultado)\n';
    baixar(s, 'analise_epifacil.R', 'text/plain;charset=utf-8');
    return;
  }
  s += montarCodigoDados(u.registros, u.multiplicador);
  s += 'print(taxas)\n\n';
  if (u.fazerTendencia) {
    s += '# ---- Tendência temporal (Prais-Winsten) ----\n';
    s += 'tendencias <- tendencia_por_local(taxas)\n';
    s += 'tabela_tendencia <- do.call(rbind, lapply(tendencias, function(t) {\n';
    s += '  if (!is.null(t$erro)) return(NULL)\n';
    s += '  data.frame(local = t$local, vpa = t$vpa, ic95_inf = t$ic_inf, ic95_sup = t$ic_sup, p = t$p, tendencia = t$tendencia)\n';
    s += '}))\nprint(tabela_tendencia, row.names = FALSE)\n\n';
  }
  if (u.paresCorrelacao.length) {
    s += '# ---- Correlação com o IDHM ----\n';
    s += `locais_correlacao <- ${rVetor(u.paresCorrelacao.map((p) => p.local), true)}\n`;
    s += `idhm <- ${rVetor(u.paresCorrelacao.map((p) => p.x))}\n`;
    s += `taxa_media <- ${rVetor(u.paresCorrelacao.map((p) => p.y))}\n`;
    s += 'str(correlacao(idhm, taxa_media, "auto"))\n';
  }
  baixar(s, 'analise_epifacil.R', 'text/plain;charset=utf-8');
});

function baixar(conteudo, nome, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Relatório completo (impressão → Salvar como PDF)
// ---------------------------------------------------------------------------
const TAMANHO_RELATORIO = { taxas: [1100, 620], tendencia: [1000, 560], correlacao: [900, 560], comparacao: [900, 560] };

$('gerar-relatorio').addEventListener('click', async () => {
  const u = estado.ultimo;
  if (!u) return;
  const botao = $('gerar-relatorio');
  const textoOriginal = botao.innerHTML;
  botao.disabled = true;
  botao.textContent = 'Preparando o relatório…';
  const extras = [];
  try {
    // Gráficos como imagens claras, no lugar dos gráficos interativos
    for (const [chave, [w, h]] of Object.entries(TAMANHO_RELATORIO)) {
      const g = graficos[chave];
      const caixa = g?.canvas.parentElement;
      if (!g || !caixa || caixa.closest('.oculto') || caixa.classList.contains('oculto')) continue;
      if (!g.data.datasets.some((_, i) => g.isDatasetVisible(i))) continue;
      const url = URL.createObjectURL(await renderizarGraficoPNG(g, w, h, { claro: true }));
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.className = 'imagem-relatorio so-impressao';
      caixa.after(img);
      extras.push({ img, url });
    }
    await Promise.all(extras.map(({ img }) => img.decode().catch(() => {})));
    montarCabecalhoRelatorio(u.ctx);
  } finally {
    botao.disabled = false;
    botao.innerHTML = textoOriginal;
  }
  const limpar = () => {
    extras.forEach(({ img, url }) => { img.remove(); URL.revokeObjectURL(url); });
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar);
  window.print();
});

function montarCabecalhoRelatorio(ctx) {
  const analise = listarAnalises().find((a) => a.id === estado.analiseAtualId);
  const titulo = analise?.nome || ctx.agravo || 'Análise';
  const linhas = ctx.modo === 'comparacao' ? [
    ['Estudo', ctx.agravo || '—'],
    ['Fonte dos dados', ctx.fonte || '—'],
    ['Desfecho', estado.meta.desfecho],
    ['Grupos', estado.meta.grupo],
    ['Registros', T.fmtInt(estado.ultimo.comparacao.n)],
    ['Gerado em', new Date().toLocaleString('pt-BR')],
  ] : [
    ['Estudo', ctx.agravo],
    ['Fonte dos dados', ctx.fonte],
    ['Período', ctx.semTempo ? 'Um único momento' : `${ctx.anoInicio} a ${ctx.anoFim}`],
    ...(ctx.modo === 'indicador' ? [
      ['Indicador', ctx.rotuloY],
      ['Séries', ctx.medias.map((m) => m.local).join(', ')],
      ...(ctx.contexto.length ? [['Recorte', ctx.contexto.join('; ')]] : []),
      ...(ctx.filtros.length ? [['Filtros', ctx.filtros.join('; ')]] : []),
    ] : [
      ['Unidade de análise', ctx.nivelTexto],
      ['Indicador', `Taxa de ${ctx.indicador} por ${T.textoMultiplicador(ctx.multiplicador, ctx.rotuloDenominador)}`],
      ['Denominador', ctx.usouIBGE ? 'População do IBGE (estimativas e Censos 2010 e 2022)' : (ctx.rotuloDenominador || 'Coluna da planilha')],
    ]),
    ['Gerado em', new Date().toLocaleString('pt-BR')],
  ];
  $('cabecalho-relatorio').innerHTML = `
    <h1>${escapar(titulo)}</h1>
    <dl>${linhas.map(([k, v]) => `<dt>${escapar(k)}</dt><dd>${escapar(v)}</dd>`).join('')}</dl>
    <p class="nota">Relatório gerado pelo EpiFácil. Cálculos em R (${escapar(ctx.versaoR)}). Revise os números e os textos antes de usar em trabalhos.</p>`;
}

// ---------------------------------------------------------------------------
// Minhas análises
// ---------------------------------------------------------------------------
function lerOpcoes() {
  return {
    agravo: $('agravo').value,
    nomeIndicador: $('nome-indicador').value,
    nomeDesfecho: $('cmp-nome-desfecho').value,
    nomeGrupo: $('cmp-nome-grupo').value,
    indicador: $('indicador').value,
    fonte: $('fonte').value,
    fonteOutra: $('fonte-outra').value,
    denominador: denominadorEscolhido(),
    rotuloDenominador: $('rotulo-denominador').value,
    multiplicador: $('multiplicador').value,
    tendencia: $('fazer-tendencia').checked,
    correlacao: $('fazer-correlacao').checked,
    mapa: $('fazer-mapa').checked,
  };
}

function aplicarOpcoes(o) {
  $('agravo').value = o.agravo ?? '';
  $('nome-indicador').value = o.nomeIndicador ?? '';
  if (o.nomeDesfecho) $('cmp-nome-desfecho').value = o.nomeDesfecho;
  if (o.nomeGrupo) $('cmp-nome-grupo').value = o.nomeGrupo;
  $('indicador').value = o.indicador ?? 'incidência';
  $('fonte').value = o.fonte ?? $('fonte').options[0].value;
  $('fonte-outra').value = o.fonteOutra ?? '';
  $('campo-fonte-outra').classList.toggle('oculto', $('fonte').value !== 'outra');
  const radio = document.querySelector(`input[name="denominador"][value="${o.denominador}"]`);
  if (radio && !radio.closest('.oculto')) radio.checked = true;
  $('rotulo-denominador').value = o.rotuloDenominador ?? '';
  atualizarDenominador();
  $('multiplicador').value = o.multiplicador ?? '100000';
  $('fazer-tendencia').checked = o.tendencia !== false;
  $('fazer-correlacao').checked = o.correlacao !== false;
  $('fazer-mapa').checked = o.mapa !== false;
}

function guardarAnaliseAtual(ctx) {
  agendarRascunho();
  if (estado.modo === 'comparacao') {
    // Planilhas muito grandes não cabem no armazenamento do navegador
    if (estado.registros.length > 20000) return;
    estado.analiseAtualId = salvarAnalise({
      id: estado.analiseAtualId,
      nome: `${ctx.agravo || ctx.desfecho} por ${ctx.grupo}`,
      arquivo: estado.nomeArquivo || '',
      locais: new Set(estado.registros.map((r) => r.g)).size,
      registros: estado.registros,
      modo: 'comparacao',
      meta: estado.meta,
      opcoes: lerOpcoes(),
    });
    desenharListaAnalises();
    return;
  }
  const indicador = estado.modo === 'indicador';
  const registros = estado.registros.map(({ ano, local, casos, populacao, idhm, taxa, ic_inf, ic_sup }) => {
    const r = indicador ? { ano, local, taxa } : { ano, local, casos };
    if (Number.isFinite(populacao)) r.populacao = populacao;
    if (Number.isFinite(idhm)) r.idhm = idhm;
    if (Number.isFinite(ic_inf)) r.ic_inf = ic_inf;
    if (Number.isFinite(ic_sup)) r.ic_sup = ic_sup;
    return r;
  });
  const nomePadrao = `${$('agravo').value.trim() || (indicador ? ctx.nomeIndicador : 'Análise')} (${ctx.anoInicio}–${ctx.anoFim})`;
  const id = salvarAnalise({
    id: estado.analiseAtualId,
    nome: nomePadrao,
    arquivo: estado.nomeArquivo || '',
    locais: new Set(registros.map((r) => r.local)).size,
    registros,
    modo: estado.modo,
    meta: estado.meta,
    opcoes: lerOpcoes(),
  });
  estado.analiseAtualId = id;
  estado.falhaAoSalvar = id === null;
  desenharListaAnalises();
}

const ICONE_LAPIS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICONE_LIXEIRA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';

const logado = () => !!situacaoNuvem().email;

const TIPO_ANALISE = { contagens: 'Casos', indicador: 'Indicador', comparacao: 'Comparação de grupos' };
// Ids já mostrados na lista: só os novos entram animados (na primeira vez, nenhum)
let idsNaLista = null;

function desenharListaAnalises() {
  const el = $('lista-analises');
  const lista = listarAnalises();
  if (estado.analiseAtualId && !lista.some((a) => a.id === estado.analiseAtualId)) estado.analiseAtualId = null;
  const contador = $('contador-analises');
  contador.textContent = lista.length;
  contador.hidden = !lista.length;
  if (!lista.length) {
    el.innerHTML = estado.falhaAoSalvar
      ? '<p class="vazio">Este navegador não deixou salvar as análises.</p>'
      : `<p class="vazio">Nenhuma análise ainda. Elas aparecem aqui depois de clicar em Analisar, na <a href="#analise">Análise ecológica</a>.${nuvemLigada ? '' : ' Ficam salvas só neste navegador.'}</p>`;
    idsNaLista = new Set();
    return;
  }
  el.innerHTML = lista.map((a) => {
    const data = new Date(a.atualizadaEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const soAqui = logado() && !vaiParaNuvem(a) ? ' · só neste navegador' : '';
    return `<div class="item-analise${a.id === estado.analiseAtualId ? ' atual' : ''}" data-id="${a.id}">
      <button type="button" class="abrir" title="${soAqui ? 'Comparações de grupos têm dados por pessoa e ficam só neste navegador' : 'Abrir esta análise'}"><strong>${escapar(a.nome)}</strong><span>${TIPO_ANALISE[a.modo] || 'Análise'} · ${a.locais} ${a.locais === 1 ? 'local' : 'locais'} · ${data}${soAqui}</span></button>
      <button type="button" class="acao renomear" aria-label="Renomear ${escapar(a.nome)}" title="Renomear">${ICONE_LAPIS}</button>
      <button type="button" class="acao excluir" aria-label="Excluir ${escapar(a.nome)}" title="Excluir">${ICONE_LIXEIRA}</button>
    </div>`;
  }).join('');
  const antes = idsNaLista;
  idsNaLista = new Set(lista.map((a) => a.id));
  if (antes) entrarEmCascata([...el.querySelectorAll('.item-analise')].filter((item) => !antes.has(item.dataset.id)));
}

$('lista-analises').addEventListener('click', async (e) => {
  const item = e.target.closest('.item-analise');
  if (!item) return;
  const analise = listarAnalises().find((a) => a.id === item.dataset.id);
  if (!analise) return;
  if (e.target.closest('.renomear')) {
    const nome = await pedirTexto({ titulo: 'Renomear análise', rotulo: 'Nome', valor: analise.nome });
    if (nome) { renomearAnalise(analise.id, nome); desenharListaAnalises(); }
  } else if (e.target.closest('.excluir')) {
    const ok = await confirmar({
      titulo: 'Excluir análise?',
      mensagem: `<strong>${escapar(analise.nome)}</strong> será apagada ${logado() && vaiParaNuvem(analise) ? 'deste navegador e da sua conta' : 'deste navegador'}. Não dá para desfazer.`,
      textoConfirmar: 'Excluir',
      perigo: true,
    });
    if (ok) {
      await sairAnimando(item);
      excluirAnalise(analise.id);
      if (estado.analiseAtualId === analise.id) estado.analiseAtualId = null;
      desenharListaAnalises();
    }
  } else if (e.target.closest('.abrir')) {
    // Abre na tela da análise (a lista fica em Minhas análises)
    if (location.hash !== '#analise') location.hash = 'analise';
    abrirAnaliseSalva(analise);
  }
});

function abrirAnaliseSalva(analise) {
  $('mapeamento').classList.add('oculto');
  estado.ignorados = [];
  const registros = analise.registros.map((r) => ({ ...r }));
  if (analise.modo === 'comparacao') definirComparacao(registros, analise.meta, analise.arquivo);
  else if (analise.modo === 'indicador') definirRegistrosIndicador(registros, analise.meta, analise.arquivo);
  else definirRegistros(registros, analise.arquivo);
  aplicarOpcoes(analise.opcoes || {});
  estado.analiseAtualId = analise.id;
  marcarAreaArquivo('carregado', analise.arquivo || analise.nome,
    `Aberta de Minhas análises · ${analise.locais} ${analise.locais === 1 ? 'local' : 'locais'}`);
  desenharListaAnalises();
  analisar();
}

desenharListaAnalises();

// Conta e nuvem: aviso acima da lista (entrar, sincronizando, sem conexão…)
const ICONE_NUVEM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z"/></svg>';
const TEXTOS_NUVEM = {
  offline: 'Sem conexão: ficam aqui e vão para a conta quando a internet voltar',
  'sem-tabela': 'A nuvem ainda não está configurada (falta a tabela no Supabase)',
  'sem-permissao': 'A nuvem ainda não está configurada (falta a permissão da tabela no Supabase)',
  erro: 'Não consegui sincronizar agora. Ficam aqui e tento de novo',
};
function desenharConta() {
  const el = $('conta-nuvem');
  const { situacao, email } = situacaoNuvem();
  // Logado e tudo certo, não mostra nada: o aviso só aparece quando há algo a resolver
  const alerta = ['offline', 'sem-tabela', 'sem-permissao', 'erro'].includes(situacao);
  el.classList.toggle('oculto', situacao !== 'fora' && !alerta);
  if (situacao === 'fora') {
    el.innerHTML = `<p>Ficam só neste navegador. <button type="button" class="link-acao" id="entrar-nuvem">Entre</button> para guardar na sua conta e abrir em outros aparelhos.</p>`;
  } else if (email && alerta) {
    el.innerHTML = `<p class="nuvem-alerta">${ICONE_NUVEM}<span>${escapar(TEXTOS_NUVEM[situacao])}</span></p>`;
  }
  desenharPerfil();
}
$('conta-nuvem').addEventListener('click', async (e) => {
  if (e.target.id === 'entrar-nuvem') (await import('../src/conta/login.tsx')).abrirLogin();
});

// Pessoa logada no rodapé da barra lateral (como no portal de chamados): foto ou iniciais,
// nome e o botão de sair. Com a barra recolhida, fica só o botão de sair.
const ICONE_SAIR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>';
function iniciais(nome) {
  const partes = nome.split(/[\s._-]+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?';
}
function desenharPerfil() {
  const el = $('perfil-conta');
  const { email, nome, foto } = situacaoNuvem();
  el.classList.toggle('oculto', !email);
  if (!email) { el.innerHTML = ''; return; }
  const sigla = escapar(iniciais(nome));
  el.innerHTML = `<button type="button" class="perfil-pessoa" id="trocar-foto" title="${escapar(email)} · Trocar foto de perfil">
      <span class="perfil-avatar" aria-hidden="true">${foto ? `<img src="${escapar(foto)}" alt="" referrerpolicy="no-referrer">` : sigla}</span>
      <span class="perfil-nome">${escapar(nome)}</span>
    </button>
    <button type="button" class="botao-sair" id="sair-conta" aria-label="Sair (${escapar(nome)})" title="Sair">${ICONE_SAIR}</button>`;
  // A foto não carregou (link vencido, sem internet): volta para as iniciais
  el.querySelector('.perfil-avatar img')?.addEventListener('error', (e) => { e.target.parentElement.textContent = iniciais(nome); });
}
$('perfil-conta').addEventListener('click', async (e) => {
  if (e.target.closest('#trocar-foto')) {
    const { nome, foto } = situacaoNuvem();
    (await import('../src/conta/foto.tsx')).abrirFoto({ nome, foto, iniciais: iniciais(nome) });
    return;
  }
  if (!e.target.closest('#sair-conta')) return;
  const ok = await confirmar({
    titulo: 'Sair da conta?',
    mensagem: 'As análises da sua conta saem deste navegador e continuam guardadas na nuvem. Entre de novo para vê-las.',
    textoConfirmar: 'Sair',
  });
  if (ok) sairDaConta();
});
window.addEventListener('epifacil:nuvem', () => { desenharConta(); desenharListaAnalises(); });
window.addEventListener('epifacil:analises', (e) => { if (e.detail?.origem === 'nuvem') desenharListaAnalises(); });
desenharConta();

// ---------------------------------------------------------------------------
// Tema claro/escuro
// ---------------------------------------------------------------------------
const consultaEscuro = matchMedia('(prefers-color-scheme: dark)');

function temaEfetivo() {
  const escolhido = document.documentElement.getAttribute('data-theme');
  if (escolhido === 'light' || escolhido === 'dark') return escolhido;
  return consultaEscuro.matches ? 'dark' : 'light';
}

function aplicarTema() {
  document.documentElement.setAttribute('data-tema-efetivo', temaEfetivo());
  const rotulo = temaEfetivo() === 'dark' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro';
  $('botao-tema').setAttribute('aria-label', rotulo);
  $('botao-tema').title = rotulo;
  // Os gráficos guardam as cores do momento em que foram desenhados; atualiza eixos e legendas.
  const cor = corDoTexto();
  Chart.defaults.color = cor;
  for (const g of Object.values(graficos)) {
    if (!g?.options) continue;
    for (const escala of Object.values(g.options.scales || {})) {
      if (escala.ticks) escala.ticks.color = cor;
      if (escala.title) escala.title.color = cor;
    }
    if (g.options.plugins?.legend?.labels) g.options.plugins.legend.labels.color = cor;
    if (g.options.plugins?.title) g.options.plugins.title.color = getComputedStyle(document.documentElement).getPropertyValue('--texto').trim();
    g.update('none');
  }
}

// Botão de tema: alterna entre claro e escuro. Quem nunca escolheu segue o tema do sistema;
// se a escolha voltar a ser igual à do sistema, deixa de ser guardada e o site volta a acompanhá-lo.
$('botao-tema').addEventListener('click', () => {
  const tema = temaEfetivo() === 'dark' ? 'light' : 'dark';
  const doSistema = consultaEscuro.matches ? 'dark' : 'light';
  try {
    if (tema === doSistema) localStorage.removeItem('epifacil-tema');
    else localStorage.setItem('epifacil-tema', tema);
  } catch { /* sem armazenamento: vale só nesta visita */ }
  if (tema === doSistema) document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', tema);
  aplicarTema();
});
// Sem escolha manual, acompanha o tema do sistema
consultaEscuro.addEventListener('change', aplicarTema);
aplicarTema();

// ---------------------------------------------------------------------------
// Nova análise: limpa arquivo, filtros, opções e resultados (Minhas análises fica intacto)
// ---------------------------------------------------------------------------
// Fotografa a tela como ela é ao abrir o site e, ao limpar, volta para essa foto. Assim qualquer
// campo novo entra na limpeza sem precisar lembrar de incluí-lo aqui.
const telaInicial = (() => {
  const raiz = document.querySelector('main');
  const elementos = [...raiz.querySelectorAll('[id]')];
  return {
    classes: elementos.map((el) => [el, el.className, el.disabled]),
    // Só o conteúdo de "folhas" (sem nenhum elemento com id dentro), que é o que o código preenche;
    // os ouvintes de eventos ficam presos a elementos com id, que assim não são recriados.
    conteudos: elementos.filter((el) => !el.querySelector('[id]')).map((el) => [el, el.innerHTML]),
    campos: [...raiz.querySelectorAll('input, select, textarea')].map((el) => [el, el.value, el.checked]),
    atributos: [...raiz.querySelectorAll('[aria-expanded]')].map((el) => [el, el.getAttribute('aria-expanded')]),
  };
})();

const temAlgoNaTela = () => !!(estado.arquivo || estado.registros || tn.tabela || oms.indicador
  || [...document.querySelectorAll('main input[type="text"]')].some((i) => i.value.trim()));

function limparTudo() {
  // Gráficos primeiro: o Chart.js fica preso aos canvas que vão ser limpos
  for (const chave of Object.keys(graficos)) { graficos[chave]?.destroy(); graficos[chave] = null; }

  for (const [el, html] of telaInicial.conteudos) if (el.innerHTML !== html) el.innerHTML = html;
  for (const [el, classe, desativado] of telaInicial.classes) {
    el.className = classe;
    if ('disabled' in el) el.disabled = desativado;
  }
  for (const [el, valor, marcado] of telaInicial.campos) {
    if (el.type === 'file') el.value = '';
    else if (el.type === 'checkbox' || el.type === 'radio') el.checked = marcado;
    else el.value = valor;
  }
  for (const [el, valor] of telaInicial.atributos) el.setAttribute('aria-expanded', valor);

  Object.assign(estado, {
    registros: null, tabelaLonga: null, ignorados: [], ultimo: null, arquivo: null, nomeArquivo: '',
    modo: undefined, meta: null, perfil: null, contextoColunas: null, analiseAtualId: null, tamanhoArquivo: undefined,
  });
  tn.tabela = null; tn.formulario = null;
  oms.indicador = null; oms.locais = [];

  marcarAreaArquivo(null);
  descartarRascunho();
  desenharListaAnalises();
  $('arquivo-status').textContent = 'Tela limpa. Pode começar uma nova análise.';
  $('etapa-dados').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('limpar-tudo').addEventListener('click', async () => {
  if (/…$/.test($('analisar').textContent)) {
    await avisar({ titulo: 'Análise em andamento', mensagem: 'Espere a análise terminar para começar uma nova.' });
    return;
  }
  if (!temAlgoNaTela()) {
    notificar('Não há nenhum arquivo nem filtro para limpar.');
    return;
  }
  const ok = await confirmar({
    titulo: 'Começar uma nova análise?',
    mensagem: 'O arquivo, os filtros, as opções e os resultados saem da tela. As análises em <strong>Minhas análises</strong> continuam salvas.',
    textoConfirmar: 'Limpar tudo',
    perigo: true,
  });
  if (ok) limparTudo();
});

// ---------------------------------------------------------------------------
// Rascunho: a tela é salva sozinha neste navegador e volta se a pessoa sair sem querer
// ---------------------------------------------------------------------------
let timerRascunho = null;
let restaurando = false;

function agendarRascunho() {
  if (restaurando) return;
  clearTimeout(timerRascunho);
  timerRascunho = setTimeout(gravarRascunhoAgora, 800);
}

function descartarRascunho() {
  clearTimeout(timerRascunho);
  timerRascunho = null;
  apagarRascunho();
}

// Valores escolhidos na tela de colunas. Os selects de categoria são criados na hora,
// por isso são guardados pela coluna (data-coluna) e não pelo id.
function lerMapeamento() {
  const raiz = $('mapeamento');
  return {
    visivel: !raiz.classList.contains('oculto'),
    modo: modoMapeamento(),
    campos: [...raiz.querySelectorAll('select[id], input[id]')].map((el) => [el.id, el.type === 'checkbox' ? el.checked : el.value]),
    categorias: [...raiz.querySelectorAll('select[data-coluna]')].map((el) => [el.closest('[id]').id, el.dataset.coluna, el.value]),
  };
}

function aplicarMapeamento(m) {
  const radio = document.querySelector(`input[name="modo-dados"][value="${m.modo}"]`);
  if (radio) radio.checked = true;
  atualizarModoMapeamento();
  const definir = (el, valor) => {
    if (!el) return;
    if (el.type === 'checkbox') el.checked = valor;
    // Só aceita um valor que exista na lista (a planilha é a mesma, mas por garantia)
    else if (el.tagName !== 'SELECT' || [...el.options].some((o) => o.value === valor)) el.value = valor;
  };
  for (const [id, valor] of m.campos) definir($(id), valor);
  montarColunasMicrodados(); // depende da data e do local escolhidos
  for (const [caixa, coluna, valor] of m.categorias) {
    definir($(caixa)?.querySelector(`select[data-coluna="${coluna}"]`), valor);
  }
  $('mapeamento').classList.toggle('oculto', !m.visivel);
}

function montarRascunho() {
  if (!estado.arquivo && !estado.registros) return null;
  return {
    arquivo: estado.arquivo ? {
      abas: estado.arquivo.abas,
      nome: estado.nomeArquivo,
      tamanho: estado.tamanhoArquivo,
      aba: $('aba').value,
      linha: $('linha-cabecalho').value,
      duplo: $('cabecalho-duplo').checked,
    } : null,
    mapeamento: estado.perfil ? lerMapeamento() : null,
    dados: estado.registros ? {
      modo: estado.modo,
      registros: estado.registros,
      meta: estado.meta,
      nomeArquivo: estado.nomeArquivo,
      ignorados: estado.ignorados,
      resumo: $('resumo-dados').innerHTML,
    } : null,
    area: { titulo: $('arquivo-titulo').textContent, detalhe: $('arquivo-detalhe').textContent },
    opcoes: lerOpcoes(),
    analisado: !!estado.ultimo,
    analiseAtualId: estado.analiseAtualId ?? null,
  };
}

async function gravarRascunhoAgora() {
  timerRascunho = null;
  if (restaurando) return;
  const r = montarRascunho();
  if (r) await salvarRascunho(r);
  else await apagarRascunho();
}

// Qualquer campo mexido salva (com um pequeno atraso, para não gravar a cada tecla)
document.querySelector('main').addEventListener('input', agendarRascunho);
document.querySelector('main').addEventListener('change', agendarRascunho);
// Saindo da aba ou fechando: grava na hora o que estiver pendente
addEventListener('pagehide', () => { if (timerRascunho) gravarRascunhoAgora(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && timerRascunho) gravarRascunhoAgora();
});

async function restaurarRascunho() {
  const r = await lerRascunho();
  if (!r || (!r.arquivo && !r.dados)) return;
  // Se a pessoa já começou algo enquanto o rascunho carregava, não passa por cima
  if (temAlgoNaTela()) return;
  restaurando = true;
  try {
    if (r.arquivo) {
      carregarAbas(r.arquivo.abas, r.arquivo.nome, r.arquivo.tamanho);
      if ($('aba').value !== r.arquivo.aba || $('linha-cabecalho').value !== r.arquivo.linha || $('cabecalho-duplo').checked !== r.arquivo.duplo) {
        $('aba').value = r.arquivo.aba;
        prepararLinhasCabecalho(Number(r.arquivo.linha));
        $('cabecalho-duplo').checked = r.arquivo.duplo;
        processarTabela(Number(r.arquivo.linha));
      }
      if (r.mapeamento && estado.perfil) aplicarMapeamento(r.mapeamento);
    }
    if (r.dados) {
      const { modo, meta, nomeArquivo } = r.dados;
      const registros = r.dados.registros.map((x) => ({ ...x }));
      estado.ignorados = r.dados.ignorados || [];
      if (modo === 'comparacao') definirComparacao(registros, meta, nomeArquivo);
      else if (modo === 'indicador') definirRegistrosIndicador(registros, meta, nomeArquivo);
      else definirRegistros(registros, nomeArquivo);
      $('resumo-dados').innerHTML = r.dados.resumo;
      if (r.mapeamento) $('mapeamento').classList.toggle('oculto', !r.mapeamento.visivel);
    }
    aplicarOpcoes(r.opcoes || {});
    if (r.area?.titulo) marcarAreaArquivo('carregado', r.area.titulo, r.area.detalhe);
    if (r.analiseAtualId && listarAnalises().some((a) => a.id === r.analiseAtualId)) {
      estado.analiseAtualId = r.analiseAtualId;
      desenharListaAnalises();
    }
  } catch (e) {
    console.warn('Não foi possível recuperar o rascunho', e);
    restaurando = false;
    limparTudo();
    $('arquivo-status').textContent = '';
    return;
  }
  restaurando = false;
  const quando = new Date(r.salvoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  notificar(`Recuperei o que estava na tela (${quando}). Para começar do zero, use Nova análise.`, { duracao: 7000 });
  if (r.dados && r.analisado) await analisar();
}

restaurarRascunho();

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function agrupar(lista, chave) {
  const mapa = new Map();
  for (const item of lista) {
    const k = chave(item);
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(item);
  }
  return mapa;
}
const soma = (lista, campo) => lista.reduce((s, x) => s + x[campo], 0);
const media = (lista) => (lista.length ? lista.reduce((s, x) => s + x, 0) / lista.length : NaN);

function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
