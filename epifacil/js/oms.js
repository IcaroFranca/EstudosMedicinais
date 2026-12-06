// Busca de dados no Global Health Observatory (GHO) da Organização Mundial da Saúde.
// A API da OMS não libera chamadas direto do navegador (sem CORS), então as chamadas passam
// por um intermediário: a rota /api/oms do servidor.py (no computador) ou api/oms.ts (na Vercel).
import { cabecalhoDeLogin } from './sessao.js';

const PROXY = 'api/oms';

// Códigos de país: 3 letras (usado pela OMS) → 2 letras (para o nome em português pelo navegador)
const ISO = 'AFGAF AGOAO ALBAL ANDAD AREAE ARGAR ARMAM ATGAG AUSAU AUTAT AZEAZ BDIBI BELBE BENBJ BFABF BGDBD BGRBG BHRBH BHSBS BIHBA BLRBY BLZBZ BOLBO BRABR BRBBB BRNBN BTNBT BWABW CAFCF CANCA CHECH CHLCL CHNCN CIVCI CMRCM CODCD COGCG COLCO COMKM CPVCV CRICR CUBCU CYPCY CZECZ DEUDE DJIDJ DMADM DNKDK DOMDO DZADZ ECUEC EGYEG ERIER ESPES ESTEE ETHET FINFI FJIFJ FRAFR FSMFM GABGA GBRGB GEOGE GHAGH GINGN GMBGM GNBGW GNQGQ GRCGR GRDGD GTMGT GUYGY HNDHN HRVHR HTIHT HUNHU IDNID INDIN IRLIE IRNIR IRQIQ ISLIS ISRIL ITAIT JAMJM JORJO JPNJP KAZKZ KENKE KGZKG KHMKH KIRKI KNAKN KORKR KWTKW LAOLA LBNLB LBRLR LBYLY LCALC LIELI LKALK LSOLS LTULT LUXLU LVALV MARMA MCOMC MDAMD MDGMG MDVMV MEXMX MHLMH MKDMK MLIML MLTMT MMRMM MNEME MNGMN MOZMZ MRTMR MUSMU MWIMW MYSMY NAMNA NERNE NGANG NICNI NLDNL NORNO NPLNP NRUNR NZLNZ OMNOM PAKPK PANPA PERPE PHLPH PLWPW PNGPG POLPL PRKKP PRTPT PRYPY QATQA ROURO RUSRU RWARW SAUSA SDNSD SENSN SGPSG SLBSB SLESL SLVSV SMRSM SOMSO SRBRS SSDSS STPST SURSR SVKSK SVNSI SWESE SWZSZ SYCSC SYRSY TCDTD TGOTG THATH TJKTJ TKMTM TLSTL TONTO TTOTT TUNTN TURTR TUVTV TZATZ UGAUG UKRUA URYUY USAUS UZBUZ VCTVC VENVE VNMVN VUTVU WSMWS YEMYE ZAFZA ZMBZM ZWEZW ABWAW AIAAI ASMAS BESBQ BMUBM COKCK CUWCW CYMKY FLKFK FROFO GIBGI GLPGP GRLGL GUFGF GUMGU HKGHK IMNIM MACMO MNPMP MSRMS MTQMQ MYTYT NCLNC NIUNU PRIPR PSEPS PYFPF REURE SHNSH SPMPM SXMSX TCATC TKLTK VGBVG VIRVI WLFWF XKXXK';
const ISO2 = Object.fromEntries(ISO.split(' ').map((p) => [p.slice(0, 3), p.slice(3)]));

const nomesRegiao = (() => {
  try { return new Intl.DisplayNames(['pt-BR'], { type: 'region' }); } catch { return null; }
})();

export function nomePais(codigo, tituloIngles) {
  const a2 = ISO2[codigo];
  if (a2 && nomesRegiao) {
    try { return nomesRegiao.of(a2); } catch { /* usa o nome em inglês */ }
  }
  return tituloIngles || codigo;
}

