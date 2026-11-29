import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, tokenDaSessao } from './supabase.ts';
import { TelaLogin } from './TelaLogin.tsx';

export type Usuario = { email: string; admin: boolean; sair: () => void } | null;

// Pergunta ao servidor se a conta é de administrador (a decisão é sempre do servidor)
async function buscarSeEhAdmin(): Promise<boolean> {
  try {
    const token = await tokenDaSessao();
    const resposta = await fetch('/api/eu', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!resposta.ok) return false;
    return Boolean((await resposta.json()).admin);
  } catch {
    return false;
  }
}

// Mostra a tela de login até existir uma sessão; depois, o app
export function Portao({ children }: { children: (usuario: Usuario) => ReactNode }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [admin, setAdmin] = useState(false);
  const idDoUsuario = sessao?.user.id;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!idDoUsuario) { setAdmin(false); return; }
    let ativo = true;
    buscarSeEhAdmin().then((sim) => { if (ativo) setAdmin(sim); });
    return () => { ativo = false; };
  }, [idDoUsuario]);

  if (!supabase) return <>{children(null)}</>;   // login desligado (desenvolvimento)
  if (sessao === undefined) return null;          // conferindo a sessão salva
  if (!sessao) return <TelaLogin />;
  const auth = supabase.auth;
  return <>{children({ email: sessao.user.email || 'conta sem e-mail', admin, sair: () => { auth.signOut(); } })}</>;
}
