import type { ResultadoTendencia } from '../tipos.ts';

// Pontos de cada ano e a curva ajustada por Prais-Winsten (taxa = 10^(b0 + b1·ano) − deslocamento)
const L = 640, A = 260, M = { esq: 56, dir: 16, topo: 16, base: 32 };

function marcas(min: number, max: number, quantas = 5) {
  const passoBruto = (max - min) / quantas || 1;
  const potencia = 10 ** Math.floor(Math.log10(passoBruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= passoBruto) || passoBruto;
  const lista = [];
  for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-9; v += passo) lista.push(Number(v.toFixed(10)));
  return lista;
}

export function GraficoTendencia({ resultado, rotuloY }: { resultado: ResultadoTendencia; rotuloY: string }) {
  const pontos = resultado.serie.filter((r) => Number.isFinite(r.taxa));
  if (pontos.length < 2) return null;
  const anos = pontos.map((p) => p.ano);
  const a0 = Math.min(...anos), a1 = Math.max(...anos);
  const ajuste = (ano: number) => 10 ** ((resultado.b0 ?? 0) + (resultado.b1 ?? 0) * ano) - (resultado.deslocamento ?? 0);
  const curva = Number.isFinite(resultado.b1) ? anos.map((a) => ({ ano: a, taxa: ajuste(a) })) : [];
  const valores = [...pontos.map((p) => p.taxa!), ...curva.map((c) => c.taxa)];
  const yMax = Math.max(...valores) * 1.1 || 1;
  const yMin = Math.min(0, ...valores);
  const x = (ano: number) => M.esq + ((ano - a0) / (a1 - a0 || 1)) * (L - M.esq - M.dir);
  const y = (v: number) => A - M.base - ((v - yMin) / (yMax - yMin)) * (A - M.base - M.topo);
  const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const passoAno = Math.ceil((a1 - a0 + 1) / 10);

  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`${rotuloY} em ${resultado.local}, ${a0} a ${a1}`}>
        {marcas(yMin, yMax).map((v) => (
          <g key={v}>
            <line x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} className="grade" />
            <text x={M.esq - 8} y={y(v)} className="eixo" textAnchor="end" dominantBaseline="middle">{fmt(v)}</text>
          </g>
        ))}
        {anos.filter((a) => (a - a0) % passoAno === 0).map((a) => (
          <text key={a} x={x(a)} y={A - 10} className="eixo" textAnchor="middle">{a}</text>
        ))}
        {curva.length > 1 && (
          <polyline className="curva" points={curva.map((c) => `${x(c.ano)},${y(c.taxa)}`).join(' ')} />
        )}
        {pontos.map((p) => (
          <circle key={p.ano} cx={x(p.ano)} cy={y(p.taxa!)} r={4} className="ponto-serie">
            <title>{`${p.ano}: ${fmt(p.taxa!)} (${p.casos.toLocaleString('pt-BR')} casos)`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="ajuda">
        <span className="legenda-ponto" /> taxa observada <span className="legenda-linha" /> ajuste de Prais-Winsten · {rotuloY}
      </figcaption>
    </figure>
  );
}
