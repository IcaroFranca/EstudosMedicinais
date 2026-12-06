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
- **Coadjuvante:** o cartão "Em 3D" fica depois do resultado e da interpretação, nunca entre o formulário e a resposta. No celular, o modelo e o resumo do estado ficam sempre à mostra, e os parágrafos de explicação ficam num "Saiba mais" fechado.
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
| Coração 3D | Fisiologia I | 🟡 média |
| Atlas de órgãos | Anatomia | 🔴 alta |

## Ordem sugerida

1. **Biofísica: ácido-base.** ✅ Pronta, com a hemoglobina (efeito Bohr) e a anidrase carbônica em 3D. A biblioteca escolhida foi o 3Dmol.js, e o cartão "Em 3D" (`js/calculadoras/molecula3d.js`) serve para as próximas calculadoras. O 3D reage ao resultado: estado T na acidemia, R na alcalemia, anidrase com acetazolamida.
2. **Saúde Coletiva: indicadores e pirâmide etária.** Aproveita o EpiFácil e o TabNet. Indicadores ✅ prontos (`js/calculadoras/indicadores.js`), com IC 95% e as classificações da RIPSA. Pirâmide etária ✅ pronta (`js/calculadoras/piramide.js`): Brasil, UF ou município, de 2000 a 2025, com comparação entre anos e os indicadores demográficos da RIPSA.
3. **Biofísica: o resto da disciplina.** Vem antes da Fisiologia I porque a Biofísica é do 1º semestre e a Fisiologia I do 2º, e porque prepara o terreno para ela.
   - **Potencial de membrana:** ✅ pronto (`js/calculadoras/potencial-membrana.js`). Nernst para K⁺, Na⁺, Cl⁻ e Ca²⁺, Goldman para a membrana e a tendência de cada íon, com a temperatura em °C, K ou °F. O canal de K⁺ (KcsA, PDB 1K4C) em 3D acompanha os controles, com os íons atravessando o poro. O **controle deslizante** e o **gráfico ao vivo** ficaram na estrutura das calculadoras (`grafico-linhas.js`), prontos para a cinética enzimática e a lei de Poiseuille. Os íons trazem o símbolo do elemento em `IONS`; a ligação com a tabela periódica só é feita no item 7, quando a tabela existir.
   - **Osmolaridade:** ✅ pronta (`js/calculadoras/osmolaridade.js`). Osmolaridade calculada com ureia (ureia/6, o que os laboratórios brasileiros informam) ou BUN (BUN/2,8), em mg/dL ou mmol/L; osmolaridade efetiva (tonicidade), que deixa a ureia de fora; sódio corrigido pela glicose; critério de estado hiperglicêmico hiperosmolar (ADA/EASD 2024); e gap osmolar, com o etanol descontado quando informado. A aquaporina-1 em 3D mostra a água entrando ou saindo da célula pela tonicidade. O ácido-base aponta para cá quando o ânion gap está alto (ver a tabela de ligações).
   - **Física da circulação:** ✅ pronta (`js/calculadoras/circulacao.js`), com os cinco modos (relativo, com números, estenose, laminar ou turbulento e Laplace). Com ela, a **Biofísica está completa**. Uma tela só, em blocos que contam uma história: o vaso estreita, a resistência sobe muito, o sangue acelera no trecho estreito, o fluxo fica turbulento e aparece o sopro. Fecha a Biofísica e prepara a resistência vascular da Fisiologia I.
     - **Poiseuille:** ✅ feito (`js/calculadoras/circulacao.js`), com o modo escolhido por um campo de escolha novo na estrutura (`escolha` e `mostrarSe`, que também servem para o sexo na CKD-EPI). A viscosidade pelo hematócrito usa η ≈ 1,2 × e^(2,38 × Ht), ajustada para dar 1,2 mPa·s no plasma e 3,5 com Ht de 45%; o paralelo entra como "vasos iguais em paralelo" (o exemplo do leito capilar, com 5 bilhões de capilares, dá cerca de 4,4 L/min). Por enquanto o Reynolds fica no modo com números, com as faixas de 200 e 2.000, até o bloco dele. R = 8ηL / (πr⁴) e Q = ΔP / R. O modo principal é o **relativo** ("raio a 50% → fluxo a 6,25%, 16 vezes menor"), que é o que a prova cobra e evita as unidades do SI. O modo **absoluto** (ΔP em mmHg, raio em mm, comprimento em cm, viscosidade em cP) fica como opção para exercícios com números. O controle deslizante do raio vem com o gráfico de Q × r ao vivo, onde a curva em r⁴ aparece. A viscosidade pode sair do **hematócrito** (sangue normal ≈ 3 a 4 cP, plasma ≈ 1,2 cP): a policitemia aumenta a resistência e a anemia diminui. Entram também as **resistências em série e em paralelo**, que explicam por que as arteríolas, e não os capilares, mandam na resistência periférica: cada capilar é finíssimo, mas são milhões em paralelo.
     - **Continuidade e Bernoulli:** ✅ feito, como um terceiro modo, "Estenose": velocidade antes, diâmetro antes e no trecho estreito; devolve as áreas, a velocidade no estreito, o gradiente (4v², e 4(v₂² − v₁²) quando a velocidade de antes pesa), de onde vem o "4" (½ × 1.060 kg/m³ em mmHg = 3,98), quanto o Reynolds sobe e a leitura da estenose aórtica pela velocidade máxima (ACC/AHA 2020). Exemplos de estenose aórtica moderada e grave. O modo relativo ganhou o passo "se o estreitamento for só num trecho". A₁v₁ = A₂v₂ liga Poiseuille ao Reynolds: com o raio pela metade, a área cai a ¼ e a velocidade quadruplica. O **Bernoulli simplificado** (ΔP = 4v², com v em m/s e ΔP em mmHg) é a conta que o ecocardiograma usa para estimar o gradiente de uma estenose valvar, e dá à tela um uso clínico de verdade.
     - **Reynolds:** ✅ feito, com um quarto modo, "Laminar ou turbulento": velocidade (m/s ou cm/s), diâmetro, o sangue e onde fica o trecho (reto, com limite de 2.000; ou bifurcação e saída de estenose, com 400, o limite de cima da faixa de 200 a 400 do Guyton). O gráfico mostra o Reynolds pela velocidade com a linha do limite. O passo dos sons de Korotkoff explica as três fases do manguito; o sopro da anemia e o da estenose entram quando o fluxo fica turbulento. Exemplos: aorta em repouso (velocidade média), sopro da anemia, estenose de carótida, braquial sem manguito e medida da pressão (este com valores ilustrativos de um jato de 2 m/s por 2 mm). O modo com números passou a usar o mesmo limite. Re = ρ·v·D / η, com a densidade do sangue ≈ 1.060 kg/m³. Abaixo de ~2.000 o fluxo é laminar; acima, tende a turbulento, e em bifurcações e estenoses a turbulência começa antes. Os exemplos clínicos: o sopro da estenose (a velocidade sobe), o sopro funcional da anemia (a viscosidade cai e o débito sobe) e os **sons de Korotkoff** (o manguito estreita a artéria e cria a turbulência que se ouve ao medir a pressão).
     - **Laplace:** ✅ feito, com um quinto modo, "Laplace (parede)", e a escolha entre vaso, coração e alvéolo. Vaso: tensão comparada à da aorta normal (167 N/m), o ciclo do aneurisma (exemplo de 6 cm, 2,4 vezes a tensão) e por que o capilar não estoura (16.667 vezes menos). Coração: estresse comparado ao ventrículo normal (120 mmHg, 25 mm e 10 mm: 20 kPa), com a hipertrofia concêntrica que o normaliza e o ventrículo dilatado que o sobe; gráfico do estresse pela espessura. Alvéolo: pressão de colapso em cmH₂O, o alvéolo com metade do raio, o surfactante (tensões do Guyton: 50 mN/m sem, 5 a 30 com) e o prematuro; gráfico com e sem surfactante. T = P·r no vaso (cilindro) e P = 2T / r no alvéolo (esfera). No vaso, explica o aneurisma que cresce cada vez mais rápido (raio maior, tensão maior, mais dilatação) e por que o capilar aguenta a pressão com a parede tão fina. No coração, o estresse da parede σ = P·r / (2h) explica a hipertrofia concêntrica na hipertensão e o ventrículo dilatado na insuficiência cardíaca. No alvéolo, explica o papel do surfactante, que fica como ponte para a calculadora respiratória.
     - **Visualização em 2D, não em 3D:** ✅ feita (`js/calculadoras/tubo2d.js`, um cartão que a estrutura mostra por `def.visual`, logo depois do formulário e antes da interpretação). Partículas num canvas: laminares em azul, com as setas do perfil parabólico; aceleram no trecho estreito (limitado a 9 vezes na animação); depois dele, ou no tubo todo, viram âmbar e fazem redemoinhos, com o perfil achatado. O tubo acompanha os resultados: a largura segue o raio e as partículas, a velocidade do sangue (as duas em escala logarítmica, do capilar à aorta), e os redemoinhos ficam mais fortes quanto mais o Reynolds passa do limite (de 1 a 100 vezes). Nos modos: relativo (o vaso inteiro estreita e o sangue fica mais lento, com a mesma pressão; o trecho estreito fica para o modo Estenose), com números (vaso reto com o raio e a velocidade calculados), estenose (jato turbulento pelo Reynolds de 400), laminar ou turbulento (reto ou jato) e nenhum no Laplace. Só anima com o cartão na tela; com "reduzir movimento", fica um quadro parado com as linhas de corrente. um tubo visto de lado e animado (a partir do `animacao.js`). No fluxo laminar, as partículas andam em camadas, com o perfil parabólico (rápidas no centro, quase paradas na parede); no turbulento, fazem redemoinhos depois da estenose. O mesmo controle do raio estreita um trecho do tubo, e a animação mostra a aceleração e onde a turbulência começa. Segue a regra de reagir ao resultado, mostra melhor do que um modelo 3D e é leve no celular.
     - **"Saiba mais" com as limitações:** ✅ feito, num cartão que começa recolhido (`saibaMais` na estrutura), com uma seção para cada modelo: Poiseuille (tubo rígido, fluxo pulsátil, sangue não newtoniano, Fåhræus-Lindqvist e a inversão nos capilares mais finos), continuidade e Bernoulli (atrito ignorado, recuperação de pressão e o eco que superestima o gradiente), Reynolds (limites como faixas, fluxo pulsátil), Laplace (parede grossa e formato do ventrículo, interdependência dos alvéolos) e o tubo animado (escalas logarítmicas). Poiseuille supõe tubo rígido, fluxo constante e laminar e fluido newtoniano, e o sangue não é nada disso à risca (nos vasos finos, o efeito Fåhræus-Lindqvist baixa a viscosidade aparente). É um ponto que professor de Biofísica costuma cobrar.
     - **Exemplos prontos,** ✅ feitos e agrupados por modo (`exemplosPor` na estrutura: só aparecem os do modo escolhido, de 2 a 7 por modo), como nas outras calculadoras: estenose de carótida, anemia, policitemia, aneurisma de aorta e medida da pressão.
