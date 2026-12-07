# Plano de ferramentas para o 1º ano de Medicina

Só o 1º ano, que corresponde aos semestres 1 e 2. Organizado por disciplina, das mais simples para as mais difíceis.

## 🟢 Simples: só cálculo, sem imagens nem banco de dados

### Biofísica (72h)

- **Ácido-base:** a pessoa digita pH, pCO₂ e HCO₃⁻. O site diz se é acidose ou alcalose, respiratória ou metabólica, e se está compensada. Usa a equação de Henderson-Hasselbalch.
- **Potencial de membrana:** equação de Nernst para cada íon e de Goldman para a membrana, com controles deslizantes para variar as concentrações e ver o potencial mudar.
- **Osmolaridade plasmática:** com a fórmula de osmolaridade calculada e o gap osmolar.
- **Física da circulação:** lei de Poiseuille (o que acontece com o fluxo quando o raio do vaso cai pela metade, e as resistências em série e em paralelo), continuidade e Bernoulli (por que o sangue acelera na estenose), número de Reynolds (quando o fluxo deixa de ser laminar) e lei de Laplace (o aneurisma, a parede do coração e o alvéolo).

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
- **Logo depois do formulário:** o cartão "Em 3D" fica entre o formulário e a interpretação (depois do cartão visual em 2D, quando há um), para a pessoa ver o modelo reagir antes de ler o passo a passo. Antes ficava depois do resultado; mudou a pedido do Icaro.
- **Mesmo desenho em todos:** o modelo ocupa metade do cartão, e os controles, a legenda, o resumo do estado e o texto ficam ao lado; em tela média (até 1100px), embaixo. No celular, o modelo e o resumo do estado ficam sempre à mostra, e os parágrafos de explicação ficam num "Saiba mais" fechado.
- **Reage ao resultado:** ✅ feito no ácido-base (`reagirAGasometria` em `js/calculadoras/acido-base-3d.js`), no potencial de membrana (`reagirAoPotencial` em `js/calculadoras/potencial-membrana-3d.js`: a força motriz do K⁺ e a fila de íons atravessando o canal) e na osmolaridade (`reagirAOsmolaridade` em `js/calculadoras/osmolaridade-3d.js`: a água entra, sai ou fica parada nos poros da aquaporina conforme a tonicidade, pelo mesmo critério da calculadora). É isso que justifica o 3D estar nessa tela.
  - **Quem decide é o pH, não o tipo de distúrbio:** com acidemia (pH < 7,35), abre no estado T; com alcalemia (pH > 7,45), no estado R; com pH normal, mesmo num distúrbio compensado, o cartão fica como está e sem frase.
  - **O T é o estado favorecido nos tecidos, não o do paciente:** mesmo com pH 7,21 o sangue arterial continua quase todo oxigenado (estado R). O rótulo diz "estado favorecido pela acidemia nos tecidos", e a frase segue a linha "com pH 7,21 a hemoglobina solta O₂ mais fácil nos tecidos".
  - **O CO₂ também entra:** o efeito Bohr vem do H⁺ e do CO₂. Com a pCO₂ alta (acidose respiratória), a frase cita os dois.
  - **2,3-BPG na acidemia que dura horas:** na cetoacidose, o 2,3-BPG cai e puxa a curva de volta para a esquerda; ao corrigir o pH rápido, a curva desvia para a esquerda e a entrega de O₂ piora. Uma linha a mais quando o contexto for cetoacidose diabética.
  - **A anidrase também reage:** com acetazolamida no contexto clínico, o cartão abre na anidrase carbônica.
- **Galeria de moléculas, mais adiante:** quando o canal de K⁺ (potencial de membrana) e a aquaporina (osmolaridade) entrarem, uma página reúne todas as moléculas, para quem quer estudar só a estrutura. Cada molécula aponta para a calculadora de origem, e vice-versa. A galeria complementa o 3D dentro das calculadoras, não o substitui.

### 🟢 Moléculas e proteínas em 3D

Bibliotecas prontas para o navegador (3Dmol.js, NGL, Mol*) e dados abertos: PubChem para moléculas pequenas e PDB para proteínas (domínio público, CC0). Não precisa modelar nada.

