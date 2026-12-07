"""Gera public/dados/mapas/<pais>.json: a malha (o contorno das áreas) dos países de fora do Brasil
e do mundo, para o mapa da pirâmide etária (js/calculadoras/mapa-local.js). O Brasil não entra:
a malha dele vem da API do IBGE, na hora.

Fonte: Natural Earth (naturalearthdata.com), domínio público.
- mundo.json: países, escala 1:110 milhões (sem a Antártida).
- eua, canada, india, china, russia: estados e províncias, escala 1:50 milhões.
- mexico: estados, escala 1:10 milhões (a de 1:50 não tem o México), simplificada aqui.
- reino-unido: as quatro nações, das "map units" de 1:50 milhões.

Cada área sai com o mesmo nome que a subdivisão tem em public/dados/piramides/<pais>.json
(é assim que a tela liga o mapa aos dados). Rode gerar-piramides.py antes.

Uso:  python scripts/gerar-mapas.py <pasta-de-cache>
Baixa o que faltar na pasta de cache (um arquivo é de 40 MB; não vai para o repositório).
"""
import importlib.util, json, math, os, sys, unicodedata, urllib.request

CACHE = sys.argv[1] if len(sys.argv) > 1 else 'cache-mapas'
AQUI = os.path.dirname(os.path.abspath(__file__))
PIRAMIDES = os.path.join(AQUI, '..', 'public', 'dados', 'piramides')
SAIDA = os.path.join(AQUI, '..', 'public', 'dados', 'mapas')
BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
FONTE = 'Natural Earth (domínio público), simplificada.'

# id do país → (nome no Natural Earth, arquivo, tolerância da simplificação em graus)
PAISES = {
    'eua': ('United States of America', 'ne_50m_admin_1_states_provinces', 0.03),
    'canada': ('Canada', 'ne_50m_admin_1_states_provinces', 0.04),
    'mexico': ('Mexico', 'ne_10m_admin_1_states_provinces', 0.02),
    'india': ('India', 'ne_50m_admin_1_states_provinces', 0.02),
    'china': ('China', 'ne_50m_admin_1_states_provinces', 0.03),
    'russia': ('Russia', 'ne_50m_admin_1_states_provinces', 0.05),
}
ISO3 = {'BRA': 'brasil', 'USA': 'eua', 'CAN': 'canada', 'MEX': 'mexico', 'IND': 'india', 'CHN': 'china', 'RUS': 'russia', 'GBR': 'reino-unido'}

# Onde o nome do Natural Earth não bate com o da fonte dos dados: código ISO 3166-2 → nome na pirâmide
POR_CODIGO = {
    # México: o censo usa o nome oficial completo
    'MX-COA': 'Coahuila de Zaragoza', 'MX-MIC': 'Michoacán de Ocampo', 'MX-VER': 'Veracruz de Ignacio de la Llave',
    'MX-DIF': 'Ciudad de México', 'MX-CMX': 'Ciudad de México', 'MX-MEX': 'México',
    # Índia: os dados são do censo de 2011, com os limites da época
    'IN-TG': 'Andhra Pradesh (com Telangana)', 'IN-AP': 'Andhra Pradesh (com Telangana)',
    'IN-JK': 'Jammu e Caxemira (com Ladakh)', 'IN-LA': 'Jammu e Caxemira (com Ladakh)',
    'IN-AN': 'Ilhas Andamão e Nicobar', 'IN-DL': 'Délhi', 'IN-OR': 'Odisha', 'IN-OD': 'Odisha',
    'IN-UT': 'Uttarakhand', 'IN-UK': 'Uttarakhand', 'IN-PY': 'Puducherry', 'IN-LD': 'Laquedivas',
    'IN-DN': 'Dadrá e Nagar-Aveli', 'IN-DH': 'Dadrá e Nagar-Aveli', 'IN-DD': 'Damão e Diu',
    # Rússia
    'RU-MOW': 'Moscou (cidade)', 'RU-SPE': 'São Petersburgo (cidade)', 'RU-ARK': 'Oblast de Arcangel (com Nenets)',
    'RU-TYU': 'Oblast de Tiumen (com os okrugs autônomos)', 'RU-KEM': 'Oblast de Kemerovo (Kuzbass)',
    'RU-KHM': 'Okrug Autônomo Khanty-Mansi (Iugra)', 'RU-SE': 'República da Ossétia do Norte-Alânia',
    'RU-SA': 'República de Sakha (Iacútia)', 'RU-YEV': 'Oblast Autônomo Judaico', 'RU-CHU': 'Okrug Autônomo de Chukotka',
    'RU-NEN': 'Okrug Autônomo Nenets', 'RU-YAN': 'Okrug Autônomo Iamalo-Nenets',
    'RU-KC': 'República Carachai-Circássia', 'RU-CE': 'República da Chechênia',
}
REINO_UNIDO = {'England': 'Inglaterra', 'Scotland': 'Escócia', 'Wales': 'País de Gales', 'Northern Ireland': 'Irlanda do Norte'}


