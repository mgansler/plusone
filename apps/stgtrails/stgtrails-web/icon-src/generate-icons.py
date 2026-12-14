"""Generates StgTrails app icon variants from public/favicon.svg.

Writes the Apple touch / Android PWA PNG variants.
PNGs are rendered with headless Google Chrome and resized with sips. macOS only.

Usage: python3 generate-icons.py [target dir]   (default: ../public)
"""
import os
import subprocess
import sys
import tempfile

CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SOURCE = os.path.join(os.path.dirname(__file__), '..', 'public', 'favicon.svg')


def render(svg, name, work):
    page = os.path.join(work, name + '.html')
    with open(page, 'w', encoding='utf-8') as fh:
        fh.write('<!doctype html><html><head><style>html,body{margin:0;background:transparent}'
                 'svg{display:block;width:1024px;height:1024px}</style></head><body>' + svg + '</body></html>')
    out = os.path.join(work, name + '.png')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    '--default-background-color=00000000', '--window-size=1024,1024',
                    f'--screenshot={out}', 'file://' + page], check=True, capture_output=True, timeout=60)
    return out


def resize(master, size, out):
    subprocess.run(['sips', '-z', str(size), str(size), master, '--out', out], check=True, capture_output=True)


def main():
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'public')
    with open(SOURCE, encoding='utf-8') as fh:
        svg = fh.read()
    svg = svg[svg.index('<svg'):]

    with tempfile.TemporaryDirectory() as work:
        master = render(svg, 'stgtrails', work)
        for size, name in ((180, 'apple-touch-icon.png'), (192, 'icon-192.png'), (512, 'icon-512.png')):
            resize(master, size, os.path.join(target, name))


if __name__ == '__main__':
    main()