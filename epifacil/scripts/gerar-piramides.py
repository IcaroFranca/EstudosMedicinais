"""Gera public/dados/piramides/<pais>.json: população por faixa etária e sexo de países (e do mundo)
fora do Brasil, para a pirâmide etária. O Brasil continua vindo do TabNet, na hora.

Fontes:
- Global e o total de cada país: ONU, World Population Prospects 2024 (variante média).
- Estados/províncias: o órgão de estatística de cada país (ver FONTES abaixo).

Uso:  python scripts/gerar-piramides.py <pasta-de-cache>
Baixa o que faltar na pasta de cache (arquivos grandes; não vão para o repositório).
Precisa de openpyxl (pip install openpyxl).
"""
import ssl, unicodedata, csv, gzip, io, json, os, re, sys, urllib.request, zipfile
from collections import defaultdict

CACHE = sys.argv[1] if len(sys.argv) > 1 else 'cache-piramides'
SAIDA = os.path.join(os.path.dirname(__file__), '..', 'public', 'dados', 'piramides')
TOPO = 85                      # última faixa aberta: 85 anos ou mais
ANOS_ONU = range(1950, 2051)   # estimativas até 2023, projeções depois
PROJECAO_ONU = 2024
ANOS_IBGE = (2020, 2050)

URL = {
    'wpp': 'https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/WPP2024_PopulationByAge5GroupSex_Medium.csv.gz',
    'eua': 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/asrh/sc-est2024-alldata6.csv',
    'canada': 'https://www150.statcan.gc.ca/n1/tbl/csv/17100005-eng.zip',
    'reino-unido': 'https://www.nomisweb.co.uk/api/v01/dataset/NM_2002_1.data.csv?geography=TYPE499&date=1991-2025&gender=1,2'
                   '&c_age=0,1,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18&measures=20100'
                   '&select=date_name,geography_name,gender_name,c_age_name,obs_value',
    'mexico': 'https://www.inegi.org.mx/contenidos/programas/ccpv/2020/tabulados/cpv2020_b_eum_01_poblacion.xlsx',
    # O site do censo indiano não responde fora da Índia: cópia fiel do arquivo oficial (ORGI) no GitHub
    'india': 'https://raw.githubusercontent.com/factly/janaganana-data/master/data/c-14/DDW-0000C-14.xls',
    'china': 'https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/html/A0105.xls',
    'russia': 'https://rosstat.gov.ru/storage/mediabank/Tom2_tab2_VPN-2020.xlsx',
    'brasil': 'https://ftp.ibge.gov.br/Projecao_da_Populacao/Projecao_da_Populacao_2024/projecoes_2024_tab2_grupo_quinquenal.xlsx',
}

PAISES = [
    # id, nome, código ISO3 na ONU, tipo da subdivisão
    ('global', 'Global', None, None),
    ('eua', 'Estados Unidos', 'USA', 'estado'),
    ('canada', 'Canadá', 'CAN', 'província ou território'),
    ('mexico', 'México', 'MEX', 'estado'),
    ('india', 'Índia', 'IND', 'estado ou território'),
    ('china', 'China', 'CHN', 'província'),
    ('russia', 'Rússia', 'RUS', 'região'),
    ('reino-unido', 'Reino Unido', 'GBR', 'nação'),
]

FONTES = {
    'onu': 'ONU, World Population Prospects 2024 (variante média; de 2024 em diante, projeção).',
    'eua': 'U.S. Census Bureau, Population Estimates Program (Vintage 2024), população residente em 1º de julho.',
    'canada': 'Statistics Canada, tabela 17-10-0005-01, população estimada em 1º de julho.',
    'mexico': 'INEGI, Censo de Población y Vivienda 2020 (idade não especificada fica de fora).',
    'reino-unido': 'Office for National Statistics (Nomis), estimativas de meio de ano.',
    'india': 'Office of the Registrar General & Census Commissioner, India, Censo 2011, tabela C-14 (idade não declarada fica de fora; estados com os limites de 2011).',
    'china': 'Escritório Nacional de Estatística da China, 7º Censo (2020), tabela 1-5 (sem os militares da ativa).',
    'brasil': 'IBGE, Projeções da População do Brasil e das Unidades da Federação, revisão 2024.',
    'russia': 'Rosstat, Censo de 2021 (VPN-2020), tomo 2, tabela 2. Sem a Crimeia e Sebastopol, como a ONU.',
}


