// Causas e contextos clínicos dos distúrbios ácido-base, para comparar o quadro que a pessoa
// digitou com o que a gasometria mostra. Cada causa diz quais distúrbios ela costuma provocar.
//
// Chaves dos distúrbios:
//   acMetAG    acidose metabólica com ânion gap elevado
//   acMetHiper acidose metabólica com ânion gap normal (hiperclorêmica)
//   alcMet     alcalose metabólica
//   acResp     acidose respiratória
//   alcResp    alcalose respiratória

export const NOMES_DISTURBIO = {
  acMetAG: 'acidose metabólica com ânion gap elevado',
  acMetHiper: 'acidose metabólica hiperclorêmica',
  alcMet: 'alcalose metabólica',
  acResp: 'acidose respiratória',
  alcResp: 'alcalose respiratória',
};

// esperado: distúrbios que a causa costuma provocar (basta um deles aparecer para "bater")
export const CAUSAS = [
  // Acidose metabólica com ânion gap elevado
  { id: 'cad', nome: 'Cetoacidose diabética', sinonimos: ['CAD', 'diabetes descompensado', 'hiperglicemia', 'cetose'], esperado: ['acMetAG'], porque: 'Sem insulina, o fígado produz corpos cetônicos (ácidos) que consomem o bicarbonato.' },
  { id: 'cetoacidose-alcoolica', nome: 'Cetoacidose alcoólica', sinonimos: ['alcoolismo', 'etilismo'], esperado: ['acMetAG'], porque: 'Jejum com álcool aumenta a produção de corpos cetônicos.' },
  { id: 'jejum', nome: 'Jejum prolongado', sinonimos: ['desnutrição', 'inanição'], esperado: ['acMetAG'], porque: 'Sem glicose, o corpo queima gordura e produz corpos cetônicos.' },
  { id: 'choque', nome: 'Choque / hipoperfusão', sinonimos: ['choque hipovolêmico', 'choque cardiogênico', 'hipotensão', 'parada cardíaca', 'PCR', 'hemorragia'], esperado: ['acMetAG'], porque: 'Sem oxigênio nos tecidos, o metabolismo vira anaeróbio e produz ácido lático.' },
  { id: 'sepse', nome: 'Sepse / choque séptico', sinonimos: ['infecção grave', 'septicemia'], esperado: ['acMetAG', 'alcResp'], porque: 'A hipoperfusão produz ácido lático; no começo, a hiperventilação da sepse causa alcalose respiratória.' },
  { id: 'insuficiencia-renal', nome: 'Insuficiência renal', sinonimos: ['DRC', 'doença renal crônica', 'IRA', 'lesão renal aguda', 'uremia'], esperado: ['acMetAG', 'acMetHiper'], porque: 'O rim deixa de eliminar ácidos (sulfatos, fosfatos) e de produzir bicarbonato. No início, o ânion gap pode ser normal.' },
  { id: 'metanol', nome: 'Intoxicação por metanol', sinonimos: ['álcool adulterado', 'bebida adulterada'], esperado: ['acMetAG'], porque: 'O metanol vira ácido fórmico no fígado.' },
  { id: 'etilenoglicol', nome: 'Intoxicação por etilenoglicol', sinonimos: ['anticongelante'], esperado: ['acMetAG'], porque: 'O etilenoglicol vira ácidos glicólico e oxálico.' },
  { id: 'salicilatos', nome: 'Intoxicação por salicilatos', sinonimos: ['AAS', 'aspirina', 'ácido acetilsalicílico'], esperado: ['acMetAG', 'alcResp'], porque: 'O salicilato estimula o centro respiratório (alcalose respiratória) e acumula ácidos orgânicos (acidose de ânion gap elevado).' },
  { id: 'rabdomiolise', nome: 'Rabdomiólise', sinonimos: ['lesão muscular', 'esmagamento'], esperado: ['acMetAG'], porque: 'A destruição muscular libera ácidos e pode levar à lesão renal.' },

  // Acidose metabólica hiperclorêmica
  { id: 'diarreia', nome: 'Diarreia', sinonimos: ['gastroenterite', 'diarreia aguda', 'cólera'], esperado: ['acMetHiper'], porque: 'As fezes líquidas levam bicarbonato embora; o cloro sobe para manter a neutralidade.' },
  { id: 'fistula', nome: 'Fístula intestinal ou pancreática', sinonimos: ['ileostomia', 'fístula biliar', 'dreno pancreático'], esperado: ['acMetHiper'], porque: 'As secreções intestinais e pancreáticas são ricas em bicarbonato.' },
  { id: 'atr', nome: 'Acidose tubular renal', sinonimos: ['ATR'], esperado: ['acMetHiper'], porque: 'O túbulo não reabsorve bicarbonato (tipo 2) ou não excreta ácido (tipos 1 e 4).' },
  { id: 'soro', nome: 'Excesso de soro fisiológico', sinonimos: ['SF 0,9%', 'hidratação venosa', 'reposição volêmica', 'cloreto de sódio'], esperado: ['acMetHiper'], porque: 'O soro tem muito cloro e nenhum bicarbonato: dilui o bicarbonato do sangue.' },
  { id: 'acetazolamida', nome: 'Acetazolamida', sinonimos: ['diamox', 'inibidor da anidrase carbônica'], esperado: ['acMetHiper'], porque: 'Bloqueia a anidrase carbônica do túbulo proximal, e o bicarbonato se perde na urina.' },

  // Alcalose metabólica
  { id: 'vomitos', nome: 'Vômitos', sinonimos: ['hiperêmese', 'estenose pilórica', 'obstrução gástrica'], esperado: ['alcMet'], porque: 'Perde-se ácido clorídrico do estômago; a desidratação e a falta de cloro fazem o rim segurar bicarbonato.' },
  { id: 'sng', nome: 'Sonda nasogástrica em drenagem', sinonimos: ['SNG', 'aspiração gástrica'], esperado: ['alcMet'], porque: 'A drenagem retira o ácido do estômago, como nos vômitos.' },
  { id: 'diureticos', nome: 'Diuréticos de alça ou tiazídicos', sinonimos: ['furosemida', 'hidroclorotiazida', 'diurético'], esperado: ['alcMet'], porque: 'A perda de volume, cloro e potássio faz o rim reabsorver bicarbonato e excretar H⁺.' },
  { id: 'hiperaldosteronismo', nome: 'Hiperaldosteronismo', sinonimos: ['síndrome de Conn', 'aldosterona', 'Cushing'], esperado: ['alcMet'], porque: 'A aldosterona faz o túbulo coletor excretar H⁺ e K⁺.' },
  { id: 'bicarbonato', nome: 'Excesso de bicarbonato ou antiácidos', sinonimos: ['síndrome leite-álcali', 'reposição de bicarbonato'], esperado: ['alcMet'], porque: 'Entra base no organismo mais rápido do que o rim consegue eliminar.' },
  { id: 'hipocalemia', nome: 'Hipocalemia', sinonimos: ['potássio baixo'], esperado: ['alcMet'], porque: 'Com pouco potássio, o H⁺ entra nas células e o rim excreta mais H⁺.' },

  // Acidose respiratória
  { id: 'dpoc', nome: 'DPOC', sinonimos: ['enfisema', 'bronquite crônica', 'doença pulmonar obstrutiva crônica', 'retentor de CO2'], esperado: ['acResp'], porque: 'A obstrução crônica do fluxo aéreo retém CO₂.' },
  { id: 'depressao-respiratoria', nome: 'Depressão respiratória por drogas', sinonimos: ['opioides', 'morfina', 'benzodiazepínicos', 'overdose', 'sedação', 'intoxicação'], esperado: ['acResp'], porque: 'Os sedativos deprimem o centro respiratório: a pessoa hipoventila e retém CO₂.' },
  { id: 'neuromuscular', nome: 'Doença neuromuscular', sinonimos: ['Guillain-Barré', 'miastenia', 'ELA', 'lesão medular', 'fraqueza muscular'], esperado: ['acResp'], porque: 'Os músculos da respiração não conseguem ventilar o suficiente.' },
  { id: 'obesidade-hipoventilacao', nome: 'Síndrome de obesidade-hipoventilação', sinonimos: ['Pickwick', 'obesidade'], esperado: ['acResp'], porque: 'O peso sobre o tórax e a menor resposta ao CO₂ causam hipoventilação crônica.' },
  { id: 'asma', nome: 'Crise de asma', sinonimos: ['broncoespasmo', 'asma grave'], esperado: ['alcResp', 'acResp'], porque: 'No início, a pessoa hiperventila (alcalose); se a crise é grave e ela se cansa, o CO₂ sobe (acidose respiratória, sinal de gravidade).' },

  // Alcalose respiratória
  { id: 'ansiedade', nome: 'Ansiedade / hiperventilação', sinonimos: ['crise de pânico', 'síndrome de hiperventilação'], esperado: ['alcResp'], porque: 'Respirar rápido demais elimina CO₂.' },
  { id: 'dor', nome: 'Dor', sinonimos: ['dor intensa'], esperado: ['alcResp'], porque: 'A dor aumenta a frequência respiratória.' },
  { id: 'febre', nome: 'Febre', sinonimos: ['hipertermia'], esperado: ['alcResp'], porque: 'A febre aumenta o metabolismo e estimula a ventilação.' },
  { id: 'gravidez', nome: 'Gravidez', sinonimos: ['gestação', 'gestante'], esperado: ['alcResp'], porque: 'A progesterona estimula o centro respiratório; uma alcalose respiratória leve é normal na gestação.' },
  { id: 'altitude', nome: 'Altitude elevada', sinonimos: ['montanha', 'hipóxia de altitude'], esperado: ['alcResp'], porque: 'O ar rarefeito causa hipoxemia, que estimula a ventilação.' },
  { id: 'tep', nome: 'Tromboembolismo pulmonar', sinonimos: ['TEP', 'embolia pulmonar'], esperado: ['alcResp'], porque: 'A hipoxemia e os receptores do pulmão estimulam a hiperventilação.' },
  { id: 'pneumonia', nome: 'Pneumonia', sinonimos: ['PAC', 'infecção pulmonar'], esperado: ['alcResp', 'acResp'], porque: 'A hipoxemia leva à hiperventilação; se a pneumonia é muito extensa e a pessoa entra em fadiga, o CO₂ sobe.' },
  { id: 'edema-pulmonar', nome: 'Edema agudo de pulmão', sinonimos: ['EAP', 'insuficiência cardíaca descompensada', 'congestão pulmonar'], esperado: ['alcResp', 'acResp'], porque: 'No início, hiperventilação; nos casos graves, retenção de CO₂.' },
  { id: 'cirrose', nome: 'Insuficiência hepática / cirrose', sinonimos: ['hepatopatia', 'encefalopatia hepática'], esperado: ['alcResp'], porque: 'Substâncias que o fígado não elimina (como a amônia) estimulam a ventilação.' },
  { id: 'ventilacao-mecanica', nome: 'Ventilação mecânica excessiva', sinonimos: ['ventilador', 'intubado', 'VM'], esperado: ['alcResp', 'acResp'], porque: 'O ventilador ajustado com volume ou frequência altos demais elimina CO₂ (ou retém, se ajustado baixo).' },
];

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Causas cujo nome ou sinônimo contém todas as palavras digitadas. Sem termo, devolve todas. */
export function buscarCausas(termo) {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return CAUSAS;
  return CAUSAS
    .map((c) => {
      const nome = semAcento(c.nome);
      const sinonimos = c.sinonimos.map(semAcento);
      const bateNome = palavras.every((p) => nome.includes(p));
      const sinonimo = sinonimos.find((s) => palavras.every((p) => s.includes(p)));
      return { c, nota: bateNome ? (nome.startsWith(palavras[0]) ? 0 : 1) : sinonimo != null ? 2 : -1, sinonimo };
    })
    .filter((x) => x.nota >= 0)
    .sort((a, b) => a.nota - b.nota)
    .map((x) => x.c);
}

/** Causa do catálogo cujo nome ou sinônimo é exatamente o texto (sem acento nem maiúsculas). */
export function causaExata(texto) {
  const t = semAcento(texto).trim();
  return CAUSAS.find((c) => semAcento(c.nome) === t || c.sinonimos.some((s) => semAcento(s) === t)) ?? null;
}
