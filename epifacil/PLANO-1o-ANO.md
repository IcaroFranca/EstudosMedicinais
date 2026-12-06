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
- **Reage ao resultado:** ✅ feito no ácido-base (`reagirAGasometria` em `js/calculadoras/acido-base-3d.js`) no potencial de membrana (`reagirAoPotencial` em `js/calculadoras/potencial-membrana-3d.js`: a força motriz do K⁺ e a fila de íons atravessando o canal) e na osmolaridade (`reagirAOsmolaridade` em `js/calculadoras/osmolaridade-3d.js`: a água entra, sai ou fica parada nos poros da aquaporina conforme a tonicidade, pelo mesmo critério da calculadora). É isso que justifica o 3D estar nessa tela.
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
   - **Física da circulação:** Poiseuille (o raio cai pela metade, o fluxo cai 16 vezes) e Reynolds. Usa o controle deslizante e prepara a resistência vascular da Fisiologia I.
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
| Osmolaridade | Renal | O rim como quem controla a osmolaridade. |
| Ácido-base | Osmolaridade | ✅ Com o ânion gap alto, o passo "Vale olhar o gap osmolar" traz o botão "Calcular o gap osmolar", que leva o sódio. Ânion gap alto com gap osmolar alto sugere metanol ou etilenoglicol. Há um exemplo "Metanol" no ácido-base. |
| Qualquer calculadora | Flashcards | "Criar card disto" a partir de uma definição ou de um resultado. |
| Casos com IA | Qualquer calculadora | Abre a calculadora já preenchida com os valores do caso. |

Os passos das calculadoras aceitam um botão que leva valores para outra (`acao` em `estrutura.js`), pronto para as próximas ligações. A próxima a ganhar vida é a do ácido-base para o respiratório, junto com a calculadora respiratória do item 4.

## Pendências pequenas

- **Cursores do 3D:** entraram como experimento (girar, girando e mover, no estilo dos ícones do site). Falta decidir se ficam.

Resolvidas:

- ✅ **Pirâmide etária:** aceita "Menor 1 ano" além de "menos de 1" e avisa as linhas que ficam de fora.
- ✅ **Ácido-base com acetazolamida:** com acidemia, a frase do efeito Bohr continua na caixa junto com a da anidrase.
