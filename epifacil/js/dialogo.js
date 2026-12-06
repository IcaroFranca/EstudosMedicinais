// Popups no visual do app (substituem alert, confirm e prompt do navegador).
// Usa <dialog>, que já cuida do foco, da tecla Esc e da leitura por leitores de tela.

function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function abrir({ titulo, mensagem = '', campo = null, botoes }) {
  return new Promise((resolver) => {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'popup';
    dialogo.setAttribute('aria-labelledby', 'popup-titulo');
    dialogo.innerHTML = `
      <form method="dialog" class="popup-corpo">
        <h2 id="popup-titulo">${escapar(titulo)}</h2>
        ${mensagem ? `<p>${mensagem}</p>` : ''}
        ${campo ? `<label class="popup-campo">${escapar(campo.rotulo)}<input type="text" name="valor" value="${escapar(campo.valor || '')}" maxlength="120" required></label>` : ''}
        <div class="popup-acoes">
          ${botoes.map((b) => `<button type="${b.valor === 'ok' ? 'submit' : 'button'}" value="${b.valor}" class="botao ${b.classe}">${escapar(b.texto)}</button>`).join('')}
        </div>
      </form>`;
    document.body.appendChild(dialogo);

    const fechar = (resultado) => {
      dialogo.close();
      dialogo.remove();
      resolver(resultado);
    };
    const entrada = dialogo.querySelector('input');
    dialogo.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      fechar(campo ? entrada.value.trim() || null : true);
    });
    dialogo.querySelectorAll('button[type="button"]').forEach((b) => b.addEventListener('click', () => fechar(campo ? null : false)));
    dialogo.addEventListener('cancel', (e) => { e.preventDefault(); fechar(campo ? null : false); });
    // Clique no fundo escuro fecha como "cancelar"
    dialogo.addEventListener('click', (e) => { if (e.target === dialogo) fechar(campo ? null : false); });

    dialogo.showModal();
    if (entrada) { entrada.focus(); entrada.select(); }
    else dialogo.querySelector(botoes.find((b) => b.foco) ? `button[value="${botoes.find((b) => b.foco).valor}"]` : 'button').focus();
  });
}

// Confirmação. Em ações destrutivas, o foco começa em "Cancelar".
export function confirmar({ titulo, mensagem, textoConfirmar = 'Confirmar', perigo = false }) {
  return abrir({
    titulo,
    mensagem,
    botoes: [
      { valor: 'cancelar', texto: 'Cancelar', classe: 'secundario', foco: perigo },
      { valor: 'ok', texto: textoConfirmar, classe: perigo ? 'perigo' : 'principal', foco: !perigo },
    ],
  });
}

// Pede um texto (ex.: novo nome). Devolve o texto ou null se cancelar.
export function pedirTexto({ titulo, rotulo, valor = '', textoConfirmar = 'Salvar' }) {
  return abrir({
    titulo,
    campo: { rotulo, valor },
    botoes: [
      { valor: 'cancelar', texto: 'Cancelar', classe: 'secundario' },
      { valor: 'ok', texto: textoConfirmar, classe: 'principal' },
    ],
  });
}

// Aviso com um botão só
export function avisar({ titulo, mensagem }) {
  return abrir({ titulo, mensagem, botoes: [{ valor: 'ok', texto: 'Entendi', classe: 'principal', foco: true }] });
}

// Aviso rápido no canto inferior direito, que some sozinho (padrão: 3 segundos).
// Um aviso novo substitui o anterior em vez de empilhar.
let avisoRapido = null;
export function notificar(mensagem, { duracao = 3000 } = {}) {
  if (!avisoRapido) {
    avisoRapido = document.createElement('div');
    avisoRapido.className = 'aviso-rapido';
    avisoRapido.setAttribute('role', 'status');
    avisoRapido.setAttribute('aria-live', 'polite');
    document.body.appendChild(avisoRapido);
  }
  const el = avisoRapido;
  clearTimeout(el._timer);
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg><span>${escapar(mensagem)}</span>`;
  // Força o recálculo para a entrada animar também quando o aviso reaparece
  el.classList.remove('visivel');
  void el.offsetWidth;
  el.classList.add('visivel');
  el._timer = setTimeout(() => el.classList.remove('visivel'), duracao);
}
