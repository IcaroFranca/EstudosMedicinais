"""Servidor local do EpiFácil.

Igual ao `python -m http.server`, mas manda o navegador sempre buscar a versão
atual dos arquivos (sem cache). Assim, depois de editar o código, basta recarregar
a página.

Uso:  python servidor.py            (porta 8765)
      python servidor.py 9000       (outra porta)
"""
import functools
import http.server
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

PASTA = pathlib.Path(__file__).resolve().parent / "epifacil"
API_OMS = "https://ghoapi.azureedge.net/api/"
CAMINHO_VALIDO = re.compile(r"^[A-Za-z0-9_/]+$")


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path.rstrip("/") == "/api/oms":
            return self.intermediario_oms(url.query)
        return super().do_GET()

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
