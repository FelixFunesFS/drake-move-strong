"""Render authentic 1200×630 editorial cards. No AI calls or runtime dependencies.

python3 scripts/render_og.py [--path /coaching] [--upload]
For --upload, first run `lovable auth-session --json --self` separately.
Needs the existing local preview and Python Playwright, Pillow, requests.
"""
import argparse
import asyncio
import base64
import hashlib
import html
import json
import re
from sync_og_metadata import sync_metadata
from pathlib import Path
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

import requests
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / 'public/og'
SITE = 'https://www.drake.fitness'
BASE = 'http://localhost:8080'
CAMPAIGNS = ['/new-year', '/ruckathon', '/community-class']
# Seven harmonised styles; each page family gets its own composition.
STYLES = {'kinetic':['/','/intro','/try-free-charleston','/new-year'], 'editorial':['/about','/coaching','/success-stories','/insights'],
  'frame':['/pricing','/contact','/faq','/privacy','/terms','/accessibility'], 'spec-style':['/schedule','/strength-training-charleston','/west-ashley-fitness'],
  'grit':['/ruckathon','/community-class'], 'blueprint':['/low-impact-fitness-charleston']}


def style_for(path, post, portal):
    if portal: return 'identity'
    if post: return 'blueprint'
    return next((name for name, paths in STYLES.items() if path in paths), 'kinetic')
PORTALS = json.loads((ROOT / 'src/data/portal-og.json').read_text())


def filename(path):
    return ('home' if path == '/' else path.strip('/').replace('/', '--')) + '.jpg'