- **Biofísica, ácido-base:** ✅ hemoglobina nos estados T e R, com a ponte salina His146β–Asp94β do efeito Bohr, e a anidrase carbônica com o CO₂ no sítio ativo.
- **Biofísica, potencial de membrana:** ✅ o canal de K⁺ (KcsA, PDB 1K4C), com a fila de K⁺ e água atravessando o filtro pelo mecanismo de empurrão.
- **Biofísica, osmolaridade:** ✅ a aquaporina-1 (PDB 1J4N, 2,2 Å), a das hemácias e do túbulo proximal, com a fila de água nos quatro poros. Também conversa com a calculadora renal.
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
| Coração 3D | Fisiologia I | ✅ feito (modelo próprio, Blender) |
| Atlas de órgãos | Anatomia | 🔴 alta (item 10 da ordem) |

## Ordem sugerida

1. **Biofísica: ácido-base.** ✅ Pronta, com a hemoglobina (efeito Bohr) e a anidrase carbônica em 3D. A biblioteca escolhida foi o 3Dmol.js, e o cartão "Em 3D" (`js/calculadoras/molecula3d.js`) serve para as próximas calculadoras. O 3D reage ao resultado: estado T na acidemia, R na alcalemia, anidrase com acetazolamida.
2. **Saúde Coletiva: indicadores e pirâmide etária.** Aproveita o EpiFácil e o TabNet. Indicadores ✅ prontos (`js/calculadoras/indicadores.js`), com IC 95% e as classificações da RIPSA. Pirâmide etária ✅ pronta (`js/calculadoras/piramide.js`): Brasil, UF ou município, de 2000 a 2025, com comparação entre anos e os indicadores demográficos da RIPSA.
3. **Biofísica: o resto da disciplina.** Vem antes da Fisiologia I porque a Biofísica é do 1º semestre e a Fisiologia I do 2º, e porque prepara o terreno para ela.
   - **Potencial de membrana:** ✅ pronto (`js/calculadoras/potencial-membrana.js`). Nernst para K⁺, Na⁺, Cl⁻ e Ca²⁺, Goldman para a membrana e a tendência de cada íon, com a temperatura em °C, K ou °F. O canal de K⁺ (KcsA, PDB 1K4C) em 3D acompanha os controles, com os íons atravessando o poro. O **controle deslizante** e o **gráfico ao vivo** ficaram na estrutura das calculadoras (`grafico-linhas.js`), prontos para a cinética enzimática e a lei de Poiseuille. Os íons trazem o símbolo do elemento em `IONS`; a ligação com a tabela periódica só é feita no item 7, quando a tabela existir.
   - **Osmolaridade:** ✅ pronta (`js/calculadoras/osmolaridade.js`). Osmolaridade calculada com ureia (ureia/6, o que os laboratórios brasileiros informam) ou BUN (BUN/2,8), em mg/dL ou mmol/L; osmolaridade efetiva (tonicidade), que deixa a ureia de fora; sódio corrigido pela glicose; critério de estado hiperglicêmico hiperosmolar (ADA/EASD 2024); e gap osmolar, com o etanol descontado quando informado. A aquaporina-1 em 3D mostra a água entrando ou saindo da célula pela tonicidade. O ácido-base aponta para cá quando o ânion gap está alto (ver a tabela de ligações).
   - **Física da circulação:** ✅ pronta (`js/calculadoras/circulacao.js`). Com ela, a **Biofísica está completa**. Uma tela só, em cinco modos (relativo, com números, estenose, laminar ou turbulento e Laplace), que contam uma história: o vaso estreita, a resistência sobe muito, o sangue acelera no trecho estreito, o fluxo fica turbulento e aparece o sopro. Prepara a resistência vascular da Fisiologia I.
     - **Poiseuille:** R = 8ηL / (πr⁴) e Q = ΔP / R. O modo é escolhido por um campo de escolha novo na estrutura (`escolha` e `mostrarSe`, que também serve para o sexo na CKD-EPI). O modo principal é o **relativo** ("raio a 50% → fluxo a 6,25%, 16 vezes menor"), que é o que a prova cobra e evita as unidades do SI; o gráfico compara a curva em r⁴ com a que dependeria só da área (r²), e o passo "se o estreitamento for só num trecho" aponta para o modo Estenose. O modo **com números** usa ΔP em mmHg, raio em mm ou µm, comprimento em cm e viscosidade em mPa·s, com o gráfico de Q × r ao vivo. A viscosidade pode sair do **hematócrito** (η ≈ 1,2 × e^(2,38 × Ht): 1,2 mPa·s no plasma, 3,5 com Ht de 45%), e a policitemia aumenta a resistência enquanto a anemia diminui. As **resistências em série e em paralelo** entram como "vasos iguais em paralelo" e explicam por que as arteríolas, e não os capilares, mandam na resistência periférica (o exemplo do leito capilar, com 5 bilhões de capilares, dá cerca de 4,4 L/min). Abaixo de 300 µm, um aviso lembra o efeito Fåhræus-Lindqvist.
     - **Continuidade e Bernoulli:** o modo "Estenose". Recebe a velocidade antes e os diâmetros antes e no trecho estreito; devolve as áreas, a velocidade no estreito (A₁v₁ = A₂v₂: com o raio pela metade, a área cai a ¼ e a velocidade quadruplica), o gradiente pelo **Bernoulli simplificado** (ΔP = 4v², e 4(v₂² − v₁²) quando a velocidade de antes pesa), de onde vem o "4" (½ × 1.060 kg/m³ em mmHg = 3,98), quanto o Reynolds sobe e a leitura da estenose aórtica pela velocidade máxima (ACC/AHA 2020). É a conta que o ecocardiograma usa, o que dá à tela um uso clínico de verdade. Exemplos de estenose aórtica moderada e grave.
     - **Reynolds:** o modo "Laminar ou turbulento". Re = ρ·v·D / η, com a densidade do sangue ≈ 1.060 kg/m³. Recebe a velocidade (m/s ou cm/s), o diâmetro, o sangue e onde fica o trecho: reto, com limite de 2.000, ou bifurcação e saída de estenose, com 400 (o limite de cima da faixa de 200 a 400 do Guyton). O modo com números usa o mesmo limite. O gráfico mostra o Reynolds pela velocidade, com a linha do limite. O passo dos **sons de Korotkoff** explica as três fases do manguito; o sopro da anemia (a viscosidade cai e o débito sobe) e o da estenose (a velocidade sobe) entram quando o fluxo fica turbulento. Exemplos: aorta em repouso (velocidade média), sopro da anemia, estenose de carótida, braquial sem manguito e medida da pressão (este com valores ilustrativos de um jato de 2 m/s por 2 mm).
     - **Laplace:** o modo "Laplace (parede)", com a escolha entre vaso, coração e alvéolo.
       - **Vaso** (T = P·r, cilindro): a tensão comparada à da aorta normal (167 N/m), o ciclo do aneurisma que cresce cada vez mais rápido (exemplo de 6 cm, 2,4 vezes a tensão) e por que o capilar não estoura com a parede tão fina (16.667 vezes menos tensão).
       - **Coração** (σ = P·r / 2h): o estresse comparado ao do ventrículo normal (120 mmHg, 25 mm e 10 mm: 20 kPa), com a hipertrofia concêntrica da hipertensão, que o normaliza, e o ventrículo dilatado da insuficiência cardíaca, que o aumenta. Gráfico do estresse pela espessura.
       - **Alvéolo** (P = 2T / r, esfera): a pressão de colapso em cmH₂O, o alvéolo com metade do raio, o surfactante (tensões do Guyton: 50 mN/m sem, 5 a 30 com) e o prematuro. Gráfico com e sem surfactante. É a ponte para a calculadora respiratória.
     - **Visualização em 2D, não em 3D:** o tubo animado (`js/calculadoras/tubo2d.js`), um cartão que a estrutura mostra por `def.visual`, logo depois do formulário e antes da interpretação. Mostra melhor do que um modelo 3D e é leve no celular.
       - **Partículas num canvas:** laminares em azul, com as setas do perfil parabólico (rápidas no centro, quase paradas na parede); aceleram no trecho estreito (limitado a 9 vezes na animação); depois dele, ou no tubo todo, viram âmbar e fazem redemoinhos, com o perfil achatado.
       - **Reage ao resultado:** a largura segue o raio e as partículas seguem a velocidade do sangue (as duas em escala logarítmica, do capilar à aorta); os redemoinhos ficam mais fortes quanto mais o Reynolds passa do limite (de 1 a 100 vezes).
       - **Em cada modo:** no relativo, o vaso inteiro estreita e o sangue fica mais lento, com a mesma pressão (o trecho estreito fica para o modo Estenose); com números, vaso reto com o raio e a velocidade calculados; na estenose, jato turbulento pelo Reynolds de 400; no laminar ou turbulento, reto ou jato; no Laplace, sem tubo.
       - Só anima com o cartão na tela; com "reduzir movimento", fica um quadro parado com as linhas de corrente.
     - **"Saiba mais" com as limitações:** um cartão que começa recolhido (`saibaMais` na estrutura), com uma seção para cada modelo: Poiseuille (tubo rígido, fluxo pulsátil, sangue não newtoniano, Fåhræus-Lindqvist e a inversão nos capilares mais finos), continuidade e Bernoulli (atrito ignorado, recuperação de pressão e o eco que superestima o gradiente), Reynolds (limites como faixas, fluxo pulsátil), Laplace (parede grossa e formato do ventrículo, interdependência dos alvéolos) e o tubo animado (escalas logarítmicas). É um ponto que professor de Biofísica costuma cobrar.
     - **Exemplos prontos,** agrupados por modo (`exemplosPor` na estrutura: só aparecem os do modo escolhido, de 2 a 7 por modo): estenose de carótida, anemia, policitemia, aneurisma de aorta e medida da pressão, entre outros.
