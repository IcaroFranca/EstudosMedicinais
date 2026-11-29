// Leitura de planilhas (CSV, Excel, exportações do TabNet) e busca de população no IBGE.
import { identificarLocal, semAcento } from './referencias.js';

// ---------------------------------------------------------------------------
// Leitura de arquivos
// ---------------------------------------------------------------------------
export async function lerArquivo(arquivo) {
  const nome = arquivo.name.toLowerCase();
  const buffer = await arquivo.arrayBuffer();
  if (nome.endsWith('.xlsx') || nome.endsWith('.xls') || nome.endsWith('.ods')) {
    const livro = window.XLSX.read(buffer, { type: 'array' });
    const planilha = livro.Sheets[livro.SheetNames[0]];
    return window.XLSX.utils
      .sheet_to_json(planilha, { header: 1, raw: false, defval: '' })
      .map((linha) => linha.map((c) => String(c ?? '').trim()));
  }
  return lerTextoCSV(decodificar(buffer));
}

// O TabNet exporta em ISO-8859-1; outras planilhas costumam vir em UTF-8.
function decodificar(buffer) {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
  return new TextDecoder('windows-1252').decode(buffer);
}

export function lerTextoCSV(texto) {
  const linhas = texto.split(/\r?\n/);
  const amostra = linhas.slice(0, 30).join('\n');
  const separadores = [';', '\t', ','];
  const contagem = separadores.map((s) => amostra.split(s).length);
  const sep = separadores[contagem.indexOf(Math.max(...contagem))];
  return linhas.map((l) => dividirLinha(l, sep)).filter((l) => l.some((c) => c !== ''));
}

function dividirLinha(linha, sep) {
  const celulas = [];
  let atual = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (aspas && linha[i + 1] === '"') { atual += '"'; i++; }
      else aspas = !aspas;
    } else if (ch === sep && !aspas) {
      celulas.push(atual.trim()); atual = '';
    } else {
      atual += ch;
    }
  }
  celulas.push(atual.trim());
  return celulas;
}

