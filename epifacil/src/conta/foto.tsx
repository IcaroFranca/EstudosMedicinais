// Foto de perfil (como no Portal de Chamados): clicar na pessoa no rodapé da barra lateral abre
// esta janela. Escolher a imagem abre o recorte, onde a pessoa arrasta e ajusta o zoom da parte
// que vira a foto (quadrado de 256 px em WebP). "Remover foto" volta para as iniciais.
// A foto vai para o Storage do Supabase (supabase/fotos.sql) e o link fica no perfil da conta
// (user_metadata.foto_url), que o nuvem.js lê para desenhar o rodapé.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '../assistente/auth/supabase.ts';

const TIPOS = ['image/png', 'image/jpeg', 'image/webp'];
const LADO = 256;
const AREA_MAXIMA = 320;
const ZOOM_MAX = 4;

type Recorte = { x: number; y: number; lado: number };
type Posicao = { x: number; y: number; zoom: number };

let aberta: HTMLDialogElement | null = null;

export function abrirFoto({ nome, iniciais, foto }: { nome: string; iniciais: string; foto: string }) {
  if (!supabase || aberta) return;
  const dialogo = document.createElement('dialog');
  dialogo.className = 'popup janela-foto';
  dialogo.setAttribute('aria-labelledby', 'foto-titulo');
  document.body.appendChild(dialogo);
  aberta = dialogo;

  const raiz = createRoot(dialogo);
  raiz.render(<JanelaFoto nome={nome} iniciais={iniciais} fotoAtual={foto} fechar={() => dialogo.close()} />);

  // Clique no fundo escuro fecha (menos no meio de um envio: aí o botão está desligado e o Esc também)
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo && !dialogo.dataset.ocupada) dialogo.close(); });
  dialogo.addEventListener('cancel', (e) => { if (dialogo.dataset.ocupada) e.preventDefault(); });
  dialogo.addEventListener('close', () => {
    raiz.unmount();
    dialogo.remove();
    aberta = null;
  });
  dialogo.showModal();
}

