import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import { TelaLogin } from './TelaLogin.tsx';

export type Usuario = { email: string; sair: () => void } | null;

// Mostra a tela de login até existir uma sessão; depois, o app
export function Portao({ children }: { children: (usuario: Usuario) => ReactNode }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(supabase ? undefined : null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) return <>{children(null)}</>;   // login desligado (desenvolvimento)
  if (sessao === undefined) return null;          // conferindo a sessão salva
  if (!sessao) return <TelaLogin />;
  const auth = supabase.auth;
  return <>{children({ email: sessao.user.email || 'conta sem e-mail', sair: () => { auth.signOut(); } })}</>;
}
