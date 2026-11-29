// Leitura de planilhas (CSV, Excel, exportações do TabNet) e busca de população no IBGE.
import { identificarLocal, semAcento } from './referencias.js';

// ---------------------------------------------------------------------------
// Leitura de arquivos
// ---------------------------------------------------------------------------
// Retorna { abas: [{ nome, tabela }] }. CSV tem uma aba só; Excel traz todas as abas com dados.
export async function lerArquivo(arquivo) {
  const nome = arquivo.name.toLowerCase();
  const buffer = await arquivo.arrayBuffer();
  if (nome.endsWith('.xlsx') || nome.endsWith('.xls') || nome.endsWith('.ods')) {
    const livro = window.XLSX.read(buffer, { type: 'array', cellDates: true });
    const abas = livro.SheetNames.map((nomeAba) => ({
      nome: nomeAba,
      // raw: true mantém a precisão dos números; datas viram "aaaa-mm-dd"
      tabela: window.XLSX.utils
        .sheet_to_json(livro.Sheets[nomeAba], { header: 1, raw: true, defval: '' })
        .map((linha) => linha.map(celulaParaTexto))
        .filter((linha) => linha.some((c) => c !== '')),
    })).filter((a) => a.tabela.length > 0);
    return { abas };
  }
  return { abas: [{ nome: 'Planilha', tabela: lerTextoCSV(decodificar(buffer)) }] };
}

function celulaParaTexto(c) {
  if (c === null || c === undefined) return '';
  if (c instanceof Date && !Number.isNaN(c.getTime())) {
    const p = (n) => String(n).padStart(2, '0');
    return `${c.getFullYear()}-${p(c.getMonth() + 1)}-${p(c.getDate())}`;
  }
  return String(c).trim();
}

// Junta o cabeçalho de duas linhas (ex.: "Homens" mesclado sobre "2015 | 2016").
// Células vazias da linha de cima herdam o texto da célula anterior (efeito de célula mesclada).
export function juntarCabecalho(linhaCima, linhaBaixo) {
  let anterior = '';
  return linhaBaixo.map((c, i) => {
    const cima = (linhaCima[i] ?? '').trim() || anterior;
    anterior = cima;
    return [cima, (c ?? '').trim()].filter(Boolean).join(' ').trim();
  });
}

