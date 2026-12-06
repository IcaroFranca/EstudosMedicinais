# Coração em 3D do EpiFácil, gerado do zero (sem modelo de terceiros): um corte de quatro câmaras,
# com os grandes vasos, as valvas e o sangue de cada câmara. Roda no Blender, sem interface:
#
#   F:\Blender\blender.exe -b --factory-startup -P gerar_coracao.py -- --glb saida.glb --renders pasta
#
# Como funciona: o coração é descrito por uma função de distância (SDF) em numpy. As paredes são
# elipsoides cheios menos elipsoides ocos (as cavidades), os vasos são tubos com luz, e tudo se funde
# com união suave. O plano do corte de quatro câmaras tira a metade da frente. O openvdb transforma a
# função em malha. As cores vêm por vértice (músculo, vasos arteriais e venosos, face do corte), e o
# movimento vem de shape keys (viram morph targets no glTF):
#   sistole      os ventrículos contraem (cavidade a ~40%, parede engrossa, a base desce para o ápice)
#   atrio        os átrios contraem
#   dilatado     ventrículos dilatados e mais esféricos, parede mais fina (insuficiência cardíaca)
#   hipertrofia  parede do VE mais grossa, cavidade menor (hipertensão)
# Unidades: centímetros no modelo; o GLB sai em metros (× 0,01).
#
# Eixos do modelo: x para a esquerda do paciente, y para trás (posterior), z para a base (o ápice fica
# em −z). No fim, o coração é inclinado como no tórax: o ápice para a esquerda, para baixo e para a frente.

import math
import os
import sys

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Euler, Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
COM_CORTE = '--sem-corte' not in ARGS
CORONARIAS_ASSENTADAS = []


def arg(nome, padrao=None):
    return ARGS[ARGS.index(nome) + 1] if nome in ARGS else padrao


VOXEL = float(arg('--voxel', 0.07))     # cm
LIMITES = ((-6.5, 6.5), (-5.0, 6.5), (-11.0, 7.5))

# ---------------------------------------------------------------- formas


class Elipsoide:
    def __init__(self, centro, raios):
        self.c = np.array(centro, dtype=np.float32)
        self.r = np.array(raios, dtype=np.float32)

    def sdf(self, X, Y, Z):
        px, py, pz = (X - self.c[0]) / self.r[0], (Y - self.c[1]) / self.r[1], (Z - self.c[2]) / self.r[2]
        k0 = np.sqrt(px * px + py * py + pz * pz)
        qx, qy, qz = px / self.r[0], py / self.r[1], pz / self.r[2]
        k1 = np.sqrt(qx * qx + qy * qy + qz * qz) + 1e-6
        return k0 * (k0 - 1.0) / k1


class Tubo:
    """Polilinha com raio (pode variar de um ponto a outro)."""

    def __init__(self, pontos, raio):
        self.p = [np.array(p, dtype=np.float32) for p in pontos]
        self.raio = raio if isinstance(raio, (list, tuple)) else [raio] * len(pontos)

    def sdf(self, X, Y, Z):
        d = None
        for (a, b), (ra, rb) in zip(zip(self.p, self.p[1:]), zip(self.raio, self.raio[1:])):
            ab = b - a
            t = ((X - a[0]) * ab[0] + (Y - a[1]) * ab[1] + (Z - a[2]) * ab[2]) / float(ab @ ab)
            t = np.clip(t, 0, 1)
            dx, dy, dz = X - (a[0] + t * ab[0]), Y - (a[1] + t * ab[1]), Z - (a[2] + t * ab[2])
            s = np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)
            d = s if d is None else np.minimum(d, s)
        return d


class Toro:
    def __init__(self, centro, normal, raio, espessura):
        self.c = np.array(centro, dtype=np.float32)
        n = np.array(normal, dtype=np.float32)
        self.n = n / np.linalg.norm(n)
        self.R, self.e = raio, espessura

    def sdf(self, X, Y, Z):
        px, py, pz = X - self.c[0], Y - self.c[1], Z - self.c[2]
        h = px * self.n[0] + py * self.n[1] + pz * self.n[2]
        rx, ry, rz = px - h * self.n[0], py - h * self.n[1], pz - h * self.n[2]
        q = np.sqrt(rx * rx + ry * ry + rz * rz) - self.R
        return np.sqrt(q * q + h * h) - self.e


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def uniao(formas, grade, k):
    d = None
    for f in formas:
        s = f.sdf(*grade)
        d = s if d is None else smin(d, s, k)
    return d


# ---------------------------------------------------------------- anatomia (cm)

