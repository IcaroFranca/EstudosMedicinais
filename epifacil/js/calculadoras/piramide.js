// Pirâmide etária (Introdução à Saúde Coletiva, 1º ano): a pessoa escolhe o país (ou o mundo), um
// estado ou província e o ano. No Brasil (UF ou município), a população por faixa etária e sexo vem
// do TabNet (estimativas do Ministério da Saúde), na hora; nos outros países, de arquivos gerados por
// scripts/gerar-piramides.py (ONU e os órgãos de estatística de cada país). Vira a pirâmide em SVG,
// com os indicadores demográficos da RIPSA.
// Os cálculos ficam em piramide-calculo.js; aqui só a busca e a tela.

import { carregarFormulario, tabular } from '../tabnet.js';
import { fmt, levarParaCalculadora } from './estrutura.js';
import { animarDetalhes } from './animacao.js';
import { esqueleto, linha, bloco, grupo } from '../esqueleto.js';
import { abrirMapaDoLocal, malhaDoBrasil, malhaDoEstado, malhaDoArquivo } from './mapa-local.js';
import { lerTabulacao, lerTabelaPorFaixa, indicadoresDemograficos, descreverFormato, piramideDeSerie } from './piramide-calculo.js';

const DEF = 'ibge/cnv/popsvs2024br.def';
const SVG = 'http://www.w3.org/2000/svg';

const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f);
  return e;
};
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

const int = (x) => fmt(x, 0);
const pct = (x) => fmt(x, 1);
const semAcento = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const tituloProprio = (t) => t.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(D[aeo]s?|E)\b/g, (m) => m.toLowerCase());

