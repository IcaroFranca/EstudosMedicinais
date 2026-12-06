// Função da Vercel: "Reescrever com IA" nos textos de Métodos e Resultados da análise.
// Recebe o texto que o EpiFácil gerou, um pedido de estilo e os dados da análise (as tabelas de
// resultado da tela); devolve outra redação com os mesmos números e conclusões, podendo acrescentar
// valores dessas tabelas. O que não der para fazer vem num aviso à parte, nunca dentro do texto.
// O navegador confere os números de novo antes de mostrar.
// Exige login e conta no mesmo limite de uso do chat.
import type { IncomingMessage, ServerResponse } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { autenticar } from './_auth.ts';
import { passouDoLimite } from './_limite.ts';

export const config = { maxDuration: 120 };

// Mesmo modelo do assistente (troque por ASSISTENTE_MODELO, sem mexer no código)
const MODELO = process.env.ASSISTENTE_MODELO || 'claude-sonnet-5-5';
const MAX_TEXTO = 8000;
// Mesmo limite de js/reescrever.js: os alunos às vezes colam trechos inteiros no pedido
const MAX_INSTRUCAO = 3000;
const MAX_DADOS = 60000;

const ESTILOS: Record<string, string> = {
  conciso: 'Deixe o texto mais conciso: corte repetições e palavras desnecessárias, sem perder nenhuma informação.',
  formal: 'Deixe o texto mais formal e técnico, no padrão de periódicos científicos da área da saúde.',
  outra: 'Escreva com outra redação: outra ordem de frases e outras palavras, com o mesmo conteúdo.',
};

const SECOES: Record<string, string> = { metodos: 'Métodos', resultados: 'Resultados' };

const INSTRUCOES = `Você reescreve parágrafos da seção de um artigo científico de um estudo ecológico, escritos em português do Brasil por uma ferramenta de estatística (EpiFácil) a partir dos dados do aluno.

Você recebe o texto original, o pedido do aluno e, quando houver, os dados da análise: as tabelas e explicações de resultado que o aluno vê na tela.

Regras, sem exceção:
- Devolva sempre a seção inteira em "texto". Se o pedido for sobre um trecho (às vezes o aluno cola o trecho no pedido), reescreva só esse trecho e mantenha o resto da seção como está, na mesma ordem.
- Mantenha todos os números do texto original exatamente como estão: os mesmos dígitos, a vírgula decimal, os sinais (%, <, >, ±, –) e as unidades. Não arredonde, não converta, não escreva número por extenso e não junte nem separe valores. A única exceção é quando o aluno pede para tirar uma informação (por exemplo, a citação de um autor com o ano): aí pode tirar, e diga no "aviso" o que saiu.
- Mantenha todas as conclusões e classificações (por exemplo, "crescente", "estacionária", "correlação moderada"), os nomes de locais, de bancos de dados e de testes. Citações (Autor, ano) só saem se o aluno pedir.
- Se o aluno pedir, você pode acrescentar valores que estão nos dados da análise (por exemplo, as taxas de cada local por ano), copiados exatamente como aparecem lá. Nenhum número pode vir de outro lugar.
- Não acrescente interpretação, causa, comparação com outros estudos ou referência que não esteja no original ou nos dados.
- Se o aluno pedir para mudar números, resultados ou conclusões, ou algo que exige dados que não estão aqui, faça o resto do pedido e explique o que não foi possível no campo "aviso", em uma ou duas frases dirigidas ao aluno. Nunca escreva esse tipo de explicação dentro do "texto".
- Escreva na norma culta do português do Brasil, como num artigo publicado: concordância, regência, crase e pontuação corretas. Nunca junte orações independentes só com vírgula. Se o aluno pedir para juntar tudo em um período (uma frase), construa um período gramatical, com ponto e vírgula entre as partes ou com orações subordinadas e reduzidas (por exemplo, "A taxa média foi obtida...; a tendência, analisada por..."); se ficar longo demais para ler bem, divida em dois períodos e diga isso no "aviso". Antes de responder, releia o texto e corrija qualquer erro.
- Escreva como um pesquisador escreveria, sem enchimento: nada de "vale ressaltar", "é importante destacar", "cabe salientar", "nesse sentido", "dessa forma", nem de adjetivos de ênfase como "robusto", "expressivo" ou "notável". "Significativo" só no sentido estatístico. Não feche o parágrafo com uma frase que apenas resume o que já foi dito.
- "texto" é só o texto da seção, pronto para o artigo, em português do Brasil e em parágrafo corrido: sem título, sem comentários, sem aspas em volta e sem markdown. "aviso" fica vazio quando o pedido foi atendido por inteiro.`;

