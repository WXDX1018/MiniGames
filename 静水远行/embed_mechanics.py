"""Re-embed the maintained mechanics source; no bundler or dependencies needed."""
from pathlib import Path

folder = Path(__file__).parent
page = folder / 'stillwater.html'
html = page.read_text(encoding='utf-8')
begin = html.index('// Authoring source, embedded in stillwater.html.')
end = html.index('let last=0;function frame', begin)
source = (folder / 'mechanics-source.js').read_text(encoding='utf-8')
page.write_text(html[:begin] + source + '\n' + html[end:], encoding='utf-8')