// Nomes com acento dos municípios (o TabNet manda "GOIANIA"): gerado da API de localidades do IBGE
let nomesIBGE = null;
const carregarNomes = () => (nomesIBGE ??= fetch('/dados/municipios-ibge.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/** Lê o formulário do TabNet e monta a lista de locais (Brasil, UFs e municípios). */
async function prepararLocais() {
  const [form, nomes] = await Promise.all([carregarFormulario(DEF), carregarNomes()]);
  const selecao = (nome) => form.selecoes.find((s) => s.nome === nome);
  const filtroUF = selecao('SUnidade_da_Federação');
  const filtroMun = selecao('SMunicípio');
  if (!filtroUF || !filtroMun) throw new Error('A tabela de população do TabNet mudou de formato.');
  const locais = [{ tipo: 'brasil', nome: 'Brasil', rotulo: 'Brasil', detalhe: 'país' }];
  for (const o of filtroUF.opcoes) locais.push({ tipo: 'uf', filtro: filtroUF.nome, valor: o.valor, nome: o.rotulo, rotulo: o.rotulo, detalhe: 'unidade da federação' });
  for (const o of filtroMun.opcoes) {
    const m = o.rotulo.match(/^(\d{6})\s+(.+)$/);
    if (!m) continue; // "MUNICIPIO IGNORADO - RO"
    const [nome, uf] = nomes[m[1]] ?? [tituloProprio(m[2]), ''];
    locais.push({ tipo: 'mun', filtro: filtroMun.nome, valor: o.valor, codigo: m[1], uf, curto: nome, nome: uf ? `${nome} (${uf})` : nome, rotulo: uf ? `${nome} · ${uf}` : nome, detalhe: 'município' });
  }
  const opcao = (lista, rotulo) => lista.find((o) => semAcento(o.rotulo) === semAcento(rotulo))?.valor;
  const campos = {
    linha: opcao(form.linha, 'Faixa Etária 2'),
    coluna: opcao(form.coluna, 'Sexo'),
    incremento: form.incremento[0]?.valor,
    // Para o mapa de calor: uma linha por UF ou município, uma coluna por faixa etária
    linhaUF: opcao(form.linha, 'Unidade da Federação'),
    linhaMun: opcao(form.linha, 'Município'),
    colunaFaixa: opcao(form.coluna, 'Faixa Etária 2'),
  };
  if (!campos.linha || !campos.coluna || !campos.incremento) throw new Error('A tabela de população do TabNet mudou de formato.');
  // Anos: "pop25.dbf" → 2025, do mais novo para o mais antigo
  const anos = form.arquivos.map((a) => ({ arquivo: a.valor, ano: Number(a.rotulo) }))
    .filter((a) => Number.isFinite(a.ano)).sort((a, b) => b.ano - a.ano);
  return { form, locais, campos, anos };
}

// Sigla de cada UF, para achar os municípios dela (o TabNet manda as UFs pelo nome)
const SIGLAS = {
  'Rondônia': 'RO', 'Acre': 'AC', 'Amazonas': 'AM', 'Roraima': 'RR', 'Pará': 'PA', 'Amapá': 'AP', 'Tocantins': 'TO',
  'Maranhão': 'MA', 'Piauí': 'PI', 'Ceará': 'CE', 'Rio Grande do Norte': 'RN', 'Paraíba': 'PB', 'Pernambuco': 'PE',
  'Alagoas': 'AL', 'Sergipe': 'SE', 'Bahia': 'BA', 'Minas Gerais': 'MG', 'Espírito Santo': 'ES', 'Rio de Janeiro': 'RJ',
  'São Paulo': 'SP', 'Paraná': 'PR', 'Santa Catarina': 'SC', 'Rio Grande do Sul': 'RS', 'Mato Grosso do Sul': 'MS',
  'Mato Grosso': 'MT', 'Goiás': 'GO', 'Distrito Federal': 'DF',
};
const siglaDaUF = (rotulo) => SIGLAS[String(rotulo).replace(/^\d+\s+/, '').trim()];
// Código do IBGE de cada UF, que é como a malha do mapa identifica os estados
const CODIGO_UF = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17', MA: '21', PI: '22', CE: '23', RN: '24', PB: '25',
  PE: '26', AL: '27', SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41', SC: '42', RS: '43', MS: '50',
  MT: '51', GO: '52', DF: '53',
};
const nomeDaUF = (rotulo) => String(rotulo).replace(/^\d+\s+/, '').trim();

// Países da lista (além do Brasil, os dados vêm de public/dados/piramides/<id>.json)
const PAISES = [
  { id: 'global', nome: 'Global' },
  { id: 'brasil', nome: 'Brasil' },
  { id: 'eua', nome: 'Estados Unidos' },
  { id: 'canada', nome: 'Canadá' },
  { id: 'mexico', nome: 'México' },
  { id: 'india', nome: 'Índia' },
  { id: 'china', nome: 'China' },
  { id: 'russia', nome: 'Rússia' },
  { id: 'reino-unido', nome: 'Reino Unido' },
];

const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Arquivo do país → { nacional, subdivisoes, tipoSubdivisao }, com os locais no formato da lista
const paisesCarregados = new Map();
function carregarPais(pais) {
  if (!paisesCarregados.has(pais.id)) {
    const promessa = fetch(`/dados/piramides/${pais.id}.json`)
      .then((r) => { if (!r.ok) throw new Error(`Não foi possível abrir a população de ${pais.nome}.`); return r.json(); })
      .then((d) => {
        const local = (nome, anos, fonte, nacional) => ({
          tipo: 'ext', pais, nacional, faixas: d.faixas, anos, fonte,
          projecaoDesde: nacional ? d.projecaoDesde : null,
          nome: nacional ? pais.nome : `${nome} (${pais.nome})`, rotulo: nome,
          detalhe: d.tipoSubdivisao,
        });
        return {
          nacional: local(pais.nome, d.anos, d.fonteNacional, true),
          subdivisoes: d.subdivisoes.map((s) => local(s.nome, s.anos, d.fonteSubdivisoes, false)),
          tipoSubdivisao: d.tipoSubdivisao,
        };
      });
    promessa.catch(() => paisesCarregados.delete(pais.id));
    paisesCarregados.set(pais.id, promessa);
  }
  return paisesCarregados.get(pais.id);
}

// ---------------------------------------------------------------------------------------------
// Desenho da pirâmide em SVG

const MEIO = 56;      // coluna das idades, no centro
const MARGEM = 14;
const LINHA = 22;     // altura de cada faixa (barra de 20 px + 2 px de espaço)
const BARRA = 20;
const TOPO = 34;      // espaço para "Homens" e "Mulheres"
const BASE = 30;      // eixo de baixo

// Passo "redondo" para o eixo: 1, 2 ou 5 vezes uma potência de 10
function passoRedondo(maximo, divisoes = 4) {
  const bruto = maximo / divisoes;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
}

// Barra com a ponta de fora arredondada (4 px) e a base reta, encostada no centro
function barra(x0, y, w, lado) {
  if (w <= 0) return '';
  const r = Math.min(4, w / 2, BARRA / 2);
  if (lado < 0) { // homens: cresce para a esquerda a partir de x0
    const x = x0 - w;
    return `M${x0},${y}H${x + r}A${r},${r} 0 0 0 ${x},${y + r}V${y + BARRA - r}A${r},${r} 0 0 0 ${x + r},${y + BARRA}H${x0}Z`;
  }
  const x = x0 + w;
  return `M${x0},${y}H${x - r}A${r},${r} 0 0 1 ${x},${y + r}V${y + BARRA - r}A${r},${r} 0 0 1 ${x - r},${y + BARRA}H${x0}Z`;
}

// Contorno em degraus de uma pirâmide (para comparar com outro ano ou lugar)
function contorno(valores, escala, x0, lado) {
  let d = '';
  valores.forEach((v, i) => {
    const x = x0 + lado * v * escala;
    const y = TOPO + i * LINHA;
    d += `${i ? 'L' : 'M'}${x},${y}V${y + LINHA}`;
  });
  return d;
}

// Desenha na largura real do quadro (e não numa largura fixa encolhida), para os textos
// manterem o tamanho no celular
function desenhar({ atual, comparacao, emPercentual, aoPassar, largura: LARGURA }) {
  // Linhas de cima para baixo: dos mais velhos para os mais novos
  const grupos = [...atual.piramide.grupos].reverse();
  const valor = (p, g, sexo) => {
    const x = p.grupos.find((h) => h.inicio === g.inicio)?.[sexo] ?? 0;
    return emPercentual ? (x / p.total) * 100 : x;
  };
  const series = [atual, comparacao].filter(Boolean).map((s) => ({
    homens: grupos.map((g) => valor(s.piramide, g, 'homens')),
    mulheres: grupos.map((g) => valor(s.piramide, g, 'mulheres')),
  }));
  const maximo = Math.max(...series.flatMap((s) => [...s.homens, ...s.mulheres]), 1e-9);
  const passo = passoRedondo(maximo);
  const limite = Math.ceil(maximo / passo) * passo;
  const meiaLargura = (LARGURA - MEIO) / 2 - MARGEM;
  const escala = meiaLargura / limite;
  const xEsq = (LARGURA - MEIO) / 2;
  const xDir = (LARGURA + MEIO) / 2;
  const altura = TOPO + grupos.length * LINHA + BASE;

  const raiz = svg('svg', { viewBox: `0 0 ${LARGURA} ${altura}`, class: 'piramide-svg', role: 'img' });
  raiz.setAttribute('aria-label', `Pirâmide etária de ${atual.local.nome} em ${atual.ano}. A tabela com os números está logo abaixo do gráfico.`);

  // Grade e eixo (recessivos), num grupo só, para a troca de escala cruzar o antigo com o novo
  const eixos = svg('g', { class: 'piramide-eixos' });
  raiz.append(eixos);
  const formatarEixo = (v) => (emPercentual ? `${fmt(v, passo < 1 ? 1 : 0)}%` : int(v));
  for (let v = 0; v <= limite + 1e-9; v += passo) {
    for (const lado of v === 0 ? [] : [-1, 1]) {
      const x = lado < 0 ? xEsq - v * escala : xDir + v * escala;
      eixos.append(svg('line', { x1: x, x2: x, y1: TOPO - 4, y2: TOPO + grupos.length * LINHA, class: 'piramide-grade' }));
    }
    for (const x of v === 0 ? [xEsq, xDir] : [xEsq - v * escala, xDir + v * escala]) {
      const t = svg('text', { x, y: altura - 10, class: 'piramide-eixo', 'text-anchor': 'middle' });
      t.textContent = formatarEixo(v);
      eixos.append(t);
    }
  }

  // Rótulos diretos dos lados
  const lado = (texto, x, ancora, classe) => {
    const g = svg('g');
    const t = svg('text', { x, y: 16, class: 'piramide-lado', 'text-anchor': ancora });
    t.textContent = texto;
    const quadrado = svg('rect', { x: ancora === 'end' ? x - 0 : x, y: 7, width: 10, height: 10, rx: 2, class: classe });
    if (ancora === 'end') { t.setAttribute('x', x - 16); quadrado.setAttribute('x', x - 10); } else { t.setAttribute('x', x + 16); }
    g.append(quadrado, t);
    raiz.append(g);
  };
  lado('Homens', xEsq, 'end', 'piramide-homens');
  lado('Mulheres', xDir, 'start', 'piramide-mulheres');

  // Barras (guardadas para a troca animada entre os dois anos)
  const [s] = series;
  const barrasH = [];
  const barrasM = [];
  const ys = grupos.map((g, i) => TOPO + i * LINHA + (LINHA - BARRA) / 2);
  grupos.forEach((g, i) => {
    const y = ys[i];
    barrasH.push(svg('path', { d: barra(xEsq, y, s.homens[i] * escala, -1), class: 'piramide-homens' }));
    barrasM.push(svg('path', { d: barra(xDir, y, s.mulheres[i] * escala, 1), class: 'piramide-mulheres' }));
    raiz.append(barrasH[i], barrasM[i]);
    const t = svg('text', { x: LARGURA / 2, y: y + BARRA / 2 + 4, class: 'piramide-idade', 'text-anchor': 'middle' });
    t.textContent = g.rotulo;
    raiz.append(t);
  });

  // Comparação: contorno em degraus, por cima das barras
  let contornoH = null;
  let contornoM = null;
  if (series[1]) {
    contornoH = svg('path', { d: contorno(series[1].homens, escala, xEsq, -1), class: 'piramide-contorno' });
    contornoM = svg('path', { d: contorno(series[1].mulheres, escala, xDir, 1), class: 'piramide-contorno' });
    raiz.append(contornoH, contornoM);
  }

  // Troca animada: as barras deslizam até a comparação e o contorno até o ano de agora. A escala
  // já considera os dois anos, então nada pula; no fim, quem chamou redesenha com os papéis trocados.
  raiz.trocar = (duracao, aoTerminar) => {
    if (!series[1]) { aoTerminar?.(); return; }
    const [a, b] = series;
    const inicio = performance.now();
    const quadro = (agora) => {
      const t = duracao > 0 ? Math.min(1, (agora - inicio) / duracao) : 1;
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // acelera e freia
      const mistura = (de, para) => de.map((v, i) => v + (para[i] - v) * e);
      mistura(a.homens, b.homens).forEach((v, i) => barrasH[i].setAttribute('d', barra(xEsq, ys[i], v * escala, -1)));
      mistura(a.mulheres, b.mulheres).forEach((v, i) => barrasM[i].setAttribute('d', barra(xDir, ys[i], v * escala, 1)));
      contornoH.setAttribute('d', contorno(mistura(b.homens, a.homens), escala, xEsq, -1));
      contornoM.setAttribute('d', contorno(mistura(b.mulheres, a.mulheres), escala, xDir, 1));
      if (t < 1) requestAnimationFrame(quadro);
      else aoTerminar?.();
    };
    requestAnimationFrame(quadro);
  };

  // Larguras em pixels, para o próximo desenho partir deste (troca de escala sem piscar)
  const px = (v) => v.map((x) => x * escala);
  raiz.geometria = {
    largura: LARGURA, n: grupos.length,
    homens: px(s.homens), mulheres: px(s.mulheres),
    contornoH: series[1] ? px(series[1].homens) : null, contornoM: series[1] ? px(series[1].mulheres) : null,
  };

  // Troca de escala (% ⇄ pessoas): as barras e o contorno deslizam da largura antiga para a nova e
  // o eixo antigo some enquanto o novo aparece. Só quando o desenho anterior é comparável.
  raiz.animarDe = (anterior, duracao) => {
    const de = anterior?.geometria;
    const para = raiz.geometria;
    if (!de || duracao <= 0 || de.n !== para.n || de.largura !== para.largura || !de.contornoH !== !para.contornoH) return;
    const eixoAntigo = anterior.querySelector('.piramide-eixos')?.cloneNode(true);
    if (eixoAntigo) {
      raiz.insertBefore(eixoAntigo, eixos);
      eixoAntigo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duracao * 0.6, easing: 'ease-out', fill: 'forwards' })
        .onfinish = () => eixoAntigo.remove();
    }
    eixos.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duracao, easing: 'ease-in' });
    const aplicar = (e) => {
      const mistura = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
      mistura(de.homens, para.homens).forEach((v, i) => barrasH[i].setAttribute('d', barra(xEsq, ys[i], v, -1)));
      mistura(de.mulheres, para.mulheres).forEach((v, i) => barrasM[i].setAttribute('d', barra(xDir, ys[i], v, 1)));
      if (contornoH) {
        contornoH.setAttribute('d', contorno(mistura(de.contornoH, para.contornoH), 1, xEsq, -1));
        contornoM.setAttribute('d', contorno(mistura(de.contornoM, para.contornoM), 1, xDir, 1));
      }
    };
    aplicar(0);
    const inicio = performance.now();
    const quadro = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      aplicar(1 - (1 - t) ** 3); // desacelera até parar
      if (t < 1) requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
    // Garantia: com a aba em segundo plano o quadro pode não vir; termina no desenho final
    setTimeout(() => { aplicar(1); eixoAntigo?.remove(); }, duracao + 150);
  };

  // Áreas de passar o mouse: a linha inteira, maior que a barra
  grupos.forEach((g, i) => {
    const alvo = svg('rect', { x: 0, y: TOPO + i * LINHA, width: LARGURA, height: LINHA, class: 'piramide-alvo' });
    alvo.addEventListener('pointerenter', () => aoPassar(g, i, alvo));
    alvo.addEventListener('pointerleave', () => aoPassar(null));
    raiz.append(alvo);
  });
  return raiz;
}

