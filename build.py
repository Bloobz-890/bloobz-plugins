#!/usr/bin/env python3
"""Copy lib/extractors.js, hls.js, xtra.js and dl.js into every plugin that has their markers."""
import re, glob
ext = open('lib/extractors.js').read().strip()
hls = open('lib/hls.js').read().strip()
xtra = open('lib/xtra.js').read().strip()
dl = open('lib/dl.js').read().strip()
dom = open('lib/dom.js').read().strip()
for p in glob.glob('plugins/*.js'):
    s = open(p).read()
    s = re.sub(r'/\*XTRA-START\*/.*?/\*XTRA-END\*/', lambda m: '/*XTRA-START*/\n' + xtra + '\n/*XTRA-END*/', s, flags=re.S)
    s = re.sub(r'/\*DL-START\*/.*?/\*DL-END\*/', lambda m: '/*DL-START*/\n' + dl + '\n/*DL-END*/', s, flags=re.S)
    s = re.sub(r'/\*DOM-START\*/.*?/\*DOM-END\*/', lambda m: '/*DOM-START*/\n' + dom + '\n/*DOM-END*/', s, flags=re.S)
    if '/*EXT-START*/' not in s:
        open(p, 'w').write(s); continue
    s = re.sub(r'/\*HLS-START\*/.*?/\*HLS-END\*/', lambda m: '/*HLS-START*/\n' + hls + '\n/*HLS-END*/', s, flags=re.S)
    s = re.sub(r'/\*EXT-START\*/.*?/\*EXT-END\*/', lambda m: '/*EXT-START*/\n' + ext + '\n/*EXT-END*/', s, flags=re.S)
    open(p, 'w').write(s); print('updated', p)
