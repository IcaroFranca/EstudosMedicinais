"""Gera public/og-image.jpg (a imagem de prévia do link) a partir de og/og.html.

Uso:  python og/gerar.py
Precisa do Chrome (ou do Edge), de internet (as fontes vêm do Google Fonts, como no site) e do
Pillow (pip install pillow), para salvar em JPG leve: o WhatsApp não mostra a prévia quando a
imagem é pesada (acima de ~300 KB).
"""
import os
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'public' / 'og-image.jpg'


def find_browser():
    for p in [os.environ.get('CHROME_PATH'),
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              '/usr/bin/google-chrome', '/usr/bin/chromium']:
        if p and Path(p).exists():
            return p
    raise SystemExit('Chrome/Edge não encontrado (defina CHROME_PATH).')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        png = Path(tmp) / 'og.png'
        subprocess.run([find_browser(), '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        '--force-device-scale-factor=1', '--window-size=1200,630',
                        '--allow-file-access-from-files', '--virtual-time-budget=5000',
                        f'--screenshot={png}', (HERE / 'og.html').as_uri()], check=True, capture_output=True)
        Image.open(png).convert('RGB').crop((0, 0, 1200, 630)).save(OUT, 'JPEG', quality=88, optimize=True, progressive=True)
    print(f'Gerado: {OUT.relative_to(HERE.parent)} ({OUT.stat().st_size // 1024} KB)')
