// Busca no TabNet do DATASUS (SINAN, SIM, SIH, SINASC…), pelo intermediário /api/tabnet.
// O TabNet devolve a tabulação em CSV (formato "prn"), o mesmo que a exportação manual.
import { cabecalhoDeLogin } from './sessao.js';

const PROXY = 'api/tabnet';

// Tabelas mais usadas (abrangência Brasil, com linhas por região, UF e município)
export const CATALOGO = [
  { def: 'sinannet/cnv/denguebbr.def', nome: 'Dengue (2014 em diante)', sistema: 'SINAN' },
  { def: 'sinannet/cnv/chikunbr.def', nome: 'Febre de chikungunya', sistema: 'SINAN' },
  { def: 'sinannet/cnv/zikabr.def', nome: 'Zika vírus', sistema: 'SINAN' },
  { def: 'sinannet/cnv/leishvbr.def', nome: 'Leishmaniose visceral', sistema: 'SINAN' },
  { def: 'sinannet/cnv/ltabr.def', nome: 'Leishmaniose tegumentar americana', sistema: 'SINAN' },
  { def: 'sinannet/cnv/hepabr.def', nome: 'Hepatites virais', sistema: 'SINAN' },
  { def: 'sinannet/cnv/meninbr.def', nome: 'Meningite', sistema: 'SINAN' },
  { def: 'sinannet/cnv/sifilisgestantebr.def', nome: 'Sífilis em gestante', sistema: 'SINAN' },
  { def: 'sinannet/cnv/sifilisbr.def', nome: 'Sífilis congênita', sistema: 'SINAN' },
  { def: 'sinannet/cnv/sifilisadquiridabr.def', nome: 'Sífilis adquirida', sistema: 'SINAN' },
  { def: 'sinannet/cnv/violebr.def', nome: 'Violência interpessoal / autoprovocada', sistema: 'SINAN' },
  { def: 'sinannet/cnv/animaisbr.def', nome: 'Acidente por animais peçonhentos', sistema: 'SINAN' },
  { def: 'sinannet/cnv/Intoxbr.def', nome: 'Intoxicação exógena', sistema: 'SINAN' },
  { def: 'sinannet/cnv/leptobr.def', nome: 'Leptospirose', sistema: 'SINAN' },
  { def: 'sinannet/cnv/malabr.def', nome: 'Malária', sistema: 'SINAN' },
  { def: 'sinannet/cnv/chagasbr.def', nome: 'Doença de Chagas aguda', sistema: 'SINAN' },
  { def: 'sinannet/cnv/coquebr.def', nome: 'Coqueluche', sistema: 'SINAN' },
  { def: 'sinannet/cnv/esquistobr.def', nome: 'Esquistossomose', sistema: 'SINAN' },
  { def: 'sinannet/cnv/toxogestacionalbr.def', nome: 'Toxoplasmose gestacional', sistema: 'SINAN' },
  { def: 'sinannet/cnv/varicelabr.def', nome: 'Varicela', sistema: 'SINAN' },
  { def: 'sim/cnv/obt10uf.def', nome: 'Óbitos gerais (CID-10, 1996 em diante)', sistema: 'SIM' },
  { def: 'sim/cnv/inf10uf.def', nome: 'Óbitos infantis', sistema: 'SIM' },
  { def: 'sim/cnv/mat10uf.def', nome: 'Óbitos maternos e de mulheres em idade fértil', sistema: 'SIM' },
  { def: 'sim/cnv/fet10uf.def', nome: 'Óbitos fetais', sistema: 'SIM' },
  { def: 'sih/cnv/nruf.def', nome: 'Internações hospitalares do SUS (por local de residência)', sistema: 'SIH/SUS' },
  { def: 'sih/cnv/niuf.def', nome: 'Internações hospitalares do SUS (por local de internação)', sistema: 'SIH/SUS' },
  { def: 'sinasc/cnv/nvuf.def', nome: 'Nascidos vivos', sistema: 'SINASC' },
];

// Valor da lista "Fonte dos dados" da etapa 2 para cada sistema
export const FONTE_POR_SISTEMA = {
  SINAN: 'Sistema de Informação de Agravos de Notificação (SINAN)',
  SIM: 'Sistema de Informações sobre Mortalidade (SIM)',
  'SIH/SUS': 'Sistema de Informações Hospitalares do SUS (SIH/SUS)',
  SINASC: 'Sistema de Informações sobre Nascidos Vivos (SINASC)',
};

