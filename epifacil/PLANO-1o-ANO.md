# Plano de ferramentas para o 1º ano de Medicina

Só o 1º ano, que corresponde aos semestres 1 e 2. Organizado por disciplina, das mais simples para as mais difíceis.

## 🟢 Simples: só cálculo, sem imagens nem banco de dados

### Biofísica (72h)

- **Ácido-base:** a pessoa digita pH, pCO₂ e HCO₃⁻. O site diz se é acidose ou alcalose, respiratória ou metabólica, e se está compensada. Usa a equação de Henderson-Hasselbalch.
- **Potencial de membrana:** equação de Nernst para cada íon e de Goldman para a membrana, com controles deslizantes para variar as concentrações e ver o potencial mudar.
- **Osmolaridade plasmática:** com a fórmula de osmolaridade calculada e o gap osmolar.
- **Física da circulação:** lei de Poiseuille (o que acontece com o fluxo quando o raio do vaso cai pela metade) e número de Reynolds (quando o fluxo deixa de ser laminar).

### Fisiologia Humana I (72h, 2º semestre)

- **Cardiovascular:** débito cardíaco (FC × volume sistólico), PAM, resistência vascular e fração de ejeção.
- **Respiratório:** gradiente alvéolo-arterial, equação do gás alveolar e relação PaO₂/FiO₂.
- **Renal:** clearance, fração de filtração e TFG estimada.

### Introdução à Saúde Coletiva (162h, a maior carga do ano depois de Anatomia e Histologia)

- **Indicadores de saúde:** incidência, prevalência, mortalidade geral e específica, letalidade, mortalidade infantil e razão de mortalidade materna. Pode usar o código do EpiFácil.
- **Pirâmide etária:** a pessoa escolhe o município e o site busca a população no TabNet e desenha a pirâmide. O TabNet já está ligado ao site.
- **Glossário do SUS:** princípios, níveis de atenção e siglas (UBS, ESF, NASF, RAS). É só texto.

### Bioquímica (108h)

- **Calculadora de soluções:** molaridade, diluição (C₁V₁ = C₂V₂), conversão entre mg/dL e mmol/L.
- **Cinética enzimática:** gráfico de Michaelis-Menten e de Lineweaver-Burk, com botões para simular os inibidores competitivo, não competitivo e incompetitivo.

## 🟡 Médio: o código é fácil, mas o conteúdo é trabalhoso

### Histologia/Embriologia (252h)

- **Linha do tempo do embrião:** a pessoa arrasta da semana 1 até a 40 e vê o que se forma em cada etapa.
- **Tabela dos folhetos embrionários:** de qual folheto (ectoderma, mesoderma, endoderma) vem cada órgão, em formato de quiz.
- **Diferenciais em tabela:** os tipos de epitélio, de tecido conjuntivo e de músculo, lado a lado.

### Bioquímica

- **Vias metabólicas interativas:** glicólise, ciclo de Krebs e β-oxidação, passo a passo, com enzima, cofator e ponto de regulação. Dá para começar só pela glicólise.

### Práticas Integradoras I

- **Casos integradores com IA:** um caso clínico simples que junta anatomia, fisiologia e bioquímica. Reaproveita o chat do Assistente.

### Para o ano todo

- **Flashcards com repetição espaçada:** a pessoa monta os próprios baralhos, salvos na conta pelo Supabase. Fica pronto para usar em qualquer disciplina, mesmo sem conteúdo nosso.

## 🔴 Difícil: depende de imagens e de direitos de uso

- **Anatomia Humana (252h):** atlas, peças em 3D, quiz de estruturas em imagens.
- **Histologia:** lâminas virtuais com zoom.
- **Imagenologia I:** raio-X e tomografia anotados.

Dá para contornar com bancos abertos (Wikimedia, Open Anatomy), mas é preciso conferir a licença de cada imagem.

## Modelos 3D e tabela periódica

A regra geral: cada modelo 3D entra **ligado a uma ferramenta que já existe**, nunca solto.

### Como o 3D convive com a calculadora

- **Na mesma tela da calculadora:** o 3D explica o resultado, e numa aba separada quase ninguém faria essa ligação. O 3Dmol.js e os `.pdb` só carregam quando o cartão aparece na tela, então quem só quer o cálculo não paga por eles.
- **Coadjuvante:** o cartão "Em 3D" fica depois do resultado e da interpretação, nunca entre o formulário e a resposta. No celular, o modelo e o resumo do estado ficam sempre à mostra, e os parágrafos de explicação ficam num "Saiba mais" fechado.
- **Reage ao resultado:** ✅ feito no ácido-base (`reagirAGasometria` em `js/calculadoras/acido-base-3d.js`). É isso que justifica o 3D estar nessa tela.
  - **Quem decide é o pH, não o tipo de distúrbio:** com acidemia (pH < 7,35), abre no estado T; com alcalemia (pH > 7,45), no estado R; com pH normal, mesmo num distúrbio compensado, o cartão fica como está e sem frase.
  - **O T é o estado favorecido nos tecidos, não o do paciente:** mesmo com pH 7,21 o sangue arterial continua quase todo oxigenado (estado R). O rótulo diz "estado favorecido pela acidemia nos tecidos", e a frase segue a linha "com pH 7,21 a hemoglobina solta O₂ mais fácil nos tecidos".
  - **O CO₂ também entra:** o efeito Bohr vem do H⁺ e do CO₂. Com a pCO₂ alta (acidose respiratória), a frase cita os dois.
  - **2,3-BPG na acidemia que dura horas:** na cetoacidose, o 2,3-BPG cai e puxa a curva de volta para a esquerda; ao corrigir o pH rápido, a curva desvia para a esquerda e a entrega de O₂ piora. Uma linha a mais quando o contexto for cetoacidose diabética.
  - **A anidrase também reage:** com acetazolamida no contexto clínico, o cartão abre na anidrase carbônica.
