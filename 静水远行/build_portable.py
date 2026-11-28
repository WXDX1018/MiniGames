"""Build the portable V4 HTML with its own music, artwork and transitions."""
from pathlib import Path
from base64 import b64encode
import mimetypes

folder = Path(__file__).resolve().parent
page = (folder / 'stillwater.html').read_text(encoding='utf8')
transition = (folder.parent / 'common/page-transition.js').read_text(encoding='utf8')
# The shared script's usage examples contain literal closing script tags.
transition = transition.replace('</script>', r'<\/script>')
page = page.replace('<script src="../common/page-transition.js"></script>', '<script>\n' + transition + '\n</script>')
for asset in ['birch-inlet.jpg', 'species.jpg', 'shores.jpg', '雾湾晨曲.wav']:
    mime = mimetypes.guess_type(asset)[0] or 'application/octet-stream'
    encoded = b64encode((folder / asset).read_bytes()).decode('ascii')
    page = page.replace(asset, 'data:' + mime + ';base64,' + encoded)
(folder / 'index.html').write_text(page, encoding='utf8')