// Converte números no formato brasileiro ("1.234", "12,5") ou internacional ("12.5").
// O TabNet usa "-" para zero.
export function numeroBR(valor) {
  if (valor === null || valor === undefined) return NaN;
  if (typeof valor === 'number') return valor;
  let s = String(valor).trim().replace(/\s/g, '');
  if (s === '-' || s === '–') return 0;
  if (s === '' || s === '...' || s === '..') return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const ehAno = (c) => /^(19|20)\d{2}$/.test(String(c).trim());

// ---------------------------------------------------------------------------
// Interpretação da tabela
// ---------------------------------------------------------------------------
// Retorna { formato: 'largo' | 'longo', cabecalho, linhas, ... }
export function interpretarTabela(tabela) {
  // Formato largo (TabNet): uma linha de cabeçalho com vários anos.
  const idxLargo = tabela.findIndex((l) => l.filter(ehAno).length >= 3);
  if (idxLargo >= 0) {
    const cab = tabela[idxLargo];
    const colunasAno = cab.map((c, i) => (ehAno(c) ? i : -1)).filter((i) => i >= 0);
    const registros = [];
    const ignorados = [];
    for (const linha of tabela.slice(idxLargo + 1)) {
      const local = linha[0];
      if (!local) continue;
      const chave = semAcento(local);
      if (chave.startsWith('total')) continue;
      // Linhas de rodapé do TabNet (Fonte:, Notas:, etc.) não têm números nas colunas de ano.
      const valores = colunasAno.map((i) => numeroBR(linha[i]));
      if (valores.every((v) => Number.isNaN(v))) continue;
      if (/ignorad|em branco|exterior/.test(chave)) { ignorados.push(local); continue; }
      colunasAno.forEach((i, k) => {
        if (!Number.isNaN(valores[k])) {
          registros.push({ ano: Number(cab[i]), local, casos: valores[k] });
        }
      });
    }
    return { formato: 'largo', registros, ignorados, titulo: tabela.slice(0, idxLargo).map((l) => l.join(' ')).join(' ').trim() };
  }

  // Formato longo: primeira linha com texto é o cabeçalho.
  const idxCab = tabela.findIndex((l) => l.filter((c) => c && Number.isNaN(numeroBR(c))).length >= 2);
  const cabecalho = idxCab >= 0 ? tabela[idxCab] : tabela[0];
  const linhas = tabela.slice((idxCab >= 0 ? idxCab : 0) + 1);
  return { formato: 'longo', cabecalho, linhas, sugestao: sugerirColunas(cabecalho) };
}

function sugerirColunas(cabecalho) {
  const achar = (padrao) => cabecalho.findIndex((c) => padrao.test(semAcento(c)));
  return {
    ano: achar(/^(ano|year|periodo)/),
    local: achar(/(local|^uf|estado|regiao|unidade|municipio|macrorregiao)/),
    casos: achar(/(casos|obitos|numero|^n$|internac|eventos|contagem|frequencia)/),
    populacao: achar(/(populacao|^pop|denominador|nascidos)/),
    idhm: achar(/idh/),
  };
}

// Monta os registros do formato longo a partir das colunas escolhidas.
export function registrosDoFormatoLongo(tab, colunas) {
  const registros = [];
  for (const linha of tab.linhas) {
    const ano = numeroBR(linha[colunas.ano]);
    const casos = numeroBR(linha[colunas.casos]);
    if (!Number.isFinite(ano) || !Number.isFinite(casos)) continue;
    const reg = {
      ano,
      local: colunas.local >= 0 ? linha[colunas.local] : 'Brasil',
      casos,
    };
    if (colunas.populacao >= 0) reg.populacao = numeroBR(linha[colunas.populacao]);
    if (colunas.idhm >= 0) reg.idhm = numeroBR(linha[colunas.idhm]);
    registros.push(reg);
  }
  return registros;
}

// Junta registros repetidos (mesmo ano e local) somando os casos.
export function consolidar(registros) {
  const mapa = new Map();
  for (const r of registros) {
    const chave = `${r.local}|${r.ano}`;
    if (mapa.has(chave)) mapa.get(chave).casos += r.casos;
    else mapa.set(chave, { ...r });
  }
  return [...mapa.values()].sort((a, b) => a.local.localeCompare(b.local) || a.ano - b.ano);
}

// ---------------------------------------------------------------------------
// População (IBGE / SIDRA)
// ---------------------------------------------------------------------------
const NIVEL_SIDRA = { brasil: 'n1', regiao: 'n2', uf: 'n3' };
const cacheSidra = new Map();

async function buscarSidra(caminho) {
  if (cacheSidra.has(caminho)) return cacheSidra.get(caminho);
  const promessa = fetch(`https://apisidra.ibge.gov.br/values${caminho}`)
    .then((r) => {
      if (!r.ok) throw new Error(`IBGE respondeu ${r.status}`);
      return r.json();
    })
    .then((linhas) => linhas.slice(1).map((l) => ({ codigo: Number(l.D1C), ano: Number(l.D3C), valor: Number(l.V) })));
  cacheSidra.set(caminho, promessa);
  return promessa;
}

// Retorna Map "nivel:codigo" -> Map(ano -> { valor, fonte })
async function populacoesPorNivel(nivel) {
  const n = NIVEL_SIDRA[nivel];
  const [estimativas, censo2010, censo2022] = await Promise.all([
    buscarSidra(`/t/6579/${n}/all/v/9324/p/all`),
    buscarSidra(`/t/1378/${n}/all/v/93/p/all/c287/0/c1/0/c2/0`),
    buscarSidra(`/t/4709/${n}/all/v/93/p/all`),
  ]);
  const mapa = new Map();
  const guardar = (lista, fonte) => {
    for (const { codigo, ano, valor } of lista) {
      if (!Number.isFinite(valor)) continue;
      const chave = `${nivel}:${codigo}`;
      if (!mapa.has(chave)) mapa.set(chave, new Map());
      mapa.get(chave).set(ano, { valor, fonte });
    }
  };
  guardar(estimativas, 'estimativa');
  guardar(censo2010, 'censo');
  guardar(censo2022, 'censo');
  return mapa;
}

// Preenche r.populacao em cada registro que não tem população.
// Retorna um resumo { anosInterpolados, semPopulacao, locaisNaoReconhecidos }.
export async function preencherPopulacao(registros) {
  const resumo = { anosInterpolados: new Set(), semPopulacao: [], locaisNaoReconhecidos: new Set(), usouIBGE: false };
  const precisam = registros.filter((r) => !Number.isFinite(r.populacao));
  if (precisam.length === 0) return resumo;

  const niveis = new Set();
  for (const r of precisam) {
    r.id = r.id ?? identificarLocal(r.local);
    if (r.id) niveis.add(r.id.nivel);
    else resumo.locaisNaoReconhecidos.add(r.local);
  }
  const mapas = {};
  for (const nivel of niveis) mapas[nivel] = await populacoesPorNivel(nivel);

  for (const r of precisam) {
    if (!r.id) { resumo.semPopulacao.push(r); continue; }
    const serie = mapas[r.id.nivel].get(`${r.id.nivel}:${r.id.codigo}`);
    const pop = serie ? valorOuInterpolado(serie, r.ano) : null;
    if (!pop) { resumo.semPopulacao.push(r); continue; }
    r.populacao = Math.round(pop.valor);
    r.fontePopulacao = pop.interpolado ? 'interpolado' : pop.fonte;
    if (pop.interpolado) resumo.anosInterpolados.add(r.ano);
    resumo.usouIBGE = true;
  }
  return resumo;
}

// Anos sem dado do IBGE (ex.: 2007 e 2023) recebem interpolação linear entre os anos vizinhos.
function valorOuInterpolado(serie, ano) {
  if (serie.has(ano)) return { ...serie.get(ano), interpolado: false };
  const anos = [...serie.keys()].sort((a, b) => a - b);
  const antes = anos.filter((a) => a < ano).pop();
  const depois = anos.find((a) => a > ano);
  if (antes === undefined || depois === undefined) return null;
  const v0 = serie.get(antes).valor;
  const v1 = serie.get(depois).valor;
  return { valor: v0 + ((v1 - v0) * (ano - antes)) / (depois - antes), interpolado: true };
}

// ---------------------------------------------------------------------------
// Mapas (IBGE malhas)
// ---------------------------------------------------------------------------
export async function buscarMalha(nivel) {
  const intrarregiao = nivel === 'uf' ? 'UF' : 'regiao';
  const url = `https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&intrarregiao=${intrarregiao}&qualidade=minima`;
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`IBGE respondeu ${resposta.status}`);
  return resposta.json();
}