// Regiões da OMS e o mundo
export const REGIOES_OMS = [
  { codigo: 'GLOBAL', tipo: 'GLOBAL', nome: 'Mundo' },
  { codigo: 'AMR', tipo: 'REGION', nome: 'Américas (OMS)' },
  { codigo: 'AFR', tipo: 'REGION', nome: 'África (OMS)' },
  { codigo: 'EUR', tipo: 'REGION', nome: 'Europa (OMS)' },
  { codigo: 'EMR', tipo: 'REGION', nome: 'Mediterrâneo Oriental (OMS)' },
  { codigo: 'SEAR', tipo: 'REGION', nome: 'Sudeste Asiático (OMS)' },
  { codigo: 'WPR', tipo: 'REGION', nome: 'Pacífico Ocidental (OMS)' },
];

async function chamar(caminho, parametros = {}) {
  const busca = new URLSearchParams({ caminho, ...parametros });
  let resposta;
  try {
    resposta = await fetch(`${PROXY}?${busca}`, { headers: await cabecalhoDeLogin() });
  } catch {
    throw new Error('Não consegui falar com o servidor. A busca na OMS funciona com "python servidor.py" ou no site publicado.');
  }
  const tipo = resposta.headers.get('content-type') || '';
  if (!resposta.ok || !tipo.includes('json')) {
    throw new Error(resposta.status === 404 || !tipo.includes('json')
      ? 'A busca na OMS precisa do intermediário do servidor. Abra o site com "python servidor.py" (ou pelo site publicado na Vercel).'
      : `A OMS respondeu com erro ${resposta.status}. Tente de novo em alguns minutos.`);
  }
  return (await resposta.json()).value || [];
}

