// Fisiologia cardiovascular (Fisiologia I, 1º ano, 2º semestre): débito cardíaco (FC × volume
// sistólico), fração de ejeção, pressão arterial média, pressão de pulso e resistência vascular
// sistêmica. Todos os campos são opcionais: cada conta aparece quando os valores dela estão lá.
// O volume sistólico vem direto ou dos volumes do ventrículo: dois dos três (VS, VDF, VSF) dão o terceiro.
// A resistência aponta para a lei de Poiseuille, na física da circulação (modo relativo).

import { fmt } from './estrutura.js';
import { criarAlcaPV, trabalhoDaAlca, temposDoCiclo, PDF_PADRAO } from './alca-pv.js';
import { criarCartaoCoracao } from './coracao3d.js';

export const DC_NORMAL = [4, 8];          // L/min, adulto em repouso
export const RVS_NORMAL = [800, 1200];    // dyn·s·cm⁻⁵
export const RVS_REFERENCIA = 1000;       // o meio da faixa, para comparar com a lei de Poiseuille
export const PAM_MINIMA = 65;             // mmHg: abaixo disso, os órgãos perdem a autorregulação
const FE_REDUZIDA = 40;                   // % (definição universal de insuficiência cardíaca, 2021)
const FE_PRESERVADA = 50;
const FE_ALTA = 72;                       // acima do normal do eco (ASE 2015)
const PVC_ALTA = 12;                      // mmHg
const PVC_BAIXA = 4;

const inteiro = (x) => fmt(x, 0);
const umaCasa = (x) => fmt(x, 1);
// Inteiro sem vírgula (5), senão uma casa (5,4)
const n = (x) => fmt(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);

/** Dois de três (VS, VDF, VSF) dão o terceiro. Com os três, valem os volumes do ventrículo. */
export function volumes({ vs = null, vdf = null, vsf = null }) {
  const avisos = [];
  if (vdf != null && vsf != null) {
    if (vsf >= vdf) return { avisos: ['O volume sistólico final tem que ser menor que o diastólico final: o ventrículo termina a sístole com menos sangue do que começou.'] };
    if (vs != null && Math.abs(vs - (vdf - vsf)) > 1) avisos.push(`O volume sistólico informado (${n(vs)} mL) não bate com VDF − VSF (${n(vdf - vsf)} mL): a conta usou os volumes do ventrículo.`);
    return { vs: vdf - vsf, vdf, vsf, deVolumes: true, avisos };
  }
  if (vs != null && vdf != null) {
    if (vs >= vdf) return { vs, avisos: ['O volume sistólico tem que ser menor que o diastólico final: o ventrículo nunca ejeta todo o sangue que tem.'] };
    return { vs, vdf, vsf: vdf - vs, avisos };
  }
  if (vs != null && vsf != null) return { vs, vdf: vs + vsf, vsf, avisos };
  return { vs, avisos };
}

/** Pressão arterial média pela regra de um terço da pressão de pulso. */
export const pressaoMedia = (pas, pad) => pad + (pas - pad) / 3;

/** RVS em unidades Wood (mmHg·min/L) e em dyn·s·cm⁻⁵ (× 80). */
export function resistenciaSistemica(pam, dc, pvc = 0) {
  const wood = (pam - pvc) / dc;
  return { wood, dyn: wood * 80 };
}

/** Raio das arteríolas (% do normal) que, pela lei de Poiseuille, daria esta resistência: R ∝ 1/r⁴. */
export const raioPelaResistencia = (dyn) => 100 * (dyn / RVS_REFERENCIA) ** -0.25;

/** Classificação da pressão arterial no consultório (Diretrizes Brasileiras de Hipertensão Arterial, 2020). */
export function classificarPressao(pas, pad) {
  const faixas = [
    { nome: 'hipertensão estágio 3', pas: 180, pad: 110 },
    { nome: 'hipertensão estágio 2', pas: 160, pad: 100 },
    { nome: 'hipertensão estágio 1', pas: 140, pad: 90 },
    { nome: 'pré-hipertensão', pas: 130, pad: 85 },
    { nome: 'pressão normal', pas: 120, pad: 80 },
  ];
  // Vale a pior das duas
  return faixas.find((f) => pas >= f.pas || pad >= f.pad)?.nome ?? 'pressão ótima';
}

