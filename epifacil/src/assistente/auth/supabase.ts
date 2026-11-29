// Login pelo Supabase Auth (mesmo padrão do Portal de Chamados): o navegador entra pelo Supabase
// e manda o token da sessão em cada chamada ao /api/chat, que confere o token antes de responder.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

// Sem Supabase configurado, o login fica desligado (só no computador, para desenvolver)
export const supabase: SupabaseClient | null = url && chave
  ? createClient(url, chave, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true } })
  : null;

export const loginDesligado = !supabase;

// Token atual (o Supabase renova sozinho quando está perto de vencer)
export async function tokenDaSessao(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
