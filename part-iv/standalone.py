#!/usr/bin/env python3
"""Export the dependency-free Part IV page as a double-clickable document."""
import html
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent
page = (root / 'index.html').read_text()
style = (root / 'flight.css').read_text()
blocks = []
exports = {}
active = set()
matcher = re.compile(r"^import \{([^}]+)\} from ['\"](\./[\w.-]+)['\"];\n", re.M)
decl = re.compile(r"^export (?=(?:const|let|var|(?:async )?function|class) (\w+))",re.M)

def install(name, entry=False):
    assert name not in active, ('cycle',name)
    if name in exports:
        return
    active.add(name)
    body=(root / name).read_text()
    names=decl.findall(body)
    def bind(dep):
        bindings={n.strip() for n in dep.group(1).split(',')}
        key=dep.group(2)[2:]
        install(key)
        assert bindings <= exports[key], (name, key, bindings)
        return f"const {{{','.join(sorted(bindings))}}}=modules[{json.dumps(key)}];\n"
    body=matcher.sub(bind, body)
    body=decl.sub('', body)
    assert not re.search(r'^\s*(import|export)\s+|</script',body,re.M|re.I),name
    exports[name]=set(names)
    blocks.append(body if entry else f"modules[{json.dumps(name)}]=(()=>{{\n{body}\nreturn {{{','.join(names)}}};\n}})();")
    active.remove(name)

install('app.mjs',True)
assert len(blocks)>8
page = page.replace('<link rel="stylesheet" href="flight.css">', '<style>\n'+style+'\n</style>')
page = page.replace('<nav class="preview-nav" aria-label="Game modes"><a href="../index.html" class="home">‹ Shipyard</a><a href="../flight.html" class="home">Fleet Combat ↗</a></nav>', '<span class="home">Local flight preview</span>')
page=page.replace('<a href="../flight.html" class="legacy-only">fleet flight</a>','fleet flight')
ship_core=(root.parent/'core.js').read_text()
assert '</script' not in ship_core.lower()
page=page.replace('<script src="../core.js"></script>', '<script>\n'+ship_core+'\n</script>')
notes=(root/'cosmos'/'NOTICES.md').read_text()
page = page.replace('</footer>', '<details><summary>Rendering credits</summary><pre style="white-space:pre-wrap;text-align:left">'+html.escape(notes)+'</pre></details></footer>')
page = page.replace('<script type="module" src="app.mjs"></script>', '<script>\n(()=>{\n"use strict";\nconst modules=Object.create(null);\n'+'\n'.join(blocks)+'\n})();\n</script>')
p=Path(sys.argv[1]);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(page)
