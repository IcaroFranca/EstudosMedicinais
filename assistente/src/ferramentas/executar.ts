// Executa no navegador as ferramentas que o Claude pedir. Cada ferramenta devolve:
// - resultado: o que volta para o Claude (compacto, só o necessário para ele explicar);
// - cartao: o que a tela desenha para o aluno (tabela, gráfico).
import { carregarFormulario, tabular, sistemaDaTabela } from '../../../epifacil/js/tabnet.js';
import { lerTextoCSV, interpretarTabela, registrosDoFormatoLongo, consolidar, preencherPopulacao } from '../../../epifacil/js/dados.js';
import { identificarLocal, semAcento } from '../../../epifacil/js/referencias.js';
import { NOMES } from './definicoes.ts';
import { rodarR, rVetor } from './r.ts';
import type { Cartao, Registro, ResultadoTendencia } from '../tipos.ts';

type Opcao = { valor: string; rotulo: string };
type Formulario = {
  def: string; titulo: string; linha: Opcao[]; coluna: Opcao[]; incremento: Opcao[]; arquivos: Opcao[]; filtros: string[];
};
type Conjunto = { titulo: string; descricao: string; sistema: string; registros: Registro[] };

export type Saida = { resultado: unknown; cartao?: Cartao; resumo: string };

export class ErroFerramenta extends Error {}

const formularios = new Map<string, Formulario>();
const conjuntos = new Map<string, Conjunto>();