4. **Fisiologia I,** em três calculadoras, na ordem do semestre:
   - **Cardiovascular:** débito cardíaco, PAM, resistência vascular e fração de ejeção. A resistência aponta para a lei de Poiseuille.
   - **Respiratório:** equação do gás alveolar, gradiente alvéolo-arterial e PaO₂/FiO₂. Usa a mesma gasometria do ácido-base: um botão "levar esta gasometria" passa a pCO₂ e a PaO₂ (o pH vai só como contexto, porque nenhuma dessas contas usa o pH). Para isso, o ácido-base ganha a **PaO₂ como campo opcional**, e a gasometria fica completa num lugar só.
   - **Renal:** clearance, fração de filtração e TFG estimada pela CKD-EPI 2021 (a versão sem raça). Aponta para a osmolaridade. A CKD-EPI precisa do sexo, então a estrutura das calculadoras ganha um **campo de escolha** (como masculino/feminino), que serve depois para outras calculadoras.
   - **Coração em 3D,** depois das três calculadoras, ligado ao débito cardíaco e à fração de ejeção. É o primeiro teste com modelo de órgão (GLB), separado do 3Dmol.js, que só lê moléculas: precisa de outra biblioteca (three.js ou `<model-viewer>`). Se o modelo vier do Z-Anatomy, a CC BY-SA exige o crédito e a mesma licença nas versões modificadas.
