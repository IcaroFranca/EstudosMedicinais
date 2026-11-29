import { useMemo, useState } from 'react';
import type { Cartao, Registro, ResultadoTendencia } from '../tipos.ts';
import { GraficoTendencia } from './GraficoTendencia.tsx';

const num = (v: number | undefined, casas = 2) =>
  Number.isFinite(v) ? (v as number).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) : '–';
const inteiro = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString('pt-BR') : '–');
const valorP = (p?: number) => (!Number.isFinite(p) ? '–' : (p as number) < 0.001 ? '< 0,001' : num(p, 3));

export function CartaoFerramenta({ cartao }: { cartao: Cartao }) {
  if (cartao.tipo === 'tabela_series') return <TabelaSeries {...cartao} />;
  if (cartao.tipo === 'colunas') {
    return (
      <div className="cartao-ferramenta">
        <h3>{cartao.titulo}</h3>
        <p className="nota">{cartao.descricao}</p>
        <p className="lista-colunas">{cartao.colunas.map((c) => <span key={c} className="coluna">{c}</span>)}</p>
      </div>
    );
  }
  if (cartao.tipo === 'tabela_bruta') {
    return (
      <div className="cartao-ferramenta">
        <h3>{cartao.titulo}</h3>
        <p className="nota">{cartao.descricao}</p>
        <div className="rolagem">
          <table>
            <tbody>{cartao.linhas.map((l, i) => <tr key={i}>{l.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  }
  return <Tendencia titulo={cartao.titulo} rotuloY={cartao.rotuloY} resultados={cartao.resultados} avisos={cartao.avisos} />;
}

type PropsSeries = { titulo: string; descricao: string; valores: 'contagem' | 'valor'; unidade?: string; registros: Registro[] };
function TabelaSeries({ titulo, descricao, valores, unidade, registros }: PropsSeries) {
  const formatar = (v: number) => (valores === 'contagem' ? inteiro(v) : num(v, 1));
  const [aberta, setAberta] = useState(false);
  const { locais, anos, valor } = useMemo(() => {
    const locais = [...new Set(registros.map((r) => r.local))];
    const anos = [...new Set(registros.map((r) => r.ano))].sort((a, b) => a - b);
    const mapa = new Map(registros.map((r) => [`${r.local}|${r.ano}`, r.casos]));
    return { locais, anos, valor: (l: string, a: number) => mapa.get(`${l}|${a}`) };
  }, [registros]);
  return (
    <div className="cartao-ferramenta">
      <h3>{titulo}</h3>
      <p className="nota">{descricao}{unidade ? ` (${unidade})` : ''} · {locais.length} série(s), {anos[0]}–{anos[anos.length - 1]}</p>
      <button type="button" className="link-chat" onClick={() => setAberta(!aberta)}>{aberta ? 'Esconder a tabela' : 'Ver a tabela'}</button>
      {aberta && (
        <div className="rolagem">
          <table>
            <thead><tr><th>Local</th>{anos.map((a) => <th key={a} className="num">{a}</th>)}</tr></thead>
            <tbody>
              {locais.map((l) => (
                <tr key={l}><td>{l}</td>{anos.map((a) => <td key={a} className="num">{formatar(valor(l, a) ?? NaN)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Tendencia({ titulo, rotuloY, resultados, avisos }: { titulo: string; rotuloY: string; resultados: ResultadoTendencia[]; avisos: string[] }) {
  const validos = resultados.filter((r) => !r.erro);
  const [escolhido, setEscolhido] = useState(validos[0]?.local || '');
  const atual = validos.find((r) => r.local === escolhido);
  return (
    <div className="cartao-ferramenta">
      <h3>{titulo}</h3>
      <p className="nota">Regressão de Prais-Winsten sobre o log10 do indicador. VPA = variação percentual anual.</p>
      <div className="rolagem">
        <table>
          <thead>
            <tr><th>Local</th><th>Período</th><th className="num">Inicial</th><th className="num">Final</th><th className="num">VPA (%)</th><th className="num">IC95%</th><th className="num">p</th><th>Tendência</th></tr>
          </thead>
          <tbody>
            {resultados.map((r) => (r.erro ? (
              <tr key={r.local}><td>{r.local}</td><td colSpan={7} className="nota">{r.erro}</td></tr>
            ) : (
              <tr key={r.local} className={r.local === escolhido ? 'selecionada' : ''} onClick={() => setEscolhido(r.local)}>
                <td>{r.local}</td>
                <td className="mono">{r.serie[0].ano}–{r.serie[r.serie.length - 1].ano}</td>
                <td className="num">{num(r.serie[0].taxa)}</td>
                <td className="num">{num(r.serie[r.serie.length - 1].taxa)}</td>
                <td className="num">{num(r.vpa)}</td>
                <td className="num">{num(r.ic_inf)} a {num(r.ic_sup)}</td>
                <td className="num">{valorP(r.p)}</td>
                <td><span className={`emblema emblema-${r.tendencia === 'crescente' ? 'cresce' : r.tendencia === 'decrescente' ? 'cai' : 'estavel'}`}>{r.tendencia}</span></td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      {atual && (
        <>
          {validos.length > 1 && (
            <label className="escolha-local">
              <span className="rotulo-mono">Gráfico de</span>
              <select value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
                {validos.map((r) => <option key={r.local} value={r.local}>{r.local}</option>)}
              </select>
            </label>
          )}
          <GraficoTendencia resultado={atual} rotuloY={rotuloY} />
        </>
      )}
      {avisos.length > 0 && <ul className="avisos">{avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
    </div>
  );
}
