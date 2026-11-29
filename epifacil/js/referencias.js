// Tabelas de referência: unidades da federação, regiões e IDHM.

export const REGIOES = [
  { codigo: 1, nome: 'Norte' },
  { codigo: 2, nome: 'Nordeste' },
  { codigo: 3, nome: 'Sudeste' },
  { codigo: 4, nome: 'Sul' },
  { codigo: 5, nome: 'Centro-Oeste' },
];

// IDHM 2010: Atlas do Desenvolvimento Humano no Brasil 2013 (PNUD, Ipea, FJP), Censo 2010.
export const UFS = [
  { codigo: 11, sigla: 'RO', nome: 'Rondônia', regiao: 1, idhm2010: 0.690 },
  { codigo: 12, sigla: 'AC', nome: 'Acre', regiao: 1, idhm2010: 0.663 },
  { codigo: 13, sigla: 'AM', nome: 'Amazonas', regiao: 1, idhm2010: 0.674 },
  { codigo: 14, sigla: 'RR', nome: 'Roraima', regiao: 1, idhm2010: 0.707 },
  { codigo: 15, sigla: 'PA', nome: 'Pará', regiao: 1, idhm2010: 0.646 },
  { codigo: 16, sigla: 'AP', nome: 'Amapá', regiao: 1, idhm2010: 0.708 },
  { codigo: 17, sigla: 'TO', nome: 'Tocantins', regiao: 1, idhm2010: 0.699 },
  { codigo: 21, sigla: 'MA', nome: 'Maranhão', regiao: 2, idhm2010: 0.639 },
  { codigo: 22, sigla: 'PI', nome: 'Piauí', regiao: 2, idhm2010: 0.646 },
  { codigo: 23, sigla: 'CE', nome: 'Ceará', regiao: 2, idhm2010: 0.682 },
  { codigo: 24, sigla: 'RN', nome: 'Rio Grande do Norte', regiao: 2, idhm2010: 0.684 },
  { codigo: 25, sigla: 'PB', nome: 'Paraíba', regiao: 2, idhm2010: 0.658 },
  { codigo: 26, sigla: 'PE', nome: 'Pernambuco', regiao: 2, idhm2010: 0.673 },
  { codigo: 27, sigla: 'AL', nome: 'Alagoas', regiao: 2, idhm2010: 0.631 },
  { codigo: 28, sigla: 'SE', nome: 'Sergipe', regiao: 2, idhm2010: 0.665 },
  { codigo: 29, sigla: 'BA', nome: 'Bahia', regiao: 2, idhm2010: 0.660 },
  { codigo: 31, sigla: 'MG', nome: 'Minas Gerais', regiao: 3, idhm2010: 0.731 },
  { codigo: 32, sigla: 'ES', nome: 'Espírito Santo', regiao: 3, idhm2010: 0.740 },
  { codigo: 33, sigla: 'RJ', nome: 'Rio de Janeiro', regiao: 3, idhm2010: 0.761 },
  { codigo: 35, sigla: 'SP', nome: 'São Paulo', regiao: 3, idhm2010: 0.783 },
  { codigo: 41, sigla: 'PR', nome: 'Paraná', regiao: 4, idhm2010: 0.749 },
  { codigo: 42, sigla: 'SC', nome: 'Santa Catarina', regiao: 4, idhm2010: 0.774 },
  { codigo: 43, sigla: 'RS', nome: 'Rio Grande do Sul', regiao: 4, idhm2010: 0.746 },
  { codigo: 50, sigla: 'MS', nome: 'Mato Grosso do Sul', regiao: 5, idhm2010: 0.729 },
  { codigo: 51, sigla: 'MT', nome: 'Mato Grosso', regiao: 5, idhm2010: 0.725 },
  { codigo: 52, sigla: 'GO', nome: 'Goiás', regiao: 5, idhm2010: 0.735 },
  { codigo: 53, sigla: 'DF', nome: 'Distrito Federal', regiao: 5, idhm2010: 0.824 },
];

export function semAcento(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

// Reconhece nomes como "52 Goiás", "GO", "Goias", "Região Centro-Oeste", "1 Região Norte", "Brasil".
// Retorna { nivel: 'uf' | 'regiao' | 'brasil', codigo, nome } ou null.
export function identificarLocal(textoOriginal) {
  const bruto = String(textoOriginal ?? '').trim();
  if (!bruto) return null;
  const texto = semAcento(bruto).replace(/^\.+\s*/, '');
  const codigoNum = (texto.match(/^(\d+)\b/) || [])[1];
  const resto = texto.replace(/^\d+\s*/, '').replace(/^regiao\s+/, '').replace(/\s+/g, ' ').trim();

  if (resto === 'brasil' || resto === 'total brasil') {
    return { nivel: 'brasil', codigo: 1, nome: 'Brasil' };
  }
  for (const uf of UFS) {
    if (resto === semAcento(uf.nome) || resto === uf.sigla.toLowerCase()) {
      return { nivel: 'uf', codigo: uf.codigo, nome: uf.nome, sigla: uf.sigla };
    }
  }
  for (const r of REGIOES) {
    if (resto === semAcento(r.nome) || resto === semAcento(r.nome).replace('-', ' ')) {
      return { nivel: 'regiao', codigo: r.codigo, nome: r.nome };
    }
  }
  // Só o código, sem nome
  if (codigoNum && !resto) {
    const uf = UFS.find((u) => u.codigo === Number(codigoNum));
    if (uf) return { nivel: 'uf', codigo: uf.codigo, nome: uf.nome, sigla: uf.sigla };
  }
  return null;
}

// Preposição usada antes do nome do estado ("no Ceará", "na Bahia", "em Goiás")
const PREPOSICAO_UF = {
  AC: 'no', AP: 'no', AM: 'no', BA: 'na', CE: 'no', DF: 'no', ES: 'no', MA: 'no', MT: 'em', MS: 'em',
  PA: 'no', PB: 'na', PR: 'no', PI: 'no', RJ: 'no', RN: 'no', RS: 'no', TO: 'no',
  AL: 'em', GO: 'em', MG: 'em', PE: 'em', RO: 'em', RR: 'em', SC: 'em', SP: 'em', SE: 'em',
};
export function preposicaoUF(sigla) {
  return PREPOSICAO_UF[sigla] || 'em';
}

export function idhmDaUF(codigo) {
  const uf = UFS.find((u) => u.codigo === codigo);
  return uf ? uf.idhm2010 : null;
}