5. **Bioquímica:**
   - **Cinética enzimática,** com o controle deslizante e o gráfico do potencial de membrana, e a enzima em 3D com o inibidor competitivo no sítio ativo. O 3D reage ao botão do inibidor, do mesmo jeito que a hemoglobina reage ao pH. Para isso, a mesma enzima precisa estar cristalizada duas vezes, com o substrato e com o inibidor: o par clássico, e com ligação clínica, é a **diidrofolato redutase com folato e com metotrexato**.
   - **Calculadora de soluções** junto, porque é curta: molaridade, diluição e conversão entre mg/dL e mmol/L.
6. **Flashcards com repetição espaçada.** Precisa de tabela nova no Supabase (lembrar do GRANT para `authenticated` e das regras de acesso: cada pessoa só lê e grava os próprios cards; os baralhos prontos são só leitura para todos). Começar com o algoritmo SM-2, que é simples e bem conhecido. Além dos baralhos da pessoa, vêm baralhos prontos tirados do que o site já tem: glossário do SUS, definições dos indicadores, distúrbios ácido-base.
7. **Galeria de moléculas e tabela periódica.** A essa altura já existem hemoglobina, anidrase, canal de K⁺, aquaporina e a enzima da cinética, então a galeria tem o que reunir. A tabela periódica entra junto, com os elementos do corpo humano em destaque.
8. **Conteúdo 🟡:** vias metabólicas (começando pela glicólise, com a molécula de cada passo em 3D), linha do tempo do embrião e folhetos embrionários. O quiz dos folhetos vira baralho de flashcards.
9. **Casos integradores com IA,** por último, porque ficam melhores com as calculadoras prontas: o caso pode ter um botão que abre a calculadora já preenchida com a gasometria ou a TFG do paciente. Cada caso conta no limite do chat, como o resto da IA.

