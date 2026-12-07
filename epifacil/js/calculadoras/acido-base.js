// Interpretação da gasometria arterial (Biofísica e Fisiologia, 1º ano).
// Passo a passo: coerência pela equação de Henderson-Hasselbalch, pH, distúrbio primário,
// compensação esperada e, com sódio e cloro, ânion gap (corrigido pela albumina) e delta/delta.
// Por fim, compara o resultado com o contexto clínico informado (js/calculadoras/acido-base-causas.js).

import { fmt } from './estrutura.js';
import { CAUSAS, NOMES_DISTURBIO, buscarCausas, causaExata } from './acido-base-causas.js';
import { moleculasAcidoBase } from './acido-base-3d.js';

// Valores de referência da gasometria arterial
const PH = [7.35, 7.45];
const PCO2 = [35, 45];
const HCO3 = [22, 26];
const PCO2_NORMAL = 40;
const HCO3_NORMAL = 24;
const AG_NORMAL = 12; // mEq/L (faixa usual 8–12; varia com o método do laboratório)

// Inteiro sem vírgula (40), senão uma casa (46,2)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);
const intervalo = (centro, folga) => `${n(centro - folga)} a ${n(centro + folga)}`;

/**
 * Interpreta a gasometria. Entradas em mmHg (pCO₂), mEq/L (HCO₃⁻, Na⁺, Cl⁻) e g/dL (albumina);
 * na, cl e albumina podem ser null. contexto: causas do catálogo ou { nome, livre: true };
 * null pula a comparação com o contexto.
 */
