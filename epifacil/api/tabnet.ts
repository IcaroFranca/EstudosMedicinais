// Função da Vercel: repassa consultas ao TabNet do DATASUS, que não aceita chamadas
// direto do navegador. GET /api/tabnet?def=... traz o formulário da tabela;
// POST com { campos: [[nome, valor], ...] } faz a tabulação. Responde { html }.
// Só responde a quem está na conta (mesmo login do site).
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { autenticar } from './_auth.ts';

type Pedido = IncomingMessage & { query: Record<string, string | string[] | undefined>; body?: unknown };
type Resposta = ServerResponse & { status: (codigo: number) => Resposta; json: (o: unknown) => void; send: (c: unknown) => void };

const HOST = 'tabnet.datasus.gov.br';
// O TabNet reparte as conexões entre servidores e um deles às vezes nem aceita a conexão.
// Por isso: até 5 s para conectar (senão tenta de novo) e o resto do tempo para a tabulação.
const TENTATIVAS = 5;
const TEMPO_CONEXAO = 5000;
const TEMPO_RESPOSTA = 50000;

export const config = { maxDuration: 60 };

function paraLatin1(texto: string) {
  // Os formulários do TabNet esperam ISO-8859-1 ("Óbitos" vira %D3bitos)
  return Array.from(String(texto), (ch) => {
    const c = ch.charCodeAt(0);
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || '-_.*'.includes(ch)) return ch;
    if (ch === ' ') return '+';
    return c < 256 ? `%${c.toString(16).toUpperCase().padStart(2, '0')}` : '%3F';
  }).join('');
}

function pedir(caminho: string, corpo: string | null) {
  return new Promise<{ status: number; corpo: Buffer }>((resolver, rejeitar) => {
    const pedido = http.request({
      host: HOST, port: 80, path: `/cgi/${caminho}`, method: corpo ? 'POST' : 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (EpiFacil)',
        ...(corpo ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(corpo) } : {}),
      },
    }, (resposta) => {
      const partes: Buffer[] = [];
      resposta.on('data', (p: Buffer) => partes.push(p));
      resposta.on('end', () => resolver({ status: resposta.statusCode || 0, corpo: Buffer.concat(partes) }));
      resposta.on('error', rejeitar);
    });
    const conexao = setTimeout(() => pedido.destroy(new Error('sem conexão')), TEMPO_CONEXAO);
    pedido.on('socket', (s) => s.on('connect', () => {
      clearTimeout(conexao);
      pedido.setTimeout(TEMPO_RESPOSTA, () => pedido.destroy(new Error('sem resposta')));
    }));
    pedido.on('error', (e) => { clearTimeout(conexao); rejeitar(e); });
    if (corpo) pedido.write(corpo);
    pedido.end();
  });
}

export default async function handler(req: Pedido, res: Resposta) {
  const quem = await autenticar(req);
  if (!quem.ok) { res.status(quem.status).json({ erro: quem.erro }); return; }
  const definicao = String(req.query.def || '');
  if (!/^[A-Za-z0-9_/.-]+\.def$/.test(definicao)) {
    res.status(400).json({ erro: 'tabela inválida' });
    return;
  }
  const ehPost = req.method === 'POST';
  let corpo: string | null = null;
  if (ehPost) {
    const dados = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})) as { campos?: [string, string][] };
    corpo = (dados.campos || []).map(([k, v]) => `${paraLatin1(k)}=${paraLatin1(v)}`).join('&');
  }
  const caminho = `${ehPost ? 'tabcgi.exe' : 'deftohtm.exe'}?${definicao}`;
  for (let i = 0; i < TENTATIVAS; i++) {
    try {
      const { status, corpo: bytes } = await pedir(caminho, corpo);
      if (status >= 400) { res.status(status).json({ erro: 'o TabNet respondeu com erro' }); return; }
      // Cache só no navegador de quem pediu: a rota exige login, e o cache compartilhado da Vercel
      // entregaria a resposta a quem não está na conta
      res.setHeader('Cache-Control', ehPost ? 'no-store' : 'private, max-age=86400');
      res.status(200).json({ html: new TextDecoder('latin1').decode(bytes) });
      return;
    } catch (e) {
      if ((e as Error).message === 'sem resposta') break; // conectou mas a tabulação passou do tempo
    }
  }
  res.status(504).json({ erro: 'o TabNet não respondeu; tente de novo em alguns minutos' });
}
