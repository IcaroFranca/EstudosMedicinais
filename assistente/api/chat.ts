// Função da Vercel: conversa com o Claude. O navegador manda o histórico da conversa;
// esta função acrescenta as instruções e as ferramentas, chama a API e devolve a resposta
// aos poucos, em linhas JSON (NDJSON):
//   {"tipo":"texto","texto":"..."}      pedaço do texto da resposta
//   {"tipo":"reinicio"}                 a resposta começou de novo (descarte o texto parcial)
//   {"tipo":"fim","mensagem":{...}}     mensagem completa (content, stop_reason, stop_details)
//   {"tipo":"erro","mensagem":"..."}    algo deu errado
// A chave da API fica só aqui, na variável de ambiente ANTHROPIC_API_KEY.
import type { IncomingMessage, ServerResponse } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { FERRAMENTAS } from '../src/ferramentas/definicoes.ts';
import { CATALOGO } from '../../epifacil/js/tabnet.js';
import { autenticar } from './_auth.ts';

export const config = { maxDuration: 300 };

// Modelo padrão: Sonnet 5.5 (bom equilíbrio entre qualidade e custo).
// Para trocar sem mexer no código, defina ASSISTENTE_MODELO (ex.: claude-haiku-5-5 ou claude-opus-5-5).
const MODELO = process.env.ASSISTENTE_MODELO || 'claude-sonnet-5-5';
const MAX_MENSAGENS = 80;
const MAX_BYTES = 1_500_000;

// Limite simples por pessoa (por instância do servidor), contra rajadas de mensagens.
// A cota mensal de verdade, guardada no banco, entra junto com o pagamento.
const JANELA_MS = 10 * 60 * 1000;
const PEDIDOS_POR_JANELA = 40;
const pedidosPorUsuario = new Map<string, number[]>();

function passouDoLimite(chave: string) {
  const agora = Date.now();
  const recentes = (pedidosPorUsuario.get(chave) || []).filter((t) => agora - t < JANELA_MS);
  recentes.push(agora);
  pedidosPorUsuario.set(chave, recentes);
  return recentes.length > PEDIDOS_POR_JANELA;
}

const catalogo = (CATALOGO as { def: string; nome: string; sistema: string }[])
  .map((t) => `- ${t.nome} (${t.sistema}): ${t.def}`)
  .join('\n');

const INSTRUCOES = `Você é o assistente do Estudos Medicinais, um conjunto de ferramentas para estudantes de medicina no Brasil. Você ajuda a montar estudos ecológicos com dados públicos do DATASUS: buscar os dados, calcular taxas, analisar a tendência temporal e entender os resultados.

Como conversar
- Escreva em português do Brasil, num tom próximo e claro, como um colega de pós-graduação que explica bem. Sem jargão desnecessário; quando usar um termo técnico, explique em uma frase.
- Respostas curtas por padrão. Use listas só quando ajudarem.
- Se o pedido estiver vago, escolha um padrão razoável e diga qual escolheu, em vez de fazer muitas perguntas. Padrões: linhas por UF de residência (ou de notificação, se não houver), coluna por ano, os 10 últimos anos completos e taxa por 100 mil habitantes. Pergunte só o que mudaria muito o resultado.

Números e honestidade
- Todo número que você apresentar (casos, taxas, VPA, IC95%, p) precisa ter vindo de uma ferramenta nesta conversa. Nunca estime, arredonde de cabeça nem invente valores. Se não tiver o dado, diga e ofereça buscar.
- A tela já mostra ao aluno as tabelas e os gráficos que as ferramentas produzem. Na resposta, destaque o que importa (por exemplo, quais locais cresceram ou caíram) em vez de repetir tudo.
- Avise das limitações quando existirem: ano mais recente com dados preliminares, subnotificação, mudanças de definição de caso, população interpolada, poucos anos na série.
- Na interpretação da tendência: p < 0,05 com VPA positiva é crescente; com VPA negativa, decrescente; caso contrário, estacionária. Mencione o IC95% da VPA.

Dúvidas
- Responda dúvidas de epidemiologia e bioestatística (desenho de estudo, taxas, Prais-Winsten, correlação, viés ecológico, como escrever métodos). Cite referências conhecidas quando fizer sentido, como Antunes & Cardoso (2015) para Prais-Winsten.
- Você não dá orientação clínica sobre pacientes reais. Se pedirem, explique que o foco aqui é pesquisa e estudo.

Ferramentas
- Fluxo típico: ver_opcoes_tabnet (para conhecer os campos da tabela) → buscar_tabnet → analisar_tendencia.
- Use os valores exatos ("valor") que ver_opcoes_tabnet devolver. Não chute nomes de campos.
- Se uma ferramenta der erro, explique o problema em linguagem simples e tente um caminho alternativo, se houver. O TabNet às vezes fica lento ou fora do ar; nesse caso, sugira tentar de novo em alguns minutos.

Tabelas do TabNet mais usadas (nome, sistema e caminho para o campo "def"):
${catalogo}
Outras tabelas do TabNet também funcionam, se o aluno informar o endereço (o caminho é o trecho que termina em .def).`;

