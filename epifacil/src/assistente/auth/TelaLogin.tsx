import { useEffect, useState } from 'react';
import { supabase, provedoresAtivos, type Provedores } from './supabase.ts';

// Entrar sem senha: com a conta Google ou com um código enviado por e-mail
// (o Supabase manda de 6 a 10 dígitos, conforme o painel: Authentication > Sign In / Providers > Email)
// Usada no Assistente (tela cheia) e na janela de login de Minhas análises
export function TelaLogin({
  titulo = 'Entrar no assistente',
  nota = '',
}: { titulo?: string; nota?: string } = {}) {
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'erro' | 'info'; texto: string } | null>(null);
  const [provedores, setProvedores] = useState<Provedores | null>(null);

  useEffect(() => {
    let ativo = true;
    provedoresAtivos().then((p) => { if (ativo) setProvedores(p); });
    return () => { ativo = false; };
  }, []);

  if (!supabase) return null;
  // O botão do Google só aparece com o Google ligado no Supabase (sem ele, o clique dá erro)
  const comGoogle = provedores?.google === true;
  const auth = supabase.auth;

  async function entrarComGoogle() {
    setOcupado(true);
    setMensagem(null);
    const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (error) {
      setMensagem({ tipo: 'erro', texto: 'Não consegui abrir o login do Google. Tente de novo.' });
      setOcupado(false);
    }
  }

  async function enviarCodigo(e: React.FormEvent) {
    e.preventDefault();
    const endereco = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco)) {
      setMensagem({ tipo: 'erro', texto: 'Digite um e-mail válido.' });
      return;
    }
    setOcupado(true);
    setMensagem(null);
    const { error } = await auth.signInWithOtp({ email: endereco, options: { shouldCreateUser: true } });
    setOcupado(false);
    if (error) {
      const muitos = error.status === 429;
      setMensagem({ tipo: 'erro', texto: muitos ? 'Muitos pedidos de código. Espere um minuto e tente de novo.' : 'Não consegui enviar o código. Confira o e-mail e tente de novo.' });
      return;
    }
    setEmail(endereco);
    setEtapa('codigo');
    setMensagem({ tipo: 'info', texto: `Enviei um código para ${endereco}. Ele vale por alguns minutos; confira também o spam.` });
  }

  async function confirmarCodigo(e: React.FormEvent) {
    e.preventDefault();
    const token = codigo.replace(/\D/g, '');
    if (token.length < 6) {
      setMensagem({ tipo: 'erro', texto: 'Digite o código inteiro, como veio no e-mail.' });
      return;
    }
    setOcupado(true);
    setMensagem(null);
    const { error } = await auth.verifyOtp({ email, token, type: 'email' });
    setOcupado(false);
    // Deu certo: o App percebe a sessão nova e troca de tela sozinho
    if (error) setMensagem({ tipo: 'erro', texto: 'Código inválido ou vencido. Confira ou peça um novo.' });
  }

  return (
    <div className="login">
      <div className="login-cartao">
        <img src="/favicon.svg" alt="" width={36} height={36} />
        <h1>{titulo}</h1>
        <p className="nota">
          {nota && `${nota} `}
          {comGoogle ? 'Sem senha: entre com a sua conta Google ou receba um código por e-mail.' : 'Sem senha: você recebe um código por e-mail.'}
        </p>

        {comGoogle && <>
        <button type="button" className="botao-google" onClick={entrarComGoogle} disabled={ocupado}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          Entrar com Google
        </button>

        <div className="separador"><span>ou</span></div>
        </>}

        {etapa === 'email' ? (
          <form onSubmit={enviarCodigo} className="login-form">
            <label className="rotulo-mono" htmlFor="email">E-mail</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" />
            <button type="submit" className="botao-principal" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Receber código'}</button>
          </form>
        ) : (
          <form onSubmit={confirmarCodigo} className="login-form">
            <label className="rotulo-mono" htmlFor="codigo">Código do e-mail</label>
            <input
              id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus
              value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="00000000" className="campo-codigo"
            />
            <button type="submit" className="botao-principal" disabled={ocupado}>{ocupado ? 'Conferindo…' : 'Entrar'}</button>
            <button type="button" className="link-chat" onClick={() => { setEtapa('email'); setCodigo(''); setMensagem(null); }}>Usar outro e-mail</button>
          </form>
        )}

        {mensagem && <p className={mensagem.tipo === 'erro' ? 'login-erro' : 'login-info'} role="status">{mensagem.texto}</p>}

        <p className="login-rodape">
          Ao entrar, você concorda com a <a href="/privacidade.html" target="_blank" rel="noopener">política de privacidade</a>.
        </p>
      </div>
    </div>
  );
}
