// Executa no navegador as ferramentas que o Claude pedir. Cada ferramenta devolve:
// - resultado: o que volta para o Claude (compacto, só o necessário para ele explicar);
// - cartao: o que a tela desenha para o aluno (tabela, gráfico).
import { carregarFormulario, tabular, sistemaDaTabela } from '../../../js/tabnet.js';
import { lerTextoCSV, interpretarTabela, registrosDoFormatoLongo, consolidar, preencherPopulacao } from '../../../js/dados.js';
import { identificarLocal, semAcento } from '../../../js/referencias.js';
import { buscarIndicadores, carregarIndicadores, carregarLocais, buscarDados } from '../../../js/oms.js';
import { NOMES } from './definicoes.ts';
import { rodarR, rVetor } from './r.ts';
import type { Cartao, Conjunto, Registro, ResultadoTendencia } from '../tipos.ts';

type Opcao = { valor: string; rotulo: string };
type Selecao = { nome: string; rotulo: string; opcoes: Opcao[] };
type Formulario = {
  def: string; titulo: string; linha: Opcao[]; coluna: Opcao[]; incremento: Opcao[]; arquivos: Opcao[];
  filtros: string[]; selecoes: Selecao[];
};

export type Saida = { resultado: unknown; cartao?: Cartao; resumo: string };

export class ErroFerramenta extends Error {}

const formularios = new Map<string, Formulario>();
const conjuntos = new Map<string, Conjunto>();

// Guarda dados (do TabNet, da OMS ou de uma planilha) e devolve o id que o Claude usa nas análises
export function registrarConjunto(conjunto: Conjunto): string {
  const id = `c${conjuntos.size + 1}`;
  conjuntos.set(id, conjunto);
  return id;
}

export function limparConjuntos() {
  conjuntos.clear();
}

const somar = (lista: Registro[]) => lista.reduce((s, r) => s + r.casos, 0);
const arred = (v: number | undefined, casas: number) => (Number.isFinite(v) ? Number((v as number).toFixed(casas)) : null);

// Resumo de um conjunto para o Claude: totais (contagens) ou a série de valores (indicadores prontos)
export function resumoDoConjunto(id: string, c: Conjunto) {
  const locais = [...new Set(c.registros.map((r) => r.local))];
  const anos = [...new Set(c.registros.map((r) => r.ano))].sort((a, b) => a - b);
  const base = { conjunto_id: id, titulo: c.titulo, origem: c.origem, descricao: c.descricao, valores: c.valores, anos };
  if (c.valores === 'contagem') {
    return {
      ...base,
      total_geral: somar(c.registros),
      total_por_ano: Object.fromEntries(anos.map((a) => [a, somar(c.registros.filter((r) => r.ano === a))])),
      total_por_local: Object.fromEntries(locais.slice(0, 60).map((l) => [l, somar(c.registros.filter((r) => r.local === l))])),
      ...(locais.length > 60 ? { aviso: `Há ${locais.length} locais; mostrei os totais dos 60 primeiros.` } : {}),
    };
  }
  return {
    ...base,
    unidade: c.unidade,
    series: Object.fromEntries(locais.slice(0, 20).map((l) => [
      l,
      Object.fromEntries(c.registros.filter((r) => r.local === l).sort((a, b) => a.ano - b.ano).map((r) => [r.ano, arred(r.casos, 2)])),
    ])),
    ...(locais.length > 20 ? { aviso: `Há ${locais.length} séries; mostrei as 20 primeiras.` } : {}),
  };
}