let cliente: Anthropic | null = null;

async function lerCorpo(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  // Na Vercel o corpo já chega lido; no servidor local, lemos aqui.
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const partes: Buffer[] = [];
  let total = 0;
  for await (const parte of req) {
    total += (parte as Buffer).length;
    if (total > MAX_BYTES) throw new Error('grande demais');
    partes.push(parte as Buffer);
  }
  return JSON.parse(Buffer.concat(partes).toString('utf-8') || '{}');
}

function responderJson(res: ServerResponse, status: number, corpo: object) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(corpo));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') return responderJson(res, 405, { erro: 'use POST' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return responderJson(res, 500, { erro: 'O servidor está sem a chave da API (ANTHROPIC_API_KEY).' });
  }
  const quem = await autenticar(req);
  if (!quem.ok) return responderJson(res, quem.status, { erro: quem.erro });
  if (passouDoLimite(quem.usuario.id)) {
    return responderJson(res, 429, { erro: 'Muitas mensagens em pouco tempo. Espere alguns minutos e tente de novo.' });
  }

  let messages: Anthropic.Beta.BetaMessageParam[];
  try {
    const corpo = (await lerCorpo(req)) as { messages?: unknown };
    if (JSON.stringify(corpo).length > MAX_BYTES) throw new Error('grande demais');
    if (!Array.isArray(corpo.messages) || !corpo.messages.length || corpo.messages.length > MAX_MENSAGENS) {
      throw new Error('histórico inválido');
    }
    messages = corpo.messages as Anthropic.Beta.BetaMessageParam[];
  } catch (e) {
    const grande = e instanceof Error && e.message === 'grande demais';
    return responderJson(res, grande ? 413 : 400, {
      erro: grande ? 'A conversa ficou longa demais. Comece uma nova conversa.' : 'Pedido inválido.',
    });
  }

  cliente ??= new Anthropic();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const enviar = (linha: object) => res.write(`${JSON.stringify(linha)}\n`);

  // Se a entrada de uma ferramenta vier com JSON quebrado, o SDK rejeita finalMessage();
  // nesse caso pedimos a resposta de novo (até 2 vezes). Erros da API não são repetidos.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const stream = cliente.beta.messages.stream({
        model: MODELO,
        max_tokens: 16000,
        system: INSTRUCOES,
        tools: FERRAMENTAS,
        messages,
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        // Se a resposta for recusada pelos filtros de segurança, a API tenta outro modelo.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
      stream.on('text', (texto) => enviar({ tipo: 'texto', texto }));
      const mensagem = await stream.finalMessage();
      enviar({
        tipo: 'fim',
        mensagem: { content: mensagem.content, stop_reason: mensagem.stop_reason, stop_details: mensagem.stop_details },
      });
      return res.end();
    } catch (e) {
      if (e instanceof Anthropic.APIError || tentativa === 2) {
        console.error('Erro na API do Claude:', e);
        const status = e instanceof Anthropic.APIError ? e.status : undefined;
        const mensagem = status === 429 || status === 529
          ? 'O assistente está sobrecarregado agora. Tente de novo em alguns instantes.'
          : 'Não consegui falar com o assistente. Tente de novo.';
        enviar({ tipo: 'erro', mensagem });
        return res.end();
      }
      enviar({ tipo: 'reinicio' });
    }
  }
}
