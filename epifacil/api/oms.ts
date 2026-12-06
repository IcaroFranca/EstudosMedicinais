// Função da Vercel: repassa chamadas para a API do Global Health Observatory (OMS),
// que não permite acesso direto do navegador. Uso: /api/oms?caminho=NCD_HYP_PREVALENCE_A&$filter=...
// Só responde a quem está na conta (mesmo login do site).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { autenticar } from './_auth.ts';

type Pedido = IncomingMessage & { query: Record<string, string | string[] | undefined>; body?: unknown };
type Resposta = ServerResponse & { status: (codigo: number) => Resposta; json: (o: unknown) => void; send: (c: unknown) => void };

const API_OMS = 'https://ghoapi.azureedge.net/api/';

export default async function handler(req: Pedido, res: Resposta) {
  const quem = await autenticar(req);
  if (!quem.ok) { res.status(quem.status).json({ erro: quem.erro }); return; }
  const { caminho = '', ...resto } = req.query;
  if (!/^[A-Za-z0-9_/]+$/.test(String(caminho))) {
    res.status(400).json({ erro: 'caminho inválido' });
    return;
  }
  const busca = new URLSearchParams(Object.entries(resto).map(([k, v]) => [k, String(v ?? '')])).toString();
  try {
    const resposta = await fetch(`${API_OMS}${caminho}${busca ? `?${busca}` : ''}`, { headers: { Accept: 'application/json' } });
    const corpo = await resposta.text();
    // Os dados da OMS mudam pouco: guarda por um dia, só no navegador de quem pediu (a rota exige
    // login, e o cache compartilhado da Vercel entregaria a resposta a quem não está na conta)
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(resposta.status).send(corpo);
  } catch {
    res.status(502).json({ erro: 'não foi possível falar com a OMS' });
  }
}