/** Perfil hemodinâmico pelo débito, pela resistência e pela PVC. null quando não há padrão a apontar. */
export function perfilHemodinamico({ dc, rvs, pvc = null, pam = null }) {
  if (dc == null || rvs == null) return null;
  const hipotensao = pam != null && pam < PAM_MINIMA;
  if (rvs < RVS_NORMAL[0] && dc >= DC_NORMAL[0]) {
    return hipotensao
      ? { id: 'distributivo', titulo: 'Padrão de choque distributivo', curto: 'Vasodilatação com hipotensão: padrão de choque distributivo.', choque: true }
      : { id: 'hiperdinamico', titulo: 'Circulação hiperdinâmica', curto: 'Vasodilatação com débito alto, sem hipotensão.', choque: false };
  }
  if (rvs > RVS_NORMAL[1] && dc < DC_NORMAL[0]) {
    if (pvc != null && pvc >= PVC_ALTA) return { id: 'cardiogenico', titulo: 'Padrão de choque cardiogênico ou obstrutivo', curto: 'Débito baixo, vasoconstrição e PVC alta: a bomba falha (ou algo a obstrui).', choque: true };
    if (pvc != null && pvc <= PVC_BAIXA) return { id: 'hipovolemico', titulo: 'Padrão de choque hipovolêmico', curto: 'Débito baixo, vasoconstrição e PVC baixa: falta volume.', choque: true };
    return { id: 'debito-baixo', titulo: 'Débito baixo com vasoconstrição', curto: 'Débito baixo compensado por vasoconstrição.', choque: true };
  }
  return null;
}

/**
 * Entradas: fc em bpm; vs, vdf e vsf em mL; pas, pad e pvc em mmHg. Todas podem ser null.
 * Devolve null quando nenhuma conta tem os valores de que precisa.
 */
