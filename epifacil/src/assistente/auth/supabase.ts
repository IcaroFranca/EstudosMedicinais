// Login pelo Supabase Auth (mesmo padrão do Portal de Chamados): o navegador entra pelo Supabase
// e manda o token da sessão em cada chamada ao /api/chat, que confere o token antes de responder.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

// Sem Supabase configurado, o login fica desligado (só no computador, para desenvolver).
// Configuração inválida (ex.: endereço sem "https://") também desliga o login, com um aviso no
// console, em vez de derrubar o site inteiro: este arquivo é carregado junto com a página de análise.
function criarCliente(): SupabaseClient | null {
  if (!url || !chave) return null;
  try {
    return createClient(url, chave, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true } });
  } catch (e) {
    console.error('Supabase desligado: confira VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no .env.local.', e);
    return null;
  }
}
export const supabase: SupabaseClient | null = criarCliente();

export const loginDesligado = !supabase;

// Formas de login ligadas no painel do Supabase (Authentication > Sign In / Providers).
// Serve para não mostrar um botão que levaria a uma tela de erro. Pergunta uma vez por visita;
// se não der para perguntar, mostra tudo, como antes.
export type Provedores = { google: boolean; email: boolean };
let provedores: Promise<Provedores> | null = null;
export function provedoresAtivos(): Promise<Provedores> {
  provedores ??= (async () => {
    try {
      const resposta = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chave ?? '' } });
      if (!resposta.ok) throw new Error(String(resposta.status));
      const { external = {} } = await resposta.json();
      return { google: external.google !== false, email: external.email !== false };
    } catch {
      provedores = null; // tenta de novo na próxima vez
      return { google: true, email: true };
    }
  })();
  return provedores;
}

// Token atual (o Supabase renova sozinho quando está perto de vencer)
export async function tokenDaSessao(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
