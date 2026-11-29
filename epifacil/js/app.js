import {
  lerArquivo, interpretarTabela, registrosDoFormatoLongo, consolidar, preencherPopulacao, buscarMalha,
} from './dados.js';
import { identificarLocal, idhmDaUF, REGIOES, UFS } from './referencias.js';
import * as T from './textos.js';
import { iniciarNavegacao, atualizarNavegacao } from './navegacao.js';
import { listarAnalises, salvarAnalise, renomearAnalise, excluirAnalise } from './historico.js';

iniciarNavegacao();
atualizarNavegacao({ temDados: false, analisado: false });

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

async function iniciarR() {
  const status = $('status-r');
  try {
    const { WebR } = await import(WEBR_URL);
    webR = new WebR();
    await webR.init();
    // no-cache: depois de uma atualização, o navegador confere se o arquivo R mudou
    estado.codigoR = await (await fetch('r/analises.R', { cache: 'no-cache' })).text();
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
  if (arquivo) abrirArquivo(arquivo);
});

const area = $('area-arquivo');
area.addEventListener('dragover', (e) => { e.preventDefault(); area.classList.add('arrastando'); });
area.addEventListener('dragleave', () => area.classList.remove('arrastando'));
area.addEventListener('drop', (e) => {
  e.preventDefault();
  area.classList.remove('arrastando');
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
  try {
    const tabela = await lerArquivo(arquivo);
    const tab = interpretarTabela(tabela);
    if (tab.formato === 'largo') {
      $('mapeamento').classList.add('oculto');
      estado.ignorados = tab.ignorados;
      definirRegistros(consolidar(tab.registros), arquivo.name);
    } else {
      estado.tabelaLonga = tab;
      mostrarMapeamento(tab);
    }
  } catch (e) {
    console.error(e);
    mostrarResumo(`<strong>Não consegui ler esse arquivo.</strong> ${e.message || ''}`);
  }
}

function mostrarMapeamento(tab) {
  const opcoes = (incluirNenhuma) =>
    (incluirNenhuma ? '<option value="-1">(não tem)</option>' : '') +
    tab.cabecalho.map((c, i) => `<option value="${i}">${escapar(c || `Coluna ${i + 1}`)}</option>`).join('');
  const campos = { ano: false, local: true, casos: false, populacao: true, idhm: true };
  for (const [campo, opcional] of Object.entries(campos)) {
    const sel = $(`col-${campo}`);
    sel.innerHTML = opcoes(opcional);
    const sugestao = tab.sugestao[campo];
    sel.value = String(sugestao >= 0 ? sugestao : (opcional ? -1 : 0));
  }
  $('mapeamento').classList.remove('oculto');
  mostrarResumo('Escolha abaixo qual coluna corresponde a cada informação e clique em <strong>Usar estas colunas</strong>.');
}

$('aplicar-colunas').addEventListener('click', () => {
  const colunas = {};
  for (const campo of ['ano', 'local', 'casos', 'populacao', 'idhm']) colunas[campo] = Number($(`col-${campo}`).value);
  const registros = registrosDoFormatoLongo(estado.tabelaLonga, colunas);
  estado.ignorados = [];
  definirRegistros(consolidar(registros));
});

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

  $('etapa-estudo').classList.remove('desativado');
  $('analisar').disabled = false;
  // Dados novos: resultados antigos deixam de valer
  $('resultados').classList.add('oculto');
  atualizarNavegacao({ temDados: true, analisado: false });
}

function mostrarResumo(html) {
  const el = $('resumo-dados');
  el.innerHTML = html;
  el.classList.remove('oculto');
}