// ---------------------------------------------------------------------------
// Validação das entradas (o Claude pode mandar algo fora do esperado)
// ---------------------------------------------------------------------------
type Entrada = Record<string, unknown>;
function texto(e: Entrada, campo: string): string {
  const v = e[campo];
  if (typeof v !== 'string' || !v.trim()) throw new ErroFerramenta(`O campo "${campo}" precisa ser um texto.`);
  return v.trim();
}
function textoOpcional(e: Entrada, campo: string): string | undefined {
  return e[campo] === undefined || e[campo] === null || e[campo] === '' ? undefined : texto(e, campo);
}
function listaDeTextos(e: Entrada, campo: string, obrigatorio: boolean): string[] | undefined {
  const v = e[campo];
  if ((v === undefined || v === null) && !obrigatorio) return undefined;
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new ErroFerramenta(`O campo "${campo}" precisa ser uma lista de textos.`);
  return v as string[];
}
function def(e: Entrada) {
  const d = texto(e, 'def');
  if (!/^[A-Za-z0-9_/.-]+\.def$/.test(d)) throw new ErroFerramenta('O caminho da tabela precisa terminar em .def, como "sim/cnv/obt10uf.def".');
  return d;
}

async function formulario(d: string): Promise<Formulario> {
  if (!formularios.has(d)) formularios.set(d, (await carregarFormulario(d)) as Formulario);
  return formularios.get(d)!;
}

const nomeDoLocal = (bruto: string) => identificarLocal(bruto)?.nome || bruto;
const simples = (lista: Opcao[]) => lista.filter((o) => o.valor).map((o) => ({ valor: o.valor, rotulo: o.rotulo }));

function acharSelecao(f: Formulario, nome: string): Selecao {
  const s = f.selecoes.find((x) => x.nome === nome) || f.selecoes.find((x) => semAcento(x.rotulo) === semAcento(nome));
  if (!s) throw new ErroFerramenta(`"${nome}" não é um filtro desta tabela. Use ver_opcoes_tabnet para ver os filtros.`);
  return s;
}

// ---------------------------------------------------------------------------
// TabNet
// ---------------------------------------------------------------------------
async function verOpcoes(e: Entrada): Promise<Saida> {
  const f = await formulario(def(e));
  return {
    resumo: `Formulário do TabNet: ${f.titulo}`,
    resultado: {
      titulo: f.titulo,
      linha: simples(f.linha),
      coluna: simples(f.coluna),
      incremento: simples(f.incremento),
      anos: simples(f.arquivos),
      // Filtros com poucas opções vêm completos; os grandes (como Categoria CID-10) se buscam com buscar_opcoes_filtro_tabnet
      filtros: f.selecoes.map((s) => ({
        filtro: s.nome,
        rotulo: s.rotulo,
        total_opcoes: s.opcoes.length,
        ...(s.opcoes.length <= 30 ? { opcoes: s.opcoes } : { exemplos: s.opcoes.slice(0, 5) }),
      })),
    },
  };
}

async function buscarOpcoesFiltro(e: Entrada): Promise<Saida> {
  const f = await formulario(def(e));
  const s = acharSelecao(f, texto(e, 'filtro'));
  const palavras = semAcento(texto(e, 'termo')).split(/\s+/).filter(Boolean);
  const achadas = s.opcoes.filter((o) => palavras.every((p) => semAcento(o.rotulo).includes(p))).slice(0, 25);
  return {
    resumo: `Filtro "${s.rotulo}": ${achadas.length} opção(ões) para "${texto(e, 'termo')}"`,
    resultado: { filtro: s.nome, rotulo: s.rotulo, opcoes: achadas, ...(achadas.length ? {} : { aviso: 'Nada encontrado. Tente outro termo (por exemplo, o código CID, como E66).' }) },
  };
}

// Tira colunas de anos que não foram pedidos (o TabNet às vezes devolve anos parciais)
function filtrarColunasDeAno(tabela: string[][], anos: Set<string>) {
  if (!anos.size || !tabela.length) return tabela;
  const cab = tabela[0];
  const colunasAno = cab.map((c, i) => (/^(19|20)\d{2}$/.test(String(c).trim()) ? i : -1)).filter((i) => i >= 0);
  if (colunasAno.length < 2) return tabela;
  const manter = cab.map((c, i) => !colunasAno.includes(i) || anos.has(String(c).trim()));
  return tabela.map((linha) => linha.filter((_, i) => manter[i]));
}