export function calcularCardiovascular({ fc = null, vs = null, vdf = null, vsf = null, pas = null, pad = null, pvc = null }) {
  const passos = [];
  const avisos = [];
  const resumo = [];
  const achados = [];

  // 1. Volumes do ventrículo e fração de ejeção
  const vol = volumes({ vs, vdf, vsf });
  avisos.push(...vol.avisos);
  let fe = null;
  if (vol.vdf != null && vol.vs != null) {
    fe = (vol.vs / vol.vdf) * 100;
    if (vol.deVolumes) {
      passos.push({
        titulo: `Volume sistólico: ${n(vol.vs)} mL`,
        formula: 'VS = VDF − VSF',
        conta: `${n(vol.vdf)} − ${n(vol.vsf)} = ${n(vol.vs)} mL`,
        texto: 'O ventrículo enche até o volume diastólico final (VDF), ejeta uma parte e termina a sístole com o volume sistólico final (VSF). O que saiu é o volume sistólico (VS): em repouso, cerca de 70 mL.',
      });
    }
    const faixa = fe <= FE_REDUZIDA ? 'reduzida' : fe < FE_PRESERVADA ? 'levemente reduzida' : fe > FE_ALTA ? 'alta' : 'normal';
    passos.push({
      titulo: `Fração de ejeção: ${inteiro(fe)}%`,
      formula: 'FE = VS ÷ VDF × 100',
      conta: `${n(vol.vs)} ÷ ${n(vol.vdf)} × 100 = ${inteiro(fe)}%${vol.deVolumes ? '' : ` (VSF = ${n(vol.vsf)} mL)`}`,
      texto: {
        reduzida: `Até ${FE_REDUZIDA}%: fração de ejeção reduzida. O ventrículo esvazia mal a cada batimento, o que, com sintomas, é a insuficiência cardíaca com FE reduzida. Para manter o volume sistólico, o ventrículo dilata (o VDF sobe), e é por isso que o VS pode até ser normal com a FE baixa.`,
        'levemente reduzida': `Entre ${FE_REDUZIDA + 1}% e ${FE_PRESERVADA - 1}%: fração de ejeção levemente reduzida, a faixa intermediária da insuficiência cardíaca.`,
        normal: `Normal: o eco considera normal de 52% a 72% no homem e de 54% a 74% na mulher. A partir de ${FE_PRESERVADA}%, uma insuficiência cardíaca, se houver, é de FE preservada: o problema está em encher (diástole), não em esvaziar.`,
        alta: `Acima de ${FE_ALTA}%: ventrículo hiperdinâmico. Acontece no exercício, na sepse, na anemia, na falta de volume, na insuficiência mitral (parte do sangue volta para o átrio e infla a FE) e na cardiomiopatia hipertrófica.`,
      }[faixa],
      tom: faixa === 'reduzida' || faixa === 'levemente reduzida' ? 'alerta' : null,
    });
    resumo.push(`FE ${inteiro(fe)}%`);
    if (faixa === 'reduzida') achados.push('Fração de ejeção reduzida.');
    else if (faixa === 'levemente reduzida') achados.push('Fração de ejeção levemente reduzida.');
    else if (faixa === 'alta') achados.push('Fração de ejeção alta (ventrículo hiperdinâmico).');
  } else if ((vdf != null) !== (vsf != null) && vs == null) {
    avisos.push('Para a fração de ejeção, informe dois destes três: o volume sistólico, o diastólico final e o sistólico final.');
  }

  // 2. Débito cardíaco
  let dc = null;
  if (fc != null && vol.vs != null) {
    dc = (fc * vol.vs) / 1000;
    const faixa = dc < DC_NORMAL[0] ? 'baixo' : dc > DC_NORMAL[1] ? 'alto' : 'normal';
    passos.push({
      titulo: `Débito cardíaco: ${umaCasa(dc)} L/min`,
      formula: 'DC = FC × VS',
      conta: `${n(fc)} bpm × ${n(vol.vs)} mL = ${inteiro(fc * vol.vs)} mL/min = ${umaCasa(dc)} L/min`,
      texto: `${faixa === 'normal'
        ? `Dentro do normal de um adulto em repouso (${DC_NORMAL[0]} a ${DC_NORMAL[1]} L/min, cerca de 5).`
        : faixa === 'alto'
          ? `Acima de ${DC_NORMAL[1]} L/min: débito alto, como no exercício (chega a 20 a 25 L/min, ou mais de 30 num atleta), na gravidez, na anemia, no hipertireoidismo e no começo da sepse.`
          : `Abaixo de ${DC_NORMAL[0]} L/min: débito baixo. Os tecidos recebem menos sangue, e o corpo se defende com vasoconstrição e taquicardia.`} O débito sobe pelos dois fatores: a frequência (simpático) e o volume sistólico (pré-carga, contratilidade e pós-carga). ${fc > 150 ? 'Com a frequência muito alta, a diástole encurta tanto que o ventrículo não enche: o volume sistólico cai, e o débito para de subir.' : 'Pela lei de Frank-Starling, quanto mais o ventrículo enche, mais forte ele ejeta.'}`,
      tom: faixa === 'baixo' ? 'alerta' : null,
    });
    resumo.unshift(`DC ${umaCasa(dc)} L/min`);
    if (faixa === 'baixo') achados.push('Débito cardíaco baixo.');
    else if (faixa === 'alto') achados.push('Débito cardíaco alto.');
  } else if (fc != null && vol.vs == null) {
    avisos.push('Para o débito cardíaco, informe também o volume sistólico (ou dois dos volumes do ventrículo).');
  } else if (fc == null && vol.vs != null) {
    avisos.push('Para o débito cardíaco, informe também a frequência cardíaca.');
  }

  // 3. Pressão arterial média e pressão de pulso
  let pam = null;
  if (pas != null && pad != null) {
    if (pad >= pas) {
      avisos.push('A pressão diastólica tem que ser menor que a sistólica.');
    } else {
      pam = pressaoMedia(pas, pad);
      const pp = pas - pad;
      passos.push({
        titulo: `Pressão arterial média: ${inteiro(pam)} mmHg`,
        formula: 'PAM = PAD + (PAS − PAD) ÷ 3',
        conta: `${n(pad)} + (${n(pas)} − ${n(pad)}) ÷ 3 = ${n(pad)} + ${n(pp / 3)} = ${inteiro(pam)} mmHg`,
        texto: `A PAM é a pressão que empurra o sangue para os órgãos ao longo de todo o ciclo. Não é a média simples entre a sistólica e a diastólica porque, em repouso, a diástole dura cerca de dois terços do ciclo: a PAM fica mais perto da diastólica. ${pam < PAM_MINIMA
          ? `Abaixo de ${PAM_MINIMA} mmHg, os órgãos (cérebro, rim) deixam de conseguir manter o próprio fluxo: é a meta mínima no tratamento do choque.`
          : 'Num adulto saudável, fica em torno de 70 a 100 mmHg.'}${fc != null && fc > 100 ? ' Com a frequência alta, a diástole encurta e a PAM real fica mais perto da média simples: a fórmula a subestima.' : ''}`,
        tom: pam < PAM_MINIMA ? 'alerta' : null,
      });
      resumo.push(`PAM ${inteiro(pam)} mmHg`);
      if (pam < PAM_MINIMA) achados.push(`PAM abaixo de ${PAM_MINIMA} mmHg.`);

      const convergente = pp < pas * 0.25;
      const alargada = pp > 60;
      passos.push({
        titulo: `Pressão de pulso: ${inteiro(pp)} mmHg`,
        formula: 'PP = PAS − PAD',
        conta: `${n(pas)} − ${n(pad)} = ${inteiro(pp)} mmHg`,
        texto: `Depende do volume sistólico (quanto sangue entra na aorta a cada batimento) e da complacência das artérias (quanto elas cedem para recebê-lo). ${convergente
          ? 'Convergente (menos de 25% da sistólica): o ventrículo ejeta pouco, como na hemorragia, no tamponamento cardíaco, na insuficiência cardíaca grave e na estenose aórtica.'
          : alargada
            ? 'Alargada (acima de 60): artérias rígidas, como no idoso, ou volume sistólico grande, como na insuficiência aórtica, na anemia, no hipertireoidismo e na sepse.'
            : 'Normal (em torno de 40 mmHg).'}`,
        tom: convergente ? 'alerta' : null,
      });
      if (convergente) achados.push('Pressão de pulso convergente.');
      else if (alargada) achados.push('Pressão de pulso alargada.');

      // A diretriz classifica a medida em repouso: com taquicardia (exercício, choque), só a hipotensão
      const emRepouso = fc == null || fc <= 100;
      if (pas < 90) {
        passos.push({
          titulo: 'Sistólica abaixo de 90 mmHg: hipotensão',
          texto: 'Com sinais de má perfusão (confusão, pele fria e pegajosa, pouca urina, lactato alto), é choque. Mas o choque pode começar com a pressão ainda normal, segurada pela vasoconstrição: a hipotensão é um sinal tardio.',
          tom: 'alerta',
        });
        achados.push('Hipotensão.');
      } else if (emRepouso) {
        const classe = classificarPressao(pas, pad);
        passos.push({
          titulo: `Pela diretriz brasileira: ${classe}`,
          texto: 'Classificação da medida no consultório, em repouso (Diretrizes Brasileiras de Hipertensão Arterial, 2020): ótima abaixo de 120/80, normal até 129/84, pré-hipertensão até 139/89 e hipertensão a partir de 140/90, em três estágios. Vale a pior das duas pressões, e o diagnóstico de hipertensão pede a medida repetida em mais de uma consulta.',
          tom: classe.startsWith('hipertensão') ? 'alerta' : null,
        });
        if (classe.startsWith('hipertensão')) achados.push(`Pressão na faixa de ${classe}.`);
      }
    }
  } else if (pas != null || pad != null) {
    avisos.push('Para a pressão arterial média, informe a sistólica e a diastólica.');
  }

  // 4. Resistência vascular sistêmica (precisa da PAM e do débito)
  let rvs = null;
  if (pam != null && dc != null) {
    const semPvc = pvc == null;
    const { wood, dyn } = resistenciaSistemica(pam, dc, pvc ?? 0);
    rvs = dyn;
    if (wood <= 0) {
      avisos.push('A PVC ficou maior que a PAM: sem diferença de pressão, não há fluxo para calcular a resistência. Confira os valores.');
      rvs = null;
    } else {
      const faixa = dyn < RVS_NORMAL[0] ? 'baixa' : dyn > RVS_NORMAL[1] ? 'alta' : 'normal';
      const raio = raioPelaResistencia(dyn);
      const vezesRef = dyn / RVS_REFERENCIA;
      passos.push({
        titulo: `Resistência vascular sistêmica: ${inteiro(dyn)} dyn·s·cm⁻⁵`,
        formula: 'RVS = (PAM − PVC) ÷ DC × 80',
        conta: `(${inteiro(pam)} − ${n(pvc ?? 0)}) ÷ ${umaCasa(dc)} = ${umaCasa(wood)} mmHg·min/L (unidades Wood) × 80 = ${inteiro(dyn)} dyn·s·cm⁻⁵`,
        texto: `É a lei de Ohm da circulação: a diferença de pressão entre a aorta (PAM) e o átrio direito (PVC), dividida pelo fluxo (DC). Lida ao contrário, PAM ≈ DC × RVS: a pressão se mantém pelo débito e pela resistência, e quando um cai o outro tenta compensar. ${faixa === 'normal'
          ? `Dentro do normal (${inteiro(RVS_NORMAL[0])} a ${inteiro(RVS_NORMAL[1])}).`
          : faixa === 'alta'
            ? `Acima de ${inteiro(RVS_NORMAL[1])}: vasoconstrição. As arteríolas fecham, como na hipertensão, no frio e no choque com débito baixo (o simpático fecha os vasos para segurar a pressão).`
            : `Abaixo de ${inteiro(RVS_NORMAL[0])}: vasodilatação. As arteríolas abrem, como no exercício (nos músculos), na gravidez, na sepse e na anafilaxia.`}${semPvc ? ' Sem a PVC, a conta usou 0, como nos livros que escrevem RVS = PAM ÷ DC; com a PVC, a resistência sai um pouco menor.' : ''}`,
        itens: [
          `Pela lei de Poiseuille, a resistência depende do raio na quarta potência (R ∝ 1/r⁴): ${Math.abs(vezesRef - 1) < 0.05
            ? 'com esta resistência, as arteríolas estão com o raio de sempre.'
            : `para a resistência ficar ${n(vezesRef)} ${vezesRef >= 2 ? 'vezes' : 'vez'} a de ${inteiro(RVS_REFERENCIA)}, bastaria as arteríolas ${raio < 100 ? `fecharem ${inteiro(100 - raio)}%` : `abrirem ${inteiro(raio - 100)}%`} do raio.`} É por isso que mexer um pouco no tônus das arteríolas muda tanto a pressão.`,
        ],
        acao: {
          rotulo: 'Ver na lei de Poiseuille',
          para: 'circulacao',
          valores: { modo: 'relativo', raioRel: Math.round(raio), comprimentoRel: 100 },
          origem: `Raio das arteríolas que dá a resistência de ${inteiro(dyn)} dyn·s·cm⁻⁵ (${n(vezesRef)} × a de ${inteiro(RVS_REFERENCIA)}), trazido da calculadora cardiovascular.`,
        },
        tom: faixa === 'normal' ? null : 'alerta',
      });
      resumo.push(`RVS ${inteiro(dyn)}`);
      if (faixa === 'alta') achados.push('Resistência vascular alta (vasoconstrição).');
      else if (faixa === 'baixa') achados.push('Resistência vascular baixa (vasodilatação).');
    }
  } else if (pam != null && dc == null) {
    avisos.push('Para a resistência vascular, informe também o débito (a frequência e o volume sistólico).');
  } else if (pvc != null && (pam == null || dc == null)) {
    avisos.push('A PVC só entra na resistência vascular, que precisa da PAM e do débito.');
  }

  // 5. Perfil hemodinâmico: o débito, a resistência e a PVC juntos
  const perfil = perfilHemodinamico({ dc, rvs, pvc, pam });
  if (perfil) {
    const textos = {
      distributivo: 'O débito está mantido ou alto, mas as arteríolas abriram tanto que a pressão caiu. É o choque distributivo: sepse (o mais comum), anafilaxia e choque neurogênico. A pele costuma estar quente, e o tratamento pede volume e vasopressor para fechar os vasos.',
      hiperdinamico: 'As arteríolas abriram e o coração compensou aumentando o débito: a pressão se mantém. É o que acontece no exercício, na gravidez, na anemia e no hipertireoidismo. Com a PAM abaixo de 65, o mesmo padrão seria o de choque distributivo.',
      cardiogenico: 'O débito caiu, o simpático fechou as arteríolas para segurar a pressão, e o sangue se acumula antes do coração (PVC alta): a bomba não dá conta, como no infarto extenso (choque cardiogênico), ou algo impede o enchimento, como no tamponamento e na embolia pulmonar maciça (choque obstrutivo). A pele fica fria, e dar volume pode piorar.',
      hipovolemico: 'O débito caiu porque falta sangue para encher o coração (PVC baixa), e o simpático fechou as arteríolas e acelerou o coração para compensar. É o choque hipovolêmico: hemorragia, diarreia, vômitos, queimaduras. A pele fica fria, e o tratamento é repor o volume.',
      'debito-baixo': `O débito caiu e as arteríolas fecharam para segurar a pressão. A PVC separa as causas: alta (≥ ${PVC_ALTA} mmHg), a bomba falha ou algo a obstrui (choque cardiogênico ou obstrutivo); baixa (≤ ${PVC_BAIXA} mmHg), falta volume (choque hipovolêmico).`,
    };
    passos.push({ titulo: perfil.titulo, texto: textos[perfil.id], tom: perfil.choque ? 'alerta' : null });
  }

  if (!passos.length) return avisos.length ? { conclusao: 'Faltam valores para as contas', avisos, passos: [] } : null;

  const conclusao = resumo.length ? resumo.join(' · ') : 'Pressão de pulso e classificação da pressão';
  const detalhe = perfil
    ? perfil.curto
    : achados.length
      ? achados.join(' ')
      : 'Dentro do esperado para um adulto em repouso.';
  return {
    conclusao, detalhe, avisos, passos, dc, fe, pam, rvs, perfil: perfil?.id ?? null,
    volumeSistolico: vol.vs ?? null, vdf: vol.vdf ?? null, vsf: vol.vsf ?? null,
  };
}

