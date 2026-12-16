import math
P=[(170,452),(240,500),(318,476),(372,404),(440,360),(522,338),(586,262),(640,196),(720,140),(800,100)]
def cr(p0,p1,p2,p3,t):
    t2,t3=t*t,t*t*t
    return tuple(0.5*((2*p1[i])+(-p0[i]+p2[i])*t+(2*p0[i]-5*p1[i]+4*p2[i]-p3[i])*t2+(-p0[i]+3*p1[i]-3*p2[i]+p3[i])*t3) for i in (0,1))
pts=[]
ext=[P[0]]+P+[P[-1]]
for i in range(1,len(ext)-2):
    for k in range(40):
        pts.append(cr(ext[i-1],ext[i],ext[i+1],ext[i+2],k/40))
pts.append(P[-1])
# arc-length resample every 2px
L=[0]
for i in range(1,len(pts)): L.append(L[-1]+math.dist(pts[i],pts[i-1]))
tot=L[-1]; S=[]; j=0
d=0
while d<=tot:
    while L[j+1]<d: j+=1
    f=(d-L[j])/(L[j+1]-L[j]); S.append((pts[j][0]+(pts[j+1][0]-pts[j][0])*f, pts[j][1]+(pts[j+1][1]-pts[j][1])*f)); d+=2
N=len(S)
def tan(i):
    a=S[max(0,i-2)]; b=S[min(N-1,i+2)]; dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy); return dx/l,dy/l
def up(i):  # normal on the side away from the corner (up-left)
    tx,ty=tan(i); n=(ty,-tx)
    if n[0]+n[1]>0: n=(-n[0],-n[1])
    return n
def width(i):
    s=i*2.0
    return 36+12*min(1,s/160)  # neck 36 -> body 48
def P2(p): return f"{p[0]:.1f},{p[1]:.1f}"
out=[]
add=out.append
RED='#D4231A'; DARK='#7A0E08'; GOLD='#E9B94A'; GOLD2='#B9851F'; ORANGE='#F08A2A'
start=14  # body starts a bit behind the head joint
# dorsal spikes
sp=[]
for i in range(start+8,N,8):
    t=tan(i); n=up(i); w=width(i)/2
    b=(S[i][0]+n[0]*w*0.9,S[i][1]+n[1]*w*0.9)
    a1=(b[0]-t[0]*7,b[1]-t[1]*7); a2=(b[0]+t[0]*7,b[1]+t[1]*7)
    tip=(b[0]+n[0]*16+t[0]*8,b[1]+n[1]*16+t[1]*8)
    sp.append(f'<path d="M{P2(a1)} Q{P2((b[0]+n[0]*8,b[1]+n[1]*8))} {P2(tip)} L{P2(a2)} Z"/>')
add(f'<g fill="{ORANGE}" stroke="{DARK}" stroke-width="1.2" stroke-linejoin="round">'+''.join(sp)+'</g>')
# legs (belly side), drawn before body so the body overlaps the hip
def leg(i, flip=1):
    t=tan(i); n=up(i); o=(-n[0],-n[1]); w=width(i)/2
    base=(S[i][0]+o[0]*w*0.6,S[i][1]+o[1]*w*0.6)
    def L2(x,y):  # x along tail-ward tangent, y outward
        x*=1.25; y*=1.25
        return (base[0]+t[0]*x+o[0]*y, base[1]+t[1]*x+o[1]*y)
    path=f'M{P2(L2(-10,0))} C{P2(L2(-14,16))} {P2(L2(-8,26))} {P2(L2(-2,32))} L{P2(L2(4,42))} L{P2(L2(14,40))} C{P2(L2(10,30))} {P2(L2(12,16))} {P2(L2(12,0))} Z'
    g=f'<path d="{path}" fill="{RED}" stroke="{DARK}" stroke-width="1.4" stroke-linejoin="round"/>'
    # elbow tuft
    g+=f'<path d="M{P2(L2(-10,18))} L{P2(L2(-22,20))} L{P2(L2(-12,24))} L{P2(L2(-20,30))} L{P2(L2(-6,28))} Z" fill="{GOLD}" stroke="{DARK}" stroke-width="1"/>'
    # claws
    for cx,cy,ex,ey in [(4,42,-4,52),(9,42,6,55),(14,40,17,51)]:
        g+=f'<path d="M{P2(L2(cx,cy))} Q{P2(L2((cx+ex)/2+2,(cy+ey)/2))} {P2(L2(ex,ey))}" fill="none" stroke="{GOLD}" stroke-width="3" stroke-linecap="round"/>'
    return g
for s in (60,175,285):
    add(leg(s))
# body outline polygon
left=[];right=[]
for i in range(start,N):
    n=up(i); w=width(i)/2
    left.append((S[i][0]+n[0]*w,S[i][1]+n[1]*w)); right.append((S[i][0]-n[0]*w,S[i][1]-n[1]*w))
poly=left+right[::-1]
add(f'<path d="M'+' L'.join(P2(p) for p in poly)+f' Z" fill="{RED}" stroke="{DARK}" stroke-width="1.8" stroke-linejoin="round"/>')
# belly band
bl=[];br=[]
for i in range(start,N):
    n=up(i); w=width(i)/2
    bl.append((S[i][0]-n[0]*w*0.15,S[i][1]-n[1]*w*0.15)); br.append((S[i][0]-n[0]*w*0.92,S[i][1]-n[1]*w*0.92))