# Paredes (por fora)
VE_FORA = Elipsoide((1.3, 0.6, -4.3), (3.0, 3.0, 5.2))
VD_FORA = Elipsoide((-1.7, -0.9, -3.4), (2.9, 2.6, 4.3))
AE_FORA = Elipsoide((1.0, 2.4, 1.2), (2.4, 1.9, 1.9))
AD_FORA = Elipsoide((-2.4, 0.6, 1.0), (2.3, 2.1, 2.2))
# Cavidades
VE_DENTRO = Elipsoide((1.4, 0.6, -3.9), (1.75, 1.75, 4.0))
VD_DENTRO = Elipsoide((-2.55, -1.0, -3.0), (1.3, 1.4, 3.3))
AE_DENTRO = Elipsoide((1.0, 2.4, 1.3), (1.9, 1.4, 1.4))
AD_DENTRO = Elipsoide((-2.4, 0.6, 1.1), (1.8, 1.6, 1.7))
# Orifícios das valvas atrioventriculares (ligam o átrio ao ventrículo)
MITRAL = ((1.1, 1.8, 0.4), (1.3, 1.0, -0.9))
TRICUSPIDE = ((-2.4, 0.4, 0.0), (-2.5, -0.5, -1.1))
ORIFICIOS = [Tubo(MITRAL, 1.05), Tubo(TRICUSPIDE, 1.05)]

# Vasos: (nome, pontos, raio da parede, raio da luz, tipo de sangue)
VASOS = [
    # A aorta sobe à direita do tronco pulmonar, faz o arco para trás e para a esquerda e desce atrás do coração
    ('aorta', [(0.4, 0.3, -1.4), (-0.2, 0.0, 2.0), (-0.3, 0.2, 4.0), (0.3, 1.2, 5.6), (1.6, 2.6, 5.7), (2.1, 3.7, 4.0), (2.1, 4.1, -2.0)], 1.35, 1.1, 'arterial'),
    # O tronco pulmonar sai do VD, na frente, sobe à esquerda da aorta e se divide embaixo do arco
    ('tronco_pulmonar', [(-0.9, -2.0, -1.0), (0.3, -2.3, 1.6), (1.2, -1.2, 3.4)], 1.2, 0.95, 'venoso'),
    ('pulmonar_esquerda', [(1.2, -1.2, 3.4), (2.8, 0.4, 3.9), (4.3, 1.8, 3.7)], 0.85, 0.65, 'venoso'),
    # A pulmonar direita cruza por trás da aorta ascendente, embaixo do arco
    ('pulmonar_direita', [(1.2, -1.2, 3.4), (1.5, 1.3, 3.6), (0.0, 3.1, 3.7), (-3.6, 3.7, 3.5)], 0.85, 0.65, 'venoso'),
    ('cava_superior', [(-2.5, 1.0, 2.1), (-2.6, 1.9, 4.2), (-2.7, 2.6, 6.4)], 1.0, 0.8, 'venoso'),
    ('cava_inferior', [(-2.4, 1.0, 0.2), (-2.3, 1.8, -2.0), (-2.2, 2.0, -4.6)], 1.1, 0.85, 'venoso'),
    ('veia_pulmonar_1', [(2.0, 2.7, 1.8), (4.4, 3.6, 2.4)], 0.55, 0.4, 'arterial'),
    ('veia_pulmonar_2', [(2.0, 2.8, 0.6), (4.3, 3.8, 0.2)], 0.55, 0.4, 'arterial'),
    ('veia_pulmonar_3', [(0.0, 3.0, 1.8), (-1.9, 4.2, 2.6)], 0.55, 0.4, 'arterial'),
    ('veia_pulmonar_4', [(0.0, 3.0, 0.6), (-1.8, 4.2, 0.0)], 0.55, 0.4, 'arterial'),
]
# Aurículas (as "orelhas" dos átrios), na frente, abraçando a raiz da aorta e o tronco pulmonar
AURICULAS = [
    Elipsoide((-1.3, -1.1, 2.2), (1.3, 0.75, 0.8)),
    Elipsoide((2.7, 0.0, 2.2), (1.2, 0.7, 0.75)),
]
# Coronárias e seio coronário: trajetos aproximados, que depois são assentados na superfície (nos sulcos)
CORONARIAS = [
    # Descendente anterior: do tronco da coronária esquerda, pelo sulco interventricular anterior até o ápice
    ('descendente_anterior', [(0.6, -1.4, 0.0), (0.3, -2.4, -1.0), (0.6, -2.6, -3.5), (1.0, -2.3, -6.5), (1.3, -1.0, -9.2)], [0.24, 0.22, 0.2, 0.16, 0.12], 'arterial'),
    # Circunflexa: pelo sulco atrioventricular esquerdo, para trás
    ('circunflexa', [(0.6, -1.4, 0.0), (1.8, -1.2, -0.4), (3.3, 0.2, -0.6), (3.0, 2.3, -0.5), (1.8, 3.0, -0.9)], [0.22, 0.21, 0.19, 0.16, 0.13], 'arterial'),
    # Coronária direita: pelo sulco atrioventricular direito e, atrás, a descendente posterior
    ('coronaria_direita', [(-0.4, -1.3, 0.0), (-2.4, -2.6, -0.8), (-4.3, -1.0, -1.2), (-3.8, 1.6, -1.4), (-1.6, 2.8, -1.6), (-0.6, 2.7, -4.0), (0.4, 1.8, -7.5)], [0.24, 0.23, 0.22, 0.2, 0.18, 0.15, 0.12], 'arterial'),
    # Seio coronário: no sulco atrioventricular de trás, levando o sangue do coração para o átrio direito
    ('seio_coronario', [(2.8, 2.4, -0.7), (0.6, 3.3, -1.0), (-1.6, 2.8, -1.1), (-2.4, 1.8, -0.8)], [0.22, 0.3, 0.32, 0.32], 'venoso'),
]

