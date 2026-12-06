// Portão do site: ninguém vê o EpiFácil sem entrar na conta.
// Enquanto confere a sessão salva, a página fica escondida (data-portao="conferindo", posto no <head>);
// sem sessão, mostra a tela de login em tela cheia; com sessão, abre o site.
// Sem Supabase configurado (só no computador de quem desenvolve), o site abre direto.
import { createRoot, type Root } from 'react-dom/client';
import { supabase } from '../assistente/auth/supabase.ts';
import { TelaLogin } from '../assistente/auth/TelaLogin.tsx';
import { apagarRascunho } from '../../js/rascunho.js';
import '../assistente/estilo.css';

const raizHtml = document.documentElement;
const elemento = document.getElementById('portao');
let raizReact: Root | null = null;

function abrirSite() {
  raizHtml.removeAttribute('data-portao');
  raizReact?.unmount();
  raizReact = null;
}

function mostrarLogin() {
  raizHtml.setAttribute('data-portao', 'fechado');
  if (!elemento || raizReact) return;
  raizReact = createRoot(elemento);
  raizReact.render(
    <TelaLogin
      titulo="Entrar no EpiFácil"
      nota="Ferramentas de estudo para medicina: estudos ecológicos com dados públicos, assistente com IA e calculadoras."
    />,
  );
}

if (!supabase) {
  abrirSite();
} else {
  supabase.auth.getSession().then(({ data }) => (data.session ? abrirSite() : mostrarLogin()));
  supabase.auth.onAuthStateChange((evento, sessao) => {
    if (sessao) { abrirSite(); return; }
    if (evento === 'SIGNED_OUT') {
      // Saiu: some com o rascunho da tela (computador compartilhado) e recarrega, para a próxima
      // pessoa começar do zero na tela de login. O instante de espera deixa Minhas análises
      // (nuvem.js) tirar as análises da conta deste navegador antes.
      setTimeout(async () => {
        await apagarRascunho();
        location.reload();
      }, 50);
    }
  });
}
