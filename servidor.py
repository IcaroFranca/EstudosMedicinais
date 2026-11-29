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
import sys

PASTA = pathlib.Path(__file__).resolve().parent / "epifacil"


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()


def main():
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    manipulador = functools.partial(SemCache, directory=str(PASTA))
    with http.server.ThreadingHTTPServer(("127.0.0.1", porta), manipulador) as servidor:
        print(f"EpiFácil em http://localhost:{porta}  (Ctrl+C para parar)")
        servidor.serve_forever()


if __name__ == "__main__":
    main()
