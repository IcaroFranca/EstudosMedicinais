// Planilha anexada no chat: lê com as mesmas funções do EpiFácil e guarda os dados na conversa.
// Para o Claude vai só um resumo (totais, séries de indicadores, nomes de colunas), nunca as linhas:
// uma planilha pode ter dados de pacientes.
import { lerArquivo, interpretarTabela, registrosDoFormatoLongo, consolidar, criarLeitorNumerico } from '../../../js/dados.js';
import { identificarLocal } from '../../../js/referencias.js';
import { registrarConjunto, resumoDoConjunto } from './executar.ts';
import type { Cartao, Conjunto, Registro } from '../tipos.ts';

export type PlanilhaLida = { nome: string; resumo: string; textoParaClaude: string; cartao?: Cartao };

type Aba = { nome: string; tabela: string[][] };
type Tabela = {
  formato: 'largo' | 'longo'; cabecalho: string[]; linhas: string[][]; inteiros?: boolean; ignorados: string[];
  sugestao: { ano: number; local: number; casos: number; populacao: number; idhm: number };
};

const LIMITE_BYTES = 15 * 1024 * 1024;
const nomeDoLocal = (bruto: string) => identificarLocal(bruto)?.nome || bruto;

// Primeira coluna numérica que não é ano nem local (para planilhas de valores prontos)
function colunaDeValor(tab: Tabela): number {
  const { ano, local } = tab.sugestao;
  return tab.cabecalho.findIndex((_, i) => {
    if (i === ano || i === local) return false;
    const ler = criarLeitorNumerico(tab.linhas.map((l) => l[i]));
    const numeros = tab.linhas.filter((l) => Number.isFinite(ler(l[i]))).length;
    return numeros >= tab.linhas.length * 0.8;
  });
}

export async function lerPlanilha(arquivo: File): Promise<PlanilhaLida> {
  if (arquivo.size > LIMITE_BYTES) throw new Error('A planilha passa de 15 MB. Use a aba "Análise ecológica" para arquivos grandes.');
  if (/\.xlsx?$/i.test(arquivo.name) && !(window as unknown as { XLSX?: unknown }).XLSX) {
    throw new Error('O leitor de Excel ainda está carregando. Tente de novo em alguns segundos.');
  }
  const { abas } = (await lerArquivo(arquivo)) as { abas: Aba[] };
  if (!abas.length) throw new Error('A planilha está vazia.');
  // Usa a aba com mais linhas
  const aba = abas.reduce((a, b) => (b.tabela.length > a.tabela.length ? b : a));
  const tab = interpretarTabela(aba.tabela) as Tabela;
  const nome = arquivo.name;
  const sug = tab.sugestao;

  let conjunto: Conjunto | null = null;
  // 1. Locais × anos com contagens (como a exportação do TabNet)
  if (tab.formato === 'largo' && tab.cabecalho.length === 3) {
    const registros = (consolidar(registrosDoFormatoLongo(tab, { local: 0, ano: 1, casos: 2, populacao: -1, idhm: -1 })) as Registro[])
      .map((r) => ({ ...r, local: nomeDoLocal(r.local) }));
    conjunto = { titulo: nome, descricao: 'Planilha com locais nas linhas e anos nas colunas', origem: 'planilha', valores: tab.inteiros ? 'contagem' : 'valor', registros };
  } else if (tab.formato === 'longo' && sug.ano >= 0) {
    // 2. Uma linha por ano (e local): casos, com ou sem população; ou um indicador pronto
    const iValor = sug.casos >= 0 ? sug.casos : colunaDeValor(tab);
    if (iValor >= 0) {
      const registros = (consolidar(registrosDoFormatoLongo(tab, { ano: sug.ano, local: sug.local, casos: iValor, populacao: sug.populacao, idhm: -1 })) as Registro[])
        .map((r) => ({ ...r, local: nomeDoLocal(r.local) }));
      const inteiros = registros.every((r) => Number.isInteger(r.casos));
      const contagem = sug.casos >= 0 && inteiros;
      if (registros.length) {
        conjunto = {
          titulo: nome,
          descricao: `Coluna "${tab.cabecalho[iValor]}"${sug.populacao >= 0 ? `, população em "${tab.cabecalho[sug.populacao]}"` : ''}`,
          origem: 'planilha',
          valores: contagem ? 'contagem' : 'valor',
          registros,
        };
      }
    }
  }

  if (conjunto && conjunto.registros.length) {
    const id = registrarConjunto(conjunto);
    const anos = [...new Set(conjunto.registros.map((r) => r.ano))].sort((a, b) => a - b);
    const resumo = `Planilha "${nome}": ${conjunto.valores === 'contagem' ? 'contagens' : 'valores prontos'}, ${anos[0]}–${anos[anos.length - 1]}`;
    return {
      nome,
      resumo,
      textoParaClaude: `[Planilha anexada pelo aluno, já guardada nesta conversa. Resumo (as linhas não foram enviadas):]\n${JSON.stringify({
        arquivo: nome, aba: aba.nome, ...resumoDoConjunto(id, conjunto),
        tem_populacao_na_planilha: conjunto.registros.some((r) => Number.isFinite(r.populacao)),
        linhas_descartadas: tab.ignorados,
      })}`,
      cartao: { tipo: 'tabela_series', titulo: nome, descricao: conjunto.descricao, valores: conjunto.valores, registros: conjunto.registros },
    };
  }

  // 3. Formato que o chat não lê sozinho (por exemplo, uma linha por paciente): manda só os nomes das colunas
  const colunas = tab.cabecalho.filter(Boolean).map(String);
  return {
    nome,
    resumo: `Planilha "${nome}": ${tab.linhas.length} linha(s), formato não reconhecido`,
    textoParaClaude: `[Planilha anexada pelo aluno, mas o chat não reconheceu o formato (não é uma série por ano). As linhas não foram enviadas. Só os metadados:]\n${JSON.stringify({
      arquivo: nome, aba: aba.nome, numero_de_linhas: tab.linhas.length, colunas,
      orientacao: 'Explique o que dá para fazer. Para planilhas com uma linha por caso ou por pessoa (comparação de grupos, contagem por ano), indique a aba "Análise ecológica" do EpiFácil, que faz isso passo a passo.',
    })}`,
    cartao: { tipo: 'colunas', titulo: nome, descricao: `${tab.linhas.length} linha(s). Formato não reconhecido pelo chat; estas são as colunas.`, colunas },
  };
}
