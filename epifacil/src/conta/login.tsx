// Janela de login aberta por "Minhas análises" (a mesma tela de login do Assistente, num popup).
// Fecha sozinha quando a pessoa entra.
import { createRoot } from 'react-dom/client';
import { supabase } from '../assistente/auth/supabase.ts';
import { TelaLogin } from '../assistente/auth/TelaLogin.tsx';
import '../assistente/estilo.css';

let aberta: HTMLDialogElement | null = null;

export function abrirLogin() {
  if (!supabase || aberta) return;
  const dialogo = document.createElement('dialog');
  dialogo.className = 'popup janela-login';
  dialogo.setAttribute('aria-label', 'Entrar');
  document.body.appendChild(dialogo);
  aberta = dialogo;

  const raiz = createRoot(dialogo);
  raiz.render(
    <>
      <button type="button" className="fechar-login" aria-label="Fechar" onClick={() => dialogo.close()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <TelaLogin
        titulo="Guardar na sua conta"
        nota="Entre para guardar Minhas análises na nuvem e abrir em outros aparelhos. Sem senha: conta Google ou código por e-mail."
      />
    </>,
  );

  const { data } = supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_IN') dialogo.close();
  });
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
  dialogo.addEventListener('close', () => {
    data.subscription.unsubscribe();
    raiz.unmount();
    dialogo.remove();
    aberta = null;
  });
  dialogo.showModal();
}
