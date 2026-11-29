// Função da Vercel: repassa chamadas para a API do Global Health Observatory (OMS),
// que não permite acesso direto do navegador. Uso: /api/oms?caminho=NCD_HYP_PREVALENCE_A&$filter=...
const API_OMS = 'https://ghoapi.azureedge.net/api/';

export default async function handler(req, res) {
  const { caminho = '', ...resto } = req.query;
  if (!/^[A-Za-z0-9_/]+$/.test(String(caminho))) {
    res.status(400).json({ erro: 'caminho inválido' });
    return;
  }
  const busca = new URLSearchParams(resto).toString();
  try {
    const resposta = await fetch(`${API_OMS}${caminho}${busca ? `?${busca}` : ''}`, { headers: { Accept: 'application/json' } });
    const corpo = await resposta.text();
    // Os dados da OMS mudam pouco: guarda por um dia na rede da Vercel
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(resposta.status).send(corpo);
  } catch {
    res.status(502).json({ erro: 'não foi possível falar com a OMS' });
  }
}
