# Portrait (-tall) versions of the facility films, door pictures and inside pictures for phones held upright.
# The whole 16:9 frame is kept (scaled to the phone width) at 30% of the height; above and below it the same
# picture fills in, blurred and dimmed, with a soft edge between them. lobby/park-season.js destArt() picks them.
# usage: python tools/make-tall-media.py lobby/park <out dir> [name prefixes...]   (needs ffmpeg + Pillow)
import subprocess, sys, os
from PIL import Image
FF = 'C:/ProgramData/chocolatey/bin/ffmpeg.exe'
SRC = sys.argv[1]; OUT = sys.argv[2]; only = sys.argv[3:] 
W, H, FH = 720, 1600, 405
TOP = round(H * .30 - FH / 2)
mask = os.path.join(OUT, 'mask.png')
m = Image.new('L', (W, FH)); px = m.load(); E = 44
for y in range(FH):
    a = min(1, min(y, FH - 1 - y) / E); a = a * a * (3 - 2 * a)
    for x in range(W): px[x, y] = round(255 * a)
m.save(mask)
graph = (f"[0:v]split=2[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=sigma=26,"
         f"eq=brightness=-0.10:saturation=0.9[bg];[b]scale={W}:{FH},format=rgba[fg0];[1:v]format=gray,scale={W}:{FH}[m];"
         f"[fg0][m]alphamerge[fg];[bg][fg]overlay=0:{TOP}:shortest=1,format=yuv420p")
def run(args):
    r = subprocess.run([FF, '-v', 'error', '-y', *args], capture_output=True, text=True)
    if r.returncode: print(r.stderr); sys.exit(1)
names = sorted(os.listdir(SRC))
for n in names:
    if not (n.startswith(('arena', 'lesson', 'shop')) and (n.endswith('.mp4') or n.endswith('-0.jpg') or n.endswith('-in.jpg'))): continue
    if only and not any(n.startswith(o) for o in only): continue
    src = os.path.join(SRC, n)
    if n.endswith('.mp4'):
        out = os.path.join(OUT, n[:-4] + '-tall.mp4')
        run(['-i', src, '-loop', '1', '-i', mask, '-filter_complex', graph, '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow',
             '-crf', '25', '-r', '30', '-movflags', '+faststart', '-an', out])
    else:
        out = os.path.join(OUT, n[:-4] + '-tall.jpg') if n.endswith('-in.jpg') else os.path.join(OUT, n[:-6] + '-tall-0.jpg')
        if n.endswith('-in.jpg'): out = os.path.join(OUT, n[:-7] + '-tall-in.jpg')
        run(['-i', src, '-i', mask, '-filter_complex', graph, '-frames:v', '1', '-q:v', '3', out])
    print(os.path.getsize(out), os.path.basename(out))