// ---------------------------------------------------------------------------------------------
// Página

function criarPagina(def) {
  const entradaPais = el('select', { id: 'piramide-pais' },
    PAISES.map((p) => el('option', { value: p.id, selected: p.id === 'brasil' }, p.nome)));
  // Listas fixas (sem digitar): estado/província do país e, no Brasil, o município da UF
  const selSub = el('select', { id: 'piramide-sub' });
  const rotuloSub = el('span', { class: 'calc-rotulo-campo' }, 'UF');
  const campoSub = el('label', { for: 'piramide-sub' }, rotuloSub, selSub);
  const selMun = el('select', { id: 'piramide-mun' });
  const campoMun = el('label', { for: 'piramide-mun', hidden: true }, el('span', { class: 'calc-rotulo-campo' }, 'Município'), selMun);
  const selAno = el('select', { id: 'piramide-ano', disabled: true }, el('option', {}, 'Carregando…'));
  const selComparar = el('select', { id: 'piramide-comparar', disabled: true }, el('option', { value: '' }, 'Nada'));
  // Só o ícone; o nome da escala fica no aria-label e na dica do site (data-dica)
  const ICONES_ESCALA = [
    ['% da população', '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>'],
    ['Número de pessoas', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'],
  ];
  const chips = ICONES_ESCALA.map(([rotulo, desenho], i) => {
    const b = el('button', { type: 'button', class: 'chip-estilo so-icone', 'aria-pressed': String(i === 0), 'aria-label': rotulo, 'data-dica': rotulo });
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${desenho}</svg>`;
    return b;
  });
  let emPercentual = true;
  chips.forEach((c, i) => c.addEventListener('click', () => {
    emPercentual = i === 0;
    chips.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    redesenhar({ animar: true });
  }));

  const formulario = el('section', { class: 'cartao calc-formulario' },
    el('h2', {}, 'Local e ano'),
    el('div', { class: 'grade-campos piramide-campos' },
      el('label', { for: 'piramide-pais' }, el('span', { class: 'calc-rotulo-campo' }, 'País'), entradaPais),
      campoSub,
      campoMun,
      el('label', { for: 'piramide-ano' }, el('span', { class: 'calc-rotulo-campo' }, 'Ano'), selAno),
      el('label', { for: 'piramide-comparar' }, el('span', { class: 'calc-rotulo-campo' }, 'Comparar com'), selComparar)));
  // Escala: barra fixa no topo do cartão da pirâmide, antes do aviso de carregamento e do cabeçalho,
  // que aparecem e somem (mesmo padrão da barra de modo das calculadoras)
  const barraEscala = el('div', { class: 'calc-barra-modo' },
    el('div', { class: 'calc-escolha' },
      el('span', { class: 'calc-rotulo-campo', id: 'piramide-escala-rotulo' }, 'Escala'),
      el('div', { class: 'calc-escolha-opcoes seletor-segmentado', role: 'group', 'aria-labelledby': 'piramide-escala-rotulo' }, chips)));

  // Erros do TabNet; o carregamento em si é o esqueleto abaixo
  const estado = el('p', { class: 'calc-vazio', 'aria-live': 'polite', hidden: true });
  // Esqueleto da primeira pirâmide: cabeçalho e barras no tamanho do desenho (17 faixas de idade),
  // para o cartão não crescer de repente quando os dados chegam
  const carregando = esqueleto('Carregando a população do TabNet…',
    linha('22%', 'pequena'), linha('48%', 'grande'), linha('36%'),
    grupo('esq-piramide', ...Array.from({ length: 17 }, (_, i) => {
      const largura = `${Math.round(22 + 70 * (i / 16) ** 0.8)}%`;
      return grupo('esq-piramide-linha', bloco(20, largura), bloco(20, largura));
    })));
  const mostrarErro = (texto) => { carregando.hidden = true; estado.hidden = false; estado.textContent = texto; };
  const cabecalho = el('div', { class: 'piramide-cabecalho' });
  const grafico = el('div', { class: 'piramide-grafico' });
  const dica = el('div', { class: 'piramide-dica', hidden: true, role: 'status' });
  const textoComparacao = el('span');
  const botaoAlternar = el('button', { type: 'button', class: 'botao fantasma pequeno piramide-alternar', onclick: () => alternar() });
  const legendaComparacao = el('p', { class: 'piramide-legenda', hidden: true },
    el('span', { class: 'piramide-amostra-contorno', 'aria-hidden': 'true' }), textoComparacao, botaoAlternar);
  const tabela = el('details', { class: 'piramide-tabela' });
  animarDetalhes(tabela);
  const FONTE_TABNET = 'Ministério da Saúde, estimativas populacionais por município, idade e sexo (TabNet/DATASUS).';
  const fonte = el('p', { class: 'mol-credito' }, `Fonte: ${FONTE_TABNET}`);
  const resultado = el('section', { class: 'cartao calc-resultado piramide-resultado' },
    barraEscala, carregando, estado, cabecalho, el('div', { class: 'piramide-palco' }, grafico, dica), legendaComparacao, tabela, fonte);
  const indicadores = el('section', { class: 'cartao calc-resultado', hidden: true });

  const referencias = el('section', { class: 'cartao calc-referencias' },
    el('h2', {}, 'Referências'),
    el('ol', {}, def.referencias.map((r) => el('li', {}, r))));

  const pagina = el('section', { class: 'vista-calculadora vista-piramide', 'data-pagina': def.id, 'aria-labelledby': `calc-${def.id}-titulo` },
    el('div', { class: 'cabecalho-pagina' },
      el('div', {},
        el('p', { class: 'calc-disciplina' }, def.disciplina),
        el('h1', { id: `calc-${def.id}-titulo` }, def.titulo),
        el('p', {}, def.descricao))),
    el('div', { class: 'calc-conteudo' }, formulario, resultado, indicadores, referencias));

  let base = null;          // Brasil, do TabNet: { locais, campos, anos, form }
  let carregandoBase = null;
  let projecaoIBGE = null;  // { faixas, fonte, locais: { BR, GO, ... } }
  let pais = PAISES.find((p) => p.id === 'brasil');
  let dadosPais = null;     // países de fora: { nacional, subdivisoes, tipoSubdivisao }
  let local = null;         // item da lista de locais
  let subdivisoes = [];     // opções da lista de estado/província
  let municipios = [];      // Brasil: municípios da UF escolhida
  const cache = new Map();  // "valor|arquivo" → Promise da pirâmide
  let atual = null;
  let comparacao = null;
  let pedido = 0;
  let larguraDesenhada = 0;

  // Item escolhido numa lista (o valor é a posição); a primeira opção, "Todo o país" ou "Todo o estado",
  // tem valor vazio e não é item nenhum (Number('') daria 0, o primeiro da lista)
  const daLista = (lista, seletor) => (seletor.value === '' ? undefined : lista[Number(seletor.value)]);
  const doBrasil = (lugar) => lugar.tipo !== 'ext';
  const nacionalDe = (lugar) => (doBrasil(lugar) ? base.locais[0] : dadosPais.nacional);
  const ehNacional = (lugar) => lugar.tipo === 'brasil' || lugar.nacional;
  // Brasil e UFs: depois do último ano do TabNet, a projeção do IBGE (os municípios não têm)
  const ultimoTabnet = () => base.anos[0].ano;
  const projecaoBR = (lugar) => (lugar.tipo === 'brasil' ? projecaoIBGE?.locais.BR
    : lugar.tipo === 'uf' ? projecaoIBGE?.locais[siglaDaUF(lugar.rotulo)] : null);
  const ehProjecao = (lugar, ano) => (doBrasil(lugar) ? ano > ultimoTabnet()
    : lugar.projecaoDesde != null && ano >= lugar.projecaoDesde);
  // Anos do local, do mais novo para o mais antigo
  const anosDe = (lugar) => (doBrasil(lugar)
    ? [...Object.keys(projecaoBR(lugar) ?? {}).map(Number).filter((a) => a > ultimoTabnet()).sort((a, b) => b - a), ...base.anos.map((a) => a.ano)]
    : Object.keys(lugar.anos).map(Number).sort((a, b) => b - a));

  async function piramideDe(lugar, ano) {
    if (!doBrasil(lugar)) return { local: lugar, ano, piramide: piramideDeSerie(lugar.faixas, lugar.anos[ano]) };
    if (ano > ultimoTabnet()) {
      return { local: lugar, ano, fonte: projecaoIBGE.fonte, piramide: piramideDeSerie(projecaoIBGE.faixas, projecaoBR(lugar)[ano]) };
    }
    const arquivo = base.anos.find((a) => a.ano === ano).arquivo;
    const chave = `${lugar.tipo}:${lugar.valor ?? ''}|${arquivo}`;
    if (!cache.has(chave)) {
      const filtros = lugar.tipo === 'brasil' ? {} : { [lugar.filtro]: [lugar.valor] };
      const promessa = tabular(base.form, { ...base.campos, arquivos: [arquivo], filtros }).then(lerTabulacao);
      promessa.catch(() => cache.delete(chave));
      cache.set(chave, promessa);
    }
    return { local: lugar, ano, piramide: await cache.get(chave) };
  }

  // Anos do local escolhido; fica no mesmo ano se ele existir, senão no mais perto
  // (na primeira vez, o mais novo que não é projeção)
  function preencherAnos() {
    const anos = anosDe(local);
    const anterior = Number(selAno.value) || anos.find((a) => !ehProjecao(local, a)) || anos[0];
    const ano = anos.includes(anterior) ? anterior
      : anos.reduce((m, a) => (Math.abs(a - anterior) < Math.abs(m - anterior) ? a : m), anos[0]);
    selAno.replaceChildren(...anos.map((a) => el('option', { value: String(a) }, ehProjecao(local, a) ? `${a} (projeção)` : String(a))));
    selAno.value = String(ano);
    selAno.disabled = false;
    selComparar.disabled = false;
  }

  function preencherComparacao() {
    const anterior = selComparar.value;
    const ano = Number(selAno.value);
    const opcoes = [el('option', { value: '' }, 'Nada')];
    if (!ehNacional(local) && anosDe(nacionalDe(local)).includes(ano)) opcoes.push(el('option', { value: 'pais' }, `${pais.nome} em ${ano}`));
    for (const a of anosDe(local)) if (a !== ano) opcoes.push(el('option', { value: String(a) }, `${local.nome} em ${a}`));
    selComparar.replaceChildren(...opcoes);
    selComparar.value = [...selComparar.options].some((o) => o.value === anterior) ? anterior : '';
  }

  function escolherLocal(item) {
    local = item;
    preencherAnos();
    preencherComparacao();
    atualizar();
  }

  // Brasil: lista do TabNet (só quando a pessoa chega na página ou escolhe o Brasil)
  function garantirBase() {
    // A projeção do IBGE é opcional: se não abrir, o Brasil fica só com os anos do TabNet
    const projecao = () => fetch('/dados/piramides/brasil-projecao.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    carregandoBase ??= Promise.all([prepararLocais(), projecao()]).then(([b, p]) => { projecaoIBGE = p; base = b; return b; })
      .catch((e) => { carregandoBase = null; throw e; });
    return carregandoBase;
  }

  async function escolherPais(item) {
    pais = item;
    entradaPais.value = item.id;
    const meu = ++pedido;
    estado.hidden = true;
    resultado.classList.add('carregando');
    if (!atual) carregando.hidden = false;
    try {
      let nacional;
      if (item.id === 'brasil') {
        await garantirBase();
        dadosPais = null;
        nacional = base.locais[0];
        rotuloSub.textContent = 'UF';
      } else {
        dadosPais = await carregarPais(item);
        nacional = dadosPais.nacional;
        rotuloSub.textContent = maiuscula(dadosPais.tipoSubdivisao ?? 'Estado');
      }
      if (meu !== pedido) return;
      subdivisoes = item.id === 'brasil' ? base.locais.filter((l) => l.tipo === 'uf') : dadosPais.subdivisoes;
      selSub.replaceChildren(el('option', { value: '' }, 'Todo o país'),
        ...subdivisoes.map((l, i) => el('option', { value: String(i) }, l.rotulo)));
      campoSub.hidden = !subdivisoes.length;
      campoMun.hidden = true;
      escolherLocal(nacional);
    } catch (e) {
      if (meu !== pedido) return;
      resultado.classList.remove('carregando');
      mostrarErro(e.message || `Não foi possível abrir a população de ${item.nome}.`);
    }
  }

  async function atualizar() {
    if (!local) return;
    const meu = ++pedido;
    const ano = Number(selAno.value);
    const outro = selComparar.value;
    // Primeira vez (ou depois de um erro): esqueleto; com uma pirâmide na tela, ela só esmaece
    estado.hidden = true;
    carregando.hidden = !!atual;
    resultado.classList.add('carregando');
    try {
      const [a, c] = await Promise.all([
        piramideDe(local, ano),
        outro === 'pais' ? piramideDe(nacionalDe(local), ano)
          : outro ? piramideDe(local, Number(outro)) : null,
      ]);
      if (meu !== pedido) return;
      atual = a;
      comparacao = c;
      carregando.hidden = true;
      estado.hidden = true;
      redesenhar();
      mostrarIndicadores();
    } catch (e) {
      if (meu !== pedido) return;
      mostrarErro(e.message || (doBrasil(local) ? 'Não foi possível buscar a população no TabNet.' : 'Não foi possível montar a pirâmide.'));
    } finally {
      if (meu === pedido) resultado.classList.remove('carregando');
    }
  }

  function redesenhar({ animar = false } = {}) {
    if (!atual) return;
    const { piramide } = atual;
    cabecalho.replaceChildren(...[
      el('p', { class: 'calc-rotulo' }, `População em ${atual.ano}${ehProjecao(atual.local, atual.ano) ? ' (projeção)' : ''}`),
      el('p', { class: 'calc-conclusao' }, `${atual.local.nome}: ${int(piramide.total)} habitantes`),
      el('p', { class: 'calc-detalhe' }, `${int(piramide.homens)} homens e ${int(piramide.mulheres)} mulheres.`),
      // Linhas que não são faixa de idade ("Idade ignorada") ficam de fora, mas não em silêncio
      piramide.ignoradas?.length
        ? el('p', { class: 'calc-detalhe' }, `Fora da pirâmide e do total: ${piramide.ignoradas.map((l) => `${int(l.pessoas)} em "${l.rotulo}"`).join('; ')}.`)
        : null,
      el('div', { class: 'piramide-acoes' },
        // Ligação com os indicadores: a população vira o denominador das taxas
        el('button', {
          type: 'button', class: 'botao fantasma pequeno',
          onclick: () => levarParaCalculadora('indicadores', { populacao: piramide.total },
            `População de ${atual.local.nome} em ${atual.ano} (${int(piramide.total)} habitantes), trazida da pirâmide etária.`),
        }, 'Usar esta população nos indicadores →'),
        el('button', { type: 'button', class: 'botao fantasma pequeno', onclick: abrirMapa }, 'Ver no mapa')),
    ].filter(Boolean));
    larguraDesenhada = Math.max(300, Math.round(grafico.clientWidth || 680));
    const anterior = grafico.querySelector('svg');
    const novo = desenhar({ atual, comparacao, emPercentual, aoPassar: mostrarDica, largura: larguraDesenhada });
    grafico.replaceChildren(novo);
    if (animar) novo.animarDe(anterior, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520);
    legendaComparacao.hidden = !comparacao;
    if (comparacao) {
      textoComparacao.textContent = `Contorno: ${comparacao.local.nome} em ${comparacao.ano}${emPercentual ? '' : ' (em número de pessoas; para comparar o formato, use a escala em %)'}.`;
      // Alternar só entre dois anos do mesmo lugar (a comparação com o Brasil não tem o caminho de volta)
      botaoAlternar.hidden = comparacao.local !== atual.local;
      botaoAlternar.textContent = `⇄ Ver ${comparacao.ano}`;
      botaoAlternar.setAttribute('aria-label', `Trocar a pirâmide para ${comparacao.ano}, com ${atual.ano} no contorno`);
    }
    desenharTabela();
    const fontes = [...new Set([atual, comparacao].filter(Boolean).map((p) => p.fonte ?? p.local.fonte ?? FONTE_TABNET))];
    fonte.textContent = `${fontes.length > 1 ? 'Fontes' : 'Fonte'}: ${fontes.join(' ')}`;
  }

  // Popup com o mapa de calor do local (mapa-local.js). Daqui sai a "vista": que malha desenhar, onde
  // ela fica no mapa de fora, o que o clique escolhe e os indicadores de cada área. Clicar numa área
  // escolhe esse lugar pelas listas do formulário, como se a pessoa tivesse escolhido ali.
  const mudar = (seletor, valor) => { seletor.value = valor; seletor.dispatchEvent(new Event('change')); };
  const maisPerto = (anos, ano) => anos.reduce((m, a) => (Math.abs(a - ano) < Math.abs(m - ano) ? a : m), anos[0]);
  const notaDosAnos = (usados, fonte) => {
    const anos = [...new Set(usados)].sort();
    return `Números de ${anos.length > 1 ? `${anos[0]} a ${anos.at(-1)} (o ano mais perto que cada área tem)` : anos[0]}. ${fonte}`;
  };
  const FONTE_MALHA_IBGE = 'Malha: IBGE, simplificada.';
  const FONTE_MALHA_NE = 'Malha: Natural Earth, simplificada.';
  const calores = new Map(); // "chave|ano" → Promise de { valores, nota }
  const comCache = (chave, buscar) => {
    if (!calores.has(chave)) {
      const promessa = Promise.resolve().then(buscar);
      promessa.catch(() => calores.delete(chave));
      calores.set(chave, promessa);
    }
    return calores.get(chave);
  };
  // Tabulação "lugar × faixa etária" do TabNet num ano
  const tabelaPorFaixa = (linha, ano, filtros = {}) => tabular(base.form, {
    linha, coluna: base.campos.colunaFaixa, incremento: base.campos.incremento,
    arquivos: [base.anos.find((a) => a.ano === ano).arquivo], filtros,
  }).then(lerTabelaPorFaixa);

  // Estados do Brasil: TabNet até o último ano dele; depois, a projeção do IBGE
  const calorDasUFs = (ano) => comCache(`br|${ano}`, async () => {
    const valores = new Map();
    if (ano > ultimoTabnet()) {
      for (const [sigla, codigo] of Object.entries(CODIGO_UF)) {
        const serie = projecaoIBGE?.locais[sigla]?.[ano];
        if (serie) valores.set(codigo, indicadoresDemograficos(piramideDeSerie(projecaoIBGE.faixas, serie)));
      }
      return { valores, nota: `Números de ${ano} (projeção do IBGE). ${FONTE_MALHA_IBGE}` };
    }
    for (const l of await tabelaPorFaixa(base.campos.linhaUF, ano)) {
      const codigo = CODIGO_UF[SIGLAS[l.rotulo.replace(/^[.\s\d]+/, '').trim()]];
      if (codigo) valores.set(codigo, l.indicadores);
    }
    return { valores, nota: `Números de ${ano}, do TabNet. ${FONTE_MALHA_IBGE}` };
  });
  // Municípios de um estado: só o TabNet tem (depois do último ano dele, fica esse)
  const calorDosMunicipios = (uf, ano) => {
    const usado = Math.min(ano, ultimoTabnet());
    return comCache(`uf:${uf.valor}|${usado}`, async () => {
      const valores = new Map();
      for (const l of await tabelaPorFaixa(base.campos.linhaMun, usado, { [uf.filtro]: [uf.valor] })) {
        const codigo = l.rotulo.match(/^\d{6}/)?.[0];
        if (codigo) valores.set(codigo, l.indicadores);
      }
      return { valores, nota: `Números de ${usado}, do TabNet${usado !== ano ? ' (o último ano com dados por município)' : ''}. ${FONTE_MALHA_IBGE}` };
    });
  };
  // Estados ou províncias de outro país: já vieram no arquivo dele
  const calorDoPais = (dados, id, ano) => comCache(`pais:${id}|${ano}`, () => {
    const valores = new Map();
    const usados = [];
    for (const s of dados.subdivisoes) {
      const a = maisPerto(Object.keys(s.anos).map(Number), ano);
      usados.push(a);
      valores.set(s.rotulo, indicadoresDemograficos(piramideDeSerie(s.faixas, s.anos[a])));
    }
    return { valores, nota: notaDosAnos(usados, FONTE_MALHA_NE) };
  });
  // Mundo: só os países da lista têm números
  const calorDoMundo = (ano) => comCache(`mundo|${ano}`, async () => {
    const valores = new Map();
    const usados = [];
    await Promise.allSettled(PAISES.filter((p) => p.id !== 'global').map(async (p) => {
      let lugar;
      if (p.id === 'brasil') { await garantirBase(); [lugar] = base.locais; } else lugar = (await carregarPais(p)).nacional;
      const a = maisPerto(anosDe(lugar), ano);
      valores.set(p.id, indicadoresDemograficos((await piramideDe(lugar, a)).piramide));
      usados.push(a);
    }));
    return { valores, nota: `${notaDosAnos(usados, FONTE_MALHA_NE)} Só os países da lista têm números.` };
  });

  // Malhas do IBGE com o nome de cada área (a API só manda o código)
  const NOME_UF = Object.fromEntries(Object.entries(SIGLAS).map(([nome, sigla]) => [CODIGO_UF[sigla], nome]));
  const comNomes = (features, area) => features.map((f) => ({ ...f, properties: area(String(f.properties.codarea)) }));
  const malhaBR = () => malhaDoBrasil().then((fs) => comNomes(fs, (c) => ({ codarea: c, nome: NOME_UF[c] })));
  let nomesDosMunicipios = null;
  const malhaUF = (codigoUF) => malhaDoEstado(codigoUF).then((fs) => {
    nomesDosMunicipios ??= new Map(base.locais.filter((l) => l.tipo === 'mun').map((l) => [l.codigo, l.curto]));
    // O TabNet identifica o município com 6 dígitos; a malha traz 7
    return comNomes(fs, (c) => ({ codarea: c.slice(0, 6), nome: nomesDosMunicipios.get(c.slice(0, 6)) }));
  });

  const global = PAISES.find((p) => p.id === 'global');
  const paraOMundo = { rotulo: '← Mundo', acao: () => escolherPais(global) };
  function obterVista() {
    const ano = Number(selAno.value);
    if (pais.id === 'global') {
      return {
        chave: 'mundo', titulo: 'Mundo', dica: 'Clique num país colorido para ver a pirâmide dele.',
        malha: () => malhaDoArquivo('mundo'),
        clicavel: (c) => PAISES.some((p) => p.id === c),
        aoClicar: (c) => escolherPais(PAISES.find((p) => p.id === c)),
        calor: () => calorDoMundo(ano),
      };
    }
    if (pais.id === 'brasil') {
      if (local.tipo === 'brasil') {
        return {
          chave: 'br', titulo: 'Brasil', dica: 'Clique num estado para ver a pirâmide dele.',
          malha: malhaBR, dentroDe: { chave: 'mundo', codigo: 'brasil' },
          clicavel: () => true,
          aoClicar: (c) => { const i = subdivisoes.findIndex((l) => CODIGO_UF[siglaDaUF(l.rotulo)] === c); if (i >= 0) mudar(selSub, String(i)); },
          voltar: paraOMundo,
          calor: () => calorDasUFs(ano),
        };
      }
      const uf = local.tipo === 'uf' ? local : daLista(subdivisoes, selSub);
      const codigoUF = CODIGO_UF[siglaDaUF(uf.rotulo)];
      const noMunicipio = local.tipo === 'mun';
      return {
        chave: `uf:${codigoUF}`, titulo: noMunicipio ? `${local.curto} (${nomeDaUF(uf.rotulo)})` : nomeDaUF(uf.rotulo),
        dica: noMunicipio ? 'Clique em outro município para trocar.' : 'Clique num município para ver a pirâmide dele.',
        malha: () => malhaUF(codigoUF), dentroDe: { chave: 'br', codigo: codigoUF },
        foco: noMunicipio ? local.codigo : null,
        clicavel: (c) => municipios.some((l) => l.codigo === c),
        aoClicar: (c) => { const i = municipios.findIndex((l) => l.codigo === c); if (i >= 0) mudar(selMun, String(i)); },
        voltar: noMunicipio ? { rotulo: `← ${nomeDaUF(uf.rotulo)}`, acao: () => mudar(selMun, '') } : { rotulo: '← Brasil', acao: () => mudar(selSub, '') },
        calor: () => calorDosMunicipios(uf, ano),
      };
    }
    const dados = dadosPais;
    const naSubdivisao = !local.nacional;
    return {
      chave: `pais:${pais.id}`, titulo: naSubdivisao ? local.nome : pais.nome,
      dica: `Clique ${naSubdivisao ? 'em outra área para trocar' : `numa área para ver a pirâmide dela (${dados.tipoSubdivisao ?? 'subdivisão'})`}.`,
      malha: () => malhaDoArquivo(pais.id), dentroDe: { chave: 'mundo', codigo: pais.id },
      foco: naSubdivisao ? local.rotulo : null,
      clicavel: (c) => subdivisoes.some((l) => l.rotulo === c),
      aoClicar: (c) => { const i = subdivisoes.findIndex((l) => l.rotulo === c); if (i >= 0) mudar(selSub, String(i)); },
      voltar: naSubdivisao ? { rotulo: `← ${pais.nome}`, acao: () => mudar(selSub, '') } : paraOMundo,
      calor: () => calorDoPais(dados, pais.id, ano),
    };
  }
  const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const INDICADORES_DO_MAPA = [
    { id: 'pctIdosos', rotulo: 'Idosos (60 anos ou mais)', icone: '<circle cx="10" cy="4.5" r="2"/><path d="M10 8v6.5l-2.5 6"/><path d="M10 14.5l3 6"/><path d="M10 10.5l4.5 2"/><path d="M17.5 12.5v8"/>', legenda: '% de idosos (60 anos ou mais)', texto: (v) => `${pct(v)}% de idosos`, curto: (v) => `${pct(v)}%` },
    { id: 'pctJovens', rotulo: 'Menores de 15 anos', icone: '<path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>', legenda: '% de menores de 15 anos', texto: (v) => `${pct(v)}% de menores de 15 anos`, curto: (v) => `${pct(v)}%` },
    { id: 'indiceEnvelhecimento', rotulo: 'Índice de envelhecimento', icone: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>', legenda: 'Idosos para cada 100 menores de 15', texto: (v) => `${int(v)} idosos para cada 100 menores de 15`, curto: (v) => int(v) },
    { id: 'total', rotulo: 'População', icone: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', legenda: 'Habitantes', texto: (v) => `${int(v)} habitantes`, curto: (v) => compacto.format(v) },
  ];
  const abrirMapa = () => abrirMapaDoLocal({ obterVista, indicadores: INDICADORES_DO_MAPA });

  // Troca os papéis dos dois anos: as barras viram o outro ano, deslizando, e o contorno o de antes
  let alternando = false;
  function alternar() {
    if (!comparacao || alternando || comparacao.local !== atual.local) return;
    const svgAtual = grafico.querySelector('svg');
    alternando = true;
    botaoAlternar.disabled = true;
    dica.hidden = true;
    const meu = pedido;
    svgAtual.trocar(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750, () => {
      alternando = false;
      botaoAlternar.disabled = false;
      if (meu !== pedido) return; // a pessoa mudou o local ou o ano no meio
      [atual, comparacao] = [comparacao, atual];
      selAno.value = String(atual.ano);
      preencherComparacao();
      selComparar.value = String(comparacao.ano);
      redesenhar();
      mostrarIndicadores();
    });
  }

  function mostrarDica(g, i, alvo) {
    if (!g) { dica.hidden = true; return; }
    const linha = (p, rotulo) => {
      const h = p.piramide.grupos.find((x) => x.inicio === g.inicio);
      if (!h) return null;
      return el('span', {}, `${rotulo}: ${int(h.homens)} homens (${pct((h.homens / p.piramide.total) * 100)}%) e ${int(h.mulheres)} mulheres (${pct((h.mulheres / p.piramide.total) * 100)}%)`);
    };
    dica.replaceChildren(
      el('strong', {}, g.fim == null ? `${g.inicio} anos ou mais` : `${g.inicio} a ${g.fim} anos`),
      linha(atual, String(atual.ano)),
      comparacao ? linha(comparacao, comparacao.local === atual.local ? String(comparacao.ano) : `${comparacao.local.nome}, ${comparacao.ano}`) : null);
    dica.hidden = false;
    // Acima da faixa (ou abaixo, perto do topo), sem sair da caixa
    const caixa = grafico.getBoundingClientRect();
    const r = alvo.getBoundingClientRect();
    const y = r.top - caixa.top;
    dica.style.top = `${y < dica.offsetHeight + 8 ? y + r.height + 6 : y - dica.offsetHeight - 6}px`;
  }

  function desenharTabela() {
    const p = atual.piramide;
    const linhas = [...p.grupos].reverse().map((g) => el('tr', {},
      el('td', {}, g.fim == null ? `${g.inicio}+` : `${g.inicio} a ${g.fim}`),
      el('td', {}, int(g.homens)), el('td', {}, int(g.mulheres)), el('td', {}, int(g.homens + g.mulheres)),
      el('td', {}, `${pct(((g.homens + g.mulheres) / p.total) * 100)}%`)));
    tabela.replaceChildren(el('summary', {}, 'Ver os números'),
      el('div', { class: 'tabela-rolavel' }, el('table', {},
        el('thead', {}, el('tr', {}, ['Idade (anos)', 'Homens', 'Mulheres', 'Total', '% do total'].map((t) => el('th', {}, t)))),
        el('tbody', {}, linhas),
        el('tfoot', {}, el('tr', {}, el('td', {}, 'Total'), el('td', {}, int(p.homens)), el('td', {}, int(p.mulheres)), el('td', {}, int(p.total)), el('td', {}, '100%'))))));
  }

  function mostrarIndicadores() {
    const ind = indicadoresDemograficos(atual.piramide);
    const n1 = (x) => (x == null ? '–' : fmt(x, 1));
    const passos = [
      {
        titulo: `Menores de 15 anos: ${n1(ind.pctJovens)}%`,
        formula: 'população de 0 a 14 anos ÷ população total × 100',
        conta: `${int(ind.jovens)} ÷ ${int(ind.total)} × 100 = ${n1(ind.pctJovens)}%`,
      },
      {
        titulo: `Idosos (60 anos ou mais): ${n1(ind.pctIdosos)}%`,
        formula: 'população de 60 anos ou mais ÷ população total × 100',
        conta: `${int(ind.idosos)} ÷ ${int(ind.total)} × 100 = ${n1(ind.pctIdosos)}%`,
      },
      {
        titulo: `Razão de dependência: ${n1(ind.razaoDependencia)}`,
        formula: '(0 a 14 anos + 60 anos ou mais) ÷ 15 a 59 anos × 100',
        conta: `(${int(ind.jovens)} + ${int(ind.idosos)}) ÷ ${int(ind.ativos)} × 100 = ${n1(ind.razaoDependencia)}`,
        texto: `Para cada 100 pessoas em idade ativa, há ${Math.round(ind.razaoDependencia)} que, em geral, dependem delas (crianças, adolescentes e idosos).`,
      },
      {
        titulo: `Índice de envelhecimento: ${n1(ind.indiceEnvelhecimento)}`,
        formula: '60 anos ou mais ÷ menores de 15 anos × 100',
        conta: `${int(ind.idosos)} ÷ ${int(ind.jovens)} × 100 = ${n1(ind.indiceEnvelhecimento)}`,
        texto: `Há ${Math.round(ind.indiceEnvelhecimento)} idosos para cada 100 menores de 15 anos.${ind.indiceEnvelhecimento >= 100 ? ' Acima de 100: já há mais idosos que crianças e adolescentes.' : ''}`,
      },
      {
        titulo: `Razão de sexos: ${n1(ind.razaoSexos)}`,
        formula: 'homens ÷ mulheres × 100',
        conta: `${int(atual.piramide.homens)} ÷ ${int(atual.piramide.mulheres)} × 100 = ${n1(ind.razaoSexos)}`,
        texto: `${Math.round(ind.razaoSexos)} homens para cada 100 mulheres.`,
      },
    ];
    const formato = descreverFormato(atual.piramide, ind);
    indicadores.hidden = false;
    indicadores.replaceChildren(
      el('p', { class: 'calc-rotulo' }, 'Indicadores demográficos'),
      el('p', { class: 'calc-conclusao' }, 'O que a pirâmide mostra'),
      formato.length ? el('ul', { class: 'calc-itens piramide-formato' }, formato.map((f) => el('li', {}, f))) : null,
      el('ol', { class: 'calc-passos' }, passos.map((p) => el('li', {},
        el('strong', {}, p.titulo), el('code', {}, p.formula), el('span', { class: 'calc-conta' }, p.conta),
        p.texto ? el('p', {}, p.texto) : null))),
      el('p', { class: 'aviso-leve' }, 'Definições da RIPSA: idosos são os de 60 anos ou mais, e a idade ativa vai de 15 a 59 anos. O IBGE às vezes usa 65 anos, então os valores podem diferir de outras fontes.'));
  }

  // Só busca no TabNet quando a página aparece (ela é montada com o site, escondida)
  let iniciado = false;
  const observador = new IntersectionObserver(async (entradas) => {
    if (iniciado || !entradas.some((e) => e.isIntersecting)) return;
    iniciado = true;
    observador.disconnect();
    try {
      await garantirBase();
      if (pais.id === 'brasil' && !local) await escolherPais(pais);
    } catch (e) {
      iniciado = false;
      if (pais.id === 'brasil') mostrarErro(e.message || 'Não foi possível abrir a tabela de população do TabNet.');
    }
  });
  observador.observe(pagina);

  // Quadro mudou de largura (girar o celular, abrir a sidebar): redesenha
  let quadro = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => {
      if (atual && Math.abs(Math.round(grafico.clientWidth) - larguraDesenhada) > 4) redesenhar();
    });
  }).observe(grafico);

  entradaPais.addEventListener('change', () => escolherPais(PAISES.find((p) => p.id === entradaPais.value)));
  selSub.addEventListener('change', () => {
    const item = daLista(subdivisoes, selSub);
    campoMun.hidden = !(item?.tipo === 'uf');
    if (item?.tipo === 'uf') {
      const sigla = siglaDaUF(item.rotulo);
      municipios = base.locais.filter((l) => l.tipo === 'mun' && l.uf === sigla)
        .sort((a, b) => a.curto.localeCompare(b.curto, 'pt-BR'));
      selMun.replaceChildren(el('option', { value: '' }, 'Todo o estado'),
        ...municipios.map((l, i) => el('option', { value: String(i) }, l.curto)));
    }
    escolherLocal(item ?? nacionalDe(local));
  });
  selMun.addEventListener('change', () => escolherLocal(daLista(municipios, selMun) ?? daLista(subdivisoes, selSub)));
  selAno.addEventListener('change', () => { preencherComparacao(); atualizar(); });
  selComparar.addEventListener('change', atualizar);

  return pagina;
}

export const piramide = {
  id: 'piramide',
  titulo: 'Pirâmide etária',
  disciplina: 'Saúde Coletiva',
  descricao: 'Escolha o país (ou o mundo), um estado e o ano: a população por idade e sexo vira a pirâmide, com os indicadores demográficos. No Brasil, por UF ou município, direto do TabNet.',
  icone: '<path d="M12 3v18"/><path d="M12 5H8M12 9H6M12 13H5M12 17H4M12 5h3M12 9h5M12 13h6M12 17h7"/>',
  criarPagina,
  referencias: [
    'Brasil. Ministério da Saúde. DATASUS. População residente: estudo de estimativas populacionais por município, idade e sexo, 2000-2025. TabNet. Disponível em: tabnet.datasus.gov.br.',
    'Instituto Brasileiro de Geografia e Estatística (IBGE). Projeções da população do Brasil e das Unidades da Federação: revisão 2024. Rio de Janeiro: IBGE; 2024. Disponível em: ibge.gov.br.',
    'Rede Interagencial de Informações para a Saúde (RIPSA). Indicadores básicos para a saúde no Brasil: conceitos e aplicações. 2. ed. Brasília: Organização Pan-Americana da Saúde; 2008.',
    'Vasconcelos AMN, Gomes MMF. Transição demográfica: a experiência brasileira. Epidemiol Serv Saúde. 2012;21(4):539-48.',
  ],
};