export function sistemaDaTabela(def) {
  if (def.startsWith('sinannet/')) return 'SINAN';
  if (def.startsWith('sim/')) return 'SIM';
  if (def.startsWith('sih/')) return 'SIH/SUS';
  if (def.startsWith('sinasc/')) return 'SINASC';
  return '';
}

// Aceita o endereço completo de uma página do TabNet ("...deftohtm.exe?sinannet/cnv/denguebbr.def")
export function defDoEndereco(texto) {
  const m = String(texto).trim().match(/(?:deftohtm|tabcgi)\.exe\?([A-Za-z0-9_/.-]+\.def)/i)
    || String(texto).trim().match(/^([A-Za-z0-9_/.-]+\.def)$/);
  return m ? m[1] : null;
}

async function chamar(def, campos) {
  let resposta;
  try {
    const login = await cabecalhoDeLogin();
    resposta = await fetch(`${PROXY}?def=${encodeURIComponent(def)}`, campos
      ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...login }, body: JSON.stringify({ campos }) }
      : { headers: login });
  } catch {
    throw new Error('Não consegui falar com o servidor. A busca no TabNet funciona com "python servidor.py" ou no site publicado.');
  }
  const tipo = resposta.headers.get('content-type') || '';
  if (!tipo.includes('json')) {
    throw new Error('A busca no TabNet precisa do intermediário do servidor. Abra o site com "python servidor.py" (ou pelo site publicado na Vercel).');
  }
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro ? `O TabNet não respondeu (${dados.erro}).` : `Erro ${resposta.status} no TabNet.`);
  return dados.html;
}

const limpar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

// Lê o formulário da tabela: título, opções de linha, coluna, conteúdo, períodos e filtros
export async function carregarFormulario(def) {
  const html = await chamar(def, null);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const opcoes = (nome) => [...(doc.querySelector(`select[name="${nome}"]`)?.options || [])]
    .map((o) => ({ valor: o.value, rotulo: limpar(o.textContent), selecionado: o.selected }));
  const linha = opcoes('Linha');
  if (!linha.length) throw new Error('Esse endereço não parece um formulário do TabNet.');
  const titulo = limpar(doc.querySelector('title')?.textContent).replace(/^TabNet[^:]*:\s*/i, '');
  const caixasFiltro = [...doc.querySelectorAll('select[name^="S"]')];
  const filtros = caixasFiltro.map((s) => s.name);
  // Filtros (Seleções disponíveis): nome do campo, rótulo e opções (sem "Todas as categorias")
  const selecoes = caixasFiltro.map((s) => ({
    nome: s.name,
    rotulo: limpar(doc.querySelector(`label[for="${s.id}"]`)?.textContent) || s.name.replace(/^S/, '').replace(/_/g, ' '),
    opcoes: [...s.options]
      .filter((o) => o.value !== 'TODAS_AS_CATEGORIAS__')
      .map((o) => ({ valor: o.value, rotulo: limpar(o.textContent) })),
  }));
  return {
    def,
    titulo,
    linha,
    coluna: opcoes('Coluna'),
    incremento: opcoes('Incremento'),
    arquivos: opcoes('Arquivos'),
    filtros,
    selecoes,
  };
}

// Faz a tabulação e devolve o texto CSV (separado por ";").
// filtros (opcional): { nomeDoFiltro: [valores] }; os filtros não informados ficam com todas as categorias.
export async function tabular(formulario, { linha, coluna, incremento, arquivos, filtros = {} }) {
  const campos = [
    ['Linha', linha],
    ['Coluna', coluna],
    ['Incremento', incremento],
    ...arquivos.map((a) => ['Arquivos', a]),
    ...formulario.filtros.flatMap((f) => (filtros[f]?.length
      ? filtros[f].map((v) => [f, v])
      : [[f, 'TODAS_AS_CATEGORIAS__']])),
    ['formato', 'prn'],
    ['mostre', 'Mostra'],
  ];
  const html = await chamar(formulario.def, campos);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const pre = doc.querySelector('pre');
  if (!pre) {
    const aviso = limpar(doc.body?.textContent).slice(0, 200);
    throw new Error(aviso ? `O TabNet não devolveu uma tabela: ${aviso}` : 'O TabNet não devolveu uma tabela.');
  }
  return pre.textContent.replace(/\r/g, '').trim();
}
