// Pirâmide etária: leitura da tabulação do TabNet e indicadores demográficos (sem nada de tela,
// para poder testar no Node). A página fica em piramide.js.

/**
 * "De 0 a 4 anos" → { inicio: 0, fim: 4 }; "De 80 anos ou mais" → { inicio: 80, fim: null };
 * "Menor 1 ano", "Menos de 1 ano" ou "< 1 ano" → { inicio: 0, fim: 0 }; "5 anos" → { inicio: 5, fim: 5 }.
 * Devolve null para o que não é faixa de idade ("Idade ignorada").
 */
export function lerFaixa(rotulo) {
  const t = String(rotulo).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/(menor|menos)( que| de)? 1\b|<\s*1\b/.test(t)) return { inicio: 0, fim: 0 };
  const mais = t.match(/(\d+)\s*anos?\s*(ou|e)\s*mais/);
  if (mais) return { inicio: Number(mais[1]), fim: null };
  const faixa = t.match(/(\d+)\s*a\s*(\d+)/);
  if (faixa) return { inicio: Number(faixa[1]), fim: Number(faixa[2]) };
  const idade = t.match(/^(de\s*)?(\d+)\s*anos?$/);
  if (idade) return { inicio: Number(idade[2]), fim: Number(idade[2]) };
  return null;
}

/** Rótulo curto para o gráfico: "0–4", "80+", "<1". */
export const rotuloCurto = ({ inicio, fim }) => {
  if (fim == null) return `${inicio}+`;
  if (inicio === 0 && fim === 0) return '<1';
  return inicio === fim ? String(inicio) : `${inicio}–${fim}`;
};