// ---------------------------------------------------------------------------
// Validação das entradas (o Claude pode mandar algo fora do esperado)
// ---------------------------------------------------------------------------
type Entrada = Record<string, unknown>;
function texto(e: Entrada, campo: string): string {
  const v = e[campo];
  if (typeof v !== 'string' || !v.trim()) throw new ErroFerramenta(`O campo "${campo}" precisa ser um texto.`);
  return v.trim();
}
function listaDeTextos(e: Entrada, campo: string, obrigatorio: boolean): string[] | undefined {
  const v = e[campo];
  if (v === undefined && !obrigatorio) return undefined;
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

// ---------------------------------------------------------------------------
// ver_opcoes_tabnet
// ---------------------------------------------------------------------------
async function verOpcoes(e: Entrada): Promise<Saida> {
  const f = await formulario(def(e));
  const simples = (lista: Opcao[]) => lista.filter((o) => o.valor).map((o) => ({ valor: o.valor, rotulo: o.rotulo }));
  return {
    resumo: `Formulário do TabNet: ${f.titulo}`,
    resultado: {
      titulo: f.titulo,
      linha: simples(f.linha),
      coluna: simples(f.coluna),
      incremento: simples(f.incremento),
      anos: simples(f.arquivos),
    },
  };
}

// ---------------------------------------------------------------------------
// buscar_tabnet
// ---------------------------------------------------------------------------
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

async function buscar(e: Entrada): Promise<Saida> {
  const d = def(e);
  const f = await formulario(d);
  const linha = escolher(f.linha, texto(e, 'linha'), 'linha');
  const coluna = escolher(f.coluna, texto(e, 'coluna'), 'coluna');
  const incremento = escolher(f.incremento, texto(e, 'incremento'), 'conteúdo');
  const arquivos = listaDeTextos(e, 'anos', true)!.map((a) => escolher(f.arquivos, a, 'ano'));
  if (!arquivos.length) throw new ErroFerramenta('Escolha pelo menos um ano.');

  const csv: string = await tabular(f, { linha: linha.valor, coluna: coluna.valor, incremento: incremento.valor, arquivos: arquivos.map((a) => a.valor) });
  const anosPedidos = new Set(arquivos.map((a) => (a.rotulo.match(/(19|20)\d{2}/) || [])[0]).filter(Boolean) as string[]);
  const tabela = filtrarColunasDeAno(lerTextoCSV(csv), anosPedidos);
  if (tabela.length < 2) throw new ErroFerramenta('O TabNet devolveu uma tabela vazia para essa combinação.');

  const tab = interpretarTabela(tabela);
  const descricao = `${incremento.rotulo} por ${linha.rotulo.toLowerCase()} e ${coluna.rotulo.toLowerCase()}`;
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

  const id = `c${conjuntos.size + 1}`;
  const sistema = sistemaDaTabela(d) as string;
  conjuntos.set(id, { titulo: f.titulo, descricao, sistema, registros });

  const locais = [...new Set(registros.map((r) => r.local))];
  const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
  const somar = (lista: Registro[]) => lista.reduce((s, r) => s + r.casos, 0);
  return {
    resumo: `TabNet: ${descricao}, ${anos[0]}–${anos[anos.length - 1]}`,
    resultado: {
      conjunto_id: id,
      tabela: f.titulo,
      sistema,
      conteudo: incremento.rotulo,
      linhas: linha.rotulo,
      anos,
      total_geral: somar(registros),
      total_por_ano: Object.fromEntries(anos.map((a) => [a, somar(registros.filter((r) => r.ano === a))])),
      total_por_local: Object.fromEntries(locais.map((l) => [l, somar(registros.filter((r) => r.local === l))])),
      linhas_descartadas: tab.ignorados,
    },
    cartao: { tipo: 'tabela_tabnet', titulo: f.titulo, descricao, sistema, registros },
  };
}

// ---------------------------------------------------------------------------
// analisar_tendencia
// ---------------------------------------------------------------------------
type ResumoPopulacao = { anosInterpolados: Set<number>; semPopulacao: Registro[]; locaisNaoReconhecidos: Set<string> };

async function tendencia(e: Entrada): Promise<Saida> {
  const id = texto(e, 'conjunto_id');
  const conjunto = conjuntos.get(id);
  if (!conjunto) throw new ErroFerramenta(`Não há conjunto "${id}" nesta conversa. Busque os dados no TabNet primeiro.`);
  const multiplicador = Number(e.multiplicador);
  if (![100, 1000, 10000, 100000].includes(multiplicador)) throw new ErroFerramenta('O multiplicador precisa ser 100, 1000, 10000 ou 100000.');
  const filtro = listaDeTextos(e, 'locais', false)?.map(semAcento);

  let registros = conjunto.registros.map((r) => ({ ...r }));
  if (filtro?.length) {
    registros = registros.filter((r) => filtro.includes(semAcento(r.local)));
    if (!registros.length) throw new ErroFerramenta('Nenhum dos locais pedidos está no conjunto.');
  }

  const pop = (await preencherPopulacao(registros)) as ResumoPopulacao;
  const avisos: string[] = [];
  if (pop.locaisNaoReconhecidos.size) {
    avisos.push(`Sem população do IBGE para: ${[...pop.locaisNaoReconhecidos].join(', ')} (só Brasil, regiões e UFs são reconhecidos).`);
  }
  const anosInterp = [...pop.anosInterpolados].sort((a, b) => a - b);
  if (anosInterp.length) avisos.push(`População interpolada entre os anos vizinhos em ${anosInterp.join(', ')} (o IBGE não publicou estimativa).`);
  const comPopulacao = registros.filter((r) => (r.populacao ?? 0) > 0);
  const semPop = registros.length - comPopulacao.length;
  if (semPop && !pop.locaisNaoReconhecidos.size) avisos.push(`${semPop} registro(s) ficaram de fora por falta de população (o IBGE tem estimativas a partir de 2001).`);
  if (!comPopulacao.length) throw new ErroFerramenta('Nenhum registro tem população para calcular a taxa.');
  for (const r of comPopulacao) r.taxa = (r.casos / r.populacao!) * multiplicador;

  const codigo = [
    'dados <- data.frame(',
    `  ano = ${rVetor(comPopulacao.map((r) => r.ano))},`,
    `  local = ${rVetor(comPopulacao.map((r) => r.local), true)},`,
    `  casos = ${rVetor(comPopulacao.map((r) => r.casos))},`,
    `  populacao = ${rVetor(comPopulacao.map((r) => r.populacao!))},`,
    '  stringsAsFactors = FALSE',
    ')',
    `taxas <- calcular_taxas(dados, multiplicador = ${multiplicador})`,
    'tendencia_por_local(taxas)',
  ].join('\n');
  const saidaR = (await rodarR(codigo)) as Record<string, Record<string, unknown>>;

  const resultados: ResultadoTendencia[] = Object.entries(saidaR || {}).map(([local, t]) => {
    const serie = comPopulacao.filter((r) => r.local === local).sort((a, b) => a.ano - b.ano);
    if (t.erro) return { local, erro: String(t.erro), serie };
    if (t.ajuste_zero) avisos.push(`${local}: há anos com taxa zero; para o logaritmo, somei metade da menor taxa positiva a todos os anos.`);
    return {
      local, serie,
      vpa: t.vpa as number, ic_inf: t.ic_inf as number, ic_sup: t.ic_sup as number, p: t.p as number,
      tendencia: t.tendencia as string, durbin_watson: t.durbin_watson as number,
      b0: t.b0 as number, b1: t.b1 as number, deslocamento: t.deslocamento as number,
    };
  });

  const arred = (v: number, casas: number) => (Number.isFinite(v) ? Number(v.toFixed(casas)) : null);
  const titulo = `${conjunto.titulo}: tendência da taxa por ${multiplicador.toLocaleString('pt-BR')} habitantes`;
  return {
    resumo: `Tendência (Prais-Winsten) de ${resultados.length} local(is)`,
    resultado: {
      multiplicador,
      metodo: 'Prais-Winsten com log10 da taxa; VPA = (-1 + 10^b1) × 100 (Antunes & Cardoso, 2015)',
      fonte_populacao: 'IBGE (estimativas e censos)',
      resultados: resultados.map((r) => (r.erro
        ? { local: r.local, erro: r.erro }
        : {
          local: r.local,
          periodo: `${r.serie[0].ano}–${r.serie[r.serie.length - 1].ano}`,
          taxa_inicial: arred(r.serie[0].taxa!, 2),
          taxa_final: arred(r.serie[r.serie.length - 1].taxa!, 2),
          vpa: arred(r.vpa!, 2), ic95: [arred(r.ic_inf!, 2), arred(r.ic_sup!, 2)], p: arred(r.p!, 4),
          tendencia: r.tendencia, durbin_watson: arred(r.durbin_watson!, 2),
        })),
      avisos,
    },
    cartao: { tipo: 'tendencia', titulo, multiplicador, resultados, avisos },
  };
}

// ---------------------------------------------------------------------------
const FUNCOES: Record<string, (e: Entrada) => Promise<Saida>> = {
  [NOMES.verOpcoes]: verOpcoes,
  [NOMES.buscar]: buscar,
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
