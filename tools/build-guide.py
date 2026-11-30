# Builds the illustrated controls panel (#guides) for play/index.html. Re-run after editing.
import re, sys
root = sys.argv[1]

def thumb(path, kind='drag', extra=''):
    """120x84 screen thumbnail: faint reticle, press ring, animated trail and cursor."""
    base = ('<svg class="move-art" viewBox="0 0 120 84" aria-hidden="true">'
            '<rect class="scr" x="1" y="1" width="118" height="82" rx="5"/>'
            '<path class="ret" d="M60 38v8M56 42h8"/>')
    if kind == 'tap':
        body = ('<circle class="press tap-ring" cx="60" cy="42" r="6"/>'
                '<circle class="cursor tap-dot" cx="60" cy="42" r="3.6"/>')
    else:
        start = re.match(r'M\s*([\d.]+)[ ,]([\d.]+)', path).groups()
        body = (f'<path class="ghost" d="{path}" marker-end="url(#guide-arrow)"/>'
                f'<circle class="origin" cx="{start[0]}" cy="{start[1]}" r="2.6"/>'
                f'<path class="trail" pathLength="1" d="{path}"/>'
                f'<circle class="press" cx="{start[0]}" cy="{start[1]}" r="5"/>'
                f'<circle class="cursor" r="3.6" style="offset-path:path(\'{path}\')"/>')
    return base + extra + body + '</svg>'

moves = [
    ('tap', '', '클릭', '드라이브', '어디서든 · 직선으로 빠르게', '네트 앞이면 헤어핀'),
    ('drag', 'M36 42H90', '좌·우로 끌기', '좌·우 드라이브', '끈 방향으로 코스', '네트 앞이면 크로스 헤어핀'),
    ('drag', 'M60 20V44', '아래로 짧게', '드롭', '높은 콕 1.55m↑ · 파워 60% 미만', '네트를 스치듯 넘어 1~2m'),
    ('drag', 'M60 10V74', '아래로 길게', '스매시', '높은 콕 2.0m↑ · 파워 60%↑', '1.55~2.0m면 공격 드라이브'),
    ('drag', 'M40 12L82 72', '사선 아래로', '대각 스매시', '사선 각도 = 코스', '드롭도 사선으로 코스 조절'),
    ('drag', 'M60 72V12', '위로 끌기', '클리어', '높은 콕 · 길수록 높고 깊게', '낮은 콕: 길게 언더 · 짧게 수비 커트'),
    ('drag', 'M34 50A26 26 0 0 1 86 50', '부드러운 반원', '커트', '타점 1.25m↑ 공격 커트', '아래는 수비 커트 · 반원 크기 = 세기'),
]
rows = ''.join(
    f'<li>{thumb(p, k)}<div class="move-copy"><b class="gesture">{g}</b><strong>{shot}</strong>'
    f'<span>{cond}</span><small>{note}</small></div></li>'
    for k, p, g, shot, cond, note in moves)

serve = (f'<li>{thumb("M60 70V20")}<div class="move-copy"><b class="gesture">서브</b><strong>클릭 쇼트 · 위로 롱</strong>'
         '<span>대각선 서비스 코트로</span><small>위로 끈 길이 = 롱 서브 깊이</small></div></li>')

keys = ('<div class="keys">'
        '<div class="keyset"><span class="cap blank"></span><kbd class="cap">W</kbd><span class="cap blank"></span>'
        '<kbd class="cap">A</kbd><kbd class="cap">S</kbd><kbd class="cap">D</kbd><em>이동</em></div>'
        '<div class="keyset"><kbd class="cap wide">SPACE</kbd><em>점프</em></div>'
        '<div class="keyset"><kbd class="cap">F</kbd><em>콕 보기</em></div>'
        '<div class="keyset"><kbd class="cap">ESC</kbd><em>메뉴</em></div>'
        '<div class="keyset mouse-key"><svg class="mouse-art" viewBox="0 0 64 84" aria-hidden="true">'
        '<rect class="body" x="8" y="6" width="48" height="72" rx="24"/><path class="seam" d="M32 6v30M8 36h48"/>'
        '<path class="btn left" d="M10 34V30a22 22 0 0 1 21-22v26z"/><path class="btn right" d="M54 34V30A22 22 0 0 0 33 8v26z"/>'
        '</svg><em><b class="l">좌</b> 백핸드 · <b class="r">우</b> 포핸드</em></div>'
        '</div>')