// Célula do TabNet: "-" é zero; números vêm sem separador de milhar
const numero = (t) => {
  const s = String(t ?? '').replace(/"/g, '').trim();
  if (s === '-' || s === '') return 0;
  const n = Number(s.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

/**
 * Lê a tabulação "Faixa etária × Sexo" do TabNet (CSV com ";", formato prn).
 * Devolve { grupos: [{ inicio, fim, rotulo, homens, mulheres }] em ordem de idade, homens, mulheres, total,
 * ignoradas: [{ rotulo, pessoas }] } (linhas que não são faixa de idade, como "Idade ignorada": ficam
 * fora da pirâmide e do total, e a tela avisa).
 */
export function lerTabulacao(csv) {
  const linhas = String(csv).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const cabecalho = linhas.shift()?.split(';').map((c) => c.replace(/"/g, '').trim().toLowerCase()) ?? [];
  const iHomens = cabecalho.findIndex((c) => c.startsWith('masc'));
  const iMulheres = cabecalho.findIndex((c) => c.startsWith('fem'));
  if (iHomens < 0 || iMulheres < 0) throw new Error('A tabela do TabNet não veio separada por sexo.');
  const grupos = [];
  const ignoradas = [];
  for (const linha of linhas) {
    const celulas = linha.split(';');
    const rotulo = celulas[0]?.replace(/"/g, '').trim() ?? '';
    if (/^total/i.test(rotulo)) continue;
    const faixa = lerFaixa(rotulo);
    const homens = numero(celulas[iHomens]);
    const mulheres = numero(celulas[iMulheres]);
    if (!faixa) {
      // Linha de dados que não é faixa ("Idade ignorada"): fica de fora, mas a tela avisa.
      // Rodapés do TabNet não têm números nas colunas e nem entram aqui.
      if (rotulo && celulas.length > Math.max(iHomens, iMulheres) && Number.isFinite(homens) && Number.isFinite(mulheres)) {
        ignoradas.push({ rotulo, pessoas: homens + mulheres });
      }
      continue;
    }
    if (!Number.isFinite(homens) || !Number.isFinite(mulheres)) throw new Error(`Valor que não é número na linha "${rotulo}".`);
    grupos.push({ ...faixa, rotulo: rotuloCurto(faixa), homens, mulheres });
  }
  if (!grupos.length) throw new Error('O TabNet não devolveu faixas etárias.');
  grupos.sort((a, b) => a.inicio - b.inicio);
  const homens = grupos.reduce((s, g) => s + g.homens, 0);
  const mulheres = grupos.reduce((s, g) => s + g.mulheres, 0);
  return { grupos, homens, mulheres, total: homens + mulheres, ignoradas };
}

/**
 * Indicadores demográficos da RIPSA a partir da pirâmide. A RIPSA considera idosos os de 60 anos
 * ou mais e população em idade ativa a de 15 a 59 anos (o IBGE às vezes usa 65 anos).
 */
export function indicadoresDemograficos({ grupos, homens, mulheres, total }) {
  const soma = (filtro) => grupos.filter(filtro).reduce((s, g) => s + g.homens + g.mulheres, 0);
  const jovens = soma((g) => g.inicio < 15);
  const idosos = soma((g) => g.inicio >= 60);
  const ativos = total - jovens - idosos;
  const idososH = grupos.filter((g) => g.inicio >= 60).reduce((s, g) => s + g.homens, 0);
  const idososM = grupos.filter((g) => g.inicio >= 60).reduce((s, g) => s + g.mulheres, 0);
  const por = (a, b) => (b > 0 ? (a / b) * 100 : null);
  return {
    total, jovens, idosos, ativos,
    pctJovens: por(jovens, total),
    pctIdosos: por(idosos, total),
    razaoDependencia: por(jovens + idosos, ativos),
    indiceEnvelhecimento: por(idosos, jovens),
    razaoSexos: por(homens, mulheres),
    razaoSexosIdosos: por(idososH, idososM),
  };
}

/** Frases sobre o formato da pirâmide, a partir dos indicadores e das faixas mais novas. */
export function descreverFormato(piramide, ind) {
  const frases = [];
  if (ind.pctJovens == null) return frases;
  if (ind.pctJovens >= 30) {
    frases.push('Base larga: muitas crianças e adolescentes. É o formato de quando a natalidade ainda é alta, no começo da transição demográfica.');
  } else if (ind.pctJovens >= 20) {
    frases.push('A base está estreitando: a natalidade caiu, e a população está no meio da transição demográfica.');
  } else {
    frases.push('A base já é mais estreita que o meio: nascem menos crianças e há cada vez mais idosos. É o envelhecimento populacional, típico do fim da transição demográfica.');
  }
  const faixa = (inicio) => piramide.grupos.find((g) => g.inicio === inicio);
  const [a, b] = [faixa(0), faixa(10)];
  if (a && b && a.homens + a.mulheres < b.homens + b.mulheres) {
    frases.push('Há menos crianças de 0 a 4 anos que de 10 a 14: os nascimentos vêm caindo nos últimos anos.');
  }
  if (ind.razaoSexosIdosos != null && ind.razaoSexosIdosos < 90) {
    frases.push(`Entre os idosos há ${Math.round(ind.razaoSexosIdosos)} homens para cada 100 mulheres: os homens morrem mais cedo (sobremortalidade masculina), por isso o topo pende para o lado das mulheres.`);
  }
  return frases;
}

/**
 * Pirâmide a partir dos arquivos de public/dados/piramides: `faixas` são os inícios das faixas
 * (a última é aberta, "85 ou mais") e `[homens, mulheres]` as pessoas em cada uma.
 */
export function piramideDeSerie(faixas, [homens, mulheres]) {
  const grupos = faixas.map((inicio, i) => {
    const faixa = { inicio, fim: i < faixas.length - 1 ? faixas[i + 1] - 1 : null };
    return { ...faixa, rotulo: rotuloCurto(faixa), homens: homens[i] ?? 0, mulheres: mulheres[i] ?? 0 };
  });
  const h = grupos.reduce((s, g) => s + g.homens, 0);
  const m = grupos.reduce((s, g) => s + g.mulheres, 0);
  return { grupos, homens: h, mulheres: m, total: h + m, ignoradas: [] };
}

/**
 * Lê a tabulação "lugar × faixa etária" do TabNet (uma linha por UF ou município, uma coluna por
 * faixa), para o mapa de calor. Devolve [{ rotulo, indicadores }], com os indicadores demográficos
 * de cada lugar (sem os que dependem do sexo, que essa tabela não traz).
 */
export function lerTabelaPorFaixa(csv) {
  const linhas = String(csv).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const faixas = (linhas.shift()?.split(';') ?? []).map((c) => lerFaixa(c.replace(/"/g, '').trim()));
  if (!faixas.some(Boolean)) throw new Error('O TabNet não devolveu faixas etárias.');
  const lugares = [];
  for (const linha of linhas) {
    const celulas = linha.split(';');
    const rotulo = celulas[0]?.replace(/"/g, '').trim() ?? '';
    if (!rotulo || /^total/i.test(rotulo) || celulas.length < faixas.length) continue;
    const grupos = [];
    faixas.forEach((faixa, i) => {
      const pessoas = numero(celulas[i]);
      if (faixa && i > 0 && Number.isFinite(pessoas)) grupos.push({ ...faixa, homens: pessoas, mulheres: 0 });
    });
    const total = grupos.reduce((s, g) => s + g.homens, 0);
    if (!total) continue;
    const { razaoSexos, razaoSexosIdosos, ...indicadores } = indicadoresDemograficos({ grupos, homens: total, mulheres: 0, total });
    lugares.push({ rotulo, indicadores });
  }
  return lugares;
}
