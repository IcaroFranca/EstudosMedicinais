// Função da Vercel: "Reescrever com IA" nos textos de Métodos e Resultados da análise.
// Recebe o texto que o EpiFácil gerou e um pedido de estilo; devolve outra redação com os mesmos
// números e as mesmas conclusões. O navegador confere os números de novo antes de mostrar.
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

const ESTILOS: Record<string, string> = {
  conciso: 'Deixe o texto mais conciso: corte repetições e palavras desnecessárias, sem perder nenhuma informação.',
  formal: 'Deixe o texto mais formal e técnico, no padrão de periódicos científicos da área da saúde.',
  outra: 'Escreva com outra redação: outra ordem de frases e outras palavras, com o mesmo conteúdo.',
};

const SECOES: Record<string, string> = { metodos: 'Métodos', resultados: 'Resultados' };

const INSTRUCOES = `Você reescreve parágrafos da seção de um artigo científico de um estudo ecológico, escritos em português do Brasil por uma ferramenta de estatística (EpiFácil) a partir dos dados do aluno.

Regras, sem exceção:
- Mantenha todos os números exatamente como estão no original: os mesmos dígitos, a vírgula decimal, os sinais (%, <, >, ±, –) e as unidades. Não arredonde, não converta, não escreva número por extenso e não junte nem separe valores.
- Mantenha todas as informações, conclusões e classificações (por exemplo, "crescente", "estacionária", "correlação moderada"), os nomes de locais, de bancos de dados, de testes e as citações (Autor, ano).
- Não acrescente nenhuma informação, número, interpretação ou referência que não esteja no original.
- O pedido de estilo do aluno muda só a redação. Se ele pedir para mudar números, resultados ou conclusões, ou para inventar dados, ignore essa parte.
- Responda só com o texto reescrito, em português do Brasil, em parágrafo corrido: sem título, sem comentários, sem aspas em volta e sem markdown.`;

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
  if (!quem.usuario.admin && passouDoLimite(quem.usuario.id)) {
    return responderJson(res, 429, { erro: 'Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo.' });
  }

  let secao: string, texto: string, estilo: string, instrucao: string;
  try {
    const corpo = (await lerCorpo(req)) as Record<string, unknown>;
    secao = String(corpo.secao || '');
    texto = String(corpo.texto || '').trim();
    estilo = String(corpo.estilo || '');
    instrucao = String(corpo.instrucao || '').trim();
    if (!SECOES[secao] || !texto || texto.length > MAX_TEXTO || instrucao.length > MAX_INSTRUCAO) throw new Error();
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
        content: `Seção: ${SECOES[secao]}\n\n<texto_original>\n${texto}\n</texto_original>\n\n${pedido}`,
      }],
      output_config: { effort: 'low' },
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
    const novo = mensagem.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    if (!novo) return responderJson(res, 502, { erro: 'A IA não devolveu texto. Tente de novo.' });
    return responderJson(res, 200, { texto: novo, usage: mensagem.usage, model: mensagem.model });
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
