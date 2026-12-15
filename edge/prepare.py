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
    if not image.is_file():
        raise SystemExit('Expected GADDA Pro image missing from tracked assets.')
    preview = stage / 'edge-preview/gadda-pro'
    preview.mkdir(parents=True)
    campaign = edge / 'campaign-assets'
    html = (edge / 'landing.template.html').read_text()
    script = (edge / 'campaign.js').read_text()
    snapshot = json.loads((edge / 'price-snapshot.json').read_text())
    if len(snapshot['lines']) != 96:
        raise SystemExit('Expected 96 verified standard configurations.')
    buy_script = (edge / 'purchase.js').read_text().replace('{{PRICEJSON}}', json.dumps(snapshot, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c'))
    script += '\n' + buy_script
    default_price = next(x['unitPrice'] for x in snapshot['lines'] if x['size'] == 'Queen 75 × 60 in' and x['height'] == '6 inch' and x['variant'] == '32D HR foam')
    def rupees(n):
        s = str(n)
        return '₹' + (s if len(s) <= 3 else ','.join([s[:-3][::-1][i:i+2][::-1] for i in range(0,len(s)-3,2)][::-1] + [s[-3:]]))
    html = html.replace('{{FROMPRICE}}', rupees(min(x['unitPrice'] for x in snapshot['lines']))).replace('{{QUEENPRICE}}', rupees(default_price))

    if '</script' in script.lower():
        raise SystemExit('Unsafe inline script terminator.')
    script_hash = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode('ascii')
    html = html.replace('{{SCRIPT}}', script)
    hero_data = (campaign / 'hero.webp').read_bytes()
    hero_name = 'hero-' + hashlib.sha256(hero_data).hexdigest()[:20] + '.webp'
    (preview / hero_name).write_bytes(hero_data)
    html = html.replace('{{HERO}}', '/edge-preview/gadda-pro/' + hero_name)
    html = html.replace('{{PRODUCT}}', base64.b64encode(image.read_bytes()).decode('ascii'))
    for marker, name in [('FIGHT', 'fight'), ('ALARM', 'alarm'), ('LIGHTS', 'lights-out')]:
        data = (campaign / (name + '.webp')).read_bytes()
        filename = name + '-' + hashlib.sha256(data).hexdigest()[:20] + '.webp'
        (preview / filename).write_bytes(data)
        html = html.replace('{{' + marker + '}}', '/edge-preview/gadda-pro/' + filename)
    if re.search(r'\{\{[A-Z]+\}\}', html):
        raise SystemExit('Unresolved campaign template marker.')
    shutil.copyfile(campaign / 'og-gadda-pro.jpg', preview / 'og-gadda-pro.jpg')
    # GADDA_DREAMSCAPE_V4
    for wallpaper in ('dream-earth.jpg', 'dream-saturn.jpg'):
        shutil.copyfile(campaign / wallpaper, preview / wallpaper)
    (preview / 'index.html').write_text(html, encoding='utf-8')
    print('Campaign initial HTML:', len(html.encode('utf-8')), 'bytes (before compression)')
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
    headers = f"""/*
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
  Content-Security-Policy: default-src 'none'; img-src 'self' data: https://challenges.cloudflare.com https://www.facebook.com https://connect.facebook.net; style-src 'unsafe-inline'; script-src 'sha256-{script_hash}' https://challenges.cloudflare.com https://connect.facebook.net; connect-src 'self' https://challenges.cloudflare.com https://www.facebook.com https://connect.facebook.net; frame-src https://challenges.cloudflare.com; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'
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
