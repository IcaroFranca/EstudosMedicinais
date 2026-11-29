# EpiFácil: análises estatísticas para estudos ecológicos
# Este arquivo roda dentro do navegador (webR) e também no R comum.
# Funções usam só o R base (pacote stats), para que os resultados possam ser reproduzidos em qualquer R.

# ---------------------------------------------------------------------------
# Taxas
# ---------------------------------------------------------------------------
# dados: data.frame com colunas ano, local, casos, populacao
calcular_taxas <- function(dados, multiplicador = 1e5) {
  dados$taxa <- dados$casos / dados$populacao * multiplicador
  dados[order(dados$local, dados$ano), ]
}

# ---------------------------------------------------------------------------
# Tendência temporal: regressão de Prais-Winsten (Antunes & Cardoso, 2015)
# ---------------------------------------------------------------------------
# Usa o log10 da taxa como variável dependente e o ano como independente.
# Variação percentual anual (VPA) = (-1 + 10^b) * 100, com IC95% calculado pelos
# limites de b. Erros autocorrelacionados de ordem 1 são corrigidos pelo método
# iterativo de Prais-Winsten (mantém a primeira observação).
prais_winsten <- function(ano, taxa, max_iter = 100, tol = 1e-8) {
  ok <- is.finite(taxa) & is.finite(ano)
  ano <- ano[ok]; taxa <- taxa[ok]
  n <- length(ano)
  if (n < 4) {
    return(list(erro = "São necessários pelo menos 4 anos com taxa calculada."))
  }
  # Taxas iguais a zero não têm log; soma-se um valor mínimo e o fato é avisado.
  ajuste_zero <- FALSE
  deslocamento <- 0
  if (any(taxa <= 0)) {
    ajuste_zero <- TRUE
    menor_positivo <- if (any(taxa > 0)) min(taxa[taxa > 0]) else 1
    deslocamento <- menor_positivo / 2
    taxa <- taxa + deslocamento
  }
  y <- log10(taxa)
  X <- cbind(1, ano)

  ajuste_ols <- lm.fit(X, y)
  b <- ajuste_ols$coefficients
  rho <- 0
  for (i in seq_len(max_iter)) {
    e <- as.vector(y - X %*% b)
    rho_novo <- sum(e[-1] * e[-n]) / sum(e[-n]^2)
    rho_novo <- max(min(rho_novo, 0.99), -0.99)
    fator <- sqrt(1 - rho_novo^2)
    y_t <- c(fator * y[1], y[-1] - rho_novo * y[-n])
    X_t <- rbind(fator * X[1, ], X[-1, , drop = FALSE] - rho_novo * X[-n, , drop = FALSE])
    ajuste <- lm.fit(X_t, y_t)
    b_novo <- ajuste$coefficients
    convergiu <- abs(rho_novo - rho) < tol && all(abs(b_novo - b) < tol)
    b <- b_novo; rho <- rho_novo
    if (convergiu) break
  }

  # Erro padrão a partir da regressão transformada
  res_t <- ajuste$residuals
  gl <- n - 2
  sigma2 <- sum(res_t^2) / gl
  XtX_inv <- solve(crossprod(X_t))
  ep <- sqrt(diag(XtX_inv) * sigma2)
  t_valor <- b[2] / ep[2]
  p_valor <- 2 * pt(-abs(t_valor), gl)
  t_crit <- qt(0.975, gl)

  # Durbin-Watson dos resíduos transformados (verifica se sobrou autocorrelação)
  dw <- sum(diff(res_t)^2) / sum(res_t^2)

  vpa <- (-1 + 10^b[2]) * 100
  ic_inf <- (-1 + 10^(b[2] - t_crit * ep[2])) * 100
  ic_sup <- (-1 + 10^(b[2] + t_crit * ep[2])) * 100

  tendencia <- if (p_valor < 0.05 && vpa > 0) {
    "crescente"
  } else if (p_valor < 0.05 && vpa < 0) {
    "decrescente"
  } else {
    "estacionária"
  }

  list(
    n = n,
    ano_inicio = min(ano),
    ano_fim = max(ano),
    b0 = unname(b[1]),
    b1 = unname(b[2]),
    deslocamento = deslocamento,
    ep_b1 = unname(ep[2]),
    rho = rho,
    durbin_watson = dw,
    p = unname(p_valor),
    vpa = unname(vpa),
    ic_inf = unname(ic_inf),
    ic_sup = unname(ic_sup),
    tendencia = tendencia,
    ajuste_zero = ajuste_zero
  )
}

tendencia_por_local <- function(taxas) {
  locais <- unique(taxas$local)
  resultado <- lapply(locais, function(l) {
    d <- taxas[taxas$local == l, ]
    r <- prais_winsten(d$ano, d$taxa)
    r$local <- l
    r
  })
  names(resultado) <- locais
  resultado
}

