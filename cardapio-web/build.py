"""Gera os arquivos do cardápio web.
- index.html: página completa (para GitHub Pages / qualquer hospedagem), usa a pasta images/.
- dist/cardapio-artifact.html: versão de arquivo único (imagens embutidas).
Uso: python3 cardapio-web/build.py
"""
import base64, os, re, sys
root = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(root, 'src', 'cardapio.html'), encoding='utf-8').read()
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
if len(sys.argv) > 1:
    open(sys.argv[1], 'w', encoding='utf-8').write(single)
    print('single-file ->', sys.argv[1], len(single) // 1024, 'KB')
print('index.html ok')