- **Galeria de moléculas, mais adiante:** quando o canal de K⁺ (potencial de membrana) e a aquaporina (osmolaridade) entrarem, uma página reúne todas as moléculas, para quem quer estudar só a estrutura. Cada molécula aponta para a calculadora de origem, e vice-versa. A galeria complementa o 3D dentro das calculadoras, não o substitui.

### 🟢 Moléculas e proteínas em 3D

Bibliotecas prontas para o navegador (3Dmol.js, NGL, Mol*) e dados abertos: PubChem para moléculas pequenas e PDB para proteínas (domínio público, CC0). Não precisa modelar nada.

- **Biofísica, ácido-base:** ✅ hemoglobina nos estados T e R, com a ponte salina His146β–Asp94β do efeito Bohr, e a anidrase carbônica com o CO₂ no sítio ativo.
- **Biofísica, potencial de membrana:** o canal de K⁺, para explicar a equação de Nernst.
- **Biofísica, osmolaridade:** a aquaporina.
- **Bioquímica, cinética enzimática:** a enzima com o sítio ativo e o inibidor competitivo ocupando o lugar do substrato.
- **Bioquímica, vias metabólicas:** a molécula intermediária de cada passo da glicólise (glicose, frutose-1,6-bisfosfato, piruvato, ATP).

### 🟢 Tabela periódica (apoio, não ferramenta própria)

Dados de elementos também são abertos (o PubChem tem a tabela em JSON).

- Na calculadora de Nernst, clicar em K⁺, Na⁺, Ca²⁺ ou Cl⁻ abre o elemento na tabela.
- Destaque dos elementos do corpo humano (C, H, O, N, Ca, P, Fe, I…) com o papel biológico de cada um.

### 🟡 Átomos e prótons animados

O encaixe natural é **Imagenologia I**:

- **Ressonância magnética:** os prótons de hidrogênio girando num campo magnético.
- **Raio-X e TC:** a interação da radiação com os átomos, ou seja, por que o osso aparece branco e o ar aparece preto.

Também serve para mostrar o H⁺ na escala de pH, na Biofísica. Fora isso, não vale investir em modelo atômico detalhado: o retorno para o aluno de medicina é pequeno.

### 🟡 Coração em 3D

Um único órgão para começar, ligado à **Fisiologia I** (débito cardíaco, fração de ejeção), sem abrir a frente inteira de Anatomia.

### 🔴 Atlas de órgãos

Bases abertas: **Z-Anatomy** (corpo inteiro, já em Blender, CC BY-SA 4.0) e **BodyParts3D**, de onde o Z-Anatomy saiu (CC BY-SA).

- **Otimizar** cada órgão para a web (GLB leve), senão trava no celular.
- **Nomear e tornar clicáveis** as estruturas, que é o que transforma o modelo num quiz.
- **Licença:** a CC BY-SA exige dar o crédito e manter a mesma licença nos modelos modificados. Não impede o site, mas precisa constar.

| Item | Onde entra | Dificuldade |
|---|---|---|
| Molécula ou proteína 3D | Bioquímica (cinética, vias) e Biofísica | 🟢 baixa |
| Tabela periódica | Apoio à Biofísica e à Bioquímica | 🟢 baixa |
| Próton e átomo animados | Imagenologia I (RM, raio-X) | 🟡 média |
| Coração 3D | Fisiologia I | 🟡 média |
| Atlas de órgãos | Anatomia | 🔴 alta |

## Ordem sugerida

1. **Biofísica: ácido-base.** ✅ Pronta, com a hemoglobina (efeito Bohr) e a anidrase carbônica em 3D. A biblioteca escolhida foi o 3Dmol.js, e o cartão "Em 3D" (`js/calculadoras/molecula3d.js`) serve para as próximas calculadoras. O 3D reage ao resultado: estado T na acidemia, R na alcalemia, anidrase com acetazolamida.
2. **Saúde Coletiva: indicadores e pirâmide etária.** Aproveita o EpiFácil e o TabNet. Indicadores ✅ prontos (`js/calculadoras/indicadores.js`), com IC 95% e as classificações da RIPSA. Pirâmide etária ✅ pronta (`js/calculadoras/piramide.js`): Brasil, UF ou município, de 2000 a 2025, com comparação entre anos e os indicadores demográficos da RIPSA.
3. **Fisiologia I:** usa a mesma estrutura de calculadora.
4. **Bioquímica: cinética enzimática,** que tem gráfico interativo.
5. **Flashcards,** que servem para Histologia, Embriologia e Anatomia sem depender de imagens nossas.
6. **Biofísica: potencial de membrana e osmolaridade,** com o canal de K⁺ e a aquaporina em 3D. Só depois delas a galeria de moléculas tem o que reunir.