# ---------------------------------------------------------------------------
# Comparação entre grupos (dados com uma pessoa por linha)
# ---------------------------------------------------------------------------
# y: desfecho; g: grupo. tipo: "categorico" ou "numerico".
# Categórico: qui-quadrado de Pearson; exato de Fisher se alguma frequência esperada < 5.
# Numérico: Shapiro-Wilk em cada grupo; todos normais -> t de Welch (2 grupos) ou ANOVA (3+);
#           senão -> Mann-Whitney (2 grupos) ou Kruskal-Wallis (3+).
comparar_grupos <- function(y, g, tipo) {
  ok <- !is.na(y) & !is.na(g) & y != "" & g != ""
  y <- y[ok]; g <- as.character(g[ok])
  grupos <- sort(unique(g))
  if (length(grupos) < 2) return(list(erro = "São necessários pelo menos 2 grupos com dados."))

  if (tipo == "categorico") {
    y <- as.character(y)
    tab <- table(g, y)
    if (ncol(tab) < 2) return(list(erro = "O desfecho tem uma categoria só; não há o que comparar."))
    esperado <- suppressWarnings(chisq.test(tab, correct = FALSE)$expected)
    usar_fisher <- any(esperado < 5)
    if (usar_fisher) {
      teste <- if (all(dim(tab) == 2)) fisher.test(tab) else fisher.test(tab, simulate.p.value = TRUE, B = 10000)
      nome <- "exato de Fisher"; estat <- NA; gl <- NA
    } else {
      teste <- chisq.test(tab, correct = FALSE)
      nome <- "qui-quadrado de Pearson"; estat <- unname(teste$statistic); gl <- unname(teste$parameter)
    }
    n <- sum(tab)
    v_cramer <- if (!is.na(estat)) sqrt(estat / (n * (min(dim(tab)) - 1))) else NA
    return(list(
      tipo = "categorico", teste = nome, estatistica = estat, gl = gl, p = teste$p.value, n = n,
      v_cramer = v_cramer, grupos = rownames(tab), categorias = colnames(tab),
      contagens = as.vector(t(tab)), esperado_minimo = min(esperado)
    ))
  }

  y <- suppressWarnings(as.numeric(y))
  ok <- is.finite(y); y <- y[ok]; g <- g[ok]
  grupos <- sort(unique(g))
  normal_por_grupo <- sapply(grupos, function(k) {
    v <- y[g == k]
    if (length(v) < 3 || length(unique(v)) < 3) return(FALSE)
    shapiro.test(if (length(v) > 5000) sample(v, 5000) else v)$p.value >= 0.05
  })
  normal <- all(normal_por_grupo)
  k <- length(grupos)
  if (normal && k == 2) {
    teste <- t.test(y ~ g); nome <- "t de Welch"; estat <- unname(teste$statistic); gl <- unname(teste$parameter)
  } else if (normal) {
    a <- summary(aov(y ~ g))[[1]]
    teste <- list(p.value = a[["Pr(>F)"]][1]); nome <- "ANOVA de um fator"; estat <- a[["F value"]][1]; gl <- a[["Df"]][1]
  } else if (k == 2) {
    teste <- suppressWarnings(wilcox.test(y ~ g, exact = FALSE)); nome <- "Mann-Whitney"; estat <- unname(teste$statistic); gl <- NA
  } else {
    teste <- kruskal.test(y ~ factor(g)); nome <- "Kruskal-Wallis"; estat <- unname(teste$statistic); gl <- unname(teste$parameter)
  }
  q <- function(v, p) unname(quantile(v, p, type = 7))
  list(
    tipo = "numerico", teste = nome, estatistica = estat, gl = gl, p = teste$p.value, n = length(y),
    normal = normal, grupos = grupos,
    n_grupo = sapply(grupos, function(k) sum(g == k), USE.NAMES = FALSE),
    media = sapply(grupos, function(k) mean(y[g == k]), USE.NAMES = FALSE),
    dp = sapply(grupos, function(k) sd(y[g == k]), USE.NAMES = FALSE),
    mediana = sapply(grupos, function(k) median(y[g == k]), USE.NAMES = FALSE),
    q1 = sapply(grupos, function(k) q(y[g == k], 0.25), USE.NAMES = FALSE),
    q3 = sapply(grupos, function(k) q(y[g == k], 0.75), USE.NAMES = FALSE)
  )
}

# ---------------------------------------------------------------------------
# Correlação
# ---------------------------------------------------------------------------
# metodo: "auto", "spearman" ou "pearson".
# No modo automático, usa Pearson só se as duas variáveis passarem no teste de
# Shapiro-Wilk (p >= 0,05) e houver pelo menos 10 pares; caso contrário, Spearman.
correlacao <- function(x, y, metodo = "auto") {
  ok <- is.finite(x) & is.finite(y)
  x <- x[ok]; y <- y[ok]
  n <- length(x)
  if (n < 4) {
    return(list(erro = "São necessários pelo menos 4 pares de valores para a correlação."))
  }
  shapiro_x <- if (n >= 3 && n <= 5000 && length(unique(x)) > 1) shapiro.test(x)$p.value else NA
  shapiro_y <- if (n >= 3 && n <= 5000 && length(unique(y)) > 1) shapiro.test(y)$p.value else NA
  normal <- isTRUE(shapiro_x >= 0.05) && isTRUE(shapiro_y >= 0.05)

  escolhido <- metodo
  motivo <- "escolhido pelo usuário"
  if (metodo == "auto") {
    if (normal && n >= 10) {
      escolhido <- "pearson"
      motivo <- "as duas variáveis seguiram distribuição normal (Shapiro-Wilk p >= 0,05)"
    } else if (!normal) {
      escolhido <- "spearman"
      motivo <- "ao menos uma variável não seguiu distribuição normal (Shapiro-Wilk p < 0,05)"
    } else {
      escolhido <- "spearman"
      motivo <- "a amostra é pequena (menos de 10 pares)"
    }
  }

  teste <- suppressWarnings(cor.test(x, y, method = escolhido, exact = FALSE))
  ic <- if (!is.null(teste$conf.int)) as.numeric(teste$conf.int) else c(NA, NA)

  list(
    n = n,
    metodo = escolhido,
    motivo = motivo,
    coeficiente = unname(teste$estimate),
    p = teste$p.value,
    ic_inf = ic[1],
    ic_sup = ic[2],
    shapiro_x = shapiro_x,
    shapiro_y = shapiro_y
  )
}