# Músculos papilares do VE e banda moderadora do VD (por dentro das cavidades)
DENTRO_DAS_CAVIDADES = [
    Elipsoide((2.85, 0.5, -5.0), (0.5, 0.5, 1.5)),
    Elipsoide((0.2, 1.4, -5.2), (0.5, 0.5, 1.4)),
    Tubo([(-1.4, -0.8, -5.0), (-3.7, -1.5, -5.5)], 0.2),
]

# Plano do corte: passa pelo centro das quatro cavidades (o de quatro câmaras do ecocardiograma).
# Fica a metade de trás (posterior); a da frente sai.
P1, P2, P3 = np.array(VE_DENTRO.c), np.array(VD_DENTRO.c), np.array(AE_DENTRO.c)
NORMAL_CORTE = np.cross(P2 - P1, P3 - P1)
NORMAL_CORTE /= np.linalg.norm(NORMAL_CORTE)
if NORMAL_CORTE[1] < 0:
    NORMAL_CORTE = -NORMAL_CORTE
PONTO_CORTE = P1
Z_VASOS_INTEIROS = 99.0   # acima disso, os vasos não seriam cortados (desligado: tudo é cortado no mesmo plano)


def fora_camaras(X, Y, Z):
    d = None
    for e in (VE_FORA, VD_FORA, AE_FORA, AD_FORA, *AURICULAS):
        s = e.sdf(X, Y, Z)
        d = s if d is None else smin(d, s, 0.9)
    return d


def assentar(pontos, folga):
    """Leva cada ponto até a superfície de fora das câmaras e o deixa a uma folga dela."""
    P = np.array(pontos, dtype=np.float64)
    h = 0.01
    for _ in range(30):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        d = fora_camaras(x, y, z)
        g = np.stack([(fora_camaras(x + h, y, z) - fora_camaras(x - h, y, z)),
                      (fora_camaras(x, y + h, z) - fora_camaras(x, y - h, z)),
                      (fora_camaras(x, y, z + h) - fora_camaras(x, y, z - h))], axis=1) / (2 * h)
        g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        P = P - (d - folga)[:, None] * g
    return [tuple(p) for p in P]


def coronarias():
    tubos = []
    for nome, pts, raios, tipo in CORONARIAS:
        # Mais pontos no meio, para o tubo acompanhar a curva da superfície
        densos = []
        for a, b in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 4, endpoint=False):
                densos.append(tuple(np.array(a) * (1 - t) + np.array(b) * t))
        densos.append(pts[-1])
        r = np.interp(np.linspace(0, len(raios) - 1, len(densos)), range(len(raios)), raios)
        tubos.append((nome, Tubo(assentar(densos, 0.1), list(r)), tipo))
    return tubos


def corte(X, Y, Z):
    """Negativo do lado que fica (o de trás do plano)."""
    return -((X - PONTO_CORTE[0]) * NORMAL_CORTE[0] + (Y - PONTO_CORTE[1]) * NORMAL_CORTE[1] + (Z - PONTO_CORTE[2]) * NORMAL_CORTE[2])


# ---------------------------------------------------------------- da função à malha

def grade():
    eixos = [np.arange(a, b + VOXEL / 2, VOXEL, dtype=np.float32) for a, b in LIMITES]
    return np.meshgrid(*eixos, indexing='ij', sparse=True), eixos


def malha(nome, sdf, eixos):
    g = openvdb.FloatGrid(3.0)
    g.copyFromArray(np.clip(sdf, -3, 3).astype(np.float32))
    # Malha adaptativa: menos polígonos onde a superfície é plana, sem os triângulos esticados da
    # redução de polígonos (que dão estrias de sombra)
    pontos, tris, quads = g.convertToPolygons(isovalue=0.0, adaptivity=float(arg('--adaptividade', 0.4)))
    origem = np.array([e[0] for e in eixos], dtype=np.float32)
    pontos = origem + pontos * VOXEL
    faces = [tuple(int(i) for i in f) for f in tris] + [tuple(int(i) for i in f) for f in quads]
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(p) for p in pontos], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=VOXEL * 0.01)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def decimar(ob, faces_alvo):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)   # em triângulos, como o Decimate conta
    if n <= faces_alvo:
        return
    m = ob.modifiers.new('decimar', 'DECIMATE')
    m.ratio = faces_alvo / n
    avaliado = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    novo = bpy.data.meshes.new_from_object(avaliado)
    ob.modifiers.remove(m)
    antigo = ob.data
    ob.data = novo
    bpy.data.meshes.remove(antigo)
    print('decimar', ob.name, n, '→', len(ob.data.polygons))


