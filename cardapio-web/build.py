"""Gera os arquivos do cardápio web.
- index.html: página completa (para GitHub Pages / qualquer hospedagem), usa a pasta images/.
- dist/cardapio-artifact.html: versão de arquivo único (imagens embutidas).
Uso: python3 cardapio-web/build.py
"""
import base64, os, re, sys
root = os.path.dirname(os.path.abspath(__file__))
import json, html as H
src = open(os.path.join(root, 'src', 'cardapio.html'), encoding='utf-8').read()

# ---- Textos legais: a fonte única é ../legal (o app usa os mesmos arquivos) ----
legal_dir = os.path.join(root, '..', 'legal')
textos = json.load(open(os.path.join(legal_dir, 'textos.json'), encoding='utf-8'))
empresa = json.load(open(os.path.join(legal_dir, 'empresa.json'), encoding='utf-8'))
empresa.pop('_leia', None)
legal_js = json.dumps({'termos': textos['termos']['versao'], 'privacidade': textos['privacidade']['versao'], 'empresa': empresa}, ensure_ascii=False)
src = re.sub(r'/\*LEGAL\*/.*?/\*FIM\*/', lambda m: '/*LEGAL*/' + legal_js + '/*FIM*/', src, flags=re.S)
faltando = [k for k, v in empresa.items() if not str(v).strip() or 'falta' in str(v)]
if faltando:
    print('ATENÇÃO: dados da empresa a preencher em legal/empresa.json:', ', '.join(faltando))

def fill(t):
    return re.sub(r'\{\{(\w+)\}\}', lambda m: (empresa.get(m.group(1)) or '').strip() or '[a preencher]', t)

NAV = [('termos', 'Termos de uso'), ('privacidade', 'Política de privacidade'), ('trocas', 'Trocas e arrependimento'), ('empresa', 'Dados da empresa')]
def legal_page(doc_id):
    d = textos[doc_id]
    body = ''.join(
        '<section><h2>%s</h2>%s%s%s</section>' % (
            H.escape(sec['t']),
            ''.join('<p>%s</p>' % H.escape(fill(x)) for x in sec.get('p', [])),
            ('<ul>%s</ul>' % ''.join('<li>%s</li>' % H.escape(fill(x)) for x in sec['l'])) if sec.get('l') else '',
            ''.join('<p>%s</p>' % H.escape(fill(x)) for x in sec.get('p2', [])))
        for sec in d['secoes'])
    nav = ' · '.join('<a href="%s.html"%s>%s</a>' % (i, ' aria-current="page"' if i == doc_id else '', n) for i, n in NAV)
    return ('<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s · ClubGraf</title>\n<link rel="icon" href="images/logo-ig.png">\n<link rel="stylesheet" href="fonts/fonts.css">\n'
            '<style>body{margin:0;font:16px/1.6 Inter,system-ui,sans-serif;color:#0B1433;background:#F3F5FA}main{max-width:760px;margin:0 auto;padding:24px 20px 60px}'
            'header{background:#0B1433;color:#fff;padding:20px}header a{color:#fff;font-weight:700}h1{font-family:"Bricolage Grotesque",Inter,sans-serif;font-size:30px;margin:8px 0 4px}'
            '.meta{color:#5E6684;font-size:14px}section{background:#fff;border-radius:16px;padding:16px 20px;margin-top:14px}h2{font-size:18px;margin:0 0 8px}'
            'a{color:#1F4BFF}nav{margin-top:28px;font-size:14px}[aria-current]{font-weight:800;color:#0B1433}</style>\n</head>\n<body>\n'
            '<header><a href="index.html">‹ Voltar ao cardápio</a></header>\n<main>\n<h1>%s</h1>\n<p class="meta">Versão %s · atualizada em %s</p>\n<p>%s</p>\n%s\n<nav aria-label="Documentos legais">%s</nav>\n</main>\n</body>\n</html>\n'
            ) % (H.escape(d['titulo']), H.escape(d['titulo']), d['versao'], d['atualizado'], H.escape(d['resumo']), body, nav)
for doc_id, _ in NAV:
    open(os.path.join(root, doc_id + '.html'), 'w', encoding='utf-8').write(legal_page(doc_id))
page = ('<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n'
        '</head>\n<body>\n' + src + '\n</body>\n</html>\n')
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(page)
def inline(m):
    name = m.group(1)
    data = open(os.path.join(root, 'images', name), 'rb').read()
    mime = 'image/png' if name.endswith('.png') else 'image/jpeg'
    return 'data:%s;base64,%s' % (mime, base64.b64encode(data).decode())
single = re.sub(r"images/([\w-]+\.(?:jpg|png))", inline, src)
# Versão de arquivo único: fontes embutidas em vez do arquivo fonts/fonts.css.
fcss = open(os.path.join(root, 'fonts', 'fonts.css'), encoding='utf-8').read()
fcss = re.sub(r'url\(([\w.-]+\.woff2)\)', lambda m: 'url(data:font/woff2;base64,%s)' % base64.b64encode(open(os.path.join(root, 'fonts', m.group(1)), 'rb').read()).decode(), fcss)
single = single.replace('<link rel="stylesheet" href="fonts/fonts.css">', '<style>' + fcss + '</style>')
# No arquivo único os links legais apontam para o site publicado.
site = empresa.get('site', '').rstrip('/') + '/'
single = re.sub(r'href="(termos|privacidade|trocas|empresa)\.html"', lambda m: 'href="%s%s.html"' % (site, m.group(1)), single)
if len(sys.argv) > 1:
    open(sys.argv[1], 'w', encoding='utf-8').write(single)
    print('single-file ->', sys.argv[1], len(single) // 1024, 'KB')
print('index.html ok')
