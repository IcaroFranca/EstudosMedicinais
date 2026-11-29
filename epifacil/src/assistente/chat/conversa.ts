// Laço da conversa: manda o histórico ao /api/chat, mostra o texto chegando e,
// quando o Claude pede uma ferramenta, roda no navegador e devolve o resultado.
import type Anthropic from '@anthropic-ai/sdk';
import { executarFerramenta, ErroFerramenta } from '../ferramentas/executar.ts';
import type { Cartao, ConteudoApi, MensagemApi } from '../tipos.ts';
import { tokenDaSessao } from '../auth/supabase.ts';

const MAX_VOLTAS = 10;

type FimDaResposta = { content: ConteudoApi[]; stop_reason: string | null; stop_details?: { category?: string | null } | null };

export type Eventos = {
  inicioResposta: () => void;
  texto: (pedaco: string) => void;
  reinicioResposta: () => void;
  fimResposta: () => void;
  inicioFerramenta: (id: string, nome: string) => void;
  fimFerramenta: (id: string, ok: boolean, resumo: string, cartao?: Cartao) => void;
  // Guarda o histórico a cada etapa: se algo falhar no meio, a conversa continua de onde parou
  historico: (mensagens: MensagemApi[]) => void;
};

async function pedirResposta(historico: MensagemApi[], ev: Eventos, sinal: AbortSignal): Promise<FimDaResposta> {
  const token = await tokenDaSessao();
  const resposta = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ messages: historico }),
    signal: sinal,
  });
  if (!resposta.ok || !resposta.body) {
    const corpo = await resposta.json().catch(() => ({}));
    throw new Error(corpo.erro || `O servidor respondeu ${resposta.status}.`);
  }
  const leitor = resposta.body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = '';
  let fim: FimDaResposta | null = null;
  for (;;) {
    const { value, done } = await leitor.read();
    if (done) break;
    resto += value;
    const linhas = resto.split('\n');
    resto = linhas.pop() || '';
    for (const linha of linhas) {
      if (!linha.trim()) continue;
      const evento = JSON.parse(linha);
      if (evento.tipo === 'texto') ev.texto(evento.texto);
      else if (evento.tipo === 'reinicio') ev.reinicioResposta();
      else if (evento.tipo === 'fim') fim = evento.mensagem;
      else if (evento.tipo === 'erro') throw new Error(evento.mensagem);
    }
  }
  if (!fim) throw new Error('A resposta do assistente chegou incompleta. Tente de novo.');
  return fim;
}

// Recebe o histórico com a nova mensagem do aluno e devolve o histórico atualizado
export async function conversar(historico: MensagemApi[], ev: Eventos, sinal: AbortSignal): Promise<MensagemApi[]> {
  let mensagens = [...historico];
  for (let volta = 0; volta < MAX_VOLTAS; volta++) {
    ev.inicioResposta();
    let fim: FimDaResposta;
    try {
      fim = await pedirResposta(mensagens, ev, sinal);
    } finally {
      ev.fimResposta();
    }
    // O conteúdo volta exatamente como veio (inclusive os blocos de raciocínio)
    const pedidos = fim.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    // Recusa ou resposta cortada no meio de um pedido de ferramenta: não roda nada e não guarda o pedido pela metade
    if (fim.stop_reason === 'refusal') {
      throw new Error('O assistente não pôde responder a esse pedido. Tente reformular a pergunta.');
    }
    if (pedidos.length && fim.stop_reason === 'max_tokens') {
      throw new Error('A resposta ficou longa demais e foi cortada. Tente de novo.');
    }
    mensagens = [...mensagens, { role: 'assistant', content: fim.content as Anthropic.Beta.BetaContentBlockParam[] }];
    ev.historico(mensagens);
    if (fim.stop_reason !== 'tool_use' || !pedidos.length) return mensagens;

    // Roda as ferramentas e devolve todos os resultados numa mensagem só
    const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const pedido of pedidos) {
      ev.inicioFerramenta(pedido.id, pedido.name);
      try {
        const saida = await executarFerramenta(pedido.name, pedido.input);
        ev.fimFerramenta(pedido.id, true, saida.resumo, saida.cartao);
        resultados.push({ type: 'tool_result', tool_use_id: pedido.id, content: JSON.stringify(saida.resultado) });
      } catch (e) {
        const mensagem = e instanceof Error ? e.message : String(e);
        ev.fimFerramenta(pedido.id, false, mensagem);
        resultados.push({
          type: 'tool_result', tool_use_id: pedido.id, is_error: true,
          content: e instanceof ErroFerramenta ? mensagem : `Erro ao executar: ${mensagem}`,
        });
      }
    }
    mensagens = [...mensagens, { role: 'user', content: resultados }];
    ev.historico(mensagens);
  }
  throw new Error('O assistente fez etapas demais seguidas. Mande uma mensagem para continuar.');
}