// ---------------------------------------------------------------------------
// Indicadores
// ---------------------------------------------------------------------------
let indicadores = null;
// Alguns nomes da OMS vêm com códigos de HTML ("&#8805;" no lugar de "≥")
function decodificarHtml(texto) {
  if (!/&[#a-z0-9]+;/i.test(texto)) return texto;
  return new DOMParser().parseFromString(texto, 'text/html').documentElement.textContent;
}

export async function carregarIndicadores() {
  if (!indicadores) {
    indicadores = chamar('Indicator').then((lista) => lista.map((i) => ({ ...i, IndicatorName: decodificarHtml(i.IndicatorName) })));
  }
  return indicadores;
}

// Termos em português → inglês, para buscar nos nomes dos indicadores (que estão em inglês)
const SINONIMOS = {
  hipertensao: 'hypertension', pressao: 'blood pressure', diabetes: 'diabetes', glicose: 'glucose', glicemia: 'glucose',
  obesidade: 'obesity', sobrepeso: 'overweight', imc: 'bmi', colesterol: 'cholesterol', tabaco: 'tobacco', fumo: 'tobacco',
  tabagismo: 'tobacco', alcool: 'alcohol', mortalidade: 'mortality', obito: 'death', obitos: 'deaths', morte: 'death',
  suicidio: 'suicide', homicidio: 'homicide', transito: 'road traffic', expectativa: 'life expectancy', vida: 'life',
  infantil: 'infant', crianca: 'child', criancas: 'children', materna: 'maternal', neonatal: 'neonatal', tuberculose: 'tuberculosis',
  malaria: 'malaria', hiv: 'hiv', aids: 'hiv', hepatite: 'hepatitis', vacina: 'immunization', vacinacao: 'immunization',
  cobertura: 'coverage', cancer: 'cancer', atividade: 'physical activity', fisica: 'physical', sedentarismo: 'insufficient physical activity',
  saneamento: 'sanitation', agua: 'water', poluicao: 'pollution', ar: 'air', depressao: 'depression', mental: 'mental',
  medicos: 'medical doctors', enfermeiros: 'nursing', leitos: 'hospital beds', gastos: 'expenditure', saude: 'health',
  anemia: 'anaemia', desnutricao: 'stunting', prevalencia: 'prevalence', incidencia: 'incidence', tratamento: 'treatment',
  controle: 'control', controlada: 'controlled', diagnostico: 'diagnosis', adultos: 'adults', idosos: 'older', sal: 'salt', sodio: 'sodium',
};
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Indicadores mais usados, com nome em português (aparecem antes de digitar)
export const SUGESTOES = [
  { codigo: 'NCD_HYP_PREVALENCE_A', nomePt: 'prevalência de hipertensão (30–79 anos, padronizada por idade)' },
  { codigo: 'NCD_HYP_CONTROL_A', nomePt: 'hipertensão controlada (30–79 anos, padronizada por idade)' },
  { codigo: 'NCD_HYP_TREATMENT_A', nomePt: 'tratamento da hipertensão (30–79 anos, padronizado por idade)' },
  { codigo: 'NCD_DIABETES_PREVALENCE_AGESTD', nomePt: 'prevalência de diabetes (padronizada por idade)' },
  { codigo: 'NCD_BMI_30A', nomePt: 'prevalência de obesidade em adultos (IMC ≥ 30, padronizada por idade)' },
  { codigo: 'NCD_BMI_25A', nomePt: 'prevalência de sobrepeso em adultos (IMC ≥ 25, padronizada por idade)' },
  { codigo: 'NCD_PAA', nomePt: 'atividade física insuficiente em adultos (padronizada por idade)' },
  { codigo: 'M_Est_tob_curr_std', nomePt: 'prevalência de uso de tabaco (padronizada por idade)' },
  { codigo: 'SA_0000001688', nomePt: 'consumo de álcool per capita (litros de álcool puro, 15 anos ou mais)' },
  { codigo: 'WHOSIS_000001', nomePt: 'expectativa de vida ao nascer (anos)' },
  { codigo: 'MDG_0000000001', nomePt: 'taxa de mortalidade infantil (por 1.000 nascidos vivos)' },
  { codigo: 'MDG_0000000007', nomePt: 'mortalidade em menores de 5 anos (por 1.000 nascidos vivos)' },
  { codigo: 'MDG_0000000026', nomePt: 'razão de mortalidade materna (por 100 mil nascidos vivos)' },
  { codigo: 'MH_12', nomePt: 'taxa de suicídio (padronizada por idade, por 100 mil)' },
  { codigo: 'RS_198', nomePt: 'taxa de mortalidade no trânsito (por 100 mil)' },
  { codigo: 'MDG_0000000020', nomePt: 'incidência de tuberculose (por 100 mil por ano)' },
];
const NOME_PT = Object.fromEntries(SUGESTOES.map((s) => [s.codigo, s.nomePt]));

export async function buscarIndicadores(termo) {
  const lista = await carregarIndicadores();
  const nomeIngles = Object.fromEntries(lista.map((i) => [i.IndicatorCode, i.IndicatorName]));
  const palavras = semAcento(termo).split(/\s+/).filter((p) => p.length >= 1);
  // Antes de digitar: os mais usados
  if (!palavras.length) {
    return SUGESTOES.filter((s) => nomeIngles[s.codigo]).map((s) => ({ codigo: s.codigo, nome: nomeIngles[s.codigo], nomePt: s.nomePt }));
  }
  // Cada palavra vale pelo termo original ou pela tradução
  const alternativas = palavras.map((p) => [p, ...(SINONIMOS[p] ? [SINONIMOS[p]] : [])]);
  return lista
    .map((i) => {
      const nome = semAcento(i.IndicatorName);
      const codigo = semAcento(i.IndicatorCode);
      const pt = semAcento(NOME_PT[i.IndicatorCode] || '');
      if (!alternativas.every((alts) => alts.some((a) => nome.includes(a) || codigo.includes(a) || pt.includes(a)))) return null;
      // Os mais usados primeiro; depois nomes mais curtos e padronizados por idade
      const pontos = nome.length + (nome.includes('age-standardized') ? -40 : 0) + (nome.includes('crude') ? 10 : 0) + (pt ? -200 : 0);
      return { codigo: i.IndicatorCode, nome: i.IndicatorName, nomePt: NOME_PT[i.IndicatorCode], pontos };
    })
    .filter(Boolean)
    .sort((a, b) => a.pontos - b.pontos)
    .slice(0, 40);
}

// Países e regiões que contêm o termo (sem acento); vazio = todos
export async function buscarLocais(termo, jaEscolhidos = []) {
  const todos = await carregarLocais();
  const t = semAcento(termo);
  return todos.filter((l) => !jaEscolhidos.includes(l.codigo) && (!t || semAcento(l.nome).includes(t)));
}

// ---------------------------------------------------------------------------
// Locais
// ---------------------------------------------------------------------------
let locais = null;
export async function carregarLocais() {
  if (!locais) {
    locais = chamar('DIMENSION/COUNTRY/DimensionValues').then((paises) => [
      ...REGIOES_OMS,
      ...paises
        .map((p) => ({ codigo: p.Code, tipo: 'COUNTRY', nome: nomePais(p.Code, p.Title) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    ]);
  }
  return locais;
}

// ---------------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------------
const NOMES_DIMENSAO = {
  SEX: 'Sexo', AGEGROUP: 'Faixa etária', RESIDENCEAREATYPE: 'Área de residência', WEALTHQUINTILE: 'Quintil de renda',
  EDUCATIONLEVEL: 'Escolaridade', WORLDBANKINCOMEGROUP: 'Renda (Banco Mundial)', ALCOHOLTYPE: 'Tipo de bebida',
};
const VALORES_DIMENSAO = {
  SEX_BTSX: 'Ambos os sexos', SEX_MLE: 'Homens', SEX_FMLE: 'Mulheres',
  RESIDENCEAREATYPE_URB: 'Urbana', RESIDENCEAREATYPE_RUR: 'Rural', RESIDENCEAREATYPE_TOTL: 'Total',
};

function rotuloDimensao(valor) {
  if (!valor) return '';
  if (VALORES_DIMENSAO[valor]) return VALORES_DIMENSAO[valor];
  const idade = valor.match(/^AGEGROUP_YEARS(\d+)-(\d+)$/);
  if (idade) return `${idade[1]}–${idade[2]} anos`;
  const mais = valor.match(/^AGEGROUP_YEARS(\d+)-?PLUS$/);
  if (mais) return `${mais[1]} anos ou mais`;
  return valor.replace(/^[A-Z]+_/, '').replace(/_/g, ' ').toLowerCase();
}

// Busca o indicador para os locais escolhidos e devolve uma tabela (linhas e colunas)
// pronta para o modo "valores já calculados".
export async function buscarDados(codigoIndicador, locaisEscolhidos) {
  const filtros = locaisEscolhidos.map((l) => (l.tipo === 'GLOBAL' ? "SpatialDimType eq 'GLOBAL'" : `SpatialDim eq '${l.codigo}'`));
  const linhas = await chamar(codigoIndicador, { $filter: filtros.join(' or ') });
  const nomes = new Map(locaisEscolhidos.map((l) => [l.tipo === 'GLOBAL' ? 'GLOBAL' : l.codigo, l.nome]));
  const validas = linhas.filter((l) => Number.isFinite(l.NumericValue));
  if (!validas.length) return { tabela: [], total: 0 };

  // Dimensões que aparecem nos dados (sexo, faixa etária…)
  const dims = ['Dim1', 'Dim2', 'Dim3'].filter((d) => validas.some((l) => l[d]));
  const tipoDim = (d) => validas.find((l) => l[`${d}Type`])?.[`${d}Type`];
  const temIC = validas.some((l) => Number.isFinite(l.Low) && Number.isFinite(l.High));
  const cabecalho = [
    'País ou região',
    ...dims.map((d) => NOMES_DIMENSAO[tipoDim(d)] || String(tipoDim(d) || d).toLowerCase()),
    'Ano', 'Valor', ...(temIC ? ['Valor limite inferior', 'Valor limite superior'] : []),
  ];
  const corpo = validas
    .map((l) => [
      nomes.get(l.SpatialDimType === 'GLOBAL' ? 'GLOBAL' : l.SpatialDim) || l.SpatialDim,
      ...dims.map((d) => rotuloDimensao(l[d])),
      String(l.TimeDim ?? ''),
      String(l.NumericValue),
      ...(temIC ? [Number.isFinite(l.Low) ? String(l.Low) : '', Number.isFinite(l.High) ? String(l.High) : ''] : []),
    ])
    .sort((a, b) => a.join('|').localeCompare(b.join('|'), 'pt-BR', { numeric: true }));
  return { tabela: [cabecalho, ...corpo], total: corpo.length };
}