function escolher(lista: Opcao[], valor: string, campo: string): Opcao {
  const o = lista.find((x) => x.valor === valor) || lista.find((x) => semAcento(x.rotulo) === semAcento(valor));
  if (!o) throw new ErroFerramenta(`"${valor}" não é uma opção de ${campo} desta tabela. Use ver_opcoes_tabnet para ver as opções.`);
  return o;
}

async function buscarTabnet(e: Entrada): Promise<Saida> {
  const d = def(e);
  const f = await formulario(d);
  const linha = escolher(f.linha, texto(e, 'linha'), 'linha');
  const coluna = escolher(f.coluna, texto(e, 'coluna'), 'coluna');
  const incremento = escolher(f.incremento, texto(e, 'incremento'), 'conteúdo');
  const arquivos = listaDeTextos(e, 'anos', true)!.map((a) => escolher(f.arquivos, a, 'ano'));
  if (!arquivos.length) throw new ErroFerramenta('Escolha pelo menos um ano.');

  // Filtros: [{ filtro, valores }]
  const filtrosPedidos = Array.isArray(e.filtros) ? e.filtros : [];
  const filtros: Record<string, string[]> = {};
  const descricaoFiltros: string[] = [];
  for (const item of filtrosPedidos) {
    const fi = (item || {}) as Entrada;
    const s = acharSelecao(f, texto(fi, 'filtro'));
    const valores = listaDeTextos(fi, 'valores', true)!.map((v) => escolher(s.opcoes, v, `filtro "${s.rotulo}"`));
    if (!valores.length) continue;
    filtros[s.nome] = valores.map((v) => v.valor);
    descricaoFiltros.push(`${s.rotulo}: ${valores.map((v) => v.rotulo).join(', ')}`);
  }

  const csv: string = await tabular(f, { linha: linha.valor, coluna: coluna.valor, incremento: incremento.valor, arquivos: arquivos.map((a) => a.valor), filtros });
  const anosPedidos = new Set(arquivos.map((a) => (a.rotulo.match(/(19|20)\d{2}/) || [])[0]).filter(Boolean) as string[]);
  const tabela = filtrarColunasDeAno(lerTextoCSV(csv), anosPedidos);
  if (tabela.length < 2) throw new ErroFerramenta('O TabNet devolveu uma tabela vazia para essa combinação.');

  const tab = interpretarTabela(tabela);
  const descricao = `${incremento.rotulo} por ${linha.rotulo.toLowerCase()} e ${coluna.rotulo.toLowerCase()}`
    + (descricaoFiltros.length ? ` (${descricaoFiltros.join('; ')})` : '');
  if (!(tab.formato === 'largo' && tab.inteiros && tab.cabecalho.length === 3)) {
    // Coluna que não é ano: devolve a tabela como veio, para o Claude descrever
    return {
      resumo: `TabNet: ${descricao} (sem série por ano)`,
      resultado: {
        aviso: 'A coluna escolhida não é o ano, então estes dados não servem para analisar tendência. Para tendência, busque de novo com a coluna de ano.',
        tabela: tabela.slice(0, 40).map((l) => l.join(' ; ')),
      },
      cartao: { tipo: 'tabela_bruta', titulo: f.titulo, descricao, linhas: tabela.slice(0, 60) },
    };
  }

  const registros = (consolidar(registrosDoFormatoLongo(tab, { local: 0, ano: 1, casos: 2, populacao: -1, idhm: -1 })) as Registro[])
    .map((r) => ({ ...r, local: nomeDoLocal(r.local) }));
  if (!registros.length) throw new ErroFerramenta('Não encontrei números na tabela do TabNet.');

  const conjunto: Conjunto = { titulo: f.titulo, descricao, origem: sistemaDaTabela(d) as string, valores: 'contagem', registros };
  const id = registrarConjunto(conjunto);
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  return {
    resumo: `TabNet: ${descricao}, ${anos[0]}–${anos[anos.length - 1]}`,
    resultado: { ...resumoDoConjunto(id, conjunto), linhas_descartadas: tab.ignorados },
    cartao: { tipo: 'tabela_series', titulo: f.titulo, descricao, valores: 'contagem', registros },
  };
}

