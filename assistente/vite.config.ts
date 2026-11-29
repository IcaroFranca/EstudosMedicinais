import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

// No servidor de desenvolvimento, roda as funções da pasta api/ como a Vercel faria
// (/api/chat -> api/chat.ts, /api/tabnet -> api/tabnet.js), com os mesmos atalhos
// req.query, req.body, res.status() e res.json().
function funcoesApi(): Plugin {
  return {
    name: 'funcoes-api',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, proximo) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const nome = (url.pathname.match(/^\/api\/([a-z]+)\/?$/) || [])[1];
        if (!nome) return proximo();
        const arquivo = ['ts', 'js'].map((ext) => path.resolve(import.meta.dirname, `api/${nome}.${ext}`)).find((a) => fs.existsSync(a));
        if (!arquivo) return proximo();

        const r = req as IncomingMessage & { query: Record<string, string>; body?: unknown };
        r.query = Object.fromEntries(url.searchParams);
        if (req.method === 'POST') {
          const partes: Buffer[] = [];
          for await (const parte of req) partes.push(parte as Buffer);
          const texto = Buffer.concat(partes).toString('utf-8');
          try { r.body = texto ? JSON.parse(texto) : {}; } catch { r.body = texto; }
        }
        const s = res as ServerResponse & { status: (c: number) => typeof s; json: (o: unknown) => void; send: (c: unknown) => void };
        s.status = (codigo) => { res.statusCode = codigo; return s; };
        s.json = (o) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
        s.send = (c) => res.end(c);
        try {
          const modulo = await server.ssrLoadModule(arquivo);
          await modulo.default(r, s);
        } catch (e) {
          console.error(e);
          if (!res.headersSent) s.status(500).json({ erro: 'erro no servidor local' });
          else res.end();
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // A chave da API (ANTHROPIC_API_KEY) e o Supabase vêm do .env.local, para as funções da pasta api/.
  // O Vite reinicia quando o .env muda; antes de reler, tira o que foi colocado da última vez
  // (senão um valor antigo, como uma chave vazia, ficaria preso).
  const memoria = globalThis as { __variaveisDoEnv?: string[] };
  for (const nome of memoria.__variaveisDoEnv ?? []) delete process.env[nome];
  const doArquivo = loadEnv(mode, import.meta.dirname, '');
  const novas = Object.keys(doArquivo).filter((nome) => !(nome in process.env) && doArquivo[nome] !== '');
  for (const nome of novas) process.env[nome] = doArquivo[nome];
  memoria.__variaveisDoEnv = novas;
  return {
    plugins: [react(), funcoesApi()],
    // Reaproveita os módulos do EpiFácil (TabNet, leitura de dados, população do IBGE, R)
    server: { port: 5173, fs: { allow: [path.resolve(import.meta.dirname, '..')] } },
  };
});