def suavizar(ob):
    marca = ob.data.attributes['tampa'].data if 'tampa' in ob.data.attributes else None
    for p in ob.data.polygons:
        p.use_smooth = not (marca and marca[p.index].value)   # a tampa do corte fica plana
    # A borda do corte já fica viva porque a tampa é solta das paredes (cortar): arestas vivas pelo
    # ângulo quebrariam o sombreado nas dobras de fora


# ---------------------------------------------------------------- cores por vértice


def srgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def linear(c):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


CORES = {
    'musculo': '#8a3a37',
    'endocardio': '#b8635a',
    'corte': '#c98a7e',
    'arterial': '#c9514a',
    'venoso': '#4d5f9e',
}


def pintar(ob, cor_de):
    me = ob.data
    attr = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT')
    co = np.array([v.co for v in me.vertices], dtype=np.float32)
    cores = cor_de(co[:, 0], co[:, 1], co[:, 2])
    na_tampa = set()
    if 'tampa' in me.attributes:
        marca = me.attributes['tampa'].data
        for p in me.polygons:
            if marca[p.index].value:
                na_tampa.update(p.vertices)
    corte = linear(srgb(CORES['corte']))
    for i, c in enumerate(cores):
        attr.data[i].color = (*(corte if i in na_tampa else c), 1.0)
    me.color_attributes.active_color = attr