def baixar(chave, nome):
    caminho = os.path.join(CACHE, nome)
    if not os.path.exists(caminho):
        os.makedirs(CACHE, exist_ok=True)
        print('baixando', URL[chave])
        req = urllib.request.Request(URL[chave], headers={'User-Agent': 'Mozilla/5.0'})
        # O certificado do Rosstat é de uma autoridade russa que o Windows não conhece
        ctx = ssl._create_unverified_context() if chave == 'russia' else None
        with urllib.request.urlopen(req, context=ctx) as r, open(caminho, 'wb') as f:
            f.write(r.read())
    return caminho


class Serie:
    """Acumula pessoas por (local, ano, sexo, faixa de 5 anos; a última, `topo`, é aberta)."""
    def __init__(self, topo=TOPO):
        self.topo = topo
        n = topo // 5 + 1
        self.v = defaultdict(lambda: [[0.0] * n, [0.0] * n])

    def somar(self, local, ano, sexo, inicio, pessoas):
        self.v[(local, int(ano))][sexo][min(inicio, self.topo) // 5] += float(pessoas)

    def locais(self):
        saida = {}
        for (local, ano), (h, m) in sorted(self.v.items()):
            saida.setdefault(local, {})[str(ano)] = [[round(x) for x in h], [round(x) for x in m]]
        return saida


def onu():
    serie = Serie()
    isos = {p[2] for p in PAISES if p[2]}
    with gzip.open(baixar('wpp', 'wpp2024-5anos.csv.gz'), 'rt', encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            if int(r['Time']) not in ANOS_ONU: continue
            chave = 'global' if r['Location'] == 'World' else r['ISO3_code'] if r['ISO3_code'] in isos else None
            if not chave: continue
            inicio = int(r['AgeGrpStart'])
            serie.somar(chave, r['Time'], 0, inicio, float(r['PopMale']) * 1000)
            serie.somar(chave, r['Time'], 1, inicio, float(r['PopFemale']) * 1000)
    return serie.locais()


def eua():
    serie = Serie()
    with open(baixar('eua', 'eua-sc-est2024-alldata6.csv'), encoding='latin-1') as f:
        for r in csv.DictReader(f):
            if r['ORIGIN'] != '0' or r['SEX'] == '0': continue  # todas as origens; homens e mulheres
            for ano in range(2020, 2025):
                serie.somar(r['NAME'], ano, int(r['SEX']) - 1, int(r['AGE']), r[f'POPESTIMATE{ano}'])
    return serie.locais()


def canada():
    serie = Serie()
    with zipfile.ZipFile(baixar('canada', 'canada-17100005.zip')) as z:
        with z.open('17100005.csv') as bruto:
            for r in csv.DictReader(io.TextIOWrapper(bruto, encoding='utf-8-sig')):
                if r['GEO'] == 'Canada' or r['Gender'] == 'Total - gender' or not r['VALUE']: continue
                m = re.fullmatch(r'(\d+) to (\d+) years|(100) years and older', r['Age group'])
                if not m: continue
                inicio = int(m.group(1) or m.group(3))
                if m.group(1) and int(m.group(2)) - inicio != 4: continue  # só as faixas de 5 anos
                serie.somar(r['GEO'], r['REF_DATE'], 0 if r['Gender'].startswith('Men') else 1, inicio, r['VALUE'])
    locais = serie.locais()
    # Territórios do Noroeste antes de Nunavut (1999) vêm somados: fica só a série atual de cada um
    locais.pop('Northwest Territories including Nunavut', None)
    return locais


def reino_unido():
    serie = Serie()
    totais = defaultdict(float)
    nacoes = {'England': 'Inglaterra', 'Wales': 'País de Gales', 'Scotland': 'Escócia', 'Northern Ireland': 'Irlanda do Norte'}
    with open(baixar('reino-unido', 'reino-unido-nomis.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['GEOGRAPHY_NAME'] not in nacoes: continue
            local, sexo = nacoes[r['GEOGRAPHY_NAME']], 0 if r['GENDER_NAME'] == 'Male' else 1
            if r['C_AGE_NAME'] == 'All Ages':
                totais[(local, r['DATE_NAME'], sexo)] += float(r['OBS_VALUE'])
                continue
            inicio = int(re.search(r'\d+', r['C_AGE_NAME']).group())
            serie.somar(local, r['DATE_NAME'], sexo, inicio, r['OBS_VALUE'])
            totais[(local, r['DATE_NAME'], sexo)] -= float(r['OBS_VALUE'])
    # O Nomis não tem a faixa de 85 ou mais: é o total menos as outras
    for (local, ano, sexo), resto in totais.items():
        serie.somar(local, ano, sexo, TOPO, resto)
    return serie.locais()


def mexico():
    import openpyxl
    serie = Serie()
    wb = openpyxl.load_workbook(baixar('mexico', 'mexico-inegi-censo2020.xlsx'), read_only=True)
    for r in wb['02'].iter_rows(values_only=True):
        if not r[0] or not re.match(r'\d\d ', str(r[0])) or r[1] not in ('Hombres', 'Mujeres'): continue
        m = re.match(r'(\d+)', str(r[2]))
        if not m: continue  # "Total" e "No especificado"
        serie.somar(str(r[0])[3:], 2020, 0 if r[1] == 'Hombres' else 1, int(m.group(1)), r[3])
    return serie.locais()


def india():
    import xlrd
    serie = Serie(80)  # o censo para em "80 ou mais"
    planilha = xlrd.open_workbook(baixar('india', 'india-censo2011-c14.xls')).sheet_by_index(0)
    for i in range(7, planilha.nrows):
        area, idade = str(planilha.cell_value(i, 3)), str(planilha.cell_value(i, 4))
        m = re.match(r'State - (.+) \(\d+\)$', area)
        inicio = re.match(r'(\d+)', idade)
        if not m or not inicio: continue  # Índia inteira, "All ages" e "Age not stated"
        serie.somar(m.group(1), 2011, 0, int(inicio.group(1)), planilha.cell_value(i, 6))
        serie.somar(m.group(1), 2011, 1, int(inicio.group(1)), planilha.cell_value(i, 7))
    return serie.locais()


def china():
    import xlrd
    serie = Serie()
    planilha = xlrd.open_workbook(baixar('china', 'china-censo2020-a0105.xls')).sheet_by_index(0)
    inicios = {}  # coluna dos homens → início da faixa ("0岁" e "1-4岁" caem na faixa 0)
    for c in range(4, planilha.ncols, 3):
        m = re.match(r'(\d+)', str(planilha.cell_value(3, c)))
        if m: inicios[c] = int(m.group(1))
    for i in range(6, planilha.nrows):
        nome = re.sub(r'\s', '', str(planilha.cell_value(i, 0)))
        if not nome or nome == '全国': continue
        for c, inicio in inicios.items():
            serie.somar(nome, 2020, 0, inicio, planilha.cell_value(i, c + 1))
            serie.somar(nome, 2020, 1, inicio, planilha.cell_value(i, c + 2))
    return serie.locais()


def russia():
    import openpyxl
    serie = Serie()
    linhas = list(openpyxl.load_workbook(baixar('russia', 'russia-censo2021-tom2-tab2.xlsx'), read_only=True).active.iter_rows(values_only=True))
    limpo = lambda t: re.sub(r'\s+', ' ', str(t or '')).replace('–', '-').strip()
    local, lendo = None, False
    for r in linhas:
        rotulo = limpo(r[0])
        if r[0] and all(x is None for x in r[1:4]) and not re.search(r'населени|возраст|том числе', rotulo):
            local, lendo = rotulo, None  # começa um território; vale o primeiro bloco dele
            continue
        if re.match(r'(Городское и сельское|Городское|Сельское) население', rotulo):
            # Moscou e São Petersburgo só têm o bloco urbano; os outros começam pelo urbano e rural
            lendo = lendo is None
            continue
        if not lendo or local is None: continue
        m = re.match(r'(\d+) - \d+$|(85) и более', rotulo)
        if m: 
            inicio = int(m.group(1) or m.group(2))
            serie.somar(local, 2021, 0, inicio, r[2])
            serie.somar(local, 2021, 1, inicio, r[3])
    fora = re.compile(r'Российская Федерация|федеральный округ|без автономн|Крым|Севастополь|^\d+\.')
    return {k: v for k, v in serie.locais().items() if not fora.search(k)}


SUBDIVISOES = {'eua': eua, 'canada': canada, 'reino-unido': reino_unido, 'mexico': mexico,
               'india': india, 'china': china, 'russia': russia}


def brasil_projecao():
    """Brasil e UFs na projeção do IBGE, para os anos que o TabNet ainda não tem (a tela escolhe quais)."""
    import openpyxl
    serie = Serie(80)  # como no TabNet: 80 anos ou mais
    planilha = openpyxl.load_workbook(baixar('brasil', 'brasil-ibge-projecoes2024-quinquenal.xlsx'), read_only=True).active
    for i, r in enumerate(planilha.iter_rows(values_only=True)):
        if i < 6 or r[1] not in ('Homens', 'Mulheres') or r[3] in ('NO', 'ND', 'SD', 'SU', 'CO'): continue  # regiões
        inicio = int(re.match(r'\s*(\d+)', r[0]).group(1))
        for k, ano in enumerate(range(2000, 2000 + len(r) - 5)):
            if ANOS_IBGE[0] <= ano <= ANOS_IBGE[1]:
                serie.somar(r[3], ano, 0 if r[1] == 'Homens' else 1, inicio, r[5 + k])
    dados = {'faixas': list(range(0, 81, 5)), 'fonte': FONTES['brasil'], 'locais': serie.locais()}
    with open(os.path.join(SAIDA, 'brasil-projecao.json'), 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
    print('brasil-projecao', len(dados['locais']), 'locais')


def recortar(anos, topo):
    """Junta as faixas de `topo` em diante (para o total do país bater com as subdivisões)."""
    k = topo // 5
    return {a: [h[:k] + [sum(h[k:])], m[:k] + [sum(m[k:])]] for a, (h, m) in anos.items()}

# Nomes em português quando o nome original não serve
NOMES = {
    'canada': {
        'British Columbia': 'Colúmbia Britânica', 'Manitoba': 'Manitoba', 'New Brunswick': 'Nova Brunswick',
        'Newfoundland and Labrador': 'Terra Nova e Labrador', 'Northwest Territories': 'Territórios do Noroeste',
        'Nova Scotia': 'Nova Escócia', 'Prince Edward Island': 'Ilha do Príncipe Eduardo', 'Quebec': 'Quebec',
        'Yukon': 'Yukon', 'Nunavut': 'Nunavut', 'Ontario': 'Ontário', 'Saskatchewan': 'Saskatchewan', 'Alberta': 'Alberta',
    },
    'eua': {
        'District of Columbia': 'Distrito de Colúmbia', 'Hawaii': 'Havaí', 'Louisiana': 'Luisiana', 'New Mexico': 'Novo México',
        'New York': 'Nova York', 'New Jersey': 'Nova Jersey', 'North Carolina': 'Carolina do Norte', 'South Carolina': 'Carolina do Sul',
        'North Dakota': 'Dakota do Norte', 'South Dakota': 'Dakota do Sul', 'Pennsylvania': 'Pensilvânia', 'West Virginia': 'Virgínia Ocidental',
        'Virginia': 'Virgínia', 'Florida': 'Flórida', 'Georgia': 'Geórgia', 'California': 'Califórnia', 'Oregon': 'Oregon',
    },
    'india': {
        'ANDAMAN & NICOBAR ISLANDS': 'Ilhas Andamão e Nicobar', 'ANDHRA PRADESH': 'Andhra Pradesh (com Telangana)',
        'ARUNACHAL PRADESH': 'Arunachal Pradesh', 'ASSAM': 'Assam', 'BIHAR': 'Bihar', 'CHANDIGARH': 'Chandigarh',
        'CHHATTISGARH': 'Chhattisgarh', 'DADRA & NAGAR HAVELI': 'Dadrá e Nagar-Aveli', 'DAMAN & DIU': 'Damão e Diu',
        'GOA': 'Goa', 'GUJARAT': 'Gujarate', 'HARYANA': 'Haryana', 'HIMACHAL PRADESH': 'Himachal Pradesh',
        'JAMMU & KASHMIR': 'Jammu e Caxemira (com Ladakh)', 'JHARKHAND': 'Jharkhand', 'KARNATAKA': 'Karnataka',
        'KERALA': 'Querala', 'LAKSHADWEEP': 'Laquedivas', 'MADHYA PRADESH': 'Madhya Pradesh', 'MAHARASHTRA': 'Maharashtra',
        'MANIPUR': 'Manipur', 'MEGHALAYA': 'Meghalaya', 'MIZORAM': 'Mizoram', 'NAGALAND': 'Nagaland',
        'NCT OF DELHI': 'Délhi', 'ODISHA': 'Odisha', 'PUDUCHERRY': 'Puducherry', 'PUNJAB': 'Punjab',
        'RAJASTHAN': 'Rajastão', 'SIKKIM': 'Sikkim', 'TAMIL NADU': 'Tâmil Nadu', 'TRIPURA': 'Tripura',
        'UTTAR PRADESH': 'Uttar Pradesh', 'UTTARAKHAND': 'Uttarakhand', 'WEST BENGAL': 'Bengala Ocidental',
    },
    'china': {
        '北京': 'Pequim', '天津': 'Tianjin', '河北': 'Hebei', '山西': 'Shanxi', '内蒙古': 'Mongólia Interior',
        '辽宁': 'Liaoning', '吉林': 'Jilin', '黑龙江': 'Heilongjiang', '上海': 'Xangai', '江苏': 'Jiangsu',
        '浙江': 'Zhejiang', '安徽': 'Anhui', '福建': 'Fujian', '江西': 'Jiangxi', '山东': 'Shandong',
        '河南': 'Henan', '湖北': 'Hubei', '湖南': 'Hunan', '广东': 'Cantão (Guangdong)', '广西': 'Guangxi',
        '海南': 'Hainan', '重庆': 'Chongqing', '四川': 'Sichuan', '贵州': 'Guizhou', '云南': 'Yunnan',
        '西藏': 'Tibete', '陕西': 'Shaanxi', '甘肃': 'Gansu', '青海': 'Qinghai', '宁夏': 'Ningxia', '新疆': 'Xinjiang',
    },
    'russia': {
        'Белгородская область': 'Oblast de Belgorod', 'Брянская область': 'Oblast de Briansk',
        'Владимирская область': 'Oblast de Vladimir', 'Воронежская область': 'Oblast de Voronej',
        'Ивановская область': 'Oblast de Ivanovo', 'Калужская область': 'Oblast de Kaluga',
        'Костромская область': 'Oblast de Kostroma', 'Курская область': 'Oblast de Kursk',
        'Липецкая область': 'Oblast de Lipetsk', 'Московская область': 'Oblast de Moscou',
        'Орловская область': 'Oblast de Oriol', 'Рязанская область': 'Oblast de Riazan',
        'Смоленская область': 'Oblast de Smolensk', 'Тамбовская область': 'Oblast de Tambov',
        'Тверская область': 'Oblast de Tver', 'Тульская область': 'Oblast de Tula',
        'Ярославская область': 'Oblast de Iaroslavl', 'г. Москва': 'Moscou (cidade)',
        'Республика Карелия': 'República da Carélia', 'Республика Коми': 'República de Komi',
        'Архангельская область': 'Oblast de Arcangel (com Nenets)', 'Ненецкий автономный округ': 'Okrug Autônomo Nenets',
        'Вологодская область': 'Oblast de Vologda', 'Калининградская область': 'Oblast de Kaliningrado',
        'Ленинградская область': 'Oblast de Leningrado', 'Мурманская область': 'Oblast de Murmansk',
        'Новгородская область': 'Oblast de Novgorod', 'Псковская область': 'Oblast de Pskov',
        'г. Санкт-Петербург': 'São Petersburgo (cidade)', 'Республика Адыгея': 'República da Adiguésia',
        'Республика Калмыкия': 'República da Calmúquia', 'Краснодарский край': 'Krai de Krasnodar',
        'Астраханская область': 'Oblast de Astracã', 'Волгоградская область': 'Oblast de Volgogrado',
        'Ростовская область': 'Oblast de Rostov', 'Республика Дагестан': 'República do Daguestão',
        'Республика Ингушетия': 'República da Inguchétia', 'Кабардино-Балкарская Республика': 'República Cabardino-Balcária',
        'Карачаево-Черкесская Республика': 'República Carachai-Circássia', 'Республика Северная Осетия - Алания': 'República da Ossétia do Norte-Alânia',
        'Чеченская Республика': 'República da Chechênia', 'Ставропольский край': 'Krai de Stavropol',
        'Республика Башкортостан': 'República do Bascortostão', 'Республика Марий Эл': 'República de Mari El',
        'Республика Мордовия': 'República da Mordóvia', 'Республика Татарстан': 'República do Tartaristão',
        'Удмуртская Республика': 'República de Udmúrtia', 'Чувашская Республика': 'República da Chuváchia',
        'Пермский край': 'Krai de Perm', 'Кировская область': 'Oblast de Kirov',
        'Нижегородская область': 'Oblast de Níjni Novgorod', 'Оренбургская область': 'Oblast de Orenburg',
        'Пензенская область': 'Oblast de Penza', 'Самарская область': 'Oblast de Samara',
        'Саратовская область': 'Oblast de Saratov', 'Ульяновская область': 'Oblast de Ulianovsk',
        'Курганская область': 'Oblast de Kurgan', 'Свердловская область': 'Oblast de Sverdlovsk',
        'Тюменская область': 'Oblast de Tiumen (com os okrugs autônomos)', 'Ханты-Мансийский автономный округ - Югра': 'Okrug Autônomo Khanty-Mansi (Iugra)',
        'Ямало-Ненецкий автономный округ': 'Okrug Autônomo Iamalo-Nenets', 'Челябинская область': 'Oblast de Tcheliabinsk',
        'Республика Алтай': 'República de Altai', 'Республика Тыва': 'República de Tuva',
        'Республика Хакасия': 'República da Cacássia', 'Алтайский край': 'Krai de Altai',
        'Красноярский край': 'Krai de Krasnoiarsk', 'Иркутская область': 'Oblast de Irkutsk',
        'Кемеровская область - Кузбасс': 'Oblast de Kemerovo (Kuzbass)', 'Новосибирская область': 'Oblast de Novosibirsk',
        'Омская область': 'Oblast de Omsk', 'Томская область': 'Oblast de Tomsk',
        'Республика Бурятия': 'República da Buriácia', 'Республика Саха (Якутия)': 'República de Sakha (Iacútia)',
        'Забайкальский край': 'Krai da Transbaicália', 'Камчатский край': 'Krai de Kamtchatka',
        'Приморский край': 'Krai do Litoral (Primorie)', 'Хабаровский край': 'Krai de Khabarovsk',
        'Амурская область': 'Oblast de Amur', 'Магаданская область': 'Oblast de Magadan',
        'Сахалинская область': 'Oblast de Sacalina', 'Еврейская автономная область': 'Oblast Autônomo Judaico',
        'Чукотский автономный округ': 'Okrug Autônomo de Chukotka',
    },
}


def main():
    os.makedirs(SAIDA, exist_ok=True)
    brasil_projecao()
    nacional = onu()
    for pid, nome, iso, tipo in PAISES:
        subdivisoes = SUBDIVISOES[pid]() if pid in SUBDIVISOES else {}
        topo = min([len(h) * 5 - 5 for anos in subdivisoes.values() for h, _ in anos.values()] + [TOPO])
        dados = {
            'id': pid, 'nome': nome, 'faixas': list(range(0, topo + 1, 5)), 'projecaoDesde': PROJECAO_ONU,
            'fonteNacional': FONTES['onu'], 'anos': recortar(nacional[pid if pid == 'global' else iso], topo),
            'tipoSubdivisao': tipo, 'subdivisoes': [],
        }
        if subdivisoes:
            dados['fonteSubdivisoes'] = FONTES[pid]
            for local, anos in subdivisoes.items():
                if local not in NOMES.get(pid, {}) and pid in ('india', 'china', 'russia'):
                    raise SystemExit(f'{pid}: falta o nome em português de {local}')
                dados['subdivisoes'].append({'nome': NOMES.get(pid, {}).get(local, local), 'anos': anos})
            dados['subdivisoes'].sort(key=lambda s: unicodedata.normalize('NFD', s['nome']).encode('ascii', 'ignore').lower())
        with open(os.path.join(SAIDA, f'{pid}.json'), 'w', encoding='utf-8') as f:
            json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
        print(pid, len(dados['subdivisoes']), 'subdivisões')


if __name__ == '__main__':
    main()