def data_uri(data, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(data).decode()


def fonts():
    css = requests.get('https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600&family=Oswald:wght@600;700', timeout=30)
    css.raise_for_status()
    text = css.text
    for url in set(re.findall(r'url\((https://[^)]+)\)', text)):
        response = requests.get(url, timeout=30)
        response.raise_for_status()
        text = text.replace(url, data_uri(response.content, 'font/woff2'))
    kamikaze = data_uri((ROOT / 'scripts/fonts/kamikaze.ttf').read_bytes(), 'font/ttf')
    return text + "@font-face{font-family:Kamikaze;src:url(" + kamikaze + ") format('truetype');font-display:block}"


async def inspect_page(page, path):
    await page.goto(BASE + path, wait_until='domcontentloaded')
    await page.locator('h1').first.wait_for()
    await page.wait_for_function("document.querySelector('meta[name=description]') && Array.from(document.images).filter(i => i.getBoundingClientRect().top < 1000).every(i => i.complete)")
    return await page.evaluate(r'''() => {
      const heading = document.querySelector('h1');
      const images = Array.from(document.images).filter(i => {
        const r = i.getBoundingClientRect();
        return i.naturalWidth > 300 && r.width > 300 && r.height > 140 && r.top < 1000 && !/logo/i.test(i.src);
      }).sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      const image = images[0];
      const background = Array.from(document.querySelectorAll('main *, section *, [role=main] *')).find(el => {
        const r=el.getBoundingClientRect();
        return r.width>300 && r.height>140 && r.top<1000 && /url\(/.test(getComputedStyle(el).backgroundImage);
      });
      const backgroundUrl = background && getComputedStyle(background).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
      const hero = heading.closest('section');
      const subtitle = hero && Array.from(hero.querySelectorAll('p')).map(p=>p.innerText.trim()).find(t=>t.length>40 && t.length<220);
      return {title:heading.innerText.replace(/\\s+/g,' ').trim(),
        description:document.querySelector('meta[name=description]').content,
        subtitle, source:backgroundUrl || image?.currentSrc, position:image ? getComputedStyle(image).objectPosition : 'center'};
    }''')


async def upload(page, entries):
    # The browser's origin-scoped session is used by the normal client. No token is exported.
    for entry in entries:
        content = base64.b64encode((OUTPUT / entry['filename']).read_bytes()).decode()
        result = await page.evaluate('''async ({entry, content}) => {
          const {supabase} = await import('/src/integrations/supabase/client.ts');
          const {data:{session}} = await supabase.auth.getSession();
          if (!session) throw new Error('A signed-in admin session is required');
          const bytes = Uint8Array.from(atob(content), c => c.charCodeAt(0));
          const name = 'editorial/' + entry.filename.replace('.jpg', '-' + entry.sha256.slice(0,12) + '.jpg');
          const {error:storageError} = await supabase.storage.from('og-images').upload(name, bytes, {contentType:'image/jpeg',upsert:true,cacheControl:'31536000'});
          if (storageError) throw new Error(storageError.message);
          const {error:dbError} = await supabase.from('page_og_images').upsert({path:entry.path,image_filename:name,source_description:'Editorial hero composition · '+entry.title},{onConflict:'path'});
          if (dbError) throw new Error(dbError.message);
          return supabase.storage.from('og-images').getPublicUrl(name).data.publicUrl;
        }''', {'entry':entry,'content':content})
        entry['imageUrl'] = result
        print('Registered:', entry['path'])


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--path', action='append', help='Regenerate selected public paths only')
    parser.add_argument('--upload', action='store_true')
    parser.add_argument('--register-only', action='store_true', help='Upload the already reviewed images without re-rendering')
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    routes = [urlparse(node.text).path for node in ET.parse(ROOT / 'public/sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    template = (ROOT / 'scripts/og-card.html').read_text()
    css = (ROOT / 'src/index.css').read_text()
    tokens = '\n'.join(re.findall(r'--(?:drake-[\w-]+|primary-foreground):[^;]+;', css.split('.dark')[0]))
    font_css = '' if args.register_only else fonts()
    entries = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        if args.upload:
            from lovable_playwright_defaults import signed_in_context
            context = await signed_in_context(browser)
        else:
            context = await browser.new_context()
        page = await context.new_page()
        await page.goto(BASE, wait_until='domcontentloaded')
        blogs = await page.evaluate('''async () => {
          const {supabase} = await import('/src/integrations/supabase/client.ts');
          const {data,error} = await supabase.from('blog_posts').select('slug,title,excerpt,category').eq('is_active',true);
          if(error) throw new Error(error.message); return data;
        }''')
        blog_map = {'/insights/' + post['slug']: post for post in blogs}
        routes = list(dict.fromkeys([r for r in routes if not r.startswith('/insights/')] + CAMPAIGNS + list(blog_map)))
        routes += [portal['path'] for portal in PORTALS]
        selected = args.path or routes
        if any(path not in routes for path in selected):
            raise ValueError('Only public pages, active Insights and curated portal cards can be rendered')
        render_context = await browser.new_context(viewport={'width':1200,'height':630}, device_scale_factor=2)
        card = await render_context.new_page()
        if args.register_only:
            entries = json.loads((OUTPUT / 'manifest.json').read_text())
            if args.path:
                entries = [entry for entry in entries if entry['path'] in args.path]
            selected = []
        for path in selected:
            portal = next((item for item in PORTALS if item['path'] == path), None)
            # Never navigate to or capture a private page for a public share card.
            info = ({**portal, 'source': BASE + '/src/assets/' + portal['photo']} if portal else await inspect_page(page, path))
            if not info['source']:
                # Text-only FAQ/legal pages borrow the authentic public home hero.
                info['source'] = BASE + '/src/assets/hero-group-turkish-getup.jpg'
            source = await context.request.get(info['source'])
            if not source.ok:
                raise RuntimeError('Hero image unavailable for ' + path)
            image = data_uri(await source.body(), source.headers.get('content-type','image/jpeg'))
            post = blog_map.get(path)
            title = post['title'] if post else info['title']
            subtitle = 'Movement science. Practical coaching. A stronger life.' if post else (info.get('subtitle') or info['description'])
            if path == '/':
                subtitle = 'Try 2 classes free — small-group strength and mobility coaching in West Ashley.'
            if len(subtitle) > 115:
                subtitle = subtitle[:112].rsplit(' ',1)[0].rstrip('.,;') + '.'
            category = 'Insights / ' + post['category'] if post else ('Charleston, SC' if path == '/' else path.strip('/').replace('-',' '))
            if len(category) > 30:
                category = 'Charleston · Training'
            replacements = {'TOKENS':tokens,'FONTS':font_css,'PHOTO':image,
                'POSITION': 'center 35%', 'CATEGORY':html.escape(category),
                'KICKER':portal['category'] if portal else ('Drake Fitness Insights' if post else 'Strength & mobility · West Ashley'),
                'TITLE':re.sub(r'(\S+)$', r'<em>\1</em>', html.escape(title)),
                'VARIANT':style_for(path, post, portal),
                'WATERMARK':html.escape(('Insights' if post else 'Members' if portal else (path.strip('/').split('/')[0].replace('-',' ') or 'Strong'))[:12]),'SUBTITLE':html.escape(subtitle)}
            markup = template
            for key,value in replacements.items():
                markup = markup.replace('__'+key+'__',value)
            await card.set_content(markup,wait_until='load')
            await card.evaluate('document.fonts.ready')
            # Fit every complete headline rather than truncating or hiding overflow.
            size = await card.evaluate('''() => {
              const h=document.querySelector('h1'); let size=parseFloat(getComputedStyle(h).fontSize);
              const max=parseFloat(getComputedStyle(document.querySelector('.cover')).getPropertyValue('--hmax'));
              while((h.offsetHeight>max || h.scrollWidth>h.clientWidth) && size>36) { size-=2; h.style.fontSize=size+'px'; }
              if(h.offsetHeight>max || h.scrollWidth>h.clientWidth) throw new Error('Headline does not fit');
              return size;
            }''')
            screenshot = await card.locator('.cover').screenshot()
            import io
            file = OUTPUT / filename(path)
            Image.open(io.BytesIO(screenshot)).convert('RGB').resize((1200,630),Image.Resampling.LANCZOS).save(file,quality=88,optimize=True)
            if file.stat().st_size > 400000:
                raise RuntimeError('Share image exceeds size budget: '+path)
            entries.append({'path':path,'title':title,'description':info['description'],'filename':file.name,
                'imageUrl':'/og/'+file.name,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'fontSize':size,
                **({'noindex': True} if portal else {})})
            print('Rendered:',path, str(file.stat().st_size//1024)+' KB')
        if args.upload:
            await upload(page, entries)
        await browser.close()
    manifest = OUTPUT / 'manifest.json'
    old = json.loads(manifest.read_text()) if manifest.exists() else []
    paths = {entry['path'] for entry in entries}
    merged = [entry for entry in old if entry['path'] not in paths] + entries
    manifest.write_text(json.dumps(sorted(merged,key=lambda e:e['path']),ensure_ascii=False,indent=2)+'\n')
    (ROOT / 'src/data/editorial-og.json').write_text(manifest.read_text())
    shared = ROOT / 'supabase/functions/_shared/editorialOg.ts'
    shared.write_text('// Generated by scripts/render_og.py; do not hand-edit.\nexport const editorialOg = '+json.dumps(merged,ensure_ascii=False,indent=2)+';\n')
    sync_metadata(ROOT)
    print('Complete:',len(entries),'cards. Registry:',manifest.relative_to(ROOT))


if __name__ == '__main__':
    asyncio.run(main())