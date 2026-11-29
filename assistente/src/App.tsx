import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { conversar } from './chat/conversa.ts';
import { carregarR } from './ferramentas/r.ts';
import { CartaoFerramenta } from './componentes/CartaoFerramenta.tsx';
import type { Item, MensagemApi } from './tipos.ts';
import type { Usuario } from './auth/Portao.tsx';

const SUGESTOES = [
  'Como está a tendência da dengue nos estados do Nordeste nos últimos 10 anos?',
  'Quero estudar a mortalidade infantil por região do Brasil. Por onde começo?',
  'O que é a regressão de Prais-Winsten e por que usar em séries temporais?',
];

const NOMES_FERRAMENTAS: Record<string, string> = {
  ver_opcoes_tabnet: 'Consultando o formulário do TabNet',
  buscar_tabnet: 'Buscando os dados no TabNet',
  analisar_tendencia: 'Calculando taxas e tendência no R',
};

let proximoId = 1;

export default function App({ usuario }: { usuario: Usuario }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [entrada, setEntrada] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const historico = useRef<MensagemApi[]>([]);
  const cancelar = useRef<AbortController | null>(null);
  const fimDaLista = useRef<HTMLDivElement>(null);
  const idDaFerramenta = useRef(new Map<string, number>());

  // Começa a carregar o R logo, para a primeira análise não esperar
  useEffect(() => { carregarR().catch(() => {}); }, []);
  useEffect(() => { fimDaLista.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [itens]);

  const atualizar = (id: number, mudar: (i: Item) => Item) =>
    setItens((lista) => lista.map((i) => (i.id === id ? mudar(i) : i)));

  async function enviar(texto: string) {
    const pergunta = texto.trim();
    if (!pergunta || ocupado) return;
    setEntrada('');
    setOcupado(true);
    setItens((l) => [...l, { id: proximoId++, tipo: 'usuario', texto: pergunta }]);
    const controle = new AbortController();
    cancelar.current = controle;
    let respostaAtual = 0;
    // A pergunta entra no histórico já agora: se a resposta falhar, ela segue junto com a próxima mensagem
    historico.current = [...historico.current, { role: 'user', content: pergunta }];

    try {
      await conversar(historico.current, {
        inicioResposta: () => {
          if (controle.signal.aborted) return;
          respostaAtual = proximoId++;
          setItens((l) => [...l, { id: respostaAtual, tipo: 'assistente', texto: '', escrevendo: true }]);
        },
        texto: (pedaco) => atualizar(respostaAtual, (i) => (i.tipo === 'assistente' ? { ...i, texto: i.texto + pedaco } : i)),
        reinicioResposta: () => atualizar(respostaAtual, (i) => (i.tipo === 'assistente' ? { ...i, texto: '' } : i)),
        // Respostas sem texto (só pedido de ferramenta) somem da tela
        fimResposta: () => setItens((l) => l
          .map((i) => (i.id === respostaAtual && i.tipo === 'assistente' ? { ...i, escrevendo: false } : i))
          .filter((i) => !(i.id === respostaAtual && i.tipo === 'assistente' && !i.texto.trim()))),
        inicioFerramenta: (idApi, nome) => {
          if (controle.signal.aborted) return;
          const id = proximoId++;
          idDaFerramenta.current.set(idApi, id);
          setItens((l) => [...l, { id, tipo: 'ferramenta', nome, estado: 'rodando', resumo: NOMES_FERRAMENTAS[nome] || nome }]);
        },
        fimFerramenta: (idApi, ok, resumo, cartao) => {
          const id = idDaFerramenta.current.get(idApi);
          if (id) atualizar(id, (i) => (i.tipo === 'ferramenta' ? { ...i, estado: ok ? 'ok' : 'erro', resumo, cartao } : i));
        },
        // Depois de "Nova conversa", uma resposta atrasada não volta para o histórico
        historico: (m) => { if (!controle.signal.aborted) historico.current = m; },
      }, controle.signal);
    } catch (e) {
      if (!controle.signal.aborted) {
        setItens((l) => [...l, { id: proximoId++, tipo: 'erro', texto: e instanceof Error ? e.message : String(e) }]);
      }
    } finally {
      cancelar.current = null;
      setOcupado(false);
    }
  }

  function novaConversa() {
    cancelar.current?.abort();
    historico.current = [];
    setItens([]);
  }

  const vazio = itens.length === 0;

  return (
    <div className="pagina">
      <header className="topo">
        <div className="marca">
          <img src="/favicon.svg" alt="" width={24} height={24} />
          <span>Estudos Medicinais</span>
          <span className="rotulo-mono">assistente · protótipo</span>
        </div>
        <div className="acoes-topo">
          <a href="https://tabnet.datasus.gov.br" target="_blank" rel="noreferrer" className="link-discreto">Dados: DATASUS e IBGE</a>
          {!vazio && <button type="button" className="botao-secundario" onClick={novaConversa}>Nova conversa</button>}
          {usuario
            ? (
              <span className="conta">
                <span className="conta-email" title={usuario.email}>{usuario.email}</span>
                <button type="button" className="link-acao" onClick={() => { novaConversa(); usuario.sair(); }}>Sair</button>
              </span>
            )
            : <span className="rotulo-mono aviso-login" title="Configure o Supabase no .env.local para ligar o login">login desligado</span>}
        </div>
      </header>

      <main className="conversa">
        {vazio ? (
          <section className="boas-vindas">
            <h1>Do DATASUS ao artigo, conversando.</h1>
            <p>
              Diga o que você quer estudar. Eu busco os dados no TabNet, calculo as taxas com a população do IBGE,
              analiso a tendência no R e explico os resultados. Também tiro dúvidas de epidemiologia e estatística.
            </p>
            <div className="sugestoes">
              {SUGESTOES.map((s) => (
                <button key={s} type="button" className="sugestao" onClick={() => enviar(s)}>{s}</button>
              ))}
            </div>
            <p className="aviso-privacidade">
              As mensagens e os resultados das análises são enviados ao Claude (Anthropic) para gerar as respostas.
              Não escreva dados que identifiquem pacientes.
            </p>
          </section>
        ) : (
          <div className="mensagens">
            {itens.map((item) => <ItemConversa key={item.id} item={item} />)}
            {ocupado && !itens.some((i) => (i.tipo === 'assistente' && i.escrevendo && i.texto) || (i.tipo === 'ferramenta' && i.estado === 'rodando')) && (
              <div className="pensando"><span className="ponto" /><span className="ponto" /><span className="ponto" /></div>
            )}
            <div ref={fimDaLista} />
          </div>
        )}
      </main>

      <form className="caixa-entrada" onSubmit={(e) => { e.preventDefault(); enviar(entrada); }}>
        <textarea
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(entrada); } }}
          placeholder="Pergunte ou peça uma análise…"
          rows={1}
          aria-label="Mensagem"
        />
        {ocupado
          ? <button type="button" className="botao-principal" onClick={() => cancelar.current?.abort()}>Parar</button>
          : <button type="submit" className="botao-principal" disabled={!entrada.trim()}>Enviar</button>}
      </form>
    </div>
  );
}

function ItemConversa({ item }: { item: Item }) {
  if (item.tipo === 'usuario') return <div className="balao balao-usuario">{item.texto}</div>;
  if (item.tipo === 'erro') return <div className="balao balao-erro">{item.texto}</div>;
  if (item.tipo === 'assistente') {
    return (
      <div className={`balao balao-assistente${item.escrevendo ? ' escrevendo' : ''}`}>
        <Markdown>{item.texto}</Markdown>
      </div>
    );
  }
  return (
    <div className={`ferramenta ferramenta-${item.estado}`}>
      <div className="ferramenta-linha">
        <span className="ferramenta-icone" aria-hidden>{item.estado === 'rodando' ? '' : item.estado === 'ok' ? '✓' : '!'}</span>
        <span className="rotulo-mono">{item.estado === 'rodando' ? `${item.resumo}…` : item.resumo}</span>
      </div>
      {item.cartao && <CartaoFerramenta cartao={item.cartao} />}
    </div>
  );
}