// Sugere a linha do cabeçalho: a primeira linha (entre as 20 primeiras) com várias células de texto
// seguida de linhas com o mesmo número de colunas preenchidas.
export function sugerirLinhaCabecalho(tabela) {
  const ehTexto = (c) => c && Number.isNaN(numeroBR(c));
  for (let i = 0; i < Math.min(20, tabela.length - 1); i++) {
    const preenchidas = tabela[i].filter((c) => c !== '').length;
    if (preenchidas >= 2 && tabela[i].filter(ehTexto).length >= Math.max(2, preenchidas * 0.6)) {
      const proxima = tabela[i + 1].filter((c) => c !== '').length;
      if (proxima >= preenchidas * 0.6) return i;
    }
  }
  return 0;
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
// Leitura numérica por coluna
// ---------------------------------------------------------------------------
// "1.234" pode ser mil duzentos e trinta e quatro (Brasil) ou 1,234 (inglês).
// Olhando a coluna inteira dá para decidir: se algum valor tem vírgula, o ponto é milhar;
// se algum ponto vem seguido de um número de casas diferente de 3, o ponto é decimal.
export function criarLeitorNumerico(valores) {
  const textos = valores.map((v) => String(v ?? '').trim()).filter((v) => v !== '' && v !== '-');
  const temVirgula = textos.some((v) => v.includes(','));
  const pontoDecimal = !temVirgula && textos.some((v) => /\.\d{1,2}$|\.\d{4,}$/.test(v) || /^-?0\.\d+$/.test(v));
  return (valor) => {
    let s = String(valor ?? '').trim().replace(/\s/g, '').replace(/%$/, '');
    if (s === '-' || s === '–') return 0;
    if (s === '' || /^(na|n\/a|nan|\.\.\.?|null)$/i.test(s)) return NaN;
    if (temVirgula) s = s.replace(/\./g, '').replace(',', '.');
    else if (!pontoDecimal && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };
}

// ---------------------------------------------------------------------------
// Datas → ano
// ---------------------------------------------------------------------------
const MESES = 'jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec';
const anoValido = (a) => (a >= 1900 && a <= 2100 ? a : NaN);

// Extrai o ano de um valor de data: 2021, 2021-03-15, 15/03/2021, 03/2021, mar/2021,
// 20210315 (SINAN), 202110 (semana epidemiológica ou ano+mês) e número de série do Excel.
export function anoDeValor(valor) {
  const s = semAcento(String(valor ?? '')).trim();
  if (!s) return NaN;
  let m;
  if ((m = s.match(/^(\d{4})$/))) return anoValido(Number(m[1]));
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})([-/.]\d{1,2})?(?:[ t].*)?$/))) return anoValido(Number(m[1]));
  if ((m = s.match(/^\d{1,2}[-/.](\d{1,2}[-/.])?(\d{4})(?:[ t].*)?$/))) return anoValido(Number(m[2]));
  if ((m = s.match(new RegExp(`^(?:${MESES})[a-z]*[-/. ]?(\\d{2}|\\d{4})$`)))) {
    const a = Number(m[1]);
    return anoValido(a < 100 ? 2000 + a : a);
  }
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})?$/))) return anoValido(Number(m[1]));
  if ((m = s.match(/^se\s*\d{1,2}\s*[-/]\s*(\d{4})$/))) return anoValido(Number(m[1]));
  // Número de série do Excel (dias desde 1899-12-30)
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 1 && n < 80000) return anoValido(new Date(Date.UTC(1899, 11, 30) + n * 86400000).getUTCFullYear());
  }
  return NaN;
}

// Leitor de ano para uma coluna: ano puro ou data
export function criarLeitorAno(valores) {
  const amostra = valores.map((v) => String(v ?? '').trim()).filter(Boolean);
  const soAno = amostra.length > 0 && amostra.every((v) => /^\d{4}(\.0+)?$/.test(v));
  return soAno ? (v) => anoValido(Number(String(v).trim())) : anoDeValor;
}

// ---------------------------------------------------------------------------
// Perfil das colunas (para entender qualquer planilha)
// ---------------------------------------------------------------------------
const PADRAO_IC_INF = /(lower|inferior|\bli\b|lim\.?\s*inf|\blow\b|\bmin\b|\blcl\b)/;
const PADRAO_IC_SUP = /(upper|superior|\bls\b|lim\.?\s*sup|\bhigh\b|\bmax\b|\bucl\b)/;
const PALAVRAS_IC = /\b(lower|upper|inferior|superior|lim(ite)?\.?|li|ls|low|high|min|max|lcl|ucl|ic|ci|95|95%|uncertainty|confidence|credible|interval(o)?|de|da|do|of|the|confianca|incerteza)\b|%/g;