add(f'<path d="M'+' L'.join(P2(p) for p in bl+br[::-1])+f' Z" fill="{GOLD}"/>')
rid=[]
for i in range(start+3,N,4):
    n=up(i); w=width(i)/2
    a=(S[i][0]-n[0]*w*0.15,S[i][1]-n[1]*w*0.15); b=(S[i][0]-n[0]*w*0.92,S[i][1]-n[1]*w*0.92)
    rid.append(f'M{P2(a)} L{P2(b)}')
add(f'<path d="{" ".join(rid)}" stroke="{GOLD2}" stroke-width="1.3" fill="none"/>')
# scales on the red back
sc=[]
row=0
for i in range(start+4,N,5):
    t=tan(i); n=up(i); w=width(i)/2
    for lat in ([0.7,0.3] if row%2 else [0.85,0.5,0.12]):
        c=(S[i][0]+n[0]*w*lat,S[i][1]+n[1]*w*lat)
        a=(c[0]+n[0]*4.2,c[1]+n[1]*4.2); b=(c[0]-n[0]*4.2,c[1]-n[1]*4.2); m=(c[0]+t[0]*6,c[1]+t[1]*6)
        sc.append(f'M{P2(a)} Q{P2(m)} {P2(b)}')
    row+=1
add(f'<path d="{" ".join(sc)}" stroke="#8E120B" stroke-opacity=".65" stroke-width="1.2" fill="none"/>')
# head at S[0], facing back along the spine (toward lower index)
tx,ty=tan(0); ang=math.degrees(math.atan2(-ty,-tx))
flip=' scale(1,-1)' if math.cos(math.radians(ang))<0 else ''
hx,hy=S[start]
head=f'''
<g transform="translate({hx:.1f},{hy:.1f}) rotate({ang:.1f}){flip} scale(1.3)">
  <path d="M30,-24 C22,-42 8,-52 -12,-58 M18,-40 C14,-50 18,-58 24,-62" fill="none" stroke="{GOLD}" stroke-width="6" stroke-linecap="round"/>
  <path d="M30,-24 C22,-42 8,-52 -12,-58 M18,-40 C14,-50 18,-58 24,-62" fill="none" stroke="{GOLD2}" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
  <path d="M42,-22 L26,-42 L28,-26 L8,-44 L12,-24 L-12,-36 L-2,-16 L-26,-18 L-6,-4 L-28,4 L-6,10 L-22,24 L2,18 L-4,32 L14,20 L16,30 L24,18 Z" fill="{ORANGE}" stroke="{DARK}" stroke-width="1.3" stroke-linejoin="round"/>
  <path d="M0,-18 C12,-26 30,-30 48,-27 C60,-25 68,-21 80,-19 C90,-17 98,-12 100,-6 C101,-1 95,1 87,1 L46,4 L86,11 C93,13 93,19 86,21 C66,26 38,24 18,20 L0,16 Z" fill="{RED}" stroke="{DARK}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M46,4 L87,1 L86,11 Z" fill="#4A0805"/>
  <path d="M56,2 l3,4 l3,-4 M66,1.5 l3,4 l3,-4 M76,1 l3,4 l3,-4 M60,10 l3,-4 l3,4 M72,11 l3,-4 l3,4" fill="#fff" stroke="none"/>
  <path d="M20,18 L30,30 L32,20 L42,32 L44,22 L56,30 L54,21 Z" fill="{GOLD}" stroke="{DARK}" stroke-width="1"/>
  <path d="M38,-20 C46,-30 60,-30 66,-22" fill="none" stroke="{GOLD}" stroke-width="3.5" stroke-linecap="round"/>
  <ellipse cx="54" cy="-15" rx="7" ry="5.2" fill="#FFF6DA" stroke="{DARK}" stroke-width="1.2"/>
  <circle cx="56" cy="-15" r="2.8" fill="#1a0a05"/>
  <path d="M88,-14 c4,-2 7,1 5,4" fill="none" stroke="{DARK}" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M96,-8 C114,-26 132,-2 152,-18 C160,-24 168,-20 170,-14" fill="none" stroke="{GOLD}" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M84,16 C100,34 122,22 136,38 C142,44 150,44 154,40" fill="none" stroke="{GOLD}" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M24,-6 C30,-8 36,-6 40,-2" fill="none" stroke="#8E120B" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
</g>'''
add(head)
# flaming pearl just ahead of the mouth
hd=(math.cos(math.radians(ang)),math.sin(math.radians(ang)))
pc=(hx+hd[0]*178-0, hy+hd[1]*178+28)
fl=' '.join([])
add(f'<g transform="translate({pc[0]:.1f},{pc[1]:.1f})"><path d="M0,-30 C6,-20 14,-18 12,-6 C18,-10 20,-2 16,6 C14,14 6,18 0,18 C-6,18 -14,14 -16,6 C-20,-2 -18,-10 -12,-6 C-14,-18 -6,-20 0,-30 Z" fill="#F7B23B" opacity=".85"/><circle r="10" fill="#FFF3D6" stroke="{GOLD2}" stroke-width="1.5"/><circle cx="-3" cy="-3" r="3" fill="#fff"/></g>')
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">'+''.join(out)+'</svg>'
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'assets', 'img', 'dragon.svg'),'w').write(svg)
print(len(svg), N)
