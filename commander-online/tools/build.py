import sys,re
src,out=sys.argv[1],sys.argv[2]
h=open(src,encoding='utf-8').read()
css=open('client/online.css',encoding='utf-8').read(); js=open('client/online.js',encoding='utf-8').read()
assert 'id="onl-css"' not in h, 'already patched'
h=h.replace('</head>','<style id="onl-css">\n'+css+'\n</style>\n</head>',1)
i=h.rfind('</body>'); assert i>0
h=h[:i]+'<script id="onl-js">\n'+js.replace('</script>','<\\/script>')+'\n</script>\n'+h[i:]
import os; os.makedirs(os.path.dirname(out),exist_ok=True); open(out,'w',encoding='utf-8').write(h); print('written',len(h))
