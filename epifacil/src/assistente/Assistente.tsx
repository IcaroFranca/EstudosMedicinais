import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { conversar } from './chat/conversa.ts';
import { lerPlanilha, type PlanilhaLida } from './ferramentas/planilha.ts';
import { limparConjuntos } from './ferramentas/executar.ts';
import { CartaoFerramenta } from './componentes/CartaoFerramenta.tsx';
import type { Item, MensagemApi } from './tipos.ts';
import type { Usuario } from './auth/Portao.tsx';

const SUGESTOES = [
  'Como está a tendência da dengue nos estados do Nordeste nos últimos 10 anos?',
  'Mostre a prevalência de obesidade em adultos no Brasil ao longo dos anos.',
  'O que é a regressão de Prais-Winsten e por que usar em séries temporais?',
];

const NOMES_FERRAMENTAS: Record<string, string> = {
  ver_opcoes_tabnet: 'Consultando o formulário do TabNet',
  buscar_opcoes_filtro_tabnet: 'Procurando o filtro no TabNet',
  buscar_tabnet: 'Buscando os dados no TabNet',
  buscar_indicador_oms: 'Procurando o indicador na OMS',
  buscar_dados_oms: 'Buscando os dados na OMS',
  analisar_tendencia: 'Calculando a tendência no R',
};

const TIPOS_ACEITOS = '.csv,.txt,.xlsx,.xls';

let proximoId = 1;

