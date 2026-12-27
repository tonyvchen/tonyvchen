/* A tree of cards you can drag around. Every node has a home spot; springs pull it there,
   neighbours tug on each other through the branches, and overlapping cards push apart.
   nodes: [{ id, up (parent id), html, w, h, max (widest share of a narrow screen, .62 if left out),
   hug (size the words to fill the card, then the card to fit the words) }]. Where they go is random: see scatter(). */
function makeTree(stage, nodes) {
  const SVG = 'http://www.w3.org/2000/svg';
  const wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('aria-hidden', 'true');
  stage.append(wires);

  const byId = {};
  for (const n of nodes) {
    const holder = document.createElement('div');
    holder.innerHTML = n.html;
    n.el = holder.firstElementChild;
    n.el.classList.add('node');
    n.el.draggable = false;
    n.el.querySelectorAll('img').forEach(i => { i.draggable = false; });
    stage.append(n.el);
    n.kids = [];
    byId[n.id] = n;
  }
  for (const n of nodes) {
    n.parent = byId[n.up];
    if (!n.parent) continue;
    n.parent.kids.push(n);
    n.wire = document.createElementNS(SVG, 'path');
    wires.append(n.wire);
  }
  const family = n => [n, ...n.kids.flatMap(family)];
  const root = nodes.find(n => !n.parent);

  let W = 0, H = 0, held = null, born = 0, seed = Math.random() * 2 ** 32 >>> 0;
  const fit = (v, half, max) => Math.min(Math.max(v, half + 4), max - half - 4);

  function layout(force) {
    const w = stage.clientWidth;
    if (!w || (w === W && !force)) return;
    const first = !W;
    W = w;
    const rnd = dice(seed), k = Math.min(Math.max(W / 1390, .3), 1.3);
    for (const n of nodes) {
      n.bend = (rnd() < .5 ? -1 : 1) * (.08 + rnd() * .22);
      if (!n.w) { n.bw = n.el.offsetWidth; n.bh = n.el.offsetHeight; continue; }
      /* Every card gets its own size too: a 325px project is about 240 to 360 on a laptop, 160 to 220 on a phone. */
      const size = Math.min((.5 + .42 * k) * (.8 + rnd() * .4), W * (n.max || .62) / n.w);
      n.el.style.width = (n.bw = Math.round(Math.max(n.w * size, 104))) + 'px';
      n.bh = Math.round(n.h * size);
      const words = n.el.querySelector('h2');  // grow a card rather than let its text run into the label
      if (words) {
        const cap = n.el.querySelector('.cap');
        const need = () => words.offsetHeight + cap.offsetHeight + cap.offsetTop * 2 + 14;
        if (n.hug) {
          words.style.fontSize = '';
          const least = parseFloat(getComputedStyle(words).fontSize);
          for (let px = least * 1.7; px > least; px -= 1) {
            words.style.fontSize = px + 'px';
            if (need() <= n.bh) break;
            words.style.fontSize = '';
          }
          n.bh = need();
        } else n.bh = Math.max(n.bh, need());
      }
      n.el.style.height = n.bh + 'px';
    }
    scatter(rnd);
    stage.style.height = H + 'px';
    wires.setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const n of nodes) {
      n.ax = fit(n.ax, n.bw / 2, W); n.ay = fit(n.ay, n.bh / 2, H);
      /* The first time, cards start partway up their branch and grow out from it. */
      const from = first && !motion.calm && n.parent ? .45 : 0;
      n.px = n.ax + (from ? (n.parent.ax - n.ax) * from : 0);
      n.py = n.ay + (from ? (n.parent.ay - n.ay) * from : 0);
      n.vx = n.vy = 0;
    }
    draw();
    settle();
  }

  /* The same seed always gives the same scatter, so resizing doesn't deal a new one. */
  function dice(a) {
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Throw everything down at random many times, let overlaps push apart, and keep the throw
     whose roots are easiest to follow: few crossings, and few passing behind other cards. */
  function scatter(rnd) {
    const area = nodes.reduce((a, n) => a + (n.bw + 26) * (n.bh + 26), 0);
    H = Math.max(area / W * (W < 500 ? 1.85 : W < 700 ? 1.6 : 1.75), W < 700 ? 0 : 600);
    let best = Infinity, keep = null;
    for (let go = 0; go < (W < 700 ? 220 : 110); go++) {
      const reach = Math.min(W, H);
      root.ax = W * (.2 + rnd() * .6); root.ay = H * (.06 + rnd() * .4);
      const turn = rnd() * 6.283;
      root.kids.forEach((b, i) => {
        const angle = turn + (i + rnd() * .8) * 6.283 / root.kids.length;
        b.ax = root.ax + Math.cos(angle) * W * (.14 + rnd() * .24);
        b.ay = root.ay + Math.sin(angle) * H * (.12 + rnd() * .3);
        for (const n of b.kids) {
          const a = rnd() * 6.283, d = reach * (.14 + rnd() * .3);
          n.ax = b.ax + Math.cos(a) * d; n.ay = b.ay + Math.sin(a) * d;
        }
      });
      for (let i = 0; i < 140; i++) {
        for (const n of nodes) { n.ax = fit(n.ax, n.bw / 2, W); n.ay = fit(n.ay, n.bh / 2, H); }
        if (!spread()) break;
      }
      if (W < 700) tighten(rnd);
      const score = tangle();
      if (score < best) { best = score; keep = nodes.map(n => [n.ax, n.ay]); }
    }
    nodes.forEach((n, i) => { [n.ax, n.ay] = keep[i]; });
    const top = Math.min(...nodes.map(n => n.ay - n.bh / 2)) - 8;
    for (const n of nodes) n.ay -= top;
    H = Math.max(...nodes.map(n => n.ay + n.bh / 2)) + 16;
  }

  /* Narrow screens: slide every card up until it nearly meets the one above it, by an uneven
     amount, so there are no empty stretches with only a root running through them. */
  function tighten(rnd) {
    for (const n of nodes) n.ax = fit(n.ax, n.bw / 2, W);
    const done = [];
    for (const n of [...nodes].sort((a, b) => a.ay - a.bh / 2 - b.ay + b.bh / 2)) {
      let top = rnd() * 40;
      for (const m of done) if (Math.abs(m.ax - n.ax) < (m.bw + n.bw) / 2 + 12) top = Math.max(top, m.ay + m.bh / 2 + 24 + rnd() * 18);
      n.ay = top + n.bh / 2;
      done.push(n);
    }
  }

  function spread() {
    let any = false;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], gap = 20;
      const ox = (a.bw + b.bw) / 2 + gap - Math.abs(a.ax - b.ax), oy = (a.bh + b.bh) / 2 + gap - Math.abs(a.ay - b.ay);
      if (ox <= 0 || oy <= 0) continue;
      any = true;
      if (ox < oy && a.bw + b.bw + gap + 8 <= W) { const d = ox * (a.ax < b.ax ? -.5 : .5); a.ax += d; b.ax -= d; }
      else { const d = oy * (a.ay < b.ay ? -.5 : .5); a.ay += d; b.ay -= d; }
    }
    return any;
  }

  function tangle() {
    const ends = nodes.filter(n => n.parent);
    /* Fill the width, and don't pile up on one side. */
    const left = Math.min(...nodes.map(n => n.ax - n.bw / 2)), right = Math.max(...nodes.map(n => n.ax + n.bw / 2));
    const bulk = nodes.reduce((a, n) => a + n.bw * n.bh, 0), middle = nodes.reduce((a, n) => a + n.ax * n.bw * n.bh, 0) / bulk;
    let score = (1 - (right - left) / W) * 50 + Math.abs(middle / W - .5) * 90;
    const side = (a, b, c) => (b.ax - a.ax) * (c.ay - a.ay) - (b.ay - a.ay) * (c.ax - a.ax);
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const ox = (a.bw + b.bw) / 2 + 8 - Math.abs(a.ax - b.ax), oy = (a.bh + b.bh) / 2 + 8 - Math.abs(a.ay - b.ay);
      if (ox > 0 && oy > 0) score += 200 + Math.min(ox, oy);
      if (Math.abs(a.ax - b.ax) < 14 || Math.abs(a.ay - b.ay) < 10) score += 2;  // lined up looks organized
    }
    if (W < 700) {  // on a phone, height is what makes roots long
      score += Math.max(...nodes.map(n => n.ay + n.bh / 2)) / W * 12;
      for (const n of ends) score += (Math.max(0, Math.abs(n.ay - n.parent.ay) - (n.bh + n.parent.bh) / 2 - 30) / W) ** 2 * 160;
    }
    for (const n of ends) {
      const p = n.parent, dx = n.ax - p.ax, dy = n.ay - p.ay;
      score += Math.hypot(dx, dy) / Math.sqrt(W * H) * 9;
      for (const m of nodes) {
        if (m === n || m === p) continue;
        let behind = 0;
        for (let i = 1; i < 14; i++) {
          const t = i / 14, u = 1 - t, along = 3 * u * u * t * .35 + 3 * u * t * t * .7 + t ** 3, off = 3 * u * u * t * n.bend - 3 * u * t * t * n.bend * .8;
          if (Math.abs(p.ax + dx * along - dy * off - m.ax) < m.bw / 2 && Math.abs(p.ay + dy * along + dx * off - m.ay) < m.bh / 2) behind++;
        }
        if (behind) score += 5 + behind;
      }
      for (const m of ends) {
        if (m === n || m.parent === p || m.parent === n || n.parent === m) continue;
        const q = m.parent;
        if (side(p, n, q) * side(p, n, m) < 0 && side(q, m, p) * side(q, m, n) < 0) score += 4;
      }
    }
    return score;
  }

  function step(dt) {
    if (!W || !dt) return;
    born += dt;
    for (const n of nodes) {
      if (n === held) continue;
      /* How far each neighbour is from its own spot, passed on in part. */
      let tx = n.ax, ty = n.ay;
      if (n.parent) { tx += (n.parent.px - n.parent.ax) * .4; ty += (n.parent.py - n.parent.ay) * .4; }
      for (const c of n.kids) { const g = c === held ? .22 : .06; tx += (c.px - c.ax) * g; ty += (c.py - c.ay) * g; }
      n.vx = (n.vx + (tx - n.px) * 70 * dt) * Math.exp(-9 * dt);
      n.vy = (n.vy + (ty - n.py) * 70 * dt) * Math.exp(-9 * dt);
      n.px = fit(n.px + n.vx * dt, n.bw / 2, W);
      n.py = fit(n.py + n.vy * dt, n.bh / 2, H);
    }
    if (born > .8) for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) push(nodes[i], nodes[j]);
    draw();
  }

  function push(a, b) {
    const ox = (a.bw + b.bw) / 2 + 10 - Math.abs(a.px - b.px), oy = (a.bh + b.bh) / 2 + 10 - Math.abs(a.py - b.py);
    if (ox <= 0 || oy <= 0) return;
    const sideways = ox < oy && a.bw + b.bw + 18 <= W, amount = (sideways ? ox : oy) * .25, p = sideways ? 'px' : 'py', at = sideways ? 'ax' : 'ay';
    const dir = a[p] < b[p] ? -1 : 1;
    const nudge = (n, d) => {
      if (n === held) return;
      const half = (sideways ? n.bw : n.bh) / 2, max = sideways ? W : H;
      n[p] = fit(n[p] + d, half, max);
      if (!held) n[at] = fit(n[at] + d, half, max);  // once dropped, the pushed card keeps its new spot
    };
    nudge(a, dir * amount); nudge(b, -dir * amount);
  }

  function draw() {
    for (const n of nodes) {
      n.el.style.transform = `translate(${(n.px - n.bw / 2).toFixed(1)}px,${(n.py - n.bh / 2).toFixed(1)}px)`;
      if (!n.wire) continue;
      /* A root heads straight for its card from the start, with a lazy S-bend on the way. */
      const p = n.parent, dx = n.px - p.px, dy = n.py - p.py, bend = n.bend;
      const at = (t, b) => `${(p.px + dx * t - dy * b).toFixed(1)} ${(p.py + dy * t + dx * b).toFixed(1)}`;
      n.wire.setAttribute('d', `M${at(0, 0)}C${at(.35, bend)} ${at(.7, -bend * .8)} ${at(1, 0)}`);
    }
  }
  /* While motion is off, cards go straight to where the springs would have taken them. */
  const settle = () => { if (motion.calm) for (let i = 0; i < 90; i++) step(1 / 60); };

  /* Light up everything between a card and the root, plus whatever hangs off it. */
  function trace(n) {
    const on = new Set(n ? family(n) : []);
    for (let p = n; p; p = p.parent) on.add(p);
    for (const m of nodes) if (m.wire) m.wire.classList.toggle('on', on.has(m));
  }

  for (const n of nodes) {
    let start = null, timer = 0, moved = false;
    const lift = () => {
      held = n; moved = true;
      n.el.classList.add('held');
      trace(n);
    };
    const drop = () => {
      clearTimeout(timer);
      start = null;
      if (held !== n) return;
      held = null;
      n.vx = n.vy = 0;
      n.el.classList.remove('held');
      settle();
    };
    n.el.addEventListener('pointerenter', () => { if (!held) trace(n); });
    n.el.addEventListener('pointerleave', () => { if (!held) trace(null); });
    n.el.addEventListener('focus', () => { if (n.el.matches(':focus-visible')) trace(n); });
    n.el.addEventListener('blur', () => trace(null));
    n.el.addEventListener('pointerdown', e => {
      if (e.button || held) return;
      moved = false;
      const r = stage.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left - n.px, dy: e.clientY - r.top - n.py, touch: e.pointerType === 'touch', id: e.pointerId };
      /* Touch: press and hold to pick a card up, so a swipe still scrolls the page. */
      if (start.touch) timer = setTimeout(lift, 200);
    });
    n.el.addEventListener('pointermove', e => {
      if (!start || e.pointerId !== start.id) return;
      if (held !== n) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
        if (start.touch) { clearTimeout(timer); start = null; return; }
        lift();
      }
      if (!n.el.hasPointerCapture(e.pointerId)) n.el.setPointerCapture(e.pointerId);
      const r = stage.getBoundingClientRect();
      const x = fit(e.clientX - r.left - start.dx, n.bw / 2, W), y = fit(e.clientY - r.top - start.dy, n.bh / 2, H);
      const mx = x - n.ax, my = y - n.ay;
      n.px = x; n.py = y;
      /* Its spot moves with it, and so do the spots of everything on its branch. The root stays light. */
      if (n !== root) for (const m of family(n)) { m.ax = m === n ? x : fit(m.ax + mx, m.bw / 2, W); m.ay = m === n ? y : fit(m.ay + my, m.bh / 2, H); }
      else { n.ax = x; n.ay = y; }
      if (n.parent) { n.parent.vx += mx * 1.2; n.parent.vy += my * 1.2; }
      if (motion.calm) settle();
    });
    n.el.addEventListener('pointerup', drop);
    n.el.addEventListener('pointercancel', drop);
    n.el.addEventListener('lostpointercapture', drop);
    n.el.addEventListener('touchmove', e => { if (held === n) e.preventDefault(); }, { passive: false });
    n.el.addEventListener('contextmenu', e => { if (held === n) e.preventDefault(); });
    /* A drag is not a click. */
    n.el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  }

  return { layout, step, settle, shuffle };

  /* Deal a new scatter and glide to it. */
  function shuffle() {
    seed = Math.random() * 2 ** 32 >>> 0;
    const was = nodes.map(n => [n.px, n.py]);
    layout(true);
    if (!motion.calm) nodes.forEach((n, i) => { [n.px, n.py] = was[i]; });
    born = 0;
    draw();
  }
}