// ---------------------------------------------------------------------------
// OMS (Global Health Observatory)
// ---------------------------------------------------------------------------
type ResultadoIndicador = { codigo: string; nome: string; nomePt?: string };

async function buscarIndicadorOms(e: Entrada): Promise<Saida> {
  const termo = texto(e, 'termo');
  const achados = ((await buscarIndicadores(termo)) as ResultadoIndicador[]).slice(0, 15);
  return {
    resumo: `OMS: ${achados.length} indicador(es) para "${termo}"`,
    resultado: {
      indicadores: achados.map((i) => ({ codigo: i.codigo, nome: i.nome, ...(i.nomePt ? { nome_pt: i.nomePt } : {}) })),
      ...(achados.length ? {} : { aviso: 'Nada encontrado. Tente termos em inglês ou mais curtos (por exemplo, "obesity").' }),
    },
  };
}

type LocalOms = { codigo: string; tipo: string; nome: string };

async function buscarDadosOms(e: Entrada): Promise<Saida> {
  const codigo = texto(e, 'codigo');
  if (!/^[A-Za-z0-9_]+$/.test(codigo)) throw new ErroFerramenta('Código de indicador inválido.');
  const pedidos = listaDeTextos(e, 'locais', false) ?? ['BRA'];
  const sexo = (textoOpcional(e, 'sexo') || 'ambos').toLowerCase();

  const todos = (await carregarLocais()) as LocalOms[];
  const locais = pedidos.map((p) => {
    const l = todos.find((x) => x.codigo === p.toUpperCase()) || todos.find((x) => semAcento(x.nome) === semAcento(p));
    if (!l) throw new ErroFerramenta(`Não reconheci o local "${p}". Use o código de 3 letras do país (BRA, ARG…), GLOBAL ou uma região da OMS (AMR…).`);
    return l;
  });

  const { tabela } = (await buscarDados(codigo, locais)) as { tabela: string[][] };
  if (!tabela.length) throw new ErroFerramenta('A OMS não tem dados desse indicador para esses locais.');
  const [cab, ...corpo] = tabela;
  const iAno = cab.indexOf('Ano');
  const iValor = cab.indexOf('Valor');
  const iInf = cab.indexOf('Valor limite inferior');
  const iSup = cab.indexOf('Valor limite superior');
  const iSexo = cab.indexOf('Sexo');
  const dims = cab.slice(1, iAno).map((nome, k) => ({ nome, i: k + 1 })).filter((d) => d.i !== iSexo);

  const rotuloSexo = { ambos: 'Ambos os sexos', homens: 'Homens', mulheres: 'Mulheres' } as Record<string, string>;
  const linhas = corpo.filter((l) => iSexo < 0 || sexo === 'todos' || l[iSexo] === rotuloSexo[sexo]);
  if (!linhas.length) throw new ErroFerramenta(`Não há dados para o sexo "${sexo}" nesse indicador.`);

  const registros: Registro[] = linhas.map((l) => ({
    local: [l[0], ...(iSexo >= 0 && sexo === 'todos' ? [l[iSexo]] : []), ...dims.map((d) => l[d.i])].filter(Boolean).join(' – '),
    ano: Number(l[iAno]),
    casos: Number(l[iValor]),
    ...(iInf >= 0 && l[iInf] !== '' ? { ic_inf: Number(l[iInf]), ic_sup: Number(l[iSup]) } : {}),
  })).filter((r) => Number.isFinite(r.ano) && Number.isFinite(r.casos))
    .sort((a, b) => a.local.localeCompare(b.local, 'pt-BR') || a.ano - b.ano);

  const lista = (await carregarIndicadores()) as { IndicatorCode: string; IndicatorName: string }[];
  const nome = lista.find((i) => i.IndicatorCode === codigo)?.IndicatorName || codigo;
  const descricao = `OMS, Global Health Observatory${iSexo >= 0 && sexo !== 'todos' ? ` · ${rotuloSexo[sexo] || sexo}` : ''}`;
  const conjunto: Conjunto = { titulo: nome, descricao, origem: 'OMS', valores: 'valor', registros };
  const id = registrarConjunto(conjunto);
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  return {
    resumo: `OMS: ${nome}, ${anos[0]}–${anos[anos.length - 1]}`,
    resultado: { ...resumoDoConjunto(id, conjunto), codigo, ultimo_ano_disponivel: anos[anos.length - 1] },
    cartao: { tipo: 'tabela_series', titulo: nome, descricao, valores: 'valor', registros },
  };
}