def suave(a, b, x):
    """smoothstep: 0 em a, 1 em b (a > b também vale, para descer)."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cores_miocardio(X, Y, Z):
    """
    Cor de cada vértice, com transições suaves (numa faixa de uns 5 mm) entre o músculo, o endocárdio
    e os vasos: uma troca seca de cor, vértice a vértice, fica serrilhada.
    """
    base = {k: np.array(linear(srgb(v)), dtype=np.float32) for k, v in CORES.items()}
    camaras = np.minimum.reduce([e.sdf(X, Y, Z) for e in (VE_FORA, VD_FORA, AE_FORA, AD_FORA, *AURICULAS)])
    cav = np.minimum.reduce([e.sdf(X, Y, Z) for e in (VE_DENTRO, VD_DENTRO, AE_DENTRO, AD_DENTRO)])
    tubos = [(Tubo(p, rp), tipo) for _, p, rp, _, tipo in VASOS] + [(t, tipo) for _, t, tipo in CORONARIAS_ASSENTADAS]
    peso = {'arterial': np.zeros(len(X), dtype=np.float32), 'venoso': np.zeros(len(X), dtype=np.float32)}
    for tubo, tipo in tubos:
        dv = tubo.sdf(X, Y, Z)
        # É vaso onde a superfície está bem mais perto do tubo que das câmaras, e junto do tubo
        w = suave(0.05, 0.5, camaras - dv) * suave(0.6, 0.2, dv)
        peso[tipo] = np.maximum(peso[tipo], w)
    cor = np.tile(base['musculo'], (len(X), 1))
    we = suave(0.4, 0.05, cav)[:, None]
    cor = cor * (1 - we) + base['endocardio'] * we
    for tipo in ('arterial', 'venoso'):
        w = peso[tipo][:, None]
        cor = cor * (1 - w) + base[tipo] * w
    return cor


# ---------------------------------------------------------------- partes (para o clique no site)
# Cada vértice ganha o índice de uma parte no atributo "_parte" (o glTF exporta os atributos que
# começam com "_"), e cada malha leva a lista de ids em ob['partes'] (vai para o userData). O site
# (coracao3d.js) tem o nome e a frase de cada id.


def centros_das_valvas():
    def meio(orif):
        a, b = np.array(orif[0]), np.array(orif[1])
        return (a + b) / 2
    raiz = {}
    for nome in ('aorta', 'tronco_pulmonar'):
        pts = next(p for n, p, *_ in VASOS if n == nome)
        a, b = np.array(pts[0]), np.array(pts[1])
        raiz[nome] = a + (b - a) * 0.45
    return {'valva_mitral': meio(MITRAL), 'valva_tricuspide': meio(TRICUSPIDE),
            'valva_aortica': raiz['aorta'], 'valva_pulmonar': raiz['tronco_pulmonar']}


def partes_do_miocardio(X, Y, Z):
    n = len(X)
    dentro = {c: e.sdf(X, Y, Z) for c, e in (('ve', VE_DENTRO), ('vd', VD_DENTRO), ('ae', AE_DENTRO), ('ad', AD_DENTRO))}
    fora = {c: e.sdf(X, Y, Z) for c, e in (('ve', VE_FORA), ('vd', VD_FORA), ('ae', AE_FORA), ('ad', AD_FORA))}
    camaras = np.minimum.reduce(list(fora.values()))
    aur = {'auricula_direita': AURICULAS[0].sdf(X, Y, Z), 'auricula_esquerda': AURICULAS[1].sdf(X, Y, Z)}
    vasos = {nome: Tubo(p, rp).sdf(X, Y, Z) for nome, p, rp, _, _ in VASOS}
    coron = {nome: t.sdf(X, Y, Z) for nome, t, _ in CORONARIAS_ASSENTADAS}
    papilar = np.minimum(DENTRO_DAS_CAVIDADES[0].sdf(X, Y, Z), DENTRO_DAS_CAVIDADES[1].sdf(X, Y, Z))
    banda = DENTRO_DAS_CAVIDADES[2].sdf(X, Y, Z)
    # Distância de cada câmara à parede dela (por dentro ou por fora): a mais perto é a dona da parede
    perto = {c: np.minimum(np.abs(dentro[c]), np.abs(fora[c])) for c in dentro}
    rotulos = []
    for i in range(n):
        if banda[i] < 0.2:
            r = 'banda_moderadora'
        elif papilar[i] < 0.2:
            r = 'musculo_papilar'
        else:
            nc, dc = min(((k, v[i]) for k, v in coron.items()), key=lambda kv: kv[1]) if coron else (None, 9)
            nv, dv = min(((k, v[i]) for k, v in vasos.items()), key=lambda kv: kv[1])
            na, da = min(((k, v[i]) for k, v in aur.items()), key=lambda kv: kv[1])
            if dc < 0.15:
                r = nc
            elif dv < 0.3 and dv < camaras[i] - 0.15:
                r = nv
            elif da < 0.3 and da < camaras[i]:
                r = na
            elif dentro['ve'][i] < 1.6 and dentro['vd'][i] < 1.6 and Z[i] < -0.3:
                r = 'septo_interventricular'
            elif dentro['ae'][i] < 1.3 and dentro['ad'][i] < 1.3 and Z[i] > -0.6:
                r = 'septo_interatrial'
            else:
                c = min(perto, key=lambda k: perto[k][i])
                r = 'apice' if c == 've' and Z[i] < -7.8 else f'parede_{c}'
        rotulos.append(r)
    return rotulos


def partes_das_valvas(X, Y, Z):
    centros = centros_das_valvas()
    P = np.stack([X, Y, Z], axis=1)
    nomes = list(centros)
    d = np.stack([np.linalg.norm(P - centros[k], axis=1) for k in nomes], axis=1)
    return [nomes[j] for j in d.argmin(axis=1)]


def rotular(ob, rotulos_de):
    """Grava o índice da parte de cada vértice em '_parte' e a lista de ids em ob['partes']."""
    me = ob.data
    co = np.array([v.co for v in me.vertices], dtype=np.float32)
    rotulos = rotulos_de(co[:, 0], co[:, 1], co[:, 2])
    ids = sorted(set(rotulos))
    attr = me.attributes.new('_parte', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', np.array([ids.index(r) for r in rotulos], dtype=np.float32))
    ob['partes'] = ids


# ---------------------------------------------------------------- movimento (shape keys)

EIXO_VE = (np.array((1.4, 0.6, 0.0)), np.array((1.4, 0.6, -8.6)))
EIXO_VD = (np.array((-2.55, -1.0, 0.0)), np.array((-2.55, -1.0, -6.6)))


def raio_cavidade(t, cav, base):
    """Raio da cavidade (aproximado como círculo) a uma distância t da base, ao longo do eixo."""
    zc = base[2] - cav.c[2]           # distância da base ao centro da cavidade
    meio = cav.r[2]
    rr = (cav.r[0] + cav.r[1]) / 2
    u = (t - zc) / meio
    return rr * np.sqrt(np.clip(1 - u * u, 0, 1))


def deformar_ventriculo(co, eixo, cav, area, longitudinal, espessar=0.0):
    """
    Desloca os pontos em volta do eixo de um ventrículo.
    area: fração da área da cavidade que sobra (0,45 contrai; 1,6 dilata).
    longitudinal: fração do comprimento base-ápice que a base anda para o ápice (negativo: alonga).
    espessar: cm que a parede ganha por fora, com a cavidade perdendo 60% disso (hipertrofia).
    """
    base, apice = eixo
    L = np.linalg.norm(apice - base)
    u = (apice - base) / L
    rel = co - base
    t = rel @ u
    radial = rel - np.outer(t, u)
    r = np.linalg.norm(radial, axis=1) + 1e-6
    Rc = raio_cavidade(t, cav, base) + 1e-3
    # Radial: r'² = r² − c·h(r), com h = 1 na parede da cavidade e pouco maior fora (o músculo não
    # muda de volume: a parede engrossa quando a cavidade encolhe)
    c = Rc * Rc * (1 - area)
    a2 = 0.25 * Rc * Rc
    h = r * r * (Rc * Rc + a2) / (Rc * Rc * (r * r + a2))
    novo = np.sqrt(np.maximum(r * r - c * h, (0.25 * r) ** 2))
    if espessar:
        fora = np.clip((r - Rc) / 1.2, 0, 1)
        novo = novo + espessar * fora - 0.6 * espessar * np.where(r < Rc, r / Rc, 1 - fora)
    # Só dentro do alcance do ventrículo (some com a distância até o eixo e acima da base)
    alcance = np.clip(1 - (r - Rc - 1.6) / 1.5, 0, 1) * np.clip(1 + t / 1.0, 0, 1)
    d_radial = (novo - r)[:, None] * (radial / r[:, None]) * alcance[:, None]
    # Longitudinal: a base desce para o ápice (o ápice quase não se mexe); acima da base, os átrios
    # e os vasos vêm junto, cada vez menos com a distância
    desloc = longitudinal * L
    fator = np.where(t >= 0, np.clip(1 - t / L, 0, 1), np.exp(t / 2.5))
    d_long = (desloc * fator)[:, None] * u[None, :]
    return d_radial + d_long


def peso_ventriculos(co):
    def dist(eixo):
        base, apice = eixo
        u = apice - base
        t = np.clip((co - base) @ u / (u @ u), 0, 1)
        return np.linalg.norm(co - (base + np.outer(t, u)), axis=1)
    wl = 1 / (dist(EIXO_VE) ** 2 + 0.5)
    wr = 1 / (dist(EIXO_VD) ** 2 + 0.5)
    return wl / (wl + wr), wr / (wl + wr)


def delta_sistole(co):
    wl, wr = peso_ventriculos(co)
    dl = deformar_ventriculo(co, EIXO_VE, VE_DENTRO, 0.45, 0.13)
    dr = deformar_ventriculo(co, EIXO_VD, VD_DENTRO, 0.5, 0.11)
    return wl[:, None] * dl + wr[:, None] * dr


def delta_dilatado(co):
    wl, wr = peso_ventriculos(co)
    dl = deformar_ventriculo(co, EIXO_VE, VE_DENTRO, 1.9, -0.06)
    dr = deformar_ventriculo(co, EIXO_VD, VD_DENTRO, 1.5, -0.04)
    return wl[:, None] * dl + wr[:, None] * dr


def delta_hipertrofia(co):
    wl, _ = peso_ventriculos(co)
    return wl[:, None] * deformar_ventriculo(co, EIXO_VE, VE_DENTRO, 1.0, 0.0, espessar=0.6)


def delta_atrio(co):
    total = np.zeros_like(co)
    for cav in (AE_DENTRO, AD_DENTRO):
        rel = co - cav.c
        r = np.linalg.norm(rel, axis=1) + 1e-6
        R = float(np.mean(cav.r))
        alvo = 0.75                              # o volume do átrio cai ~35%
        c = R * R * (1 - alvo)
        h = np.clip(r / R, 0, 1.3) ** 2
        novo = np.sqrt(np.maximum(r * r - c * h, (0.4 * r) ** 2))
        alcance = np.clip(1 - (r - R - 1.0) / 1.2, 0, 1)
        total += ((novo - r) * alcance)[:, None] * (rel / r[:, None])
    return total


FORMAS = {'sistole': delta_sistole, 'atrio': delta_atrio, 'dilatado': delta_dilatado, 'hipertrofia': delta_hipertrofia}


def shape_keys(ob):
    co = np.array([v.co for v in ob.data.vertices], dtype=np.float64)
    ob.shape_key_add(name='Basis')
    for nome, f in FORMAS.items():
        k = ob.shape_key_add(name=nome)
        novo = co + f(co)
        k.data.foreach_set('co', novo.astype(np.float32).ravel())


# ---------------------------------------------------------------- materiais


def material(nome, cor=None, alpha=1.0, rough=0.55, por_vertice=False, emissao=0.0):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nos = m.node_tree.nodes
    b = nos['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if por_vertice:
        a = nos.new('ShaderNodeVertexColor')
        a.layer_name = 'Cor'
        m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*linear(srgb(cor)), 1)
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    m.use_backface_culling = alpha < 1
    return m


# ---------------------------------------------------------------- montagem


def montar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    (X, Y, Z), eixos = grade()
    print('grade', [len(e) for e in eixos])
    global CORONARIAS_ASSENTADAS
    CORONARIAS_ASSENTADAS = coronarias()
    # Sem corte (a versão "por fora"): o plano fica longe do coração
    # O corte é feito depois, na malha pronta (cortar), para a borda sair reta e a tampa ter cor própria
    cut = np.full((1, 1, 1), -50.0, dtype=np.float32)

    # Miocárdio e paredes dos vasos
    fora = uniao([VE_FORA, VD_FORA, AE_FORA, AD_FORA, *AURICULAS], (X, Y, Z), 0.9)
    for nome, pts, rp, rl, tipo in VASOS:
        fora = smin(fora, Tubo(pts, rp).sdf(X, Y, Z), 0.45)
    for nome, tubo, tipo in CORONARIAS_ASSENTADAS:
        fora = smin(fora, tubo.sdf(X, Y, Z), 0.18)   # junção suave: rasa demais, a malha faz dentinhos
    dentro = uniao([VE_DENTRO, VD_DENTRO, AE_DENTRO, AD_DENTRO] + ORIFICIOS, (X, Y, Z), 0.5)
    for nome, pts, rp, rl, tipo in VASOS:
        # A luz passa um pouco da ponta do vaso, para ele ficar aberto
        a, b = np.array(pts[-2]), np.array(pts[-1])
        ext = list(pts[:-1]) + [tuple(b + (b - a) / np.linalg.norm(b - a) * 0.4)]
        dentro = smin(dentro, Tubo(ext, rl).sdf(X, Y, Z), 0.3)
    mio = smax(fora, -dentro, 0.15)
    for f in DENTRO_DAS_CAVIDADES:
        mio = smin(mio, f.sdf(X, Y, Z), 0.35)
    # Os grandes vasos, acima da base, ficam inteiros (o corte só abre as câmaras)
    vfora = uniao([Tubo(p, rp) for _, p, rp, _, _ in VASOS], (X, Y, Z), 0.3)
    vdentro = uniao([Tubo(p, rl) for _, p, _, rl, _ in VASOS], (X, Y, Z), 0.2)
    camaras = uniao([VE_DENTRO, VD_DENTRO, AE_DENTRO, AD_DENTRO], (X, Y, Z), 0.5)
    vasos = np.maximum(smax(smax(vfora, -vdentro, 0.1), -camaras, 0.1), Z_VASOS_INTEIROS - Z)
    mio = np.minimum(mio, vasos)
    ob_mio = malha('CORACAO_MIOCARDIO', mio, eixos)
    del fora, mio, vfora, vdentro, vasos, camaras

    if not COM_CORTE:
        # Por fora: só o miocárdio e os vasos (o sangue e as valvas não aparecem)
        decimar(ob_mio, int(arg('--triangulos', 26000)))
        acabar(ob_mio)
        return ob_mio, None, {}
    # Sangue de cada câmara (um pouco para dentro da parede), cortado no mesmo plano
    sangues = {}
    for nome, cav, orif in (('SANGUE_VE', VE_DENTRO, None), ('SANGUE_VD', VD_DENTRO, None), ('SANGUE_AE', AE_DENTRO, None), ('SANGUE_AD', AD_DENTRO, None)):
        s = cav.sdf(X, Y, Z) + 0.08
        for f in DENTRO_DAS_CAVIDADES:
            s = np.maximum(s, -(f.sdf(X, Y, Z) - 0.08))
        sangues[nome] = malha(nome, np.maximum(s, cut), eixos)

    # Valvas: anéis nos orifícios e folhetos (as atrioventriculares) pendendo para o ventrículo
    def anel(orif, raio):
        a, b = np.array(orif[0]), np.array(orif[1])
        return Toro((a + b) / 2, b - a, raio, 0.13)
    valvas = [anel(MITRAL, 1.12), anel(TRICUSPIDE, 1.12)]
    for nome in ('aorta', 'tronco_pulmonar'):
        pts = next(p for n, p, *_ in VASOS if n == nome)
        a, b = np.array(pts[0]), np.array(pts[1])
        valvas.append(Toro(a + (b - a) * 0.45, b - a, 1.12, 0.12))
    folhetos = [
        Elipsoide((0.65, 0.7, -1.35), (0.55, 0.12, 0.95)),
        Elipsoide((1.95, 0.95, -1.3), (0.55, 0.12, 0.95)),
        Elipsoide((-2.95, -0.75, -1.5), (0.5, 0.12, 0.9)),
        Elipsoide((-1.95, -0.85, -1.55), (0.5, 0.12, 0.9)),
    ]
    sv = uniao(valvas + folhetos, (X, Y, Z), 0.1)
    ob_valvas = malha('CORACAO_VALVAS', np.maximum(sv, cut), eixos)

    # Menos polígonos para a web, e o corte
    decimar(ob_mio, int(arg('--triangulos', 26000)))
    for ob in sangues.values():
        decimar(ob, 1800)
    decimar(ob_valvas, 3000)
    for ob in [ob_mio, ob_valvas]:
        cortar(ob)
    for ob in sangues.values():
        cortar(ob, recuo=0.05)

    # Cores, materiais, movimento
    acabar(ob_mio)
    cores_sangue = {'SANGUE_VE': '#d23a3a', 'SANGUE_AE': '#d23a3a', 'SANGUE_VD': '#3f63c0', 'SANGUE_AD': '#3f63c0'}
    for nome, ob in sangues.items():
        ob.data.materials.append(material(f'Sangue_{nome[-2:]}', cores_sangue[nome], alpha=0.5, rough=0.7))
    ob_valvas.data.materials.append(material('Valvas', '#e8dcc4', rough=0.6))
    rotular(ob_valvas, partes_das_valvas)
    for nome, ob in sangues.items():
        rotular(ob, lambda X, Y, Z, c=nome[-2:].lower(): [f'sangue_{c}'] * len(X))
    for ob in [ob_valvas, *sangues.values()]:
        suavizar(ob)
        shape_keys(ob)
        posicionar(ob)
    return ob_mio, ob_valvas, sangues


def posicionar(ob):
    # Inclinação no tórax: ápice para a esquerda, para baixo e para a frente; e cm → m
    ob.rotation_euler = Euler((math.radians(-20), math.radians(-48), math.radians(-12)), 'XYZ')
    ob.scale = (0.01, 0.01, 0.01)
    # De onde a câmera olha no começo, já no sistema do glTF (y para cima): de frente para o corte,
    # ou, por fora, de frente para o tórax. Vai para o userData do three.js (export_extras)
    rot = ob.rotation_euler.to_matrix()
    frente = rot @ (Vector([-float(x) for x in NORMAL_CORTE]) if COM_CORTE else Vector((0, -1, 0.25)))
    ob['frente'] = [round(frente.x, 4), round(frente.z, 4), round(-frente.y, 4)]


def acabar(ob):
    """Miocárdio: cor por vértice (a tampa do corte com a cor dela), material, sombra, movimento."""
    pintar(ob, cores_miocardio)
    rotular(ob, partes_do_miocardio)
    ob.data.materials.append(material('Coracao', por_vertice=True, rough=0.5))
    suavizar(ob)
    shape_keys(ob)
    posicionar(ob)


def cortar(ob, recuo=0.0):
    """
    Corte de quatro câmaras na malha pronta: tira a metade da frente e tampa com faces planas. A tampa
    fica solta das paredes (vértices próprios), para ter cor própria e borda reta. Marca as faces da
    tampa no atributo 'tampa'.
    """
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    camada = bm.faces.layers.int.new('tampa')   # antes de criar faces: criar camada depois invalida as referências
    n = Vector([float(x) for x in NORMAL_CORTE])
    # recuo (cm): o plano vai um pouco para trás (o sangue), para a tampa não ficar no mesmo plano
    # que a das paredes e das valvas (faces no mesmo plano piscam, uma tampando a outra a cada quadro)
    ponto = Vector([float(x) for x in PONTO_CORTE]) + n * recuo
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=ponto, plane_no=n, clear_inner=True)
    borda = [g for g in r['geom_cut'] if isinstance(g, bmesh.types.BMEdge)]
    f = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=borda, normal=-n)
    tampa = [g for g in f['geom'] if isinstance(g, bmesh.types.BMFace) and g.is_valid]
    for t in tampa:
        t.normal_update()
        if t.normal.dot(-n) < 0:
            t.normal_flip()
        t.smooth = False
    for t in tampa:
        t[camada] = 1
    bmesh.ops.split_edges(bm, edges=borda)
    bm.to_mesh(ob.data)
    bm.free()
    print('corte', ob.name, len(tampa), 'faces na tampa')


def exportar(caminho):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=caminho, export_format='GLB', export_apply=False, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_attributes=True,
        export_morph=True, export_morph_normal=False, export_animations=False,
        export_draco_mesh_compression_enable=False,
    )
    print('GLB', caminho, os.path.getsize(caminho) // 1024, 'kB')


# ---------------------------------------------------------------- imagens para revisar


def renders(pasta):
    os.makedirs(pasta, exist_ok=True)
    sc = bpy.context.scene
    for motor in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            sc.render.engine = motor
            break
        except TypeError:
            pass
    sc.render.resolution_x = sc.render.resolution_y = 900
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    mundo = bpy.data.worlds.new('mundo')
    mundo.use_nodes = True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value = (0.012, 0.02, 0.035, 1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    sc.world = mundo
    for nome, rot, energia in (('chave', (50, 0, -30), 3.5), ('preench', (60, 0, 140), 1.5), ('contra', (120, 0, 30), 2.0)):
        luz = bpy.data.objects.new(nome, bpy.data.lights.new(nome, 'SUN'))
        luz.data.energy = energia
        # Sol de sombra suave: o de sombra dura serrilha nas dobras entre os vasos e os átrios
        luz.data.angle = math.radians(12)
        luz.data.use_shadow = arg('--sombras', 'suaves') != 'nao'
        luz.rotation_euler = Euler([math.radians(a) for a in rot])
        sc.collection.objects.link(luz)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 85
    sc.collection.objects.link(cam)
    sc.camera = cam
    obs = [o for o in sc.objects if o.type == 'MESH']

    def mirar(direcao, dist=0.4):
        alvo = Vector((0, 0, -0.02))
        d = Vector(direcao).normalized()
        cam.location = alvo + d * dist
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()

    def formas(**pesos):
        for o in obs:
            for k in o.data.shape_keys.key_blocks[1:]:
                k.value = pesos.get(k.name, 0.0)

    # De frente para o corte: a normal do plano, girada como o coração (o lado que sai é o da frente)
    rot = obs[0].rotation_euler.to_matrix()
    frente = tuple(rot @ Vector([-float(x) for x in NORMAL_CORTE]))
    obliqua = tuple(Vector(frente) + Vector((0.6, 0, 0.5)))
    vistas = {
        'frente_diastole': (frente, {}),
        'frente_sistole': (frente, {'sistole': 1.0}),
        'obliqua': (obliqua, {}),
        'dilatado': (frente, {'dilatado': 1.0}),
        'hipertrofia': (frente, {'hipertrofia': 1.0}),
        'tras': (tuple(-Vector(frente)), {}),
    }
    for nome, (direcao, pesos) in vistas.items():
        formas(**pesos)
        mirar(direcao)
        sc.render.filepath = os.path.join(pasta, f'{nome}.png')
        bpy.ops.render.render(write_still=True)
    formas()


if __name__ == '__main__':
    print('normal do corte', NORMAL_CORTE)
    montar()
    if arg('--glb'):
        exportar(arg('--glb'))
    if arg('--renders'):
        renders(arg('--renders'))