export function nomeBaseIC(nome) {
  return semAcento(nome).replace(PALAVRAS_IC, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function perfilColunas(cabecalho, linhas) {
  return cabecalho.map((nome, i) => {
    const brutos = linhas.map((l) => l[i]).filter((v) => v !== undefined && String(v).trim() !== '');
    const ler = criarLeitorNumerico(brutos);
    const numeros = brutos.map(ler).filter(Number.isFinite);
    const numerico = brutos.length > 0 && numeros.length / brutos.length >= 0.9;
    const distintos = [...new Set(brutos.map((v) => String(v).trim()))];
    const inteiro = numerico && numeros.every((n) => Number.isInteger(n));
    const chave = semAcento(nome);
    const anosDeData = brutos.map(anoDeValor);
    const ehData = brutos.length > 0
      && anosDeData.filter(Number.isFinite).length / brutos.length >= 0.9
      && !(numerico && inteiro && numeros.every((n) => n >= 1900 && n <= 2100))
      && (!numerico || /(data|date|dt_|dt |semana|mes|periodo|competencia)/.test(chave) || brutos.some((v) => /^\d{6,8}$/.test(String(v).trim())));
    return {
      indice: i,
      nome: nome || `Coluna ${i + 1}`,
      ler,
      numerico,
      inteiro,
      ano: numerico && inteiro && numeros.every((n) => n >= 1900 && n <= 2100) && distintos.length > 1,
      data: ehData,
      lerAno: ehData ? anoDeValor : (v) => anoValido(ler(v)),
      constante: distintos.length <= 1,
      distintos,
      entre0e1: numerico && numeros.length > 0 && numeros.every((n) => n >= 0 && n <= 1) && !inteiro,
      ic: PADRAO_IC_INF.test(chave) ? 'inf' : PADRAO_IC_SUP.test(chave) ? 'sup' : null,
      codigo: /^(iso|cod(igo)?|code|id|sigla|uf_cod)$/.test(chave.replace(/[^a-z_]/g, '')),
    };
  });
}

// Sugere se a planilha traz contagens (casos) ou valores já calculados (taxas, prevalências…)
export function sugerirModo(perfil, totalLinhas = 0) {
  // Muitas linhas, uma coluna de data/ano e nenhuma coluna de contagem ou indicador: uma linha por caso
  const temTempo = perfil.some((p) => p.ano || p.data);
  const numericasUteis = perfil.filter((p) => p.numerico && !p.ano && !p.data && p.distintos.length > 12
    && !/(idade|age|cod|^id|^nu_|^cs_|^sg_|^co_|^id_)/.test(semAcento(p.nome)));
  if (temTempo && totalLinhas >= 50 && numericasUteis.length === 0) return 'microdados';
  // Sem coluna de tempo e com muitas linhas (uma pessoa por linha): comparar grupos
  if (!temTempo && totalLinhas >= 30) return 'comparacao';
  const nomeContagem = /(casos|obitos|numero|^n$|internac|eventos|contagem|frequencia|count|deaths|cases)/;
  const nomeIndicador = /(prevalen|propor|taxa|rate|incid|percent|risco|risk|razao|ratio|media|mean|indice|coeficiente|%)/;
  const temContagem = perfil.some((p) => p.numerico && !p.ano && p.inteiro && nomeContagem.test(semAcento(p.nome)));
  const temIndicador = perfil.some((p) => p.numerico && !p.ano && (nomeIndicador.test(semAcento(p.nome)) || !p.inteiro));
  return temIndicador && !temContagem ? 'indicador' : 'contagens';
}

// Para um indicador, acha as colunas de IC inferior e superior pelo nome
export function parearIC(perfil, indiceIndicador) {
  const base = nomeBaseIC(perfil[indiceIndicador].nome);
  let candidatos = perfil.filter((p) => p.indice !== indiceIndicador && p.numerico && p.ic && nomeBaseIC(p.nome) === base);
  // Colunas genéricas ("IC inferior", "LI 95%"): se houver um único par, ele é do indicador
  if (!candidatos.length) {
    const genericos = perfil.filter((p) => p.indice !== indiceIndicador && p.numerico && p.ic && !nomeBaseIC(p.nome));
    if (genericos.filter((p) => p.ic === 'inf').length === 1 && genericos.filter((p) => p.ic === 'sup').length === 1) candidatos = genericos;
  }
  return {
    inf: candidatos.find((p) => p.ic === 'inf')?.indice ?? -1,
    sup: candidatos.find((p) => p.ic === 'sup')?.indice ?? -1,
  };
}

// ---------------------------------------------------------------------------
// Dados por paciente (uma linha por caso)
// ---------------------------------------------------------------------------
// Idade em anos; entende o código do SINAN (4025 = 25 anos; 3xxx meses, 2xxx dias, 1xxx horas)
export function idadeEmAnos(valor) {
  const n = Number(String(valor ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return NaN;
  if (n >= 4000 && n < 4200) return n - 4000;
  if (n >= 1000 && n < 4000) return 0;
  return n <= 120 ? n : NaN;
}

export function faixaEtaria(anos) {
  if (!Number.isFinite(anos)) return 'Idade ignorada';
  if (anos >= 80) return '80 anos ou mais';
  const ini = Math.floor(anos / 10) * 10;
  return `${ini}–${ini + 9} anos`;
}

const SEXO = { m: 'Masculino', f: 'Feminino', i: 'Ignorado', '1': 'Masculino', '2': 'Feminino', '9': 'Ignorado' };

// Como mostrar cada valor de uma coluna de categoria
export function rotuladorColuna(p) {
  const chave = semAcento(p.nome);
  if (/(^|[^a-z])(idade|age)/.test(chave) && p.numerico) return (v) => faixaEtaria(idadeEmAnos(v));
  if (/sexo|^sex|gender|genero/.test(chave)) return (v) => SEXO[semAcento(v)] || traduzirRotulo(v);
  return (v) => traduzirRotulo(v);
}

// Colunas que fazem sentido como grupo ou filtro em dados por paciente
export function colunasDeCategoria(perfil, indiceTempo) {
  return perfil.filter((p) => p.indice !== indiceTempo && !p.constante && (
    (!p.numerico && p.distintos.length <= 60)
    || (p.numerico && p.distintos.length <= 12)
    || (p.numerico && /(^|[^a-z])(idade|age)/.test(semAcento(p.nome)))
  ));
}

// Conta os casos por ano, local e grupos.
// cfg = { tempo, local, colunas: [{ indice, modo: 'ignorar' | 'separar' | 'filtrar', valor }] }
export function registrosDeMicrodados(tab, perfil, cfg) {
  const lerAno = criarLeitorAno(tab.linhas.map((l) => l[cfg.tempo]));
  const rotulos = Object.fromEntries(perfil.map((p) => [p.indice, rotuladorColuna(p)]));
  const separar = cfg.colunas.filter((c) => c.modo === 'separar').map((c) => c.indice);
  const filtros = cfg.colunas.filter((c) => c.modo === 'filtrar');
  const contagem = new Map();
  let semAno = 0;
  let filtradas = 0;
  for (const linha of tab.linhas) {
    if (filtros.some((f) => rotulos[f.indice](linha[f.indice]) !== f.valor)) { filtradas++; continue; }
    const ano = lerAno(linha[cfg.tempo]);
    if (!Number.isFinite(ano)) { semAno++; continue; }
    const partes = [];
    if (cfg.local >= 0) partes.push(traduzirRotulo(linha[cfg.local]) || 'Local ignorado');
    for (const i of separar) partes.push(rotulos[i](linha[i]) || 'Ignorado');
    const local = partes.length ? partes.join(' · ') : 'Total';
    const k = `${local}|${ano}`;
    contagem.set(k, (contagem.get(k) || 0) + 1);
  }
  // Anos sem nenhum caso entram como zero (cada série cobre o período inteiro)
  const anos = [...new Set([...contagem.keys()].map((k) => Number(k.split('|')[1])))];
  const locais = [...new Set([...contagem.keys()].map((k) => k.split('|')[0]))];
  const [min, max] = [Math.min(...anos), Math.max(...anos)];
  const registros = [];
  for (const local of locais) {
    for (let ano = min; ano <= max; ano++) registros.push({ ano, local, casos: contagem.get(`${local}|${ano}`) || 0 });
  }
  return { registros, semAno, filtradas, total: tab.linhas.length };
}

// Traduz rótulos comuns de bases internacionais
const TRADUCOES = {
  men: 'Homens', male: 'Homens', males: 'Homens', man: 'Homens',
  women: 'Mulheres', female: 'Mulheres', females: 'Mulheres', woman: 'Mulheres',
  'both sexes': 'Ambos os sexos', both: 'Ambos os sexos', all: 'Todos', total: 'Total',
  world: 'Mundo', global: 'Mundo', brazil: 'Brasil',
};
export function traduzirRotulo(texto) {
  const t = String(texto ?? '').trim();
  const chave = semAcento(t);
  if (TRADUCOES[chave]) return TRADUCOES[chave];
  const idade = t.match(/^age[- ]standardi[sz]ed\s*\(?\s*(\d+)\s*[-–]\s*(\d+)\s*years?\)?$/i);
  if (idade) return `padronizado por idade, ${idade[1]}–${idade[2]} anos`;
  const faixa = t.match(/^(\d+)\s*[-–]\s*(\d+)\s*years?$/i);
  if (faixa) return `${faixa[1]}–${faixa[2]} anos`;
  return t;
}

// Monta os registros a partir de valores já calculados.
// cfg = { ano, valor, icInf, icSup, colunas: [{ indice, modo: 'separar' | 'filtrar', valor }], escala }
export function registrosDeIndicador(tab, perfil, cfg) {
  const registros = [];
  const separar = cfg.colunas.filter((c) => c.modo === 'separar').map((c) => c.indice);
  const filtros = cfg.colunas.filter((c) => c.modo === 'filtrar');
  const semTempo = cfg.ano < 0;
  const lerAno = semTempo ? () => 0 : perfil[cfg.ano].lerAno;
  const lerValor = perfil[cfg.valor].ler;
  const lerInf = cfg.icInf >= 0 ? perfil[cfg.icInf].ler : null;
  const lerSup = cfg.icSup >= 0 ? perfil[cfg.icSup].ler : null;
  for (const linha of tab.linhas) {
    if (filtros.some((f) => String(linha[f.indice] ?? '').trim() !== f.valor)) continue;
    const ano = lerAno(linha[cfg.ano]);
    const valor = lerValor(linha[cfg.valor]);
    if (!Number.isFinite(ano) || !Number.isFinite(valor)) continue;
    const partes = separar.map((i) => traduzirRotulo(linha[i]));
    const r = {
      ano,
      local: partes.length ? partes.join(' · ') : (cfg.rotuloUnico || 'Total'),
      taxa: valor * cfg.escala,
    };
    if (lerInf) { const v = lerInf(linha[cfg.icInf]); if (Number.isFinite(v)) r.ic_inf = v * cfg.escala; }
    if (lerSup) { const v = lerSup(linha[cfg.icSup]); if (Number.isFinite(v)) r.ic_sup = v * cfg.escala; }
    registros.push(r);
  }
  // Mais de uma linha por ano e grupo: usa a média e avisa
  const mapa = new Map();
  let repetidos = 0;
  for (const r of registros) {
    const k = `${r.local}|${r.ano}`;
    if (!mapa.has(k)) { mapa.set(k, { ...r, n: 1 }); continue; }
    repetidos++;
    const a = mapa.get(k);
    a.taxa = (a.taxa * a.n + r.taxa) / (a.n + 1);
    a.n++;
    delete a.ic_inf; delete a.ic_sup;
  }
  const lista = [...mapa.values()].map(({ n, ...r }) => r).sort((a, b) => a.local.localeCompare(b.local) || a.ano - b.ano);
  return { registros: lista, repetidos };
}

// ---------------------------------------------------------------------------
// Interpretação da tabela
// ---------------------------------------------------------------------------
// Retorna { formato: 'largo' | 'longo', cabecalho, linhas, ... }
// Interpreta a tabela e devolve sempre o formato longo (uma linha por ano):
// { formato: 'largo' | 'longo', cabecalho, linhas, sugestao, ignorados, linhaCabecalho, inteiros }
// opcoes = { linhaCabecalho, cabecalhoDuplo }
export function interpretarTabela(tabela, opcoes = {}) {
  const idxAuto = tabela.findIndex((l) => l.filter(ehAno).length >= 3);
  const idx = Number.isInteger(opcoes.linhaCabecalho) && opcoes.linhaCabecalho >= 0
    ? opcoes.linhaCabecalho
    : (idxAuto >= 0 ? idxAuto : sugerirLinhaCabecalho(tabela));
  let cab = tabela[idx] || [];
  // Anos repetidos no cabeçalho (ex.: 2019 2020 2019 2020) indicam títulos mesclados na linha de cima
  const anosNaLinha = cab.filter(ehAno);
  const anosRepetidos = anosNaLinha.length > new Set(anosNaLinha).size;
  const duplo = opcoes.cabecalhoDuplo || (anosRepetidos && idx > 0);
  if (duplo && idx > 0) cab = juntarCabecalho(tabela[idx - 1], cab);
  const corpo = tabela.slice(idx + 1);

  // Anos nas colunas (TabNet e tabelas parecidas): converte para uma linha por ano
  const colunasAno = cab.map((c, i) => (ehAno(String(c).trim().slice(-4)) && /^\D*(19|20)\d{2}$/.test(String(c).trim()) ? i : -1)).filter((i) => i >= 0);
  if (colunasAno.length >= 3) {
    const primeiraAno = colunasAno[0];
    // Colunas antes dos anos viram categorias, menos "Ignorado", "Em branco" e "Total"
    const categorias = cab.map((_, i) => i).filter((i) => i < primeiraAno && (cab[i] || i === 0)
      && (i === 0 || !/ign|branco|total/i.test(String(cab[i]))));
    const nomesCat = categorias.map((i) => cab[i] || 'Local');
    // Texto antes do ano no cabeçalho (ex.: "Homens 2015") vira uma coluna de grupo
    const prefixo = (i) => String(cab[i]).trim().slice(0, -4).trim();
    const temGrupo = new Set(colunasAno.map(prefixo)).size > 1;
    const linhas = [];
    const ignorados = [];
    const valores = [];
    for (const linha of corpo) {
      const rotulo = linha[categorias[0] ?? 0];
      if (!rotulo) continue;
      const chave = semAcento(rotulo);
      if (chave.startsWith('total')) continue;
      // Rodapé (Fonte:, Notas:…) não tem números nas colunas de ano
      const nums = colunasAno.map((i) => numeroBR(linha[i]));
      if (nums.every((v) => Number.isNaN(v))) continue;
      if (/ignorad|em branco|exterior/.test(chave)) { ignorados.push(rotulo); continue; }
      colunasAno.forEach((i) => {
        const bruto = linha[i];
        if (bruto === undefined || String(bruto).trim() === '') return;
        linhas.push([...categorias.map((c) => linha[c]), ...(temGrupo ? [prefixo(i)] : []), String(cab[i]).trim().slice(-4), bruto]);
        valores.push(numeroBR(bruto));
      });
    }
    const inteiros = valores.filter(Number.isFinite).every((v) => Number.isInteger(v));
    const cabecalho = [...nomesCat, ...(temGrupo ? ['Grupo'] : []), 'Ano', inteiros ? 'Casos' : 'Valor'];
    return {
      formato: 'largo', cabecalho, linhas, ignorados, linhaCabecalho: idx, inteiros, cabecalhoDuplo: duplo,
      sugestao: sugerirColunas(cabecalho),
    };
  }

  return { formato: 'longo', cabecalho: cab, linhas: corpo, ignorados: [], linhaCabecalho: idx, cabecalhoDuplo: duplo, sugestao: sugerirColunas(cab) };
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
  // Um leitor por coluna, que decide se o ponto é decimal ou milhar olhando a coluna inteira
  const leitor = (i) => (i >= 0 ? criarLeitorNumerico(tab.linhas.map((l) => l[i])) : null);
  const lerAno = criarLeitorAno(tab.linhas.map((l) => l[colunas.ano]));
  const lerCasos = leitor(colunas.casos);
  const lerPop = leitor(colunas.populacao);
  const lerIdhm = leitor(colunas.idhm);
  for (const linha of tab.linhas) {
    const ano = lerAno(linha[colunas.ano]);
    const casos = lerCasos(linha[colunas.casos]);
    if (!Number.isFinite(ano) || !Number.isFinite(casos)) continue;
    const reg = {
      ano,
      local: colunas.local >= 0 ? traduzirRotulo(linha[colunas.local]) : 'Brasil',
      casos,
    };
    if (lerPop) reg.populacao = lerPop(linha[colunas.populacao]);
    if (lerIdhm) reg.idhm = lerIdhm(linha[colunas.idhm]);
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