export function interpretarGasometria({ ph, pco2, hco3, na = null, cl = null, albumina = null, pao2 = null }, contexto = []) {
  const passos = [];
  const avisos = [];
  const disturbios = []; // em ordem: o primário primeiro, depois os associados

  // 1. Coerência: o pH calculado pela equação deve bater com o medido
  const phCalculado = 6.1 + Math.log10(hco3 / (0.03 * pco2));
  const diferenca = Math.abs(ph - phCalculado);
  const coerente = diferenca <= 0.05;
  passos.push({
    titulo: 'Os valores são coerentes?',
    formula: 'pH = 6,1 + log [HCO₃⁻ ÷ (0,03 × pCO₂)]',
    conta: `6,1 + log [${n(hco3)} ÷ (0,03 × ${n(pco2)})] = ${fmt(phCalculado, 2)}`,
    texto: coerente
      ? `O pH calculado (${fmt(phCalculado, 2)}) bate com o informado (${fmt(ph, 2)}). Os três valores são da mesma gasometria.`
      : `O pH calculado (${fmt(phCalculado, 2)}) difere do informado (${fmt(ph, 2)}) em ${fmt(diferenca, 2)}. Confira se não houve erro de digitação ou se os valores são de amostras diferentes; a interpretação abaixo pode não valer.`,
    tom: coerente ? null : 'alerta',
  });
  if (!coerente) avisos.push('Os valores não batem entre si pela equação de Henderson-Hasselbalch: confira a digitação.');

  // 2. pH
  const estado = ph < PH[0] ? 'acidemia' : ph > PH[1] ? 'alcalemia' : 'normal';
  passos.push({
    titulo: 'Como está o pH?',
    conta: `pH ${fmt(ph, 2)} (referência ${fmt(PH[0], 2)} a ${fmt(PH[1], 2)})`,
    texto: estado === 'acidemia' ? 'Abaixo de 7,35: acidemia.'
      : estado === 'alcalemia' ? 'Acima de 7,45: alcalemia.'
        : 'Dentro da faixa normal. Ainda assim, pCO₂ ou HCO₃⁻ alterados indicam distúrbio misto ou compensado.',
  });

  // 3. Distúrbio primário: qual componente explica o pH?
  const hco3Baixo = hco3 < HCO3[0];
  const hco3Alto = hco3 > HCO3[1];
  const pco2Alto = pco2 > PCO2[1];
  const pco2Baixo = pco2 < PCO2[0];
  const situacao = `pCO₂ ${n(pco2)} mmHg (${fmt(PCO2[0], 0)} a ${fmt(PCO2[1], 0)}) · HCO₃⁻ ${n(hco3)} mEq/L (${fmt(HCO3[0], 0)} a ${fmt(HCO3[1], 0)})`;

  let primario = null; // 'acidose metabólica' | 'alcalose metabólica' | 'acidose respiratória' | 'alcalose respiratória'
  let textoPrimario;
  if (estado === 'acidemia') {
    if (hco3Baixo && pco2Alto) {
      disturbios.push('acidose metabólica', 'acidose respiratória');
      textoPrimario = 'HCO₃⁻ baixo e pCO₂ alta: os dois componentes empurram o pH para baixo. É uma acidose mista, metabólica e respiratória, sem compensação.';
    } else if (hco3Baixo) {
      primario = 'acidose metabólica';
      textoPrimario = 'O HCO₃⁻ baixo explica a acidemia: o distúrbio primário é uma acidose metabólica.';
    } else if (pco2Alto) {
      primario = 'acidose respiratória';
      textoPrimario = 'A pCO₂ alta explica a acidemia: o distúrbio primário é uma acidose respiratória.';
    } else {
      textoPrimario = 'Nem a pCO₂ nem o HCO₃⁻ explicam a acidemia. Confira os valores.';
    }
  } else if (estado === 'alcalemia') {
    if (hco3Alto && pco2Baixo) {
      disturbios.push('alcalose metabólica', 'alcalose respiratória');
      textoPrimario = 'HCO₃⁻ alto e pCO₂ baixa: os dois componentes empurram o pH para cima. É uma alcalose mista, metabólica e respiratória, sem compensação.';
    } else if (hco3Alto) {
      primario = 'alcalose metabólica';
      textoPrimario = 'O HCO₃⁻ alto explica a alcalemia: o distúrbio primário é uma alcalose metabólica.';
    } else if (pco2Baixo) {
      primario = 'alcalose respiratória';
      textoPrimario = 'A pCO₂ baixa explica a alcalemia: o distúrbio primário é uma alcalose respiratória.';
    } else {
      textoPrimario = 'Nem a pCO₂ nem o HCO₃⁻ explicam a alcalemia. Confira os valores.';
    }
  } else if ((pco2Alto && hco3Alto) || (pco2Baixo && hco3Baixo)) {
    // pH normal com os dois alterados no mesmo sentido: o lado do 7,40 para onde o pH pende
    // aponta o distúrbio primário, e a compensação esperada (passo 4) diz se há outro junto
    const altos = pco2Alto;
    const ladoAcido = ph < 7.4;
    const ladoAlcalino = ph > 7.4;
    const descricao = altos ? 'pCO₂ e HCO₃⁻ altos' : 'pCO₂ e HCO₃⁻ baixos';
    if (ladoAcido || ladoAlcalino) {
      primario = altos
        ? (ladoAcido ? 'acidose respiratória' : 'alcalose metabólica')
        : (ladoAcido ? 'acidose metabólica' : 'alcalose respiratória');
      const outro = altos
        ? (ladoAcido ? 'o HCO₃⁻ alto' : 'a pCO₂ alta')
        : (ladoAcido ? 'a pCO₂ baixa' : 'o HCO₃⁻ baixo');
      textoPrimario = `pH normal, mas ${ladoAcido ? 'abaixo' : 'acima'} de 7,40, com ${descricao}: o pH pende para o lado ${ladoAcido ? 'ácido' : 'alcalino'}, então o distúrbio primário é a ${primario}, e ${outro} pode ser a compensação. O próximo passo confere se ela está dentro do esperado.`;
    } else {
      disturbios.push(...(altos ? ['acidose respiratória', 'alcalose metabólica'] : ['alcalose respiratória', 'acidose metabólica']));
      textoPrimario = `pH exatamente 7,40 com ${descricao}: não dá para saber qual é o primário. O mais provável é um distúrbio misto, ${altos ? 'acidose respiratória e alcalose metabólica' : 'alcalose respiratória e acidose metabólica'} se anulando.`;
    }
  } else if (pco2Alto || pco2Baixo || hco3Alto || hco3Baixo) {
    textoPrimario = 'pH normal com só um componente alterado: não há um distúrbio primário claro. Confira os valores ou considere um distúrbio misto.';
  } else {
    textoPrimario = 'pH, pCO₂ e HCO₃⁻ normais: sem distúrbio ácido-base pela gasometria. O ânion gap ainda pode revelar uma acidose escondida.';
  }
  if (primario) disturbios.push(primario);
  passos.push({ titulo: 'Qual é o distúrbio primário?', conta: situacao, texto: textoPrimario });

  // 4. Compensação esperada para o distúrbio primário
  if (primario === 'acidose metabólica') {
    const esperada = 1.5 * hco3 + 8;
    let texto = `A pCO₂ esperada é ${intervalo(esperada, 2)} mmHg e a medida é ${n(pco2)}. `;
    let tom = null;
    if (pco2 > esperada + 2) { texto += 'Está acima: há uma acidose respiratória associada (o pulmão não está compensando).'; disturbios.push('acidose respiratória'); tom = 'alerta'; }
    else if (pco2 < esperada - 2) { texto += 'Está abaixo: há uma alcalose respiratória associada.'; disturbios.push('alcalose respiratória'); tom = 'alerta'; }
    else texto += 'Dentro do esperado: a compensação respiratória é adequada.';
    passos.push({ titulo: 'A compensação respiratória é adequada? (fórmula de Winter)', formula: 'pCO₂ esperada = 1,5 × HCO₃⁻ + 8 (± 2)', conta: `1,5 × ${n(hco3)} + 8 = ${n(esperada)}`, texto, tom });
  } else if (primario === 'alcalose metabólica') {
    const esperada = 0.7 * hco3 + 21;
    let texto = `A pCO₂ esperada é ${intervalo(esperada, 2)} mmHg e a medida é ${n(pco2)}. `;
    let tom = null;
    if (pco2 > esperada + 2) { texto += 'Está acima: há uma acidose respiratória associada.'; disturbios.push('acidose respiratória'); tom = 'alerta'; }
    else if (pco2 < esperada - 2) { texto += 'Está abaixo: há uma alcalose respiratória associada.'; disturbios.push('alcalose respiratória'); tom = 'alerta'; }
    else texto += 'Dentro do esperado: a compensação respiratória (hipoventilação) é adequada.';
    passos.push({ titulo: 'A compensação respiratória é adequada?', formula: 'pCO₂ esperada = 0,7 × HCO₃⁻ + 21 (± 2)', conta: `0,7 × ${n(hco3)} + 21 = ${n(esperada)}`, texto, tom });
  } else if (primario === 'acidose respiratória' || primario === 'alcalose respiratória') {
    const acidose = primario === 'acidose respiratória';
    const delta = Math.abs(pco2 - PCO2_NORMAL);
    const sinal = acidose ? 1 : -1;
    const fatorAgudo = acidose ? 0.1 : 0.2;
    const fatorCronico = acidose ? 0.35 : 0.4;
    const aguda = HCO3_NORMAL + sinal * fatorAgudo * delta;
    const cronica = HCO3_NORMAL + sinal * fatorCronico * delta;
    const [menor, maior] = acidose ? [aguda, cronica] : [cronica, aguda];
    let texto = `HCO₃⁻ esperado: ${intervalo(aguda, 2)} se for aguda e ${intervalo(cronica, 2)} se for crônica. O medido é ${n(hco3)}. `;
    let tom = null;
    if (hco3 < menor - 2) { texto += 'Está abaixo do esperado: há uma acidose metabólica associada.'; disturbios.push('acidose metabólica'); tom = 'alerta'; }
    else if (hco3 > maior + 2) { texto += 'Está acima do esperado: há uma alcalose metabólica associada.'; disturbios.push('alcalose metabólica'); tom = 'alerta'; }
    else {
      const pertoAguda = Math.abs(hco3 - aguda) <= 2;
      const pertoCronica = Math.abs(hco3 - cronica) <= 2;
      if (pertoAguda && pertoCronica) texto += 'A alteração é pequena demais para separar aguda de crônica.';
      else if (pertoAguda) { texto += 'Compatível com um distúrbio agudo (os rins ainda não compensaram).'; disturbios[disturbios.length - 1] += ' aguda'; }
      else if (pertoCronica) { texto += 'Compatível com um distúrbio crônico (os rins já compensaram).'; disturbios[disturbios.length - 1] += ' crônica'; }
      else texto += 'Entre os dois: pode ser um quadro agudo sobre crônico, ou em transição.';
    }
    const regra = acidose
      ? 'Aguda: HCO₃⁻ sobe 1 a cada 10 mmHg de pCO₂ acima de 40. Crônica: sobe 3,5.'
      : 'Aguda: HCO₃⁻ cai 2 a cada 10 mmHg de pCO₂ abaixo de 40. Crônica: cai 4.';
    passos.push({ titulo: 'A compensação renal é adequada?', formula: regra, conta: `pCO₂ ${acidose ? 'acima' : 'abaixo'} de 40: ${n(delta)} mmHg`, texto, tom });
  }

  // 5. Ânion gap (precisa de sódio e cloro)
  const temAcidoseMetabolica = disturbios.includes('acidose metabólica');
  if (na != null && cl != null) {
    const ag = na - (cl + hco3);
    const agCorrigido = albumina != null ? ag + 2.5 * (4 - albumina) : null;
    const agUsado = agCorrigido ?? ag;
    const elevado = agUsado > AG_NORMAL;
    let conta = `${n(na)} − (${n(cl)} + ${n(hco3)}) = ${n(ag)} mEq/L`;
    if (agCorrigido != null) conta += ` · corrigido pela albumina: ${n(ag)} + 2,5 × (4 − ${n(albumina)}) = ${n(agCorrigido)}`;
    let texto;
    let tom = null;
    if (elevado) {
      texto = `Ânion gap${agCorrigido != null ? ' corrigido' : ''} de ${n(agUsado)}, acima de ${AG_NORMAL}: há ácidos não medidos. Causas principais: cetoacidose, acidose lática, insuficiência renal e intoxicações (metanol, etilenoglicol, salicilatos).`;
      if (!temAcidoseMetabolica) {
        texto += hco3Baixo && primario?.endsWith('respiratória')
          ? ' O HCO₃⁻ baixo parecia ser só a compensação do distúrbio respiratório, mas o ânion gap elevado mostra que há também uma acidose metabólica associada.'
          : hco3Baixo
            ? ' Junto com o HCO₃⁻ baixo, o ânion gap elevado indica uma acidose metabólica.'
            : ' Como o HCO₃⁻ não está baixo, é uma acidose metabólica escondida, provavelmente por uma alcalose metabólica associada.';
        disturbios.push('acidose metabólica');
        if (!hco3Baixo && !disturbios.includes('alcalose metabólica')) disturbios.push('alcalose metabólica');
        tom = 'alerta';
      }
      disturbios[disturbios.indexOf('acidose metabólica')] = 'acidose metabólica com ânion gap elevado';
    } else if (temAcidoseMetabolica) {
      texto = `Ânion gap${agCorrigido != null ? ' corrigido' : ''} de ${n(agUsado)}, normal: é uma acidose hiperclorêmica (perda de bicarbonato). Causas principais: diarreia, acidose tubular renal e excesso de soro fisiológico.`;
      disturbios[disturbios.indexOf('acidose metabólica')] = 'acidose metabólica com ânion gap normal (hiperclorêmica)';
    } else {
      texto = `Ânion gap${agCorrigido != null ? ' corrigido' : ''} de ${n(agUsado)}, normal.`;
    }
    if (albumina == null && ag <= AG_NORMAL && temAcidoseMetabolica) texto += ' Com albumina baixa, o ânion gap fica falsamente normal: informe a albumina para corrigir.';
    passos.push({ titulo: 'Ânion gap', formula: `AG = Na⁺ − (Cl⁻ + HCO₃⁻)${agCorrigido != null ? ' · corrigido = AG + 2,5 × (4 − albumina)' : ''}`, conta, texto, tom });

    // 6. Delta/delta: só faz sentido com ânion gap elevado e HCO₃⁻ abaixo do normal
    if (elevado && hco3 < HCO3_NORMAL) {
      const razao = (agUsado - AG_NORMAL) / (HCO3_NORMAL - hco3);
      let textoDelta;
      let tomDelta = null;
      if (razao < 1) {
        textoDelta = 'Menor que 1: o HCO₃⁻ caiu mais do que o ânion gap explica. Há também uma acidose de ânion gap normal (hiperclorêmica) associada.';
        disturbios.push('acidose metabólica hiperclorêmica');
        tomDelta = 'alerta';
      } else if (razao > 2) {
        textoDelta = 'Maior que 2: o HCO₃⁻ caiu menos do que o esperado. Há uma alcalose metabólica associada (ou acidose respiratória crônica prévia).';
        if (!disturbios.includes('alcalose metabólica')) disturbios.push('alcalose metabólica');
        tomDelta = 'alerta';
      } else {
        textoDelta = 'Entre 1 e 2: a queda do HCO₃⁻ é explicada pelo ânion gap. Acidose de ânion gap elevado isolada.';
      }
      passos.push({
        titulo: 'Há outro distúrbio metabólico junto? (delta/delta)',
        formula: 'Δ/Δ = (AG − 12) ÷ (24 − HCO₃⁻)',
        conta: `(${n(agUsado)} − 12) ÷ (24 − ${n(hco3)}) = ${fmt(razao, 2)}`,
        texto: textoDelta,
        tom: tomDelta,
      });
    }

    // 7. Ligação com a osmolaridade: ânion gap alto com gap osmolar alto aponta para álcool tóxico
    if (elevado) {
      passos.push({
        titulo: 'Vale olhar o gap osmolar',
        texto: 'Com o ânion gap alto, o gap osmolar ajuda a separar as causas. Se ele também estiver alto (acima de 10, e sobretudo acima de 20), a suspeita de metanol ou etilenoglicol fica forte. Na cetoacidose e na acidose lática ele sobe pouco. Leve o sódio e complete a glicose, a ureia e a osmolalidade medida.',
        acao: {
          rotulo: 'Calcular o gap osmolar',
          para: 'osmolaridade',
          valores: { na },
          origem: `Sódio de ${n(na)} mEq/L, trazido da gasometria (ânion gap de ${n(agUsado)}). Complete a glicose, a ureia e a osmolalidade medida.`,
        },
      });
    }
  } else if (temAcidoseMetabolica) {
    avisos.push('Informe sódio e cloro para calcular o ânion gap e saber o tipo da acidose metabólica.');
  }

  // Oxigenação: a PaO₂ não entra no ácido-base, mas é da mesma gasometria; vai para a respiratória
  if (pao2 != null) {
    const hipox = pao2 < 60 ? 'insuficiência respiratória (abaixo de 60)' : pao2 < 80 ? 'hipoxemia leve' : null;
    passos.push({
      titulo: `Oxigenação: PaO₂ ${n(pao2)} mmHg`,
      texto: `A PaO₂ não muda a interpretação ácido-base: ela diz como o pulmão passa O₂ para o sangue. ${hipox ? `Em ar ambiente, seria ${hipox}.` : 'Em ar ambiente, está normal (80 a 100).'} Para saber se o problema é do pulmão ou da ventilação, leve a pCO₂ e a PaO₂ para a calculadora respiratória (gradiente alvéolo-arterial e PaO₂/FiO₂).`,
      tom: hipox ? 'alerta' : null,
      acao: {
        rotulo: 'Levar esta gasometria',
        para: 'respiratorio',
        valores: { pco2, pao2 },
        origem: `PaCO₂ e PaO₂ trazidas do ácido-base (pH ${fmt(ph, 2)}${estado === 'normal' ? '' : `, ${estado}`}). Informe a FiO₂ se a pessoa estiver com O₂.`,
      },
    });
  }

  // Conclusão
  const lista = [...new Set(disturbios)];
  let conclusao;
  if (!coerente) conclusao = 'Confira os valores: eles não batem entre si';
  else if (!lista.length) conclusao = estado === 'normal' ? 'Sem distúrbio ácido-base' : 'Distúrbio não identificado';
  else conclusao = maiuscula(juntar(lista));
  const detalhe = lista.length > 1 ? 'Distúrbio misto: mais de um processo ao mesmo tempo.' : null;

  if (coerente && contexto) passos.push(...passosDoContexto(lista, contexto)); // contexto null: sem esse passo

  return { conclusao, detalhe, passos, avisos, disturbios: lista };
}