export default function Assistente({ usuario }: { usuario: Usuario }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [entrada, setEntrada] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [anexo, setAnexo] = useState<PlanilhaLida | null>(null);
  const [lendoPlanilha, setLendoPlanilha] = useState(false);
  const [erroAnexo, setErroAnexo] = useState('');
  const [arrastando, setArrastando] = useState(false);
  const historico = useRef<MensagemApi[]>([]);
  const cancelar = useRef<AbortController | null>(null);
  const fimDaLista = useRef<HTMLDivElement>(null);
  const campoArquivo = useRef<HTMLInputElement>(null);
  const idDaFerramenta = useRef(new Map<string, number>());

  useEffect(() => { fimDaLista.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [itens]);

  const atualizar = (id: number, mudar: (i: Item) => Item) =>
    setItens((lista) => lista.map((i) => (i.id === id ? mudar(i) : i)));

  async function anexar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErroAnexo('');
    setLendoPlanilha(true);
    try {
      setAnexo(await lerPlanilha(arquivo));
    } catch (e) {
      setErroAnexo(e instanceof Error ? e.message : 'Não consegui ler a planilha.');
    } finally {
      setLendoPlanilha(false);
      if (campoArquivo.current) campoArquivo.current.value = '';
    }
  }

  async function enviar(texto: string) {
    const pergunta = texto.trim() || (anexo ? 'Analise esta planilha.' : '');
    if (!pergunta || ocupado || lendoPlanilha) return;
    const planilha = anexo;
    setEntrada('');
    setAnexo(null);
    setOcupado(true);
    setItens((l) => [
      ...l,
      { id: proximoId++, tipo: 'usuario', texto: pergunta, anexo: planilha?.nome },
      // A tela mostra o que foi lido da planilha
      ...(planilha ? [{ id: proximoId++, tipo: 'ferramenta' as const, nome: 'planilha', estado: 'ok' as const, resumo: planilha.resumo, cartao: planilha.cartao }] : []),
    ]);
    const controle = new AbortController();
    cancelar.current = controle;
    let respostaAtual = 0;
    // A pergunta entra no histórico já agora: se a resposta falhar, ela segue junto com a próxima mensagem.
    // Da planilha, vai só o resumo (totais, colunas), nunca as linhas.
    const conteudo: MensagemApi['content'] = planilha
      ? [{ type: 'text', text: planilha.textoParaClaude }, { type: 'text', text: pergunta }]
      : pergunta;
    historico.current = [...historico.current, { role: 'user', content: conteudo }];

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
    limparConjuntos();
    setItens([]);
    setAnexo(null);
    setErroAnexo('');
  }

  const vazio = itens.length === 0;
  const podeEnviar = !ocupado && !lendoPlanilha && (entrada.trim() !== '' || anexo !== null);

  return (
    <div
      className={`assistente${arrastando ? ' arrastando' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setArrastando(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setArrastando(false); }}
      onDrop={(e) => { e.preventDefault(); setArrastando(false); anexar(e.dataTransfer.files[0]); }}
    >
      <div className="assistente-barra">
        <div>
          <h1>Assistente</h1>
          <p>Peça uma análise conversando: eu busco os dados (TabNet, OMS e IBGE) ou uso a sua planilha.</p>
        </div>
        <div className="assistente-acoes">
          {!vazio && <button type="button" className="botao-secundario" onClick={novaConversa}>Nova conversa</button>}
          {usuario
            ? (
              <span className="conta">
                {usuario.admin && <span className="selo-admin" title="Administrador: sem cobrança e sem limite de uso">admin</span>}
                <span className="conta-email" title={usuario.email}>{usuario.email}</span>
                <button type="button" className="link-chat" onClick={() => { novaConversa(); usuario.sair(); }}>Sair</button>
              </span>
            )
            : <span className="rotulo-mono aviso-login" title="Configure o Supabase no .env.local para ligar o login">login desligado</span>}
        </div>
      </div>

      <div className="conversa">
        {vazio ? (
          <section className="boas-vindas">
            <h2>Do DATASUS ao artigo, conversando.</h2>
            <p>
              Diga o que você quer estudar. Eu busco os dados no TabNet ou na OMS, calculo as taxas com a população do IBGE,
              analiso a tendência no R e explico os resultados. Se já tiver os dados, anexe a planilha. Também tiro dúvidas de
              epidemiologia e estatística.
            </p>
            <div className="sugestoes">
              {SUGESTOES.map((s) => (
                <button key={s} type="button" className="sugestao" onClick={() => enviar(s)}>{s}</button>
              ))}
            </div>
            <p className="aviso-privacidade">
              As mensagens e os resultados das análises são enviados ao Claude (Anthropic) para gerar as respostas.
              Das planilhas, vão só os totais e os nomes das colunas, nunca as linhas. Não escreva dados que identifiquem pacientes.{' '}
              <a href="/privacidade.html" target="_blank" rel="noopener">Política de privacidade</a>.
            </p>
          </section>
        ) : (
          <div className="mensagens">
            {itens.map((item) => <ItemConversa key={item.id} item={item} />)}
            {ocupado && !itens.some((i) => (i.tipo === 'assistente' && i.escrevendo && i.texto) || (i.tipo === 'ferramenta' && i.estado === 'rodando')) && (
              <div className="pensando"><span className="bolinha" /><span className="bolinha" /><span className="bolinha" /></div>
            )}
            <div ref={fimDaLista} />
          </div>
        )}
      </div>

      <form className="caixa-entrada" onSubmit={(e) => { e.preventDefault(); enviar(entrada); }}>
        {(anexo || lendoPlanilha || erroAnexo) && (
          <div className="anexos">
            {lendoPlanilha && <span className="anexo">Lendo a planilha…</span>}
            {anexo && (
              <span className="anexo" title={anexo.resumo}>
                <IconeClipe /> {anexo.nome}
                <button type="button" aria-label="Remover a planilha" onClick={() => setAnexo(null)}>×</button>
              </span>
            )}
            {erroAnexo && <span className="anexo anexo-erro">{erroAnexo}</span>}
          </div>
        )}
        <div className="linha-entrada">
          <input ref={campoArquivo} type="file" accept={TIPOS_ACEITOS} hidden onChange={(e) => anexar(e.target.files?.[0])} />
          <button
            type="button" className="botao-anexar" title="Anexar planilha (CSV ou Excel)" aria-label="Anexar planilha"
            onClick={() => campoArquivo.current?.click()} disabled={ocupado || lendoPlanilha}
          >
            <IconeClipe />
          </button>
          <textarea
            value={entrada}
            onChange={(e) => setEntrada(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(entrada); } }}
            placeholder={anexo ? 'O que você quer saber sobre esta planilha?' : 'Pergunte, peça uma análise ou anexe uma planilha…'}
            rows={1}
            aria-label="Mensagem"
          />
          {ocupado
            ? <button type="button" className="botao-principal" onClick={() => cancelar.current?.abort()}>Parar</button>
            : <button type="submit" className="botao-principal" disabled={!podeEnviar}>Enviar</button>}
        </div>
      </form>
      {arrastando && <div className="solte-aqui">Solte a planilha para anexar</div>}
    </div>
  );
}

function IconeClipe() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    </svg>
  );
}

function ItemConversa({ item }: { item: Item }) {
  if (item.tipo === 'usuario') {
    return (
      <div className="balao balao-usuario">
        {item.anexo && <span className="balao-anexo"><IconeClipe /> {item.anexo}</span>}
        {item.texto}
      </div>
    );
  }
  if (item.tipo === 'erro') return <div className="balao balao-erro">{item.texto}</div>;
  if (item.tipo === 'assistente') {
    return (
      <div className={`balao balao-assistente${item.escrevendo ? ' escrevendo' : ''}`}>
        <Markdown remarkPlugins={[remarkGfm]}>{item.texto}</Markdown>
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
