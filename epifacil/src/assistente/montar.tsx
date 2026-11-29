// Monta o assistente (chat) dentro da página do EpiFácil, na aba "Assistente" da sidebar
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Assistente from './Assistente.tsx';
import { Portao } from './auth/Portao.tsx';
import './estilo.css';

const raiz = document.getElementById('assistente-raiz');
if (raiz) {
  createRoot(raiz).render(
    <StrictMode>
      <Portao>{(usuario) => <Assistente usuario={usuario} />}</Portao>
    </StrictMode>,
  );
}