/** Chave do catálogo de causas para cada distúrbio da conclusão ('acMet' = acidose metabólica sem o tipo). */
function chaveDoDisturbio(d) {
  if (d.includes('ânion gap elevado')) return 'acMetAG';
  if (d.includes('hiperclorêmica')) return 'acMetHiper';
  if (d === 'acidose metabólica') return 'acMet';
  if (d.startsWith('alcalose metabólica')) return 'alcMet';
  if (d.startsWith('acidose respiratória')) return 'acResp';
  if (d.startsWith('alcalose respiratória')) return 'alcResp';
  return null;
}

const nomeDaChave = (k) => (k === 'acMet' ? 'acidose metabólica' : NOMES_DISTURBIO[k]);
const causasDe = (k) => CAUSAS.filter((c) => c.esperado.some((e) => e === k || (k === 'acMet' && e.startsWith('acMet'))));
// Minúscula só na primeira letra, e só se não for sigla (DPOC fica DPOC)
const minuscula = (s) => (/^[A-ZÀ-Ý]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const listaDeNomes = (causas, max = 6) => {
  const nomes = causas.slice(0, max).map((c) => minuscula(c.nome));
  return causas.length > max ? `${nomes.join(', ')} e outras` : juntarE(nomes);
};
const juntarE = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);