// FE que o shape key "sistole" do modelo 3D representa (peso 1): cavidade a ~40% do volume
const FE_DO_MODELO = 60;
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * Como o coração 3D (coracao3d.js) acompanha os valores: frequência, quanto o ventrículo encolhe
 * (pela FE), dilatação (pelo VDF) e hipertrofia (pela hipertensão em repouso). null sem nada a mostrar.
 * Devolve também o que a caixa do cartão escreve.
 */
export function reagirCoracao(valores) {
  const r = calcularCardiovascular(valores);
  const { fc = null, pas = null, pad = null } = valores;
  const fe = r?.fe ?? null;
  const vdf = r?.vdf ?? null;
  const vsf = r?.vsf ?? null;
  if (fc == null && fe == null && vdf == null && (pas == null || pad == null)) return null;
  const emRepouso = fc == null || fc <= 100;
  const hipertensao = pas != null && pad != null && pad < pas && emRepouso && classificarPressao(pas, pad).startsWith('hipertensão');
  const dilatado = vdf != null ? limitar((vdf - 150) / 90, 0, 1) : 0;
  const hipertrofia = hipertensao ? limitar((Math.max(pas - 130, (pad - 80) * 2)) / 40, 0.4, 1) : 0;
  const frases = [];
  if (fc != null) {
    const t = temposDoCiclo(fc);
    frases.push(`Bate ${n(fc)} vezes por minuto: cada ciclo dura ${fmt(t.ciclo, 2)} s, e o enchimento ${fmt(t.enchimento, 2)} s${fc > 110 ? ' (com a frequência alta, quem encurta é a diástole)' : ''}.`);
  }
  if (fe != null) {
    frases.push(fe <= FE_REDUZIDA
      ? `O ventrículo esquerdo quase não encolhe: esvazia só ${inteiro(fe)}% do que tem a cada batimento.`
      : `O ventrículo esquerdo esvazia ${inteiro(fe)}% do que tem a cada batimento${fe > FE_ALTA ? ', mais que o normal (hiperdinâmico)' : ''}.`);
  }
  if (dilatado > 0) frases.push(`Ventrículo dilatado (VDF de ${n(vdf)} mL): maior, mais redondo e com a parede fina, como na insuficiência cardíaca.`);
  if (hipertrofia > 0) frases.push('Parede do ventrículo esquerdo mais grossa e cavidade menor: é a hipertrofia concêntrica que a pressão alta causa com os anos.');
  return {
    fc: fc ?? 72,
    amplitude: fe != null ? limitar(fe / FE_DO_MODELO, 0.15, 1.35) : 1,
    dilatado, hipertrofia,
    titulo: 'Neste coração',
    destaque: fe != null ? { rotulo: 'Fração de ejeção', valor: `${inteiro(fe)}%` } : fc != null ? { rotulo: 'Frequência', valor: `${n(fc)} bpm` } : null,
    conta: vdf != null && vsf != null ? `${n(vdf)} → ${n(vsf)} mL` : null,
    frases,
  };
}