// Resposta em JSON: o texto do artigo e, à parte, o que não deu para fazer
const FORMATO = {
  type: 'json_schema' as const,
  schema: {
    type: 'object',
    properties: {
      texto: { type: 'string', description: 'O texto reescrito da seção, pronto para o artigo.' },
      aviso: { type: 'string', description: 'O que não foi possível atender e por quê, para o aluno. Vazio se tudo foi atendido.' },
    },
    required: ['texto', 'aviso'],
    additionalProperties: false,
  },
};

let cliente: Anthropic | null = null;

function responderJson(res: ServerResponse, status: number, corpo: object) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(corpo));
}

async function lerCorpo(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  // Na Vercel o corpo já chega lido; no servidor local, também (vite.config.ts).
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const partes: Buffer[] = [];
  for await (const parte of req) partes.push(parte as Buffer);
  return JSON.parse(Buffer.concat(partes).toString('utf-8') || '{}');
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') return responderJson(res, 405, { erro: 'use POST' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return responderJson(res, 500, { erro: 'O servidor está sem a chave da API (ANTHROPIC_API_KEY).' });
  }
  const quem = await autenticar(req);
  if (!quem.ok) return responderJson(res, quem.status, { erro: quem.erro });
  // Em teste: só administradores usam, até ligar REESCRITA_LIGADA=1 nas variáveis da Vercel
  if (process.env.REESCRITA_LIGADA !== '1' && !quem.usuario.admin) {
    return responderJson(res, 404, { erro: 'Recurso indisponível.' });
  }
  if (!quem.usuario.admin && passouDoLimite(quem.usuario.id)) {
    return responderJson(res, 429, { erro: 'Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo.' });
  }

  let secao: string, texto: string, estilo: string, instrucao: string, dados: string;
  try {
    const corpo = (await lerCorpo(req)) as Record<string, unknown>;
    secao = String(corpo.secao || '');
    texto = String(corpo.texto || '').trim();
    estilo = String(corpo.estilo || '');
    instrucao = String(corpo.instrucao || '').trim();
    dados = String(corpo.dados || '').trim();
    if (!SECOES[secao] || !texto || texto.length > MAX_TEXTO || instrucao.length > MAX_INSTRUCAO || dados.length > MAX_DADOS) throw new Error();
    if (!ESTILOS[estilo] && !instrucao) throw new Error();
  } catch {
    return responderJson(res, 400, { erro: 'Pedido inválido.' });
  }

  const pedido = [ESTILOS[estilo], instrucao && `Pedido do aluno: ${instrucao}`].filter(Boolean).join('\n');
  cliente ??= new Anthropic();
  try {
    const mensagem = await cliente.beta.messages.create({
      model: MODELO,
      max_tokens: 8000,
      system: INSTRUCOES,
      messages: [{
        role: 'user',
        content: [
          `Seção: ${SECOES[secao]}`,
          `<texto_original>\n${texto}\n</texto_original>`,
          dados ? `<dados_da_analise>\n${dados}\n</dados_da_analise>` : '<dados_da_analise>(nenhum)</dados_da_analise>',
          pedido,
        ].join('\n\n'),
      }],
      // medium: com low, a redação saía com vírgulas emendando orações em pedidos de período único
      output_config: { effort: 'medium', format: FORMATO },
      // Se a resposta for recusada pelos filtros de segurança, a API tenta outro modelo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    if (mensagem.stop_reason === 'refusal') {
      return responderJson(res, 422, { erro: 'A IA não quis reescrever este texto. Tente outro pedido.' });
    }
    if (mensagem.stop_reason === 'max_tokens') {
      return responderJson(res, 502, { erro: 'A resposta da IA veio cortada. Tente de novo.' });
    }
    const bruto = mensagem.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    let saida: { texto?: unknown; aviso?: unknown } = {};
    try { saida = JSON.parse(bruto); } catch { /* cai no erro abaixo */ }
    const novo = typeof saida.texto === 'string' ? saida.texto.trim() : '';
    if (!novo) return responderJson(res, 502, { erro: 'A IA não devolveu texto. Tente de novo.' });
    const aviso = typeof saida.aviso === 'string' ? saida.aviso.trim() : '';
    return responderJson(res, 200, { texto: novo, aviso, usage: mensagem.usage, model: mensagem.model });
  } catch (e) {
    console.error('Erro na API do Claude (reescrever):', e);
    const status = e instanceof Anthropic.APIError ? e.status : undefined;
    return responderJson(res, 502, {
      erro: status === 429 || status === 529
        ? 'A IA está sobrecarregada agora. Tente de novo em alguns instantes.'
        : 'Não consegui falar com a IA. Tente de novo.',
    });
  }
}
