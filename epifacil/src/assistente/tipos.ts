import type Anthropic from '@anthropic-ai/sdk';

// casos: número de casos (contagem) ou o próprio valor do indicador (prevalência, taxa pronta)
export type Registro = { ano: number; local: string; casos: number; populacao?: number; taxa?: number; ic_inf?: number; ic_sup?: number };

// Dados guardados na conversa (do TabNet, da OMS ou de uma planilha)
export type Conjunto = {
  titulo: string;
  descricao: string;
  origem: string;                    // "SINAN", "OMS", "planilha"…
  valores: 'contagem' | 'valor';     // contagem: vira taxa com a população do IBGE; valor: já é o indicador
  unidade?: string;                  // para valores prontos, ex.: "%"
  registros: Registro[];
};

export type ResultadoTendencia = {
  local: string;
  serie: Registro[];
  erro?: string;
  vpa?: number; ic_inf?: number; ic_sup?: number; p?: number;
  tendencia?: string; durbin_watson?: number;
  b0?: number; b1?: number; deslocamento?: number;
};

export type Cartao =
  | { tipo: 'tabela_series'; titulo: string; descricao: string; valores: 'contagem' | 'valor'; unidade?: string; registros: Registro[] }
  | { tipo: 'tabela_bruta'; titulo: string; descricao: string; linhas: string[][] }
  | { tipo: 'colunas'; titulo: string; descricao: string; colunas: string[] }
  | { tipo: 'tendencia'; titulo: string; rotuloY: string; resultados: ResultadoTendencia[]; avisos: string[] };

// O que a tela mostra (o histórico enviado à API fica à parte, no formato da API)
export type Item =
  | { id: number; tipo: 'usuario'; texto: string; anexo?: string }
  | { id: number; tipo: 'assistente'; texto: string; escrevendo: boolean }
  | { id: number; tipo: 'ferramenta'; nome: string; estado: 'rodando' | 'ok' | 'erro'; resumo: string; cartao?: Cartao }
  | { id: number; tipo: 'erro'; texto: string };

export type MensagemApi = Anthropic.Beta.BetaMessageParam;
export type ConteudoApi = Anthropic.Beta.BetaContentBlock;