def baixar(nome):
    caminho = os.path.join(CACHE, nome + '.geojson')
    if not os.path.exists(caminho):
        os.makedirs(CACHE, exist_ok=True)
        print('baixando', nome)
        req = urllib.request.Request(BASE + nome + '.geojson', headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req) as r, open(caminho, 'wb') as f:
            f.write(r.read())
    with open(caminho, encoding='utf-8') as f:
        return json.load(f)['features']


def chave(texto):
    """Minúsculas, sem acento e só com letras e números, para comparar nomes."""
    t = unicodedata.normalize('NFD', str(texto or '').lower())
    return ''.join(c for c in t if c.isalnum() and not unicodedata.combining(c))


# ---- Geometria

def simplificar(anel, tol):
    """Douglas-Peucker num anel fechado (sem recursão, para os litorais compridos)."""
    if len(anel) < 5 or tol <= 0:
        return anel
    manter = [False] * len(anel)
    manter[0] = manter[-1] = True
    pilha = [(0, len(anel) - 1)]
    while pilha:
        a, b = pilha.pop()
        (x1, y1), (x2, y2) = anel[a], anel[b]
        dx, dy = x2 - x1, y2 - y1
        norma = math.hypot(dx, dy)
        maior, onde = 0.0, -1
        for i in range(a + 1, b):
            x, y = anel[i]
            d = abs(dy * (x - x1) - dx * (y - y1)) / norma if norma else math.hypot(x - x1, y - y1)
            if d > maior:
                maior, onde = d, i
        if maior > tol:
            manter[onde] = True
            pilha += [(a, onde), (onde, b)]
    return [p for p, m in zip(anel, manter) if m]


def area(anel):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(anel, anel[1:]))) / 2


def preparar(geometria, tol, casas, girar=None):
    """Polígonos simplificados e arredondados. girar: 'leste' põe as longitudes negativas depois de
    180° (a Rússia cruza o antimeridiano); 'oeste' põe as positivas antes de −180° (as Aleutas)."""
    poligonos = [geometria['coordinates']] if geometria['type'] == 'Polygon' else geometria['coordinates']
    saida = []
    for aneis in poligonos:
        novos = []
        for i, anel in enumerate(aneis):
            pontos = [(x + 360 if girar == 'leste' and x < 0 else x - 360 if girar == 'oeste' and x > 0 else x, y) for x, y, *_ in anel]
            pontos = simplificar(pontos, tol)
            pontos = [[round(x, casas), round(y, casas)] for x, y in pontos]
            # Tira os pontos repetidos pelo arredondamento
            limpo = [p for j, p in enumerate(pontos) if j == 0 or p != pontos[j - 1]]
            # Ilhotas e buracos menores que a tolerância não aparecem no mapa e só pesam
            if len(limpo) < 4 or area(limpo) < (tol * 3) ** 2:
                if i == 0:
                    novos = []
                    break
                continue
            novos.append(limpo)
        if novos:
            saida.append(novos)
    return {'type': 'MultiPolygon', 'coordinates': saida}