/** Compara o contexto clínico com os distúrbios achados; sem contexto, lista as causas possíveis. */
function passosDoContexto(disturbios, contexto) {
  const chaves = [...new Set(disturbios.map(chaveDoDisturbio).filter(Boolean))];
  const doCatalogo = contexto.filter((c) => !c.livre);
  const livres = contexto.filter((c) => c.livre);

  if (!contexto.length) {
    if (!chaves.length) return [];
    return [{
      titulo: 'Quais causas pensar?',
      texto: 'Informe o contexto clínico acima para comparar com a gasometria. Causas comuns de cada distúrbio:',
      itens: chaves.map((k) => `${maiuscula(nomeDaChave(k))}: ${listaDeNomes(causasDe(k))}.`),
    }];
  }

  const itens = [];
  let algumNaoBate = false;
  const explicadas = new Set();
  for (const c of doCatalogo) {
    const exatas = c.esperado.filter((e) => chaves.includes(e));
    const pelaAcidoseSemTipo = !exatas.length && chaves.includes('acMet') && c.esperado.some((e) => e.startsWith('acMet'));
    const esperado = juntarE(c.esperado.map((e) => NOMES_DISTURBIO[e]));
    if (exatas.length) {
      exatas.forEach((e) => explicadas.add(e));
      itens.push(`✓ ${c.nome}: bate. Costuma causar ${esperado}. ${c.porque}`);
    } else if (pelaAcidoseSemTipo) {
      explicadas.add('acMet');
      itens.push(`✓ ${c.nome}: bate com a acidose metabólica. Informe sódio e cloro para confirmar o tipo (o esperado é ${esperado}). ${c.porque}`);
    } else {
      algumNaoBate = true;
      itens.push(`✗ ${c.nome}: não bate. Costuma causar ${esperado}, que não aparece nesta gasometria. ${c.porque} Pense em outra causa, em um quadro que já mudou ou em um distúrbio que mascara o outro.`);
    }
  }
  for (const l of livres) itens.push(`• “${l.nome}”: não está na lista de causas, então não dá para comparar automaticamente.`);

  const semExplicacao = chaves.filter((k) => !explicadas.has(k));
  if (doCatalogo.length && semExplicacao.length) {
    algumNaoBate = true;
    for (const k of semExplicacao) itens.push(`? A ${nomeDaChave(k)} não é explicada pelo contexto informado. Causas comuns: ${listaDeNomes(causasDe(k))}.`);
  }
  if (!chaves.length && doCatalogo.length) itens.push('A gasometria não mostra distúrbio, então nenhuma das causas informadas está alterando o equilíbrio ácido-base agora.');

  return [{ titulo: 'O contexto clínico bate com a gasometria?', itens, tom: algumNaoBate ? 'alerta' : null }];
}

