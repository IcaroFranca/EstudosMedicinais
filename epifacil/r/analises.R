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
