"""Gera public/dados/piramides/<pais>.json: população por faixa etária e sexo de países (e do mundo)
fora do Brasil, para a pirâmide etária. O Brasil continua vindo do TabNet, na hora.

Fontes:
- Global e o total de cada país: ONU, World Population Prospects 2024 (variante média).
- Estados/províncias: o órgão de estatística de cada país (ver FONTES abaixo).

Uso:  python scripts/gerar-piramides.py <pasta-de-cache>
Baixa o que faltar na pasta de cache (arquivos grandes; não vão para o repositório).
Precisa de openpyxl (pip install openpyxl).
"""
import unicodedata, csv, gzip, io, json, os, re, sys, urllib.request, zipfile
from collections import defaultdict

CACHE = sys.argv[1] if len(sys.argv) > 1 else 'cache-piramides'
SAIDA = os.path.join(os.path.dirname(__file__), '..', 'public', 'dados', 'piramides')
TOPO = 85                      # última faixa aberta: 85 anos ou mais
FAIXAS = list(range(0, TOPO + 1, 5))
ANOS_ONU = range(1950, 2051)   # estimativas até 2023, projeções depois
PROJECAO_ONU = 2024

URL = {
    'wpp': 'https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/WPP2024_PopulationByAge5GroupSex_Medium.csv.gz',
    'eua': 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/asrh/sc-est2024-alldata6.csv',
    'canada': 'https://www150.statcan.gc.ca/n1/tbl/csv/17100005-eng.zip',
    'reino-unido': 'https://www.nomisweb.co.uk/api/v01/dataset/NM_2002_1.data.csv?geography=TYPE499&date=1991-2025&gender=1,2'
                   '&c_age=0,1,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18&measures=20100'
                   '&select=date_name,geography_name,gender_name,c_age_name,obs_value',
    'mexico': 'https://www.inegi.org.mx/contenidos/programas/ccpv/2020/tabulados/cpv2020_b_eum_01_poblacion.xlsx',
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
}


def baixar(chave, nome):
    caminho = os.path.join(CACHE, nome)
    if not os.path.exists(caminho):
        os.makedirs(CACHE, exist_ok=True)
        print('baixando', URL[chave])
        req = urllib.request.Request(URL[chave], headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req) as r, open(caminho, 'wb') as f:
            f.write(r.read())
    return caminho


def faixa_de(idade):
    """Início da faixa de 5 anos (85 = 85 ou mais)."""
    return min(idade // 5 * 5, TOPO)


class Serie:
    """Acumula pessoas por (local, ano, sexo, faixa)."""
    def __init__(self):
        self.v = defaultdict(lambda: [[0.0] * len(FAIXAS), [0.0] * len(FAIXAS)])

    def somar(self, local, ano, sexo, inicio, pessoas):
        self.v[(local, int(ano))][sexo][FAIXAS.index(faixa_de(inicio))] += float(pessoas)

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


SUBDIVISOES = {'eua': eua, 'canada': canada, 'reino-unido': reino_unido, 'mexico': mexico}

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
}


def main():
    nacional = onu()
    os.makedirs(SAIDA, exist_ok=True)
    for pid, nome, iso, tipo in PAISES:
        dados = {
            'id': pid, 'nome': nome, 'faixas': FAIXAS, 'projecaoDesde': PROJECAO_ONU,
            'fonteNacional': FONTES['onu'], 'anos': nacional[pid if pid == 'global' else iso],
            'tipoSubdivisao': tipo, 'subdivisoes': [],
        }
        if pid in SUBDIVISOES:
            dados['fonteSubdivisoes'] = FONTES[pid]
            for local, anos in SUBDIVISOES[pid]().items():
                dados['subdivisoes'].append({'nome': NOMES.get(pid, {}).get(local, local), 'anos': anos})
            dados['subdivisoes'].sort(key=lambda s: unicodedata.normalize('NFD', s['nome']).encode('ascii', 'ignore').lower())
        with open(os.path.join(SAIDA, f'{pid}.json'), 'w', encoding='utf-8') as f:
            json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
        print(pid, len(dados['subdivisoes']), 'subdivisões')


if __name__ == '__main__':
    main()