const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Como a gasometria costuma ficar em cada distúrbio (o último item é a compensação)
const PADRAO = {
  acMetAG: 'pH baixo, HCO₃⁻ baixo e pCO₂ baixa (o pulmão compensa hiperventilando); ânion gap acima de 12.',
  acMetHiper: 'pH baixo, HCO₃⁻ baixo e pCO₂ baixa (o pulmão compensa hiperventilando); ânion gap normal e cloro alto.',
  alcMet: 'pH alto, HCO₃⁻ alto e pCO₂ alta (o pulmão compensa hipoventilando); cloro costuma estar baixo.',
  acResp: 'pH baixo e pCO₂ alta; o HCO₃⁻ sobe pouco se for aguda e bem mais se for crônica (o rim compensa em dias).',
  alcResp: 'pH alto e pCO₂ baixa; o HCO₃⁻ cai pouco se for aguda e bem mais se for crônica (o rim compensa em dias).',
};

// Gasometria típica de cada distúrbio, com valores coerentes pela equação de Henderson-Hasselbalch
const TIPICOS = {
  acMetAG: { ph: 7.22, pco2: 20, hco3: 8, na: 135, cl: 98 },
  acMetHiper: { ph: 7.32, pco2: 30, hco3: 15, na: 138, cl: 113 },
  alcMet: { ph: 7.51, pco2: 47, hco3: 36, na: 138, cl: 90 },
  acResp: { ph: 7.34, pco2: 60, hco3: 31 },
  alcResp: { ph: 7.55, pco2: 25, hco3: 21 },
};
const textoTipico = (v) => [`pH ${fmt(v.ph, 2)}`, `pCO₂ ${n(v.pco2)} mmHg`, `HCO₃⁻ ${n(v.hco3)} mEq/L`,
  v.na != null ? `Na⁺ ${n(v.na)}` : null, v.cl != null ? `Cl⁻ ${n(v.cl)}` : null].filter(Boolean).join(' · ');