// A alça normal, para comparar: VDF 120, VSF 50 (VS 70, FE 58%) e 120/80
export const ALCA_NORMAL = { vdf: 120, vsf: 50, pas: 120, pad: 80 };

/** Spec da alça pressão-volume (alca-pv.js): precisa dos volumes do ventrículo e das duas pressões. */
export function specAlca(valores, r) {
  if (!r || r.vdf == null || r.vsf == null || r.pam == null) return null;
  const { pas, pad } = valores;
  if (pad <= PDF_PADRAO) return null;
  const alca = { vdf: r.vdf, vsf: r.vsf, pas, pad };
  const vs = r.vdf - r.vsf;
  const trabalho = trabalhoDaAlca(alca);
  const frases = [`A largura da alça é o volume sistólico: ${n(vs)} mL (o normal tracejado tem 70).`];
  if (r.vdf > 150) frases.push('Ela está deslocada para a direita: o ventrículo está dilatado e trabalha com mais volume.');
  else if (r.vdf < 90) frases.push('Ela está deslocada para a esquerda: o ventrículo enche pouco, porque chega pouco sangue.');
  if (pas >= 140) frases.push('E está mais alta: para abrir a valva aórtica, o ventrículo precisa vencer uma pressão maior (pós-carga alta).');
  else if (pas < 90) frases.push('E está mais baixa: a pressão contra a qual o ventrículo ejeta caiu.');
  frases.push(`A fração de ejeção é essa largura dividida pela distância do zero até a borda direita (o VDF): ${inteiro((vs / r.vdf) * 100)}%.`);
  frases.push(`A área de dentro é o trabalho do ventrículo a cada batimento: cerca de ${fmt(trabalho, 2)} J (o normal, ${fmt(trabalhoDaAlca(ALCA_NORMAL), 2)} J).`);
  const { fc } = valores;
  if (fc != null && fc > 110) frases.push(`Com ${n(fc)} bpm, o enchimento dura só ${fmt(temposDoCiclo(fc).enchimento, 2)} s, contra ${fmt(temposDoCiclo(75).enchimento, 2)} s a 75 bpm: o ponto passa correndo pela parte de baixo.`);
  return {
    titulo: 'Alça pressão-volume do ventrículo esquerdo',
    descricao: 'Cada batimento dá uma volta no sentido anti-horário: o ventrículo enche (embaixo), contrai sem mudar de volume (à direita), ejeta (em cima) e relaxa (à esquerda). As pressões de enchimento são ilustrativas.',
    alca,
    referencia: ALCA_NORMAL,
    fc: fc ?? null,
    legenda: frases.join(' '),
  };
}