def gravar(pid, areas):
    os.makedirs(SAIDA, exist_ok=True)
    caminho = os.path.join(SAIDA, pid + '.json')
    with open(caminho, 'w', encoding='utf-8') as f:
        json.dump({'fonte': FONTE, 'features': areas}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{pid}: {len(areas)} áreas, {os.path.getsize(caminho) // 1024} kB')


def area_do_mapa(codigo, nome, geometria):
    return {'type': 'Feature', 'properties': {'codarea': codigo, 'nome': nome}, 'geometry': geometria}


# ---- Países

def nomes_originais():
    """NOMES do gerador das pirâmides: nome na fonte dos dados → nome em português."""
    spec = importlib.util.spec_from_file_location('piramides', os.path.join(AQUI, 'gerar-piramides.py'))
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo.NOMES


def pais(pid, originais):
    nome_ne, arquivo, tol = PAISES[pid]
    with open(os.path.join(PIRAMIDES, pid + '.json'), encoding='utf-8') as f:
        esperados = [s['nome'] for s in json.load(f)['subdivisoes']]
    # Do nome na fonte (inglês, cirílico, chinês) e do nome em português para o nome na pirâmide
    indice = {chave(n): n for n in esperados}
    for original, portugues in originais.get(pid, {}).items():
        indice[chave(original)] = portugues
    girar = {'russia': 'leste', 'eua': 'oeste'}.get(pid)
    areas, achados, sem_par = [], set(), []
    for f in baixar(arquivo):
        p = f['properties']
        if p['admin'] != nome_ne:
            continue
        nome = POR_CODIGO.get(p.get('iso_3166_2'))
        if not nome:
            candidatos = [p.get(k) for k in ('name', 'name_en', 'name_local', 'gn_name', 'woe_name', 'name_pt', 'name_zh', 'name_ru')]
            candidatos += str(p.get('name_alt') or '').split('|')
            # O chinês vem com o tipo no fim ("北京市", "广西壮族自治区"): compara o começo
            nome = next((indice[chave(c)] for c in candidatos if chave(c) in indice), None)
            if not nome and pid == 'china':
                nome = next((v for k, v in originais['china'].items() if any(str(c or '').startswith(k) for c in candidatos)), None)
        if nome not in esperados:
            sem_par.append(f"{p.get('iso_3166_2')} {p.get('name')}")
            nome = ''
        achados.add(nome)
        geometria = preparar(f['geometry'], tol, 2, girar)
        if geometria['coordinates']:
            areas.append(area_do_mapa(nome, nome or p.get('name_pt') or p.get('name'), geometria))
    faltando = [n for n in esperados if n not in achados]
    if sem_par:
        print(f'  {pid}: no mapa, sem dados na pirâmide:', '; '.join(sem_par).encode('ascii', 'replace').decode())
    if faltando:
        print(f'  {pid}: na pirâmide, sem área no mapa:', '; '.join(faltando).encode('ascii', 'replace').decode())
    gravar(pid, areas)


def reino_unido():
    areas = []
    for f in baixar('ne_50m_admin_0_map_units'):
        p = f['properties']
        if p['ADM0_A3'] == 'GBR' and p['GEOUNIT'] in REINO_UNIDO:
            nome = REINO_UNIDO[p['GEOUNIT']]
            areas.append(area_do_mapa(nome, nome, preparar(f['geometry'], 0.01, 2)))
    gravar('reino-unido', areas)


def mundo():
    areas = []
    for f in baixar('ne_110m_admin_0_countries'):
        p = f['properties']
        if p['ADM0_A3'] == 'ATA':
            continue
        areas.append(area_do_mapa(ISO3.get(p['ADM0_A3'], ''), p.get('NAME_PT') or p['NAME'], preparar(f['geometry'], 0, 1)))
    gravar('mundo', areas)


if __name__ == '__main__':
    originais = nomes_originais()
    mundo()
    for pid in PAISES:
        pais(pid, originais)
    reino_unido()
