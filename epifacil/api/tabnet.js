// Função da Vercel: repassa consultas ao TabNet do DATASUS, que não aceita chamadas
// direto do navegador. GET /api/tabnet?def=... traz o formulário da tabela;
// POST com { campos: [[nome, valor], ...] } faz a tabulação. Responde { html }.
import http from 'node:http';

const HOST = 'tabnet.datasus.gov.br';
// O TabNet reparte as conexões entre servidores e um deles às vezes nem aceita a conexão.
// Por isso: até 5 s para conectar (senão tenta de novo) e o resto do tempo para a tabulação.
const TENTATIVAS = 5;
const TEMPO_CONEXAO = 5000;
const TEMPO_RESPOSTA = 50000;

export const config = { maxDuration: 60 };

function paraLatin1(texto) {
  // Os formulários do TabNet esperam ISO-8859-1 ("Óbitos" vira %D3bitos)
  return Array.from(String(texto), (ch) => {
    const c = ch.charCodeAt(0);
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || '-_.*'.includes(ch)) return ch;
    if (ch === ' ') return '+';
    return c < 256 ? `%${c.toString(16).toUpperCase().padStart(2, '0')}` : '%3F';
  }).join('');
}

function pedir(caminho, corpo) {
  return new Promise((resolver, rejeitar) => {
    const pedido = http.request({
      host: HOST, port: 80, path: `/cgi/${caminho}`, method: corpo ? 'POST' : 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (EpiFacil)',
        ...(corpo ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(corpo) } : {}),
      },
    }, (resposta) => {
      const partes = [];
      resposta.on('data', (p) => partes.push(p));
      resposta.on('end', () => resolver({ status: resposta.statusCode, corpo: Buffer.concat(partes) }));
      resposta.on('error', rejeitar);
    });
    const conexao = setTimeout(() => pedido.destroy(new Error('sem conexão')), TEMPO_CONEXAO);
    pedido.on('socket', (s) => s.on('connect', () => {
      clearTimeout(conexao);
      pedido.setTimeout(TEMPO_RESPOSTA, () => pedido.destroy(new Error('sem resposta')));
    }));
    pedido.on('error', (e) => { clearTimeout(conexao); rejeitar(e); });
    if (corpo) pedido.write(corpo);
    pedido.end();
  });
}

export default async function handler(req, res) {
  const definicao = String(req.query.def || '');
  if (!/^[A-Za-z0-9_/.-]+\.def$/.test(definicao)) {
    res.status(400).json({ erro: 'tabela inválida' });
    return;
  }
  const ehPost = req.method === 'POST';
  let corpo = null;
  if (ehPost) {
    const dados = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    corpo = (dados.campos || []).map(([k, v]) => `${paraLatin1(k)}=${paraLatin1(v)}`).join('&');
  }
  const caminho = `${ehPost ? 'tabcgi.exe' : 'deftohtm.exe'}?${definicao}`;
  for (let i = 0; i < TENTATIVAS; i++) {
    try {
      const { status, corpo: bytes } = await pedir(caminho, corpo);
      if (status >= 400) { res.status(status).json({ erro: 'o TabNet respondeu com erro' }); return; }
      res.setHeader('Cache-Control', ehPost ? 'no-store' : 's-maxage=86400');
      res.status(200).json({ html: new TextDecoder('latin1').decode(bytes) });
      return;
    } catch (e) {
      if (e.message === 'sem resposta') break; // conectou mas a tabulação passou do tempo
    }
  }
  res.status(504).json({ erro: 'o TabNet não respondeu; tente de novo em alguns minutos' });
}
