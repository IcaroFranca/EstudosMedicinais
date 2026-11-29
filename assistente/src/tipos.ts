import type Anthropic from '@anthropic-ai/sdk';

export type Registro = { ano: number; local: string; casos: number; populacao?: number; taxa?: number };

export type ResultadoTendencia = {
  local: string;
  serie: Registro[];
  erro?: string;
  vpa?: number; ic_inf?: number; ic_sup?: number; p?: number;
  tendencia?: string; durbin_watson?: number;
  b0?: number; b1?: number; deslocamento?: number;
};

export type Cartao =
  | { tipo: 'tabela_tabnet'; titulo: string; descricao: string; sistema: string; registros: Registro[] }
  | { tipo: 'tabela_bruta'; titulo: string; descricao: string; linhas: string[][] }
  | { tipo: 'tendencia'; titulo: string; multiplicador: number; resultados: ResultadoTendencia[]; avisos: string[] };

// O que a tela mostra (o histórico enviado à API fica à parte, no formato da API)
export type Item =
  | { id: number; tipo: 'usuario'; texto: string }
  | { id: number; tipo: 'assistente'; texto: string; escrevendo: boolean }
  | { id: number; tipo: 'ferramenta'; nome: string; estado: 'rodando' | 'ok' | 'erro'; resumo: string; cartao?: Cartao }
  | { id: number; tipo: 'erro'; texto: string };

export type MensagemApi = Anthropic.Beta.BetaMessageParam;
export type ConteudoApi = Anthropic.Beta.BetaContentBlock;