function JanelaFoto({ nome, iniciais, fotoAtual, fechar }: { nome: string; iniciais: string; fotoAtual: string; fechar: () => void }) {
  const [escolhida, setEscolhida] = useState<{ arquivo: File; url: string } | null>(null);
  const [recorte, setRecorte] = useState<Recorte | null>(null);
  const [acao, setAcao] = useState<'enviando' | 'removendo' | null>(null);
  const [erro, setErro] = useState('');
  const [fotoQuebrada, setFotoQuebrada] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialogo = aberta;
    if (!dialogo) return;
    if (acao) dialogo.dataset.ocupada = '1';
    else delete dialogo.dataset.ocupada;
  }, [acao]);

  const descartar = () => {
    setEscolhida((atual) => {
      if (atual) URL.revokeObjectURL(atual.url);
      return null;
    });
    setRecorte(null);
  };
  useEffect(() => () => descartar(), []);

  const escolher = (arquivo: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!arquivo) return;
    if (!TIPOS.includes(arquivo.type)) {
      setErro('Escolha uma imagem PNG, JPG ou WebP.');
      return;
    }
    setErro('');
    descartar();
    setEscolhida({ arquivo, url: URL.createObjectURL(arquivo) });
  };

  const salvar = async () => {
    if (!supabase || !escolhida || !recorte) return;
    setErro('');
    setAcao('enviando');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sua sessão terminou. Entre de novo para trocar a foto.');
      const imagem = await paraQuadrado(escolhida.arquivo, recorte);
      const caminho = `${user.id}/foto.webp`;
      const envio = await supabase.storage.from('fotos').upload(caminho, imagem, { upsert: true, contentType: 'image/webp', cacheControl: '3600' });
      if (envio.error) throw envio.error;
      // O "?v=" muda a cada troca: o navegador não mostra a foto antiga guardada
      const link = `${supabase.storage.from('fotos').getPublicUrl(caminho).data.publicUrl}?v=${Date.now()}`;
      const perfil = await supabase.auth.updateUser({ data: { foto_url: link } });
      if (perfil.error) throw perfil.error;
      fechar();
    } catch (e) {
      setErro(mensagemDe(e, 'Não foi possível enviar a foto.'));
    } finally {
      setAcao(null);
    }
  };

  const remover = async () => {
    if (!supabase) return;
    setErro('');
    setAcao('removendo');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sua sessão terminou. Entre de novo para remover a foto.');
      // A foto do Google (se entrou com ele) também some: foto_url vazio quer dizer "sem foto"
      await supabase.storage.from('fotos').remove([`${user.id}/foto.webp`]);
      const perfil = await supabase.auth.updateUser({ data: { foto_url: '' } });
      if (perfil.error) throw perfil.error;
      fechar();
    } catch (e) {
      setErro(mensagemDe(e, 'Não foi possível remover a foto.'));
    } finally {
      setAcao(null);
    }
  };

  const temFoto = Boolean(fotoAtual) && !fotoQuebrada;

  return (
    <div className="popup-corpo">
      <h2 id="foto-titulo">Foto de perfil</h2>
      <p>{escolhida ? 'Escolha a parte da imagem que vira a sua foto.' : nome}</p>

      {escolhida ? (
        <Recortador src={escolhida.url} onChange={setRecorte} />
      ) : (
        <div className="foto-previa">
          <span className="foto-grande" aria-hidden="true">
            {temFoto ? <img src={fotoAtual} alt="" referrerPolicy="no-referrer" onError={() => setFotoQuebrada(true)} /> : iniciais}
          </span>
          <p className="foto-nota">PNG, JPG ou WebP. Depois de escolher, você ajusta a parte que aparece na foto.</p>
        </div>
      )}

      {erro ? <p role="alert" className="foto-erro">{erro}</p> : null}

      <input ref={inputRef} type="file" accept={TIPOS.join(',')} hidden onChange={(e) => escolher(e.target.files?.[0])} />

      <div className="popup-acoes foto-acoes">
        {escolhida ? (
          <>
            <button type="button" className="botao fantasma" disabled={Boolean(acao)} onClick={descartar}>Cancelar</button>
            <span className="foto-acoes-direita">
              <button type="button" className="botao secundario" disabled={Boolean(acao)} onClick={() => inputRef.current?.click()}>Outra</button>
              <button type="button" className="botao principal" disabled={Boolean(acao) || !recorte} onClick={() => void salvar()}>
                {acao === 'enviando' ? 'Salvando…' : 'Salvar foto'}
              </button>
            </span>
          </>
        ) : (
          <>
            {fotoAtual ? (
              <button type="button" className="botao fantasma perigo-texto" disabled={Boolean(acao)} onClick={() => void remover()}>
                {acao === 'removendo' ? 'Removendo…' : 'Remover foto'}
              </button>
            ) : (
              <button type="button" className="botao fantasma" onClick={fechar}>Fechar</button>
            )}
            <button type="button" className="botao principal" disabled={Boolean(acao)} onClick={() => inputRef.current?.click()} autoFocus>
              {temFoto ? 'Trocar foto' : 'Escolher foto'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function mensagemDe(e: unknown, padrao: string) {
  const msg = (e as Error)?.message || '';
  if (/bucket not found/i.test(msg)) return 'As fotos ainda não estão configuradas no Supabase (falta rodar supabase/fotos.sql).';
  if (/row-level security|unauthorized|403/i.test(msg)) return 'O Supabase não deixou enviar a foto (confira as permissões de supabase/fotos.sql).';
  return msg || padrao;
}

// Recorta o quadrado escolhido em 256 px e converte para WebP (cerca de 20 KB)
async function paraQuadrado(arquivo: File, area: Recorte): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const canvas = document.createElement('canvas');
  canvas.width = LADO;
  canvas.height = LADO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível preparar a imagem.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, area.x, area.y, area.lado, area.lado, 0, 0, LADO, LADO);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  if (!blob) throw new Error('Não foi possível preparar a imagem.');
  if (blob.size > 1024 * 1024) throw new Error('A imagem ficou maior que 1 MB. Escolha outra.');
  return blob;
}

// Arrastar move a imagem; roda do mouse, o controle ou + e − mudam o zoom; setas fazem ajuste fino.
// O círculo mostra como a foto vai aparecer. onChange recebe o quadrado em pixels da imagem original.
function Recortador({ src, onChange }: { src: string; onChange: (r: Recorte) => void }) {
  const [AREA] = useState(() => Math.max(200, Math.min(AREA_MAXIMA, window.innerWidth - 80)));
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [pos, setPos] = useState<Posicao>({ x: 0, y: 0, zoom: 1 });
  const arraste = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  const base = natural ? AREA / Math.min(natural.w, natural.h) : 1;

  // Mantém a imagem cobrindo a área inteira (sem sobrar fundo vazio)
  const limitar = useCallback((p: Posicao): Posicao => {
    if (!natural) return p;
    const zoom = Math.min(ZOOM_MAX, Math.max(1, p.zoom));
    const escala = base * zoom;
    const minX = AREA - natural.w * escala;
    const minY = AREA - natural.h * escala;
    return { zoom, x: Math.min(0, Math.max(minX, p.x)), y: Math.min(0, Math.max(minY, p.y)) };
  }, [natural, base, AREA]);

  useEffect(() => {
    if (!natural) return;
    const escala = AREA / Math.min(natural.w, natural.h);
    setPos({ zoom: 1, x: (AREA - natural.w * escala) / 2, y: (AREA - natural.h * escala) / 2 });
  }, [natural, AREA]);

  useEffect(() => {
    if (!natural) return;
    const escala = base * pos.zoom;
    onChange({ x: -pos.x / escala, y: -pos.y / escala, lado: AREA / escala });
  }, [pos, natural, base, onChange, AREA]);

  // Zoom mantendo fixo o ponto (cx, cy) da área (por padrão, o centro)
  const aplicarZoom = useCallback((zoom: number, cx = AREA / 2, cy = AREA / 2) => {
    setPos((p) => {
      const novo = Math.min(ZOOM_MAX, Math.max(1, zoom));
      const fator = novo / p.zoom;
      return limitar({ zoom: novo, x: cx - (cx - p.x) * fator, y: cy - (cy - p.y) * fator });
    });
  }, [limitar, AREA]);

  // Roda do mouse: o React registra "wheel" como passivo, e aqui é preciso impedir a rolagem da página
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setPos((p) => {
        const novo = Math.min(ZOOM_MAX, Math.max(1, p.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
        const fator = novo / p.zoom, cx = e.clientX - r.left, cy = e.clientY - r.top;
        return limitar({ zoom: novo, x: cx - (cx - p.x) * fator, y: cy - (cy - p.y) * fator });
      });
    };
    el.addEventListener('wheel', aoRolar, { passive: false });
    return () => el.removeEventListener('wheel', aoRolar);
  }, [limitar]);

  const escala = base * pos.zoom;

  return (
    <div className="recorte">
      <div
        ref={areaRef}
        className="recorte-area"
        style={{ width: AREA, height: AREA }}
        tabIndex={0}
        role="application"
        aria-label="Área da foto: arraste para posicionar, use as setas para ajustar e + ou − para o zoom"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          arraste.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
        }}
        onPointerMove={(e) => {
          const a = arraste.current;
          if (!a) return;
          setPos((p) => limitar({ ...p, x: a.x + e.clientX - a.px, y: a.y + e.clientY - a.py }));
        }}
        onPointerUp={() => { arraste.current = null; }}
        onPointerCancel={() => { arraste.current = null; }}
        onKeyDown={(e) => {
          const passo = e.shiftKey ? 20 : 5;
          const mover: Record<string, [number, number]> = {
            ArrowLeft: [passo, 0], ArrowRight: [-passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo],
          };
          if (mover[e.key]) {
            e.preventDefault();
            const [dx, dy] = mover[e.key];
            setPos((p) => limitar({ ...p, x: p.x + dx, y: p.y + dy }));
          } else if (e.key === '+' || e.key === '=') {
            e.preventDefault();
            aplicarZoom(pos.zoom * 1.1);
          } else if (e.key === '-') {
            e.preventDefault();
            aplicarZoom(pos.zoom / 1.1);
          }
        }}
      >
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={natural
            ? { width: natural.w * escala, height: natural.h * escala, transform: `translate(${pos.x}px, ${pos.y}px)` }
            : { opacity: 0 }}
        />
        <span className="recorte-mascara" aria-hidden="true" />
      </div>
      <label className="recorte-zoom" style={{ maxWidth: AREA }}>
        <span aria-hidden="true">−</span>
        <input type="range" min={1} max={ZOOM_MAX} step={0.01} value={pos.zoom} onChange={(e) => aplicarZoom(Number(e.target.value))} aria-label="Zoom" />
        <span aria-hidden="true">+</span>
      </label>
      <p className="foto-nota">Arraste para posicionar e ajuste o zoom.</p>
    </div>
  );
}