/** Sem a gasometria: diz o que cada causa informada costuma provocar. */
function esperadoDoContexto(contexto) {
  const doCatalogo = contexto.filter((c) => !c.livre);
  const passos = doCatalogo.map((c) => ({
    titulo: c.nome,
    texto: `${c.porque}`,
    itens: c.esperado.map((k) => `${maiuscula(NOMES_DISTURBIO[k])}: ${PADRAO[k]}`),
  }));
  const livres = contexto.filter((c) => c.livre);
  if (livres.length) passos.push({ titulo: 'Texto livre', texto: `${juntarE(livres.map((l) => `“${l.nome}”`))}: não está na lista de causas, então não dá para dizer o esperado.` });
  const chaves = [...new Set(doCatalogo.flatMap((c) => c.esperado))];
  const conclusao = chaves.length ? `Pode causar ${juntarE(chaves.map((k) => NOMES_DISTURBIO[k]))}` : 'Sem padrão conhecido para o que foi informado';
  // Para cada distúrbio esperado, o passo a passo completo com uma gasometria típica
  const secoes = chaves.map((k) => {
    const r = interpretarGasometria({ na: null, cl: null, albumina: null, ...TIPICOS[k] }, null);
    return {
      titulo: `Passo a passo com valores típicos: ${NOMES_DISTURBIO[k]}`,
      subtitulo: `${textoTipico(TIPICOS[k])} → ${r.conclusao.toLowerCase()}`,
      passos: r.passos,
    };
  });
  return {
    conclusao,
    detalhe: chaves.length ? 'É o que o contexto informado costuma causar. Abaixo, o passo a passo com valores típicos; preencha a gasometria do paciente para conferir.' : null,
    passos,
    secoes,
  };
}
const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} + ${l.at(-1)}`);

export const acidoBase = {
  id: 'acido-base',
  titulo: 'Ácido-base',
  disciplina: 'Biofísica',
  descricao: 'Digite a gasometria arterial e veja a interpretação passo a passo: coerência dos valores, distúrbio primário, compensação, ânion gap e delta/delta.',
  icone: '<path d="M9 3h6M10 3v6.5L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9.5V3"/><path d="M7 15h10"/>',
  gruposNaMesmaLinha: true,
  grupos: [
    {
      titulo: 'Gasometria arterial',
      campos: [
        { id: 'ph', rotulo: 'pH', min: 6.5, max: 8, dica: '7,40' },
        { id: 'pco2', rotulo: 'pCO₂', unidade: 'mmHg', min: 5, max: 150, dica: '40' },
        { id: 'hco3', rotulo: 'HCO₃⁻', unidade: 'mEq/L', min: 1, max: 60, dica: '24' },
      ],
    },
    {
      titulo: 'Para o ânion gap',
      campos: [
        { id: 'na', rotulo: 'Sódio (Na⁺)', unidade: 'mEq/L', min: 100, max: 180, opcional: true, dica: '140' },
        { id: 'cl', rotulo: 'Cloro (Cl⁻)', unidade: 'mEq/L', min: 60, max: 140, opcional: true, dica: '104' },
        { id: 'albumina', rotulo: 'Albumina', unidade: 'g/dL', min: 0.5, max: 6, opcional: true, dica: '4,0' },
      ],
    },
    {
      titulo: 'Oxigenação',
      campos: [
        { id: 'pao2', rotulo: 'PaO₂', unidade: 'mmHg', min: 15, max: 700, opcional: true, dica: '95' },
      ],
    },
  ],
  // Valores coerentes pela equação de Henderson-Hasselbalch; o resultado de cada um é conferido em acido-base.test.js
  exemplos: [
    { nome: 'Cetoacidose diabética', valores: { ph: 7.22, pco2: 20, hco3: 8, na: 135, cl: 98 }, contexto: ['cad'] },
    { nome: 'Metanol', valores: { ph: 7.15, pco2: 18, hco3: 6, na: 140, cl: 102 }, contexto: ['metanol'] },
    { nome: 'Diarreia', valores: { ph: 7.32, pco2: 30, hco3: 15, na: 138, cl: 113 }, contexto: ['diarreia'] },
    { nome: 'Vômitos', valores: { ph: 7.51, pco2: 47, hco3: 36, na: 138, cl: 90 }, contexto: ['vomitos'] },
    { nome: 'DPOC crônico', valores: { ph: 7.36, pco2: 60, hco3: 33, pao2: 58 }, contexto: ['dpoc'] },
    { nome: 'Crise de ansiedade', valores: { ph: 7.55, pco2: 25, hco3: 21, pao2: 105 }, contexto: ['ansiedade'] },
    { nome: 'Intoxicação por AAS (misto)', valores: { ph: 7.43, pco2: 22, hco3: 14, na: 140, cl: 103 }, contexto: ['salicilatos'] },
  ],
  contexto: {
    titulo: 'Contexto clínico',
    ajuda: 'Digite as doenças, causas ou o quadro do paciente (por exemplo: vômitos, DPOC, sepse, uso de furosemida). A interpretação diz se a gasometria bate com o que você informou.',
    dica: 'Ex.: diabetes descompensado, diarreia, opioides…',
    buscar: buscarCausas,
    exato: causaExata,
    porId: (id) => CAUSAS.find((c) => c.id === id) ?? null,
    semValores: esperadoDoContexto,
  },
  calcular: interpretarGasometria,
  moleculas3d: moleculasAcidoBase,
  referencias: [
    'Berend K, de Vries APJ, Gans ROB. Physiological approach to assessment of acid–base disturbances. N Engl J Med. 2014;371(15):1434-45.',
    'Albert MS, Dell RB, Winters RW. Quantitative displacement of acid-base equilibrium in metabolic acidosis. Ann Intern Med. 1967;66(2):312-22.',
    'Kraut JA, Madias NE. Serum anion gap: its uses and limitations in clinical medicine. Clin J Am Soc Nephrol. 2007;2(1):162-74.',
    'Figge J, Jabor A, Kazda A, Fencl V. Anion gap and hypoalbuminemia. Crit Care Med. 1998;26(11):1807-10.',
  ],
};