// ---------------------------------------------------------------------------
// Tendência (Prais-Winsten no R)
// ---------------------------------------------------------------------------
type ResumoPopulacao = { anosInterpolados: Set<number>; semPopulacao: Registro[]; locaisNaoReconhecidos: Set<string> };

async function tendencia(e: Entrada): Promise<Saida> {
  const id = texto(e, 'conjunto_id');
  const conjunto = conjuntos.get(id);
  if (!conjunto) throw new ErroFerramenta(`Não há conjunto "${id}" nesta conversa. Busque os dados primeiro (TabNet, OMS ou planilha).`);
  const filtro = listaDeTextos(e, 'locais', false)?.map(semAcento);

  let registros = conjunto.registros.map((r) => ({ ...r }));
  if (filtro?.length) {
    registros = registros.filter((r) => filtro.includes(semAcento(r.local)));
    if (!registros.length) throw new ErroFerramenta('Nenhum dos locais pedidos está no conjunto.');
  }
  // Recorte de anos (opcional)
  const anoInicio = e.ano_inicio === undefined || e.ano_inicio === null ? -Infinity : Number(e.ano_inicio);
  const anoFim = e.ano_fim === undefined || e.ano_fim === null ? Infinity : Number(e.ano_fim);
  if (Number.isNaN(anoInicio) || Number.isNaN(anoFim)) throw new ErroFerramenta('ano_inicio e ano_fim precisam ser anos, como 2015.');
  registros = registros.filter((r) => r.ano >= anoInicio && r.ano <= anoFim);
  if (!registros.length) throw new ErroFerramenta('Não há dados nesse período.');

  const avisos: string[] = [];
  let rotuloY: string;
  let comTaxa: Registro[];
  let multiplicador: number | null = null;

  if (conjunto.valores === 'contagem') {
    multiplicador = Number(e.multiplicador ?? 100000);
    if (![100, 1000, 10000, 100000].includes(multiplicador)) throw new ErroFerramenta('O multiplicador precisa ser 100, 1000, 10000 ou 100000.');
    const pop = (await preencherPopulacao(registros)) as ResumoPopulacao;
    if (pop.locaisNaoReconhecidos.size) {
      avisos.push(`Sem população do IBGE para: ${[...pop.locaisNaoReconhecidos].join(', ')} (só Brasil, regiões e UFs são reconhecidos; para outros locais, a planilha precisa ter uma coluna de população).`);
    }
    const anosInterp = [...pop.anosInterpolados].sort((a, b) => a - b);
    if (anosInterp.length) avisos.push(`População interpolada entre os anos vizinhos em ${anosInterp.join(', ')} (o IBGE não publicou estimativa).`);
    comTaxa = registros.filter((r) => (r.populacao ?? 0) > 0);
    const semPop = registros.length - comTaxa.length;
    if (semPop && !pop.locaisNaoReconhecidos.size) avisos.push(`${semPop} registro(s) ficaram de fora por falta de população (o IBGE tem estimativas a partir de 2001).`);
    if (!comTaxa.length) throw new ErroFerramenta('Nenhum registro tem população para calcular a taxa.');
    for (const r of comTaxa) r.taxa = (r.casos / r.populacao!) * multiplicador;
    rotuloY = `Taxa por ${multiplicador.toLocaleString('pt-BR')} hab.`;
  } else {
    // Valores prontos (prevalência, taxa já calculada): a tendência é do próprio valor
    comTaxa = registros.map((r) => ({ ...r, taxa: r.casos }));
    rotuloY = conjunto.unidade ? `Valor (${conjunto.unidade})` : 'Valor do indicador';
  }

  const codigo = [
    'taxas <- data.frame(',
    `  ano = ${rVetor(comTaxa.map((r) => r.ano))},`,
    `  local = ${rVetor(comTaxa.map((r) => r.local), true)},`,
    `  taxa = ${rVetor(comTaxa.map((r) => r.taxa!))},`,
    '  stringsAsFactors = FALSE',
    ')',
    'taxas <- taxas[order(taxas$local, taxas$ano), ]',
    'tendencia_por_local(taxas)',
  ].join('\n');
  const saidaR = (await rodarR(codigo)) as Record<string, Record<string, unknown>>;

  const resultados: ResultadoTendencia[] = Object.entries(saidaR || {}).map(([local, t]) => {
    const serie = comTaxa.filter((r) => r.local === local).sort((a, b) => a.ano - b.ano);
    if (t.erro) return { local, erro: String(t.erro), serie };
    if (t.ajuste_zero) avisos.push(`${local}: há anos com valor zero; para o logaritmo, somei metade do menor valor positivo a todos os anos.`);
    return {
      local, serie,
      vpa: t.vpa as number, ic_inf: t.ic_inf as number, ic_sup: t.ic_sup as number, p: t.p as number,
      tendencia: t.tendencia as string, durbin_watson: t.durbin_watson as number,
      b0: t.b0 as number, b1: t.b1 as number, deslocamento: t.deslocamento as number,
    };
  });

  const titulo = multiplicador
    ? `${conjunto.titulo}: tendência da taxa por ${multiplicador.toLocaleString('pt-BR')} habitantes`
    : `${conjunto.titulo}: tendência`;
  return {
    resumo: `Tendência (Prais-Winsten) de ${resultados.length} série(s)`,
    resultado: {
      ...(multiplicador ? { multiplicador, fonte_populacao: 'IBGE (estimativas e censos)' } : { valores: 'indicador pronto (sem população)' }),
      metodo: 'Prais-Winsten com log10 do indicador; VPA = (-1 + 10^b1) × 100 (Antunes & Cardoso, 2015)',
      nota_durbin_watson: 'Calculado nos resíduos depois da correção de Prais-Winsten. Perto de 2 = não sobrou autocorrelação; bem abaixo de 2 = ainda sobra alguma.',
      resultados: resultados.map((r) => (r.erro
        ? { local: r.local, erro: r.erro }
        : {
          local: r.local,
          periodo: `${r.serie[0].ano}–${r.serie[r.serie.length - 1].ano}`,
          valor_inicial: arred(r.serie[0].taxa, 2),
          valor_final: arred(r.serie[r.serie.length - 1].taxa, 2),
          vpa: arred(r.vpa, 2), ic95: [arred(r.ic_inf, 2), arred(r.ic_sup, 2)], p: arred(r.p, 4),
          tendencia: r.tendencia,
          durbin_watson_apos_correcao: arred(r.durbin_watson, 2),
        })),
      avisos,
    },
    cartao: { tipo: 'tendencia', titulo, rotuloY, resultados, avisos },
  };
}

// ---------------------------------------------------------------------------
const FUNCOES: Record<string, (e: Entrada) => Promise<Saida>> = {
  [NOMES.verOpcoes]: verOpcoes,
  [NOMES.opcoesFiltro]: buscarOpcoesFiltro,
  [NOMES.buscar]: buscarTabnet,
  [NOMES.indicadorOms]: buscarIndicadorOms,
  [NOMES.dadosOms]: buscarDadosOms,
  [NOMES.tendencia]: tendencia,
};

export async function executarFerramenta(nome: string, entrada: unknown): Promise<Saida> {
  const funcao = FUNCOES[nome];
  if (!funcao) throw new ErroFerramenta(`Ferramenta desconhecida: ${nome}`);
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new ErroFerramenta('Entrada inválida.');
  return funcao(entrada as Entrada);
}

// Para testar no console do navegador durante o desenvolvimento
if (import.meta.env.DEV) (window as unknown as { ferramentas: unknown }).ferramentas = { executarFerramenta };