function mostrarPrevia(registros) {
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  const locais = [...new Set(registros.map((r) => r.local))];
  const valor = new Map(registros.map((r) => [`${r.local}|${r.ano}`, r.casos]));
  let html = '<table><thead><tr><th>Local</th>' + anos.map((a) => `<th>${a}</th>`).join('') + '</tr></thead><tbody>';
  for (const l of locais.slice(0, 8)) {
    html += `<tr><td>${escapar(l)}</td>` + anos.map((a) => `<td>${T.fmtInt(valor.get(`${l}|${a}`))}</td>`).join('') + '</tr>';
  }
  html += '</tbody></table>';
  if (locais.length > 8) html += `<p class="ajuda">Mostrando 8 de ${locais.length} locais (número de casos).</p>`;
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
  const botao = $('analisar');
  botao.disabled = true;
  botao.textContent = webR ? 'Analisando…' : 'Esperando o R carregar…';
  const avisos = [];
  try {
    await rPronto;
    botao.textContent = 'Analisando…';

    const usarIBGE = denominadorEscolhido() === 'ibge';
    const multiplicador = Number($('multiplicador').value);
    const rotuloDenominador = usarIBGE ? '' : $('rotulo-denominador').value.trim();
    let registros = estado.registros.map((r) => ({ ...r }));
    let resumoPop = { anosInterpolados: new Set(), semPopulacao: [], usouIBGE: false };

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

    const semPop = registros.filter((r) => !(r.populacao > 0));
    if (semPop.length) {
      const locais = [...new Set(semPop.map((r) => `${r.local} (${r.ano})`))];
      avisos.push(`Sem população para ${semPop.length} registro(s), que ficaram de fora: ${locais.slice(0, 10).map(escapar).join(', ')}${locais.length > 10 ? '…' : ''}. O IBGE tem estimativas a partir de 2001.`);
    }
    registros = registros.filter((r) => r.populacao > 0);
    if (!registros.length) throw new Error('Nenhum registro tem população para calcular a taxa.');
    for (const r of registros) r.taxa = (r.casos / r.populacao) * multiplicador;

    const anosInterpolados = [...resumoPop.anosInterpolados].sort((a, b) => a - b);
    if (anosInterpolados.length) {
      avisos.push(`O IBGE não publicou estimativa de população para ${anosInterpolados.join(', ')}. Para ${anosInterpolados.length > 1 ? 'esses anos' : 'esse ano'}, usei interpolação linear entre os anos vizinhos (isso já está descrito no texto de métodos).`);
    }

    // Taxa média do período por local (total de casos / soma das populações)
    const porLocal = agrupar(registros, (r) => r.local);
    const medias = [...porLocal].map(([local, lista]) => ({
      local,
      id: lista[0].id,
      casos: soma(lista, 'casos'),
      taxa: (soma(lista, 'casos') / soma(lista, 'populacao')) * multiplicador,
      idhmColuna: media(lista.map((r) => r.idhm).filter(Number.isFinite)),
    }));
    // Brasil total não entra na comparação entre locais
    const mediasComparaveis = medias.length > 1 ? medias.filter((m) => m.id?.nivel !== 'brasil') : medias;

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
      if (paresCorrelacao.length < 4) {
        avisos.push('A correlação com o IDHM precisa de pelo menos 4 locais com IDHM. A ferramenta já tem o IDHM 2010 das UFs; para regiões ou municípios, inclua uma coluna de IDHM na planilha.');
        paresCorrelacao = [];
      }
    }

    // Código R
    const fazerTendencia = $('fazer-tendencia').checked;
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

    const indicador = $('indicador').value;
    const ctx = {
      agravo: $('agravo').value.trim() || 'o agravo estudado',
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
    desenharTaxas(registros, medias, multiplicador, rotuloDenominador);
    desenharTendencias(tendencias, `taxa de ${indicador}`);
    desenharCorrelacao(correlacao, paresCorrelacao, indicador);
    await desenharMapa(mediasComparaveis, multiplicador, rotuloDenominador, avisos);
    escreverTextos(ctx);
    atualizarNavegacao({ temDados: true, analisado: true });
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
const CORES = ['#6469f2', '#d1495b', '#edae49', '#00798c', '#30638e', '#8d6a9f', '#6a994e', '#bc4749', '#3d405b', '#e07a5f'];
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

function desenharTaxas(registros, medias, multiplicador, rotulo) {
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  const ordem = [...medias].sort((a, b) => b.taxa - a.taxa).map((m) => m.local);
  const valor = new Map(registros.map((r) => [`${r.local}|${r.ano}`, r]));
  const unidade = T.textoMultiplicador(multiplicador, rotulo);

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
      })),
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        // Na tela a legenda é a lista agrupada por região (abaixo do gráfico); no PNG ela volta.
        legend: { display: false, position: 'bottom', labels: { boxWidth: 12 } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${T.fmt(c.parsed.y)}` } },
      },
      scales: { y: { title: { display: true, text: `Taxa por ${unidade}` }, beginAtZero: true } },
    },
  });
  desenharLegendaTaxas(medias);

  let html = '<table><thead><tr><th>Local</th>' + anos.map((a) => `<th>${a}</th>`).join('') + '<th>Média do período</th></tr></thead><tbody>';
  for (const local of ordem) {
    const m = medias.find((x) => x.local === local);
    html += `<tr><td>${escapar(local)}</td>` + anos.map((a) => `<td>${T.fmt(valor.get(`${local}|${a}`)?.taxa)}</td>`).join('') + `<td><strong>${T.fmt(m.taxa)}</strong></td></tr>`;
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
    alert('Marque pelo menos um local no gráfico antes de baixar.');
    return;
  }
  const blob = await renderizarGraficoPNG(grafico, largura, altura);
  baixar(blob, nomeArquivo, 'image/png');
}

// Redesenha o gráfico fora da tela em alta resolução e devolve o PNG (Blob).
async function renderizarGraficoPNG(grafico, largura, altura) {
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
  Chart.defaults.color = TEXTO_PNG;
  Chart.defaults.borderColor = 'rgba(0, 0, 0, 0.12)';
  Chart.defaults.font.size = 15;
  // Eixos com texto escuro explícito (os eixos não herdam a cor padrão alterada depois)
  const escalas = {};
  for (const [nome, escala] of Object.entries(original.options.scales || {})) {
    escalas[nome] = {
      ...escala,
      ticks: { ...(escala.ticks || {}), color: TEXTO_PNG },
      title: { ...(escala.title || {}), color: TEXTO_PNG, font: { size: 16, weight: '600' } },
      grid: { ...(escala.grid || {}), color: 'rgba(0, 0, 0, 0.1)' },
    };
  }
  const fundoBranco = {
    id: 'fundoBranco',
    beforeDraw: (c) => {
      const ctx = c.ctx;
      ctx.save();
      ctx.fillStyle = '#ffffff';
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
          legend: { ...(original.options.plugins?.legend || {}), display: true, labels: { boxWidth: 14, color: TEXTO_PNG } },
        },
      },
      plugins: [fundoBranco],
    });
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
  let html = '<table><thead><tr><th>Local</th><th>Período</th><th>VPA (%)</th><th>IC95%</th><th>p</th><th>Tendência</th></tr></thead><tbody>';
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
  const unidade = T.textoMultiplicador(u.multiplicador, u.ctx.rotuloDenominador);

  graficos.tendencia = criarGrafico('grafico-tendencia', {
    type: 'line',
    data: {
      labels: anos,
      datasets: [
        {
          label: `${indicador.charAt(0).toUpperCase()}${indicador.slice(1)} observada`,
          data: serie.map((r) => r.taxa),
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
      scales: { y: { title: { display: true, text: `Taxa por ${unidade}` }, beginAtZero: true } },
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
        y: { title: { display: true, text: `Taxa média de ${indicador}` }, beginAtZero: true },
      },
    },
  });
  $('explica-correlacao').textContent = T.interpretarCorrelacao(correlacao, 'IDHM', `taxa de ${indicador}`);
}

async function desenharMapa(medias, multiplicador, rotulo, avisos) {
  const cartao = $('cartao-mapa');
  const niveis = new Set(medias.map((m) => m.id?.nivel));
  const nivel = niveis.size === 1 ? [...niveis][0] : null;
  if (!$('fazer-mapa').checked || !(nivel === 'uf' || nivel === 'regiao') || medias.length < 2) {
    cartao.classList.add('oculto');
    return;
  }
  cartao.classList.remove('oculto');
  const el = $('mapa');
  el.innerHTML = '<p class="ajuda">Carregando mapa do IBGE…</p>';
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
    .text(`Taxa média por ${T.textoMultiplicador(multiplicador, rotulo)}`);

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
  const linhas = [['ano', 'local', 'casos', 'populacao', 'taxa'].join(';')];
  for (const r of u.registros) {
    linhas.push([r.ano, r.local, r.casos, r.populacao, r.taxa.toFixed(4).replace('.', ',')].join(';'));
  }
  baixar('﻿' + linhas.join('\r\n'), 'taxas.csv', 'text/csv;charset=utf-8');
});

// SVG do mapa independente do CSS da página: fundo branco e cores fixas.
function svgDoMapaParaArquivo() {
  const original = $('mapa').querySelector('svg');
  if (!original) return null;
  const svg = original.cloneNode(true);
  const [, , largura, altura] = svg.getAttribute('viewBox').split(' ').map(Number);
  svg.setAttribute('width', largura);
  svg.setAttribute('height', altura);
  const estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  estilo.textContent = `.uf{stroke:#ffffff;stroke-width:.8} text{fill:${TEXTO_PNG};font-family:Geist,Arial,Helvetica,sans-serif;font-size:11px}`;
  const fundo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  fundo.setAttribute('width', largura);
  fundo.setAttribute('height', altura);
  fundo.setAttribute('fill', '#ffffff');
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
const TAMANHO_RELATORIO = { taxas: [1100, 620], tendencia: [1000, 560], correlacao: [900, 560] };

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
      const url = URL.createObjectURL(await renderizarGraficoPNG(g, w, h));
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
  const titulo = analise?.nome || ctx.agravo;
  const linhas = [
    ['Estudo', ctx.agravo],
    ['Fonte dos dados', ctx.fonte],
    ['Período', `${ctx.anoInicio} a ${ctx.anoFim}`],
    ['Unidade de análise', ctx.nivelTexto],
    ['Indicador', `Taxa de ${ctx.indicador} por ${T.textoMultiplicador(ctx.multiplicador, ctx.rotuloDenominador)}`],
    ['Denominador', ctx.usouIBGE ? 'População do IBGE (estimativas e Censos 2010 e 2022)' : (ctx.rotuloDenominador || 'Coluna da planilha')],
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
  const registros = estado.registros.map(({ ano, local, casos, populacao, idhm }) => {
    const r = { ano, local, casos };
    if (Number.isFinite(populacao)) r.populacao = populacao;
    if (Number.isFinite(idhm)) r.idhm = idhm;
    return r;
  });
  const nomePadrao = `${$('agravo').value.trim() || 'Análise'} (${ctx.anoInicio}–${ctx.anoFim})`;
  const id = salvarAnalise({
    id: estado.analiseAtualId,
    nome: nomePadrao,
    arquivo: estado.nomeArquivo || '',
    locais: new Set(registros.map((r) => r.local)).size,
    registros,
    opcoes: lerOpcoes(),
  });
  estado.analiseAtualId = id;
  estado.falhaAoSalvar = id === null;
  desenharListaAnalises();
}

const ICONE_LAPIS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICONE_LIXEIRA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';

function desenharListaAnalises() {
  const el = $('lista-analises');
  const lista = listarAnalises();
  if (!lista.length) {
    el.innerHTML = estado.falhaAoSalvar
      ? '<p class="vazio">Este navegador não deixou salvar as análises.</p>'
      : '<p class="vazio">Suas análises aparecem aqui depois de clicar em Analisar. Ficam salvas só neste navegador.</p>';
    return;
  }
  el.innerHTML = lista.map((a) => {
    const data = new Date(a.atualizadaEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `<div class="item-analise${a.id === estado.analiseAtualId ? ' atual' : ''}" data-id="${a.id}">
      <button type="button" class="abrir" title="Abrir esta análise"><strong>${escapar(a.nome)}</strong><span>${data} · ${a.locais} ${a.locais === 1 ? 'local' : 'locais'}</span></button>
      <button type="button" class="acao renomear" aria-label="Renomear ${escapar(a.nome)}" title="Renomear">${ICONE_LAPIS}</button>
      <button type="button" class="acao excluir" aria-label="Excluir ${escapar(a.nome)}" title="Excluir">${ICONE_LIXEIRA}</button>
    </div>`;
  }).join('');
}

$('lista-analises').addEventListener('click', (e) => {
  const item = e.target.closest('.item-analise');
  if (!item) return;
  const analise = listarAnalises().find((a) => a.id === item.dataset.id);
  if (!analise) return;
  if (e.target.closest('.renomear')) {
    const nome = prompt('Novo nome da análise:', analise.nome);
    if (nome && nome.trim()) { renomearAnalise(analise.id, nome.trim()); desenharListaAnalises(); }
  } else if (e.target.closest('.excluir')) {
    if (confirm(`Excluir "${analise.nome}"? Isso não pode ser desfeito.`)) {
      excluirAnalise(analise.id);
      if (estado.analiseAtualId === analise.id) estado.analiseAtualId = null;
      desenharListaAnalises();
    }
  } else if (e.target.closest('.abrir')) {
    abrirAnaliseSalva(analise);
  }
});

function abrirAnaliseSalva(analise) {
  $('mapeamento').classList.add('oculto');
  estado.ignorados = [];
  definirRegistros(analise.registros.map((r) => ({ ...r })), analise.arquivo);
  aplicarOpcoes(analise.opcoes || {});
  estado.analiseAtualId = analise.id;
  desenharListaAnalises();
  analisar();
}

desenharListaAnalises();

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
  const escolhido = document.documentElement.getAttribute('data-theme') || 'system';
  document.querySelectorAll('.seletor-tema button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tema === escolhido)));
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

// Seletor de tema: claro, escuro ou seguir o sistema
document.querySelectorAll('.seletor-tema button').forEach((botao) => {
  botao.addEventListener('click', () => {
    const tema = botao.dataset.tema;
    try {
      if (tema === 'system') localStorage.removeItem('epifacil-tema');
      else localStorage.setItem('epifacil-tema', tema);
    } catch { /* sem armazenamento: vale só nesta visita */ }
    if (tema === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', tema);
    aplicarTema();
  });
});
// Sem escolha manual, acompanha o tema do sistema
consultaEscuro.addEventListener('change', aplicarTema);
aplicarTema();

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