4. **Fisiologia I,** em três calculadoras, na ordem do semestre:
   - **Cardiovascular:** ✅ pronta (`js/calculadoras/cardiovascular.js`). Débito cardíaco (FC × VS), fração de ejeção (dois de três entre VS, VDF e VSF dão o terceiro), PAM pela regra de um terço (com o aviso de que subestima na taquicardia), pressão de pulso (convergente ou alargada), classificação da pressão pela Diretriz Brasileira de 2020 (só em repouso: no exercício e no choque, só a hipotensão) e RVS em unidades Wood e dyn·s·cm⁻⁵ (sem a PVC, usa 0 e avisa). Todos os campos são opcionais: cada conta aparece quando os valores dela estão lá. O débito, a RVS e a PVC juntos dão o **perfil hemodinâmico**: distributivo, hiperdinâmico (exercício), hipovolêmico e cardiogênico ou obstrutivo. A RVS aponta para a lei de Poiseuille: diz quanto as arteríolas teriam de fechar ou abrir para dar aquela resistência (R ∝ 1/r⁴, com 1.000 como referência) e leva esse raio para o modo relativo da física da circulação. Sete exemplos, do normal aos três choques, e um "Saiba mais" com as limitações (como o débito é medido de verdade, a FE que depende da carga, a PAM do monitor oscilométrico, a RVS calculada).
     - **Alça pressão-volume em 2D** (`js/calculadoras/alca-pv.js`), o cartão visual da tela, antes do coração em 3D. Sai dos volumes do ventrículo e das duas pressões: a largura é o volume sistólico (com a cota), a valva aórtica abre na diastólica, o pico é a sistólica e ela fecha com 90% dela; as pressões de enchimento (5 a 10 mmHg) são ilustrativas. A alça normal (120 e 50 mL, 120/80) fica tracejada atrás, e os quatro momentos das valvas aparecem nos cantos. A legenda diz se a alça foi para a direita (ventrículo dilatado), para a esquerda (pouco enchimento), para cima (pós-carga alta) ou para baixo, e dá o trabalho de um batimento pela área (cerca de 1 J no normal). Um ponto percorre a alça no ritmo da FC, com o tempo de cada fase: com a frequência alta, quem encolhe é o enchimento. Só anima com o cartão na tela; com "reduzir movimento", fica sem o ponto.
   - **Respiratório:** ✅ pronta (`js/calculadoras/respiratorio.js`). Equação do gás alveolar (simplificada, QR 0,8, vapor d'água 47 mmHg), gradiente alvéolo-arterial (normal até idade ÷ 4 + 4, ou 15 sem a idade, mais 6 mmHg a cada 10% de FiO₂ acima de 21), PaO₂ com o esperado para a idade (109 − 0,43 × idade, só em ar ambiente ao nível do mar) e PaO₂/FiO₂. A FiO₂ vai em % ou em fração (sem ela, 21%), e a pressão atmosférica é opcional, para a altitude. O passo do **mecanismo da hipoxemia** separa hipoventilação (gradiente normal, PaCO₂ alta), ar pobre em O₂ (altitude), doença do pulmão (V/Q, shunt e difusão, com o teste do O₂ a 100%), gradiente alto ainda sem hipoxemia e o misto. A SDRA (Berlim) só é classificada com O₂ suplementar: em ar ambiente, a P/F até 300 aparece como troca comprometida, sem o rótulo. Com SDRA, um item explica o colapso dos alvéolos pela lei de Laplace, e o botão "Ver o alvéolo na lei de Laplace" abre a física da circulação com um alvéolo sem surfactante. PaO₂ acima da alveolar é recusada como erro. Sete exemplos (normal, overdose de opioide, pneumonia, embolia pulmonar, DPOC agudizada, SDRA e La Paz) e "Saiba mais".
     - **Cascata do O₂ em 2D** (`js/calculadoras/cascata-o2.js`), o cartão visual da tela: a pressão de O₂ em quatro degraus (ar, vias aéreas, alvéolo e artéria), com o tamanho e o motivo de cada queda (vapor, CO₂ e gradiente A-a) e a cascata normal tracejada atrás. A queda que explica a hipoxemia fica em âmbar: a do CO₂ na hipoventilação, a do A-a na doença do pulmão, as duas no misto. A legenda diz o que mudou: a escada que começa mais baixa (altitude) ou mais alta (O₂ suplementar), o degrau do CO₂ maior (hipoventilação) ou menor (quem hiperventila) e o gradiente comparado ao normal.
     - **Ácido-base com a PaO₂:** ✅ campo opcional novo; não muda a interpretação ácido-base, mas ganha o passo "Oxigenação" com o botão "Levar esta gasometria", que leva a pCO₂ e a PaO₂ para a respiratória (o pH vai na frase de origem). Os exemplos DPOC crônico e crise de ansiedade trazem a PaO₂.
   - **Renal:** ✅ pronta (`js/calculadoras/renal.js`), com Fisiologia I completa nas calculadoras (falta só o coração em 3D). Quatro modos no seletor do topo:
     - **TFG estimada:** CKD-EPI 2021 sem raça (o sexo pelo campo de escolha da estrutura), creatinina em mg/dL ou µmol/L, estágio G1 a G5 do KDIGO 2024 e, com a ureia, a relação ureia/creatinina (acima de 40, pré-renal: é a BUN/creatinina de 20). Avisa que abaixo de 18 anos vale a equação de Schwartz.
     - **Clearance:** C = U × V ÷ P, com o volume em mL/min, L/dia ou mL em 24 h, e o que cada substância diz sobre o néfron: inulina (a TFG exata), creatinina (supera a TFG pela secreção), PAH (o fluxo plasmático renal efetivo), ureia (metade reabsorvida), glicose (zero até o limiar) ou outra, comparada à TFG de 125. A inulina e a creatinina levam o resultado como TFG, e o PAH como fluxo plasmático, para o modo seguinte.
     - **Fração de filtração:** TFG ÷ FPR (normal perto de 20%), com a arteríola eferente contraída pela angiotensina II (alta) ou dilatada pelos IECA e BRA (baixa), o filtrado por dia (180 L) e, com o hematócrito, o fluxo sanguíneo renal.
     - **Água livre:** clearance osmolar e de água livre, com a diurese em L/dia, mL/min ou mL/h. Diz se o rim está corrigindo a osmolaridade (guardando ou jogando fora água) ou piorando, como no diabetes insípido e na SIADH.
     - **Néfron em 2D** (`js/calculadoras/nefron2d.js`), o cartão visual do modo Clearance: glomérulo, túbulo proximal, alça de Henle, túbulo distal e ducto coletor, com o capilar peritubular por cima. Partículas da substância saem filtradas do glomérulo e correm até a urina; no túbulo proximal, uma parte sobe para o sangue (reabsorção) e outras descem dele (secreção, em âmbar), nas proporções da conta, com setas da espessura da quantidade. Os números vêm do passo novo da interpretação, a **carga filtrada × excretada** (TFG × P contra U × V): a TFG é o próprio clearance na inulina, o clearance ÷ 1,15 na creatinina e 125 mL/min nas outras. Só anima com o cartão na tela; com "reduzir movimento", ficam só as setas.
     - 17 exemplos agrupados por modo e "Saiba mais" (onde a creatinina engana, a coleta de 24 h, a água livre de eletrólitos).
   - **Coração em 3D:** ✅ pronto, na calculadora cardiovascular (`js/calculadoras/coracao3d.js`, com three.js 0.187). Com ele, o **item 4 está completo**.
     - **Modelo próprio, sem licença de terceiros:** sai de `modelos/coracao/gerar_coracao.py`, que roda no Blender sem interface (`F:/Blender/blender.exe -b --factory-startup -P gerar_coracao.py -- --glb saida.glb`, e `--sem-corte` para a versão de fora). O coração é uma função de distância em numpy (elipsoides cheios menos as cavidades, tubos com luz para os vasos, união suave), e o openvdb a transforma em malha. O corte de quatro câmaras é feito na malha pronta (fatiada no plano e tampada), para a borda sair reta. As cores vão por vértice, com transição suave entre músculo, endocárdio e vasos (arterial em vermelho, venoso em azul). O modelo do Sketchfab que o Felipe sugeriu serviu só de inspiração (CC BY): dele vieram as aurículas, as coronárias e o seio coronário.
     - **Duas versões em `public/modelos/coracao/`:** `corte.glb` (807 kB, "Por dentro": quatro câmaras, septo, valvas, papilares, banda moderadora e o sangue de cada câmara) e `fora.glb` (1,06 MB, "Por fora": grandes vasos, coronárias e aurículas). O cartão abre "Por fora": a biblioteca e esse modelo só são baixados quando o cartão chega perto da tela; o corte, com calma, depois.
     - **Movimento:** shape keys viram morph targets: sístole (a cavidade encolhe, a parede engrossa e a base desce para o ápice), contração dos átrios, dilatação e hipertrofia. O cartão bate no ritmo da FC, com o tempo de cada fase (`temposDoCiclo`, o mesmo da alça pressão-volume). `reagirCoracao` em `cardiovascular.js` decide a amplitude (pela FE, com o modelo em 60%), a dilatação (pelo VDF acima de 150) e a hipertrofia (hipertensão em repouso), e escreve a caixa "Neste coração". Botão de pausa; com "reduzir movimento", começa parado. Câmera inicial gravada pelo Blender no modelo (userData.frente).
     - **Clique nas partes,** como no 3D das moléculas: o script grava em cada vértice a parte a que ele pertence (atributo `_parte`, com a lista de ids em `userData.partes`), e o cartão mostra o nome e uma frase dela numa etiqueta que acompanha o ponto (`PARTES` em `coracao3d.js`): paredes de cada câmara, ápice, septos, músculos papilares, banda moderadora, valvas, grandes vasos, coronárias, seio coronário, aurículas e o sangue de cada câmara. Um teste confere que toda parte dos dois modelos tem nome e frase.
     - **Sem piscar:** o sangue é cortado meio milímetro atrás do plano e desenhado com um recuo de profundidade; antes, a tampa dele e a das valvas e paredes ficavam no mesmo plano e se alternavam a cada quadro.
     - **Limites:** formas didáticas, sem sulcos finos nem gordura; a pulmonar direita encosta na cava superior; as valvas não abrem e fecham. Mexer no script e gerar de novo resolve os dois primeiros.
5. **Bioquímica:**
   - **Cinética enzimática,** com o controle deslizante e o gráfico do potencial de membrana, e a enzima em 3D com o inibidor competitivo no sítio ativo. O 3D reage ao botão do inibidor, do mesmo jeito que a hemoglobina reage ao pH. Para isso, a mesma enzima precisa estar cristalizada duas vezes, com o substrato e com o inibidor: o par clássico, e com ligação clínica, é a **diidrofolato redutase com folato e com metotrexato**.
   - **Calculadora de soluções** junto, porque é curta: molaridade, diluição e conversão entre mg/dL e mmol/L.
6. **Flashcards com repetição espaçada.** Precisa de tabela nova no Supabase (lembrar do GRANT para `authenticated` e das regras de acesso: cada pessoa só lê e grava os próprios cards; os baralhos prontos são só leitura para todos). Começar com o algoritmo SM-2, que é simples e bem conhecido. Além dos baralhos da pessoa, vêm baralhos prontos tirados do que o site já tem: glossário do SUS, definições dos indicadores, distúrbios ácido-base.
7. **Galeria de moléculas e tabela periódica.** A essa altura já existem hemoglobina, anidrase, canal de K⁺, aquaporina e a enzima da cinética, então a galeria tem o que reunir. A tabela periódica entra junto, com os elementos do corpo humano em destaque.
8. **Conteúdo 🟡:** vias metabólicas (começando pela glicólise, com a molécula de cada passo em 3D), linha do tempo do embrião e folhetos embrionários. O quiz dos folhetos vira baralho de flashcards.
9. **Casos integradores com IA,** por último, porque ficam melhores com as calculadoras prontas: o caso pode ter um botão que abre a calculadora já preenchida com a gasometria ou a TFG do paciente. Cada caso conta no limite do chat, como o resto da IA.
10. **Atlas de anatomia,** ideia do Felipe depois de ver o coração em 3D ("fazer um atlas de anatomia completo"). É a frente 🔴 de Anatomia (ver "Atlas de órgãos"), por isso vem depois de tudo acima. O visualizador do coração (`coracao3d.js`: three.js, clique numa parte mostra o nome e uma frase) já é o motor; o que falta são os modelos.
    - **Começar pelos órgãos das calculadoras que já existem,** mantendo a regra de o 3D entrar ligado a uma ferramenta: rim na renal, pulmão na respiratória, vasos na física da circulação. Só depois, o atlas como página própria, reunindo os órgãos (como a galeria de moléculas do item 7).
    - **Modelos das bases abertas,** não feitos do zero: o coração saiu de um script próprio no Blender, o que não escala para o corpo inteiro. Conferir a licença do Z-Anatomy e do BodyParts3D antes de começar.
    - **Carregar por órgão ou região, sob demanda,** como o coração já faz com as duas vistas: o corpo inteiro são centenas de malhas.

**Entre um item e outro,** quando sobrar uma tarde: o **glossário do SUS**, que é só texto e ainda alimenta os flashcards.

## Ligações entre as ferramentas

Cada ferramenta nova deve apontar para as que já existem. É o que transforma o site num lugar de estudo, e não numa lista de calculadoras soltas.

| De | Para | Como |
|---|---|---|
| Pirâmide etária | Indicadores de saúde | ✅ Botão "Usar esta população nos indicadores": leva a população do local e do ano para o campo de população dos indicadores. |
| Ácido-base | Respiratório | ✅ Com a PaO₂ informada, o passo "Oxigenação" traz o botão "Levar esta gasometria": a pCO₂ e a PaO₂ passam para a respiratória, e o pH vai só como contexto. |
| Potencial de membrana | Tabela periódica | Clicar num íon abre o elemento. |
| Cardiovascular | Física da circulação | ✅ O passo da RVS traz o botão "Ver na lei de Poiseuille": abre o modo relativo com o raio das arteríolas que daria aquela resistência. |
| Respiratório | Física da circulação | ✅ Com SDRA (PaO₂/FiO₂ até 300 com O₂), o botão "Ver o alvéolo na lei de Laplace" abre o modo Laplace num alvéolo sem surfactante. |
| Osmolaridade | Renal | ✅ Nos dois sentidos. Com a tonicidade fora do normal, o botão "Ver como o rim responde" leva a osmolalidade do plasma (a medida, ou a calculada) para a água livre; com a ureia acima de 50 mg/dL (ou o BUN convertido), "Ver a função renal" leva a ureia para a TFG. Da renal, a ureia volta para a osmolaridade. |
| Ácido-base | Osmolaridade | ✅ Com o ânion gap alto, o passo "Vale olhar o gap osmolar" traz o botão "Calcular o gap osmolar", que leva o sódio. Ânion gap alto com gap osmolar alto sugere metanol ou etilenoglicol. Há um exemplo "Metanol" no ácido-base. |
| Qualquer calculadora | Flashcards | "Criar card disto" a partir de uma definição ou de um resultado. |
| Casos com IA | Qualquer calculadora | Abre a calculadora já preenchida com os valores do caso. |

Os passos das calculadoras aceitam um botão que leva valores para outra (`acao` em `estrutura.js`), pronto para as próximas ligações. As ligações entre calculadoras que existem hoje estão feitas; as próximas dependem dos flashcards (item 6) e dos casos com IA (item 9).

## Pendências pequenas

- **Cursores do 3D:** entraram como experimento (girar, girando e mover, no estilo dos ícones do site). Falta decidir se ficam.
- **Renal, para o Felipe conferir:** se a água livre e a fração de filtração estão no programa de Fisiologia I da faculdade, o corte de 40 na relação ureia/creatinina, os limites de osmolalidade do plasma para dizer se o rim corrige ou piora (275 e 295) e os valores dos exemplos de clearance (PAH 13 e 0,02 mg/dL, inulina 31,25 e 0,25).
- **Respiratório, para o Felipe conferir:** os limites (gradiente por idade ÷ 4 + 4 e os 6 mmHg a cada 10% de FiO₂, hipoxemia abaixo de 80, PaCO₂ alta acima de 45), a decisão de só chamar de SDRA com O₂ suplementar, o exemplo de La Paz (Patm 495, PaO₂ 52) e se o mecanismo da hipoxemia está no nível da Fisiologia I.
- **Cardiovascular, para o Felipe conferir:** os limites escolhidos (débito de 4 a 8 L/min, RVS de 800 a 1.200 dyn·s·cm⁻⁵, PVC alta a partir de 12 e baixa até 4 mmHg, pressão de pulso convergente abaixo de 25% da sistólica e alargada acima de 60), se a classificação da diretriz brasileira e os perfis de choque estão no nível da Fisiologia I, e os valores dos sete exemplos.
- **Física da circulação, para o Felipe conferir:** o escopo foi decidido sem a revisão de quem estuda medicina. Vale conferir se Bernoulli e Laplace estão no programa de Biofísica da faculdade, os valores de referência (viscosidade do sangue, limite de Reynolds) e se os exemplos clínicos estão no nível do 1º ano. Também os valores escolhidos na implementação: a viscosidade pelo hematócrito (5,0 mPa·s com Ht de 60%), a via de saída do VE de 20 a 21 mm a 1 m/s nos exemplos de estenose aórtica, o limite de 400 para bifurcações e o exemplo ilustrativo da medida da pressão.

Resolvidas:

- ✅ **Pirâmide etária:** aceita "Menor 1 ano" além de "menos de 1" e avisa as linhas que ficam de fora.
- ✅ **Ácido-base com acetazolamida:** com acidemia, a frase do efeito Bohr continua na caixa junto com a da anidrase.
- ✅ **Números pequenos nos campos:** viravam 0 (o Ca²⁺ de dentro, 0,0001 mM, aparecia como 0 e fora da faixa). Agora ficam com três algarismos significativos.
- ✅ **Ponto de milhar nos campos decimais:** "3.000" era lido como 3. Só as contagens (população, óbitos) levam ponto de milhar.
