// Confere quem está chamando, como o requireAuth do Portal de Chamados: o navegador manda
// "Authorization: Bearer <token do Supabase>" e o servidor valida o token no Supabase.
// (Arquivos com "_" na pasta api/ não viram rotas na Vercel.)
import type { IncomingMessage } from 'node:http';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Usuario = { id: string; email: string | null; admin: boolean };
export type Autenticacao =
  | { ok: true; usuario: Usuario; origem: 'supabase' | 'local-sem-login' }
  | { ok: false; status: number; erro: string };

// Administradores: e-mails na variável ASSISTENTE_ADMINS, separados por vírgula.
// Não pagam e não têm limite de uso. Vale só para e-mail confirmado (Google ou código por e-mail).
function ehAdmin(email: string | null | undefined, confirmado: boolean) {
  if (!email || !confirmado) return false;
  const lista = (process.env.ASSISTENTE_ADMINS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return lista.includes(email.trim().toLowerCase());
}

let supabase: SupabaseClient | null = null;

const ehLocal = (req: IncomingMessage) => {
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
};

export async function autenticar(req: IncomingMessage): Promise<Autenticacao> {
  const url = process.env.VITE_SUPABASE_URL;
  const chave = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !chave) {
    // Sem Supabase: só libera no computador de quem desenvolve, nunca no site publicado
    if (!process.env.VERCEL && ehLocal(req)) {
      // Quem desenvolve no próprio computador é tratado como administrador
      return { ok: true, usuario: { id: 'local', email: null, admin: true }, origem: 'local-sem-login' };
    }
    return { ok: false, status: 500, erro: 'O login não está configurado no servidor.' };
  }

  const cabecalho = req.headers.authorization;
  const token = typeof cabecalho === 'string' && cabecalho.startsWith('Bearer ') ? cabecalho.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, erro: 'Entre na sua conta para usar o assistente.' };

  supabase ??= createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data, error } = await supabase.auth.getUser(token);
    // Falha de rede ou Supabase fora do ar não é culpa do token: pede para tentar de novo
    if (error && (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500)) {
      return { ok: false, status: 503, erro: 'Não consegui confirmar o seu login agora. Tente de novo.' };
    }
    if (error || !data?.user?.id) return { ok: false, status: 401, erro: 'Sua sessão expirou. Entre de novo.' };
    const { id, email, email_confirmed_at } = data.user;
    return { ok: true, usuario: { id, email: email ?? null, admin: ehAdmin(email, Boolean(email_confirmed_at)) }, origem: 'supabase' };
  } catch {
    return { ok: false, status: 503, erro: 'Não consegui confirmar o seu login agora. Tente de novo.' };
  }
}