**Entre um item e outro,** quando sobrar uma tarde: o **glossário do SUS**, que é só texto e ainda alimenta os flashcards.

## Ligações entre as ferramentas

Cada ferramenta nova deve apontar para as que já existem. É o que transforma o site num lugar de estudo, e não numa lista de calculadoras soltas.

| De | Para | Como |
|---|---|---|
| Pirâmide etária | Indicadores de saúde | ✅ Botão "Usar esta população nos indicadores": leva a população do local e do ano para o campo de população dos indicadores. |
| Ácido-base | Respiratório | A mesma gasometria: a pCO₂ e a PaO₂ passam de uma para a outra, e o pH vai só como contexto. |
| Potencial de membrana | Tabela periódica | Clicar num íon abre o elemento. |
| Física da circulação | Cardiovascular | A resistência vascular explicada pela lei de Poiseuille. |
| Física da circulação | Respiratório | A lei de Laplace no alvéolo: por que o surfactante impede o colapso dos alvéolos pequenos. |
| Osmolaridade | Renal | O rim como quem controla a osmolaridade. |
| Ácido-base | Osmolaridade | ✅ Com o ânion gap alto, o passo "Vale olhar o gap osmolar" traz o botão "Calcular o gap osmolar", que leva o sódio. Ânion gap alto com gap osmolar alto sugere metanol ou etilenoglicol. Há um exemplo "Metanol" no ácido-base. |
| Qualquer calculadora | Flashcards | "Criar card disto" a partir de uma definição ou de um resultado. |
| Casos com IA | Qualquer calculadora | Abre a calculadora já preenchida com os valores do caso. |

Os passos das calculadoras aceitam um botão que leva valores para outra (`acao` em `estrutura.js`), pronto para as próximas ligações. A próxima a ganhar vida é a do ácido-base para o respiratório, junto com a calculadora respiratória do item 4.

## Pendências pequenas

- **Cursores do 3D:** entraram como experimento (girar, girando e mover, no estilo dos ícones do site). Falta decidir se ficam.
- **Física da circulação, para o Felipe conferir:** o escopo foi decidido sem a revisão de quem estuda medicina. Vale conferir se Bernoulli e Laplace estão no programa de Biofísica da faculdade, os valores de referência (viscosidade do sangue, limite de Reynolds) e se os exemplos clínicos estão no nível do 1º ano. Também os valores escolhidos na implementação: a viscosidade pelo hematócrito (5,0 mPa·s com Ht de 60%), a via de saída do VE de 20 a 21 mm a 1 m/s nos exemplos de estenose aórtica, o limite de 400 para bifurcações e o exemplo ilustrativo da medida da pressão.

Resolvidas:

- ✅ **Pirâmide etária:** aceita "Menor 1 ano" além de "menos de 1" e avisa as linhas que ficam de fora.
- ✅ **Ácido-base com acetazolamida:** com acidemia, a frase do efeito Bohr continua na caixa junto com a da anidrase.
- ✅ **Números pequenos nos campos:** viravam 0 (o Ca²⁺ de dentro, 0,0001 mM, aparecia como 0 e fora da faixa). Agora ficam com três algarismos significativos.
- ✅ **Ponto de milhar nos campos decimais:** "3.000" era lido como 3. Só as contagens (população, óbitos) levam ponto de milhar.
