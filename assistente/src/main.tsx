import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { Portao } from './auth/Portao.tsx';
import './estilo.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Portao>{(usuario) => <App usuario={usuario} />}</Portao>
  </StrictMode>,
);
