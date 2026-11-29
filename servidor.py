"""Servidor local do EpiFácil.

Igual ao `python -m http.server`, mas manda o navegador sempre buscar a versão
atual dos arquivos (sem cache). Também repassa as consultas à OMS (/api/oms) e ao
TabNet do DATASUS (/api/tabnet), que não aceitam chamadas direto do navegador.

Uso:  python servidor.py            (porta 8765)
      python servidor.py 9000       (outra porta)
"""
import functools
import http.client
import http.server
import json
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

PASTA = pathlib.Path(__file__).resolve().parent / "epifacil"
API_OMS = "https://ghoapi.azureedge.net/api/"
CAMINHO_VALIDO = re.compile(r"^[A-Za-z0-9_/]+$")
TABNET_HOST = "tabnet.datasus.gov.br"
DEF_VALIDO = re.compile(r"^[A-Za-z0-9_/.-]+\.def$")
# O TabNet reparte as conexões entre servidores e um deles às vezes nem aceita a conexão.
# Por isso: até 5 s para conectar (senão tenta de novo) e até 2 min para a tabulação.
TENTATIVAS_TABNET = 6
TEMPO_CONEXAO = 5
TEMPO_RESPOSTA = 120


def pedir_tabnet(caminho, dados, cabecalhos):
    for _ in range(TENTATIVAS_TABNET):
        conexao = http.client.HTTPConnection(TABNET_HOST, 80, timeout=TEMPO_CONEXAO)
        try:
            conexao.connect()
        except OSError:
            conexao.close()
            continue
        conexao.sock.settimeout(TEMPO_RESPOSTA)
        try:
            conexao.request("POST" if dados is not None else "GET", "/cgi/" + caminho, body=dados, headers=cabecalhos)
            resposta = conexao.getresponse()
            return resposta.status, resposta.read()
        except OSError:
            continue
        finally:
            conexao.close()
    return None, None


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path.rstrip("/") == "/api/oms":
            return self.intermediario_oms(url.query)
        if url.path.rstrip("/") == "/api/tabnet":
            return self.intermediario_tabnet(url.query, None)
        return super().do_GET()

    def do_POST(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path.rstrip("/") != "/api/tabnet":
            return self.responder(404, b'{"erro": "nao encontrado"}')
        tamanho = int(self.headers.get("Content-Length") or 0)
        try:
            corpo = json.loads(self.rfile.read(tamanho) or b"{}")
        except ValueError:
            return self.responder(400, b'{"erro": "corpo invalido"}')
        return self.intermediario_tabnet(url.query, corpo)

    # TabNet (DATASUS): GET traz o formulário da tabela; POST faz a tabulação.
    # Responde {"html": "..."} já convertido de ISO-8859-1 para UTF-8.
    def intermediario_tabnet(self, consulta, corpo):
        definicao = urllib.parse.parse_qs(consulta).get("def", [""])[0]
        if not DEF_VALIDO.match(definicao):
            return self.responder(400, b'{"erro": "tabela invalida"}')
        if corpo is None:
            caminho, dados = "deftohtm.exe?" + definicao, None
        else:
            campos = [(str(k), str(v)) for k, v in corpo.get("campos", [])]
            caminho = "tabcgi.exe?" + definicao
            dados = urllib.parse.urlencode(campos, encoding="latin-1", errors="replace").encode("ascii")
        cabecalhos = {"User-Agent": "Mozilla/5.0 (EpiFacil)"}
        if dados is not None:
            cabecalhos["Content-Type"] = "application/x-www-form-urlencoded"
        status, conteudo = pedir_tabnet(caminho, dados, cabecalhos)
        if status is None:
            return self.responder(504, '{"erro": "o TabNet não respondeu; tente de novo em alguns minutos"}'.encode("utf-8"))
        if status >= 400:
            return self.responder(status, b'{"erro": "o TabNet respondeu com erro"}')
        html = conteudo.decode("latin-1")
        return self.responder(200, json.dumps({"html": html}, ensure_ascii=False).encode("utf-8"))

    # A API da OMS não permite chamadas direto do navegador; o servidor busca e repassa.
    def intermediario_oms(self, consulta):
        params = urllib.parse.parse_qs(consulta, keep_blank_values=True)
        caminho = (params.pop("caminho", [""])[0]).strip("/")
        if not CAMINHO_VALIDO.match(caminho):
            return self.responder(400, b'{"erro": "caminho invalido"}')
        resto = urllib.parse.urlencode({k: v[0] for k, v in params.items()}, quote_via=urllib.parse.quote)
        destino = API_OMS + caminho + ("?" + resto if resto else "")
        try:
            with urllib.request.urlopen(urllib.request.Request(destino, headers={"Accept": "application/json"}), timeout=60) as r:
                return self.responder(r.status, r.read())
        except urllib.error.HTTPError as e:
            return self.responder(e.code, b'{"erro": "a OMS respondeu com erro"}')
        except Exception:
            return self.responder(502, b'{"erro": "nao foi possivel falar com a OMS"}')

    def responder(self, status, corpo):
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


def main():
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    manipulador = functools.partial(SemCache, directory=str(PASTA))
    with http.server.ThreadingHTTPServer(("127.0.0.1", porta), manipulador) as servidor:
        print(f"EpiFácil em http://localhost:{porta}  (Ctrl+C para parar)")
        servidor.serve_forever()


if __name__ == "__main__":
    main()
