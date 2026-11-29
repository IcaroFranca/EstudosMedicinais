// Diz à tela quem está logado e se é administrador (GET /api/eu).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { autenticar } from './_auth.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const quem = await autenticar(req);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!quem.ok) {
    res.statusCode = quem.status;
    return res.end(JSON.stringify({ erro: quem.erro }));
  }
  res.statusCode = 200;
  res.end(JSON.stringify({ email: quem.usuario.email, admin: quem.usuario.admin }));
}
