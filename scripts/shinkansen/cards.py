"""Original vector illustrations; no operator photographs, logos, or third-party art."""
from pathlib import Path
from xml.sax.saxutils import escape
ROOT=Path(__file__).resolve().parents[2]
for code,body,roof,belt,accent,cab,tip in [('BX','#eef2f6','#e8eef5','#283f91','#31599d','N700S',355),('NX','#bac2c7','#098f78','#ad316e','#198c80','E5',312),('NXV','#dfdaca','#196297','#b56c49','#256495','E7',398)]:
  v=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 500" role="img" aria-label="{cab} original rolling-stock illustration">', '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#092031"/><stop offset="1" stop-color="#42627b"/></linearGradient><linearGradient id="metal" x2=".65" y2="1">',f'<stop stop-color="#ffffff"/><stop offset=".5" stop-color="{body}"/><stop offset="1" stop-color="#798993"/></linearGradient></defs>', '<path fill="url(#sky)" d="M0 0h900v500H0z"/><path fill="#172b39" d="M0 330l900-110v280H0z"/><g stroke="#62727a" stroke-width="5"><path d="M0 388l900-136M0 410l900-149"/></g>','<path opacity=".24" d="M46 394L862 238l-15 36L97 426z"/>',f'<path fill="url(#metal)" d="M68 355 Q102 328 180 310 Q{tip} 190 {tip+93} 184L860 131l2 100-520 143q-98 40-250 14-43-9-24-33z"/>',f'<path fill="{roof}" d="M83 343 Q128 314 180 310 Q{tip} 190 {tip+93} 184L860 131v34L{tip+93} 225Q{tip+20} 236 202 319z"/>',f'<path fill="#1c384d" d="M{tip-145} 281Q{tip-74} 228 {tip-9} 212l54-2-22 29-87 26z"/>', f'<path fill="{belt}" d="M80 373q149 18 264-17l517-126v9L348 372q-167 42-268 11z"/>', f'<path fill="{accent}" d="M218 375l638-152v3L223 380z"/>','<g fill="#293e4a">']
  for k in range(23):
    x=tip+67+(850-tip-67)*k/23;y=231-(x-tip-67)*.16;scale=1-(x-tip-67)/1100
    v.append(f'<path d="M{x:.1f} {y:.1f}l{12*scale:.1f} -2v{23*scale:.1f}l{-12*scale:.1f} 3z"/>')
  v+=['</g><path d="M100 349l42-9-7 8-31 9z" fill="#fcf8d3"/>','<path d="M89 360q32 8 64 2" stroke="#9aa7aa" fill="none"/>','</svg>']
  f=ROOT/'public/art/shinkansen'/(code+'.svg');f.parent.mkdir(exist_ok=True,parents=True);f.write_text(''.join(v)+'\n')

