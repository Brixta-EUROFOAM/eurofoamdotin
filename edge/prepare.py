import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

edge = Path(__file__).resolve().parent
root = edge.parent
parser = argparse.ArgumentParser()
parser.add_argument('--next-static', type=Path,
    help='Optional .next/static directory extracted from the exact deployed storefront image')
args = parser.parse_args()
products = root / 'public/products/_optimized'
if not products.is_dir():
    raise SystemExit('Missing optimized product images.')
paths = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z',
    'public/products/_optimized']).decode().split('\0')
routes = ['gadda.store/products/_optimized/*', 'gadda.store/edge-preview/*']
with tempfile.TemporaryDirectory(dir=edge) as temp:
    stage = Path(temp) / 'dist'
    stage.mkdir()
    dest = stage / 'products/_optimized'
    dest.mkdir(parents=True)
    for entry in filter(None, paths):
        src = root / entry
        if src.parent != products or src.is_symlink() or not src.is_file():
            raise SystemExit('Unexpected optimized asset: ' + entry)
        match = re.fullmatch(r'([a-f0-9]{20})-([0-9]+)\.webp', src.name)
        if not match or hashlib.sha256(src.read_bytes()).hexdigest()[:20] != match[1]:
            raise SystemExit('Content hash mismatch: ' + entry)
        shutil.copyfile(src, dest / src.name)
    if not any(dest.iterdir()):
        raise SystemExit('No tracked optimized product assets. Commit V2 first.')
    image = dest / 'ead12e0609138134ba97-768.webp'
    html = (edge / 'landing.template.html').read_text()
    html = html.replace('{{IMAGE}}', base64.b64encode(image.read_bytes()).decode('ascii'))
    preview = stage / 'edge-preview/gadda-pro'
    preview.mkdir(parents=True)
    (preview / 'index.html').write_text(html)
    if args.next_static:
        source = args.next_static.expanduser().resolve()
        if not (source / 'chunks').is_dir():
            raise SystemExit('Expected a production .next/static directory.')
        # Never copy .next/server, source maps, symlinks, .env or server code.
        for item in source.rglob('*'):
            if item.is_symlink():
                raise SystemExit('Unexpected symlink in Next static directory.')
            if not item.is_file() or item.suffix.lower() not in {
                '.js', '.css', '.woff', '.woff2', '.ttf', '.otf', '.webp',
                '.png', '.jpg', '.jpeg', '.svg', '.avif', '.ico', '.gif', '.json'
            }:
                continue
            if any(part.startswith('.') for part in item.relative_to(source).parts):
                continue
            out = stage / '_next/static' / item.relative_to(source)
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(item, out)
        routes.append('gadda.store/_next/static/*')
    headers = """/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  X-Gadda-Delivery: edge-static
/products/_optimized/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/edge-preview/*
  ! Cache-Control
  Cache-Control: public, max-age=60
  X-Robots-Tag: noindex, nofollow
  Content-Security-Policy: default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
"""
    if args.next_static:
        headers += '/_next/static/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n'
    (stage / '_headers').write_text(headers)
    assets = [p for p in stage.rglob('*') if p.is_file() and p.name != '_headers']
    if len(assets) > 20000 or any(p.stat().st_size > 25*1024*1024 for p in assets):
        raise SystemExit('STOP: Workers Free asset limit exceeded.')
    config = {
        'name': 'gadda-store-edge', 'main': './worker.mjs',
        'compatibility_date': '2026-12-12', 'workers_dev': False,
        'preview_urls': False,
        'routes': [{'pattern': p, 'zone_name': 'gadda.store'} for p in routes],
        'assets': {'directory': './dist', 'run_worker_first': False,
                   'not_found_handling': 'none', 'html_handling': 'auto-trailing-slash'}
    }
    output = edge / 'dist'
    if output.is_symlink():
        raise SystemExit('Unexpected edge/dist symlink.')
    if output.exists():
        shutil.rmtree(output)
    shutil.move(str(stage), str(output))
    (edge / 'wrangler.generated.json').write_text(json.dumps(config, indent=2) + '\n')
    print('Prepared', len(assets), 'public assets;', round(sum(p.stat().st_size for p in output.rglob('*') if p.is_file()) / 1048576, 2), 'MiB.')
    print('Routes:', *routes, sep='\n  ')
    print('No APIs, database files, secrets, or private HTML exported.')