steps = ('<ol class="steps">'
         '<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/>'
         '<path class="ghost" d="M22 34H98"/><path class="trail" pathLength="1" d="M22 34H98"/><circle class="press" cx="22" cy="34" r="5"/>'
         '<circle class="cursor" r="3.6" style="offset-path:path(\'M22 34H98\')"/>'
         '<rect class="bar-bg" x="22" y="56" width="76" height="7" rx="2"/><rect class="bar" x="22" y="56" width="76" height="7" rx="2"/>'
         '<text x="22" y="76">0%</text><text x="98" y="76" text-anchor="end">100%</text></svg>'
         '<div><b>① 누르고 끌기</b><span>끈 <em>길이</em>가 파워입니다. 약 120px이면 100%. 화면 아래 게이지에 예상 구질이 뜹니다.</span></div></li>'
         '<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/>'
         '<circle class="target" cx="60" cy="40" r="20"/><circle class="grow" cx="60" cy="40" r="20"/>'
         '<text class="go" x="60" y="77" text-anchor="middle">놓기!</text></svg>'
         '<div><b>② 원이 겹칠 때 놓기</b><span>안쪽 원이 바깥 원과 같아지는 순간이 정타입니다. 이르거나 늦으면 약해집니다.</span></div></li>'
         '<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/>'
         '<path class="ret" d="M60 34v16M52 42h16"/><circle class="bird near" cx="64" cy="38" r="3.4"/>'
         '<rect class="chip sharp" x="45" y="50" width="30" height="13" rx="2"/><text class="chip-t" x="60" y="60" text-anchor="middle">0.1m</text>'
         '<circle class="bird far" cx="100" cy="16" r="3.4"/><text class="far-t" x="100" y="32" text-anchor="middle">0.9m</text></svg>'
         '<div><b>③ 콕을 화면 중앙에</b><span>조준점 아래 숫자는 시선 중심선에서 콕이 벗어난 거리입니다. <em>0m</em>에 가까울수록 임팩트가 가장 셉니다.</span></div></li>'
         '</ol>')

read = ('<p class="guide-note">'
        '내가 받아친 콕은 처음 2m에 타이밍과 조준 정확도를 색으로 표시합니다. 초록은 정타, 주황은 보통, 빨강은 빗맞은 타구입니다.</p><p class="guide-note">'
        '스윙할 때는 시선이 천천히 따라갑니다. 콕이 떠난 뒤 평소 마우스 감도로 서서히 돌아옵니다.</p>')

defs = ('<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'
        '<marker id="guide-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">'
        '<path d="M0 0L10 5L0 10z" fill="#8fa7ad"/></marker></defs></svg>')
html = ('<div id="guides" hidden>' + defs +
        '<h3 class="guide-h">기본 조작</h3>' + keys +
        '<h3 class="guide-h">스윙은 3단계</h3>' + steps +
        '<h3 class="guide-h">타구표 <small>방향 · 길이 · 콕 높이로 결정</small></h3><ul class="moves">' + rows + serve + '</ul>' +
        read + '</div>')

p = root + '/play/index.html'
s = open(p, encoding='utf8').read()
new, n = re.subn(r'<div id="guides" hidden>.*?</div>(\s*<div id="tier-view")', lambda m: html + m.group(1), s, count=1, flags=re.S)
assert n == 1, 'guides block not found'
open(p, 'w', encoding='utf8', newline='\n').write(new)
print('guides html', len(html), 'bytes')