export const cardiovascular = {
  id: 'cardiovascular',
  titulo: 'Fisiologia cardiovascular',
  disciplina: 'Fisiologia',
  descricao: 'Calcule o débito cardíaco, a fração de ejeção, a pressão arterial média e a resistência vascular. Cada conta aparece quando os valores dela estão preenchidos.',
  icone: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/><path d="M3.2 12h4.3l2-3 3 6 2-3h6.3"/>',
  gruposNaMesmaLinha: true,
  grupos: [
    {
      titulo: 'O coração',
      campos: [
        { id: 'fc', rotulo: 'Frequência cardíaca (FC)', unidade: 'bpm', min: 20, max: 250, opcional: true, dica: '75' },
        { id: 'vs', rotulo: 'Volume sistólico (VS)', unidade: 'mL', min: 5, max: 250, opcional: true, dica: '70' },
      ],
    },
    {
      titulo: 'Volumes do ventrículo',
      campos: [
        { id: 'vdf', rotulo: 'Volume diastólico final (VDF)', unidade: 'mL', min: 20, max: 500, opcional: true, dica: '120' },
        { id: 'vsf', rotulo: 'Volume sistólico final (VSF)', unidade: 'mL', min: 5, max: 480, opcional: true, dica: '50' },
      ],
    },
    {
      titulo: 'Pressões',
      campos: [
        { id: 'pas', rotulo: 'Pressão sistólica (PAS)', unidade: 'mmHg', min: 40, max: 300, opcional: true, dica: '120' },
        { id: 'pad', rotulo: 'Pressão diastólica (PAD)', unidade: 'mmHg', min: 20, max: 200, opcional: true, dica: '80' },
        { id: 'pvc', rotulo: 'Pressão venosa central (PVC)', unidade: 'mmHg', min: 0, max: 40, opcional: true, dica: '5' },
      ],
    },
  ],
  // Resultados conferidos em cardiovascular.test.js
  exemplos: [
    { nome: 'Normal', valores: { fc: 75, vdf: 130, vsf: 50, pas: 115, pad: 75, pvc: 4 } },
    { nome: 'Exercício', valores: { fc: 150, vdf: 140, vsf: 30, pas: 170, pad: 70, pvc: 4 } },
    { nome: 'Hipertensão', valores: { fc: 70, vdf: 120, vsf: 50, pas: 160, pad: 100, pvc: 5 } },
    { nome: 'Insuficiência cardíaca', valores: { fc: 85, vdf: 220, vsf: 160, pas: 110, pad: 70, pvc: 10 } },
    { nome: 'Choque hipovolêmico', valores: { fc: 130, vdf: 50, vsf: 20, pas: 88, pad: 72, pvc: 1 } },
    { nome: 'Choque cardiogênico', valores: { fc: 110, vdf: 200, vsf: 170, pas: 88, pad: 68, pvc: 18 } },
    { nome: 'Choque séptico', valores: { fc: 120, vdf: 100, vsf: 40, pas: 80, pad: 40, pvc: 6 } },
  ],
  vazio: 'Preencha a frequência e o volume sistólico para o débito, os volumes do ventrículo para a fração de ejeção, ou as pressões para a PAM. Ou escolha um exemplo.',
  calcular: (valores) => calcularCardiovascular(valores),
  visual: { criar: criarAlcaPV, spec: specAlca },
  cartao3d: {
    criar: () => criarCartaoCoracao({
      titulo: 'Em 3D: o coração',
      descricao: 'Um coração batendo no ritmo dos valores: a frequência, quanto o ventrículo esvazia (a fração de ejeção) e o tamanho e a parede dele.',
      reagir: reagirCoracao,
      arquivos: { dentro: '/modelos/coracao/corte.glb', fora: '/modelos/coracao/fora.glb' },
    }),
  },
  saibaMais: {
    titulo: 'Saiba mais: o que as contas não contam',
    secoes: [
      {
        titulo: 'Débito cardíaco',
        paragrafos: [
          'Na prática, o débito não sai de FC × VS digitados à mão: é medido pela termodiluição (o cateter de artéria pulmonar), pelo princípio de Fick (o consumo de O₂ dividido pela diferença de O₂ entre o sangue arterial e o venoso) ou pelo eco, que multiplica a velocidade do sangue na via de saída pela área dela, a mesma continuidade do modo Estenose da física da circulação.',
          'O débito acompanha o tamanho do corpo. Para comparar pessoas, usa-se o índice cardíaco: o débito dividido pela superfície corporal, normal de 2,5 a 4 L/min/m².',
        ],
      },
      {
        titulo: 'Fração de ejeção',
        paragrafos: [
          'A FE não mede só a força do coração: depende também do quanto ele enche (pré-carga) e da pressão contra a qual ejeta (pós-carga). Na insuficiência mitral, parte do sangue volta para o átrio, e a FE parece boa mesmo com a bomba fraca.',
          'O eco a mede pelos volumes (método de Simpson), com uma variação de 5 a 10 pontos de um exame para outro: uma diferença pequena entre dois exames pode ser só da medida.',
        ],
      },
      {
        titulo: 'Pressão arterial média',
        paragrafos: [
          'A regra de um terço supõe que a diástole ocupa dois terços do ciclo, o que vale em repouso. Com taquicardia a diástole encurta, e a PAM real se aproxima da média simples. Nos idosos, com artérias rígidas, a forma da onda também muda.',
          'Os monitores medem a PAM de outro jeito: o aparelho oscilométrico detecta a PAM diretamente (é a pressão em que a oscilação do manguito é máxima) e estima a sistólica e a diastólica a partir dela; a pressão invasiva calcula a área sob a curva.',
        ],
      },
      {
        titulo: 'Resistência vascular',
        paragrafos: [
          'A RVS é calculada, não medida, e trata a circulação como um tubo com fluxo constante, como a lei de Poiseuille. É a soma de todos os leitos em paralelo, e não diz qual órgão está fechado ou aberto.',
          'O 80 só converte unidades: de mmHg·min/L (unidades Wood) para dyn·s·cm⁻⁵. Na pediatria e na circulação pulmonar, as unidades Wood são as mais usadas.',
          'Os padrões de choque são uma simplificação de livro: na vida real eles se misturam (a sepse deprime o coração, o choque hipovolêmico prolongado vira distributivo), e a PVC é um guia ruim para decidir quem precisa de volume.',
        ],
      },
    ],
  },
  referencias: [
    'Hall JE, Hall ME. Guyton e Hall: tratado de fisiologia médica. 14. ed. Rio de Janeiro: Guanabara Koogan; 2021. Cap. 9, 14, 15 e 20.',
    'Lang RM, Badano LP, Mor-Avi V, et al. Recommendations for cardiac chamber quantification by echocardiography in adults. J Am Soc Echocardiogr. 2015;28(1):1-39.e14.',
    'Bozkurt B, Coats AJS, Tsutsui H, et al. Universal definition and classification of heart failure. J Card Fail. 2021;27(4):387-413.',
    'Barroso WKS, Rodrigues CIS, Bortolotto LA, et al. Diretrizes Brasileiras de Hipertensão Arterial – 2020. Arq Bras Cardiol. 2021;116(3):516-658.',
    'Vincent JL, De Backer D. Circulatory shock. N Engl J Med. 2013;369(18):1726-34.',
    'Evans L, Rhodes A, Alhazzani W, et al. Surviving Sepsis Campaign: international guidelines for management of sepsis and septic shock 2021. Crit Care Med. 2021;49(11):e1063-e1143.',
  ],
};
