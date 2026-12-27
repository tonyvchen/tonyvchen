/* ---------------------------------------------------------------
   Hand pendulum: webcam hand skeletons + a cart-pole you push with
   your real index finger. Browser port of the HandControl Mac app.

   Toggles (buttons or keys):
     1  pendulum on/off
     2  hand interaction: index fingertip pushes the pole, an OK-sign
        pinch (thumb + index, other fingers up) grabs and drags the cart
     3  auto-balancing: energy swing-up, then LQR that keeps it upright
     R  reset          S  swap Left/Right labels

   Everything runs locally in the browser. The camera image never
   leaves the device.
   --------------------------------------------------------------- */
(function () {
  "use strict";

  var MP_VERSION = "1.4.0";
  var MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + MP_VERSION;
  var MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

  var G = 9.81;
  var TAU = Math.PI * 2;

  function wrap(a) { return ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function sign(v) { return v < 0 ? -1 : 1; }

  /* =============================================================
     Cart-pole physics (exact, no small-angle approximation)

     (M + m) x'' + m l cos(th) th'' - m l sin(th) th'^2 = F - b x' + Qx
     m l cos(th) x'' + J th''       - m g l sin(th)      = -c th' + Qth

     th is measured from straight UP, positive toward +x.
     Integrated with RK4 at 1 kHz.
     ============================================================= */
  function CartPole() {
    var rail = 2.0, pole = 0.6, M = 2.5, mRod = 0.3, mBob = 0.9;
    this.rail = rail; this.L = pole; this.M = M;
    this.m = mRod + mBob;
    this.l = (mRod * pole / 2 + mBob * pole) / this.m;
    this.J = mRod * pole * pole / 3 + mBob * pole * pole;   // inertia about the hinge
    this.b = 0.4; this.c = 0.05; this.e = 0.35;             // cart friction, hinge friction, end-stop restitution
    this.cartW = 0.22; this.cartH = 0.10; this.bobR = 0.03; this.rodR = 0.012;
    this.xLim = rail / 2 - this.cartW / 2;
    this.reset();
  }

  CartPole.prototype.reset = function (theta) {
    this.s = [0, 0, theta === undefined ? 0.08 : theta, 0];
  };

  CartPole.prototype.accel = function (s, F, Qx, Qth) {
    var xd = s[1], th = s[2], thd = s[3];
    var ml = this.m * this.l, ct = Math.cos(th), st = Math.sin(th);
    var a11 = this.M + this.m, a12 = ml * ct, a21 = ml * ct, a22 = this.J;
    var r1 = F - this.b * xd + ml * st * thd * thd + Qx;
    var r2 = this.m * G * this.l * st - this.c * thd + Qth;
    var det = a11 * a22 - a12 * a21;
    return [(r1 * a22 - a12 * r2) / det, (a11 * r2 - a21 * r1) / det];
  };

  CartPole.prototype.deriv = function (s, F, ext, frac) {
    var Q = ext ? ext(s, frac) : null;
    var a = this.accel(s, F, Q ? Q[0] : 0, Q ? Q[1] : 0);
    return [s[1], a[0], s[3], a[1]];
  };

  /* Pole energy relative to upright-at-rest (0 = balanced at the top). */
  CartPole.prototype.energy = function (s) {
    return 0.5 * this.J * s[3] * s[3] + this.m * G * this.l * (Math.cos(s[2]) - 1);
  };

  CartPole.prototype.step = function (dt, F, ext) {
    var s = this.s, i, t = [0, 0, 0, 0];
    var k1 = this.deriv(s, F, ext, 0);
    for (i = 0; i < 4; i++) t[i] = s[i] + 0.5 * dt * k1[i];
    var k2 = this.deriv(t, F, ext, 0.5);
    for (i = 0; i < 4; i++) t[i] = s[i] + 0.5 * dt * k2[i];
    var k3 = this.deriv(t, F, ext, 0.5);
    for (i = 0; i < 4; i++) t[i] = s[i] + dt * k3[i];
    var k4 = this.deriv(t, F, ext, 1);
    var n = [0, 0, 0, 0];
    for (i = 0; i < 4; i++) n[i] = s[i] + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    this.s = n;
    this.endStops();
  };

  /* Rail ends: inelastic impulse on the cart, solved on the coupled system,
     so hitting the end kicks the pendulum the way it should. */
  CartPole.prototype.endStops = function () {
    var s = this.s, x = s[0], xd = s[1], th = s[2];
    if (Math.abs(x) <= this.xLim || x * xd <= 0) {
      if (Math.abs(x) > this.xLim) s[0] = sign(x) * this.xLim;
      return;
    }
    var dxd = -(1 + this.e) * xd;
    var dthd = -this.m * this.l * Math.cos(th) * dxd / this.J;
    s[0] = sign(x) * this.xLim;
    s[1] += dxd;
    s[3] += dthd;
  };

  CartPole.prototype.tip = function () {
    var s = this.s;
    return [s[0] + this.L * Math.sin(s[2]), this.L * Math.cos(s[2])];
  };

  /* =============================================================
     Hand forces. The fingertip is solid: each contact applies the
     smallest inelastic impulse (exact coupled mass matrix) that stops
     the pole or cart moving into it, so nothing ever passes through.
     A pinch on the cart attaches it to your hand with a damped spring.
     ============================================================= */
  function closestOnSegment(p, a, b) {
    var abx = b[0] - a[0], aby = b[1] - a[1];
    var L2 = abx * abx + aby * aby || 1e-12;
    var t = clamp(((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / L2, 0, 1);
    return [t, [a[0] + t * abx, a[1] + t * aby]];
  }

  function HandForces(cp) {
    this.cp = cp;
    this.fingerR = 0.03;
    this.hitR = 0.025;      // rod thickness used for finger hits (a bit fatter than drawn)
    this.pushOut = 4.0;     // how fast an overlapping finger pushes the pole back out (1/s)
    this.fingers = [];      // [[p0, p1], ...] fingertip (m) at start and end of this frame
    this.frameDt = 1 / 30;
    this.grab = null;       // [x0, x1] target cart x at start / end of frame
    this.setGrip(true);
  }

  HandForces.prototype.setFrame = function (fingers, frameDt, grab) {
    this.fingers = fingers; this.frameDt = Math.max(frameDt, 1e-3); this.grab = grab;
  };

  /* Firm grip: the cart follows your hand closely. Soft grip (while self-balancing):
     the balancer leads the cart after your hand so the pole stays upright. */
  HandForces.prototype.setGrip = function (firm) {
    this.grabK = firm ? 2000 : 500;
    this.grabFMax = firm ? 300 : 80;
    this.grabD = 2 * Math.sqrt(this.grabK * (this.cp.M + this.cp.m));
  };

  /* Smooth force during the RK4 step: only the pinch-drag spring. */
  HandForces.prototype.force = function (s, frac) {
    if (!this.grab) return [0, 0];
    var gx = this.grab[0] + (this.grab[1] - this.grab[0]) * frac;
    var gv = (this.grab[1] - this.grab[0]) / this.frameDt;
    var f = this.grabK * (gx - s[0]) + this.grabD * (gv - s[1]);
    return [clamp(f, -this.grabFMax, this.grabFMax), 0];
  };

  HandForces.prototype.resolveContacts = function (frac) {
    var cp = this.cp;
    for (var fi = 0; fi < this.fingers.length; fi++) {
      var p0 = this.fingers[fi][0], p1 = this.fingers[fi][1];
      var f = [p0[0] + (p1[0] - p0[0]) * frac, p0[1] + (p1[1] - p0[1]) * frac];
      var fv = [(p1[0] - p0[0]) / this.frameDt, (p1[1] - p0[1]) / this.frameDt];
      var s = cp.s, x = s[0], th = s[2];
      var st = Math.sin(th), ct = Math.cos(th);
      var pivot = [x, 0], tip = [x + cp.L * st, cp.L * ct];
      var contacts = [];

      // pole: capsule from pivot to tip, ball at the tip
      var cs = closestOnSegment(f, pivot, tip), t = cs[0], q = cs[1];
      var dRod = Math.hypot(f[0] - q[0], f[1] - q[1]) - (this.fingerR + this.hitR);
      var dBob = Math.hypot(f[0] - tip[0], f[1] - tip[1]) - (this.fingerR + cp.bobR);
      if (Math.min(dRod, dBob) < 0) {
        var arm, pen;
        if (dBob < dRod) { q = tip; arm = cp.L; pen = -dBob; } else { arm = t * cp.L; pen = -dRod; }
        var dx = q[0] - f[0], dy = q[1] - f[1], dist = Math.hypot(dx, dy);
        if (dist > 1e-9) {
          var nx = dx / dist, ny = dy / dist;
          contacts.push([nx, ny, [nx, arm * (ct * nx - st * ny)], pen]);
        }
      }
      // cart: box, pushed sideways
      var hw = cp.cartW / 2, hh = cp.cartH / 2;
      if (Math.abs(f[1]) < hh + this.fingerR) {
        var penC = this.fingerR - (Math.abs(f[0] - x) - hw);
        if (penC > 0) {
          var nxc = x > f[0] ? 1 : -1;
          contacts.push([nxc, 0, [nxc, 0], penC]);
        }
      }
      for (var ci = 0; ci < contacts.length; ci++) {
        var c = contacts[ci], Jn = c[2];
        s = cp.s;
        var ctc = Math.cos(s[2]), ml = cp.m * cp.l;
        var A = cp.M + cp.m, B = ml * ctc, C = cp.J;           // mass matrix [[A, B], [B, C]]
        var det = A * C - B * B;
        var m00 = C / det, m01 = -B / det, m11 = A / det;
        var u0 = m00 * Jn[0] + m01 * Jn[1], u1 = m01 * Jn[0] + m11 * Jn[1];
        var w = Jn[0] * u0 + Jn[1] * u1;
        var vn = Jn[0] * s[1] + Jn[1] * s[3] - (fv[0] * c[0] + fv[1] * c[1]);  // separating speed
        var target = this.pushOut * c[3];
        if (vn < target && w > 1e-12) {
          var j = (target - vn) / w;
          s[1] += j * u0;
          s[3] += j * u1;
        }
      }
    }
  };

  /* =============================================================
     Balancer: energy-based swing-up, then LQR around upright.
     Acts only through the cart motor force, like a real cart-pole.
     K is the LQR gain for Q = diag(300, 30, 1000, 40), R = 0.001 on
     the linearised plant above (computed with the app's Riccati solver;
     recompute it if the physical parameters change).
     ============================================================= */
  function Balancer(cp) {
    this.cp = cp;
    this.fMax = 200; this.aMax = 4;
    this.K = [-547.7225575053934, -539.0069410292339, -2365.536732477443, -543.6222721789403];
    this.kE = 25; this.kX = 6; this.kV = 5;
    this.xRef = 0; this.vRef = 0;
    this.mode = "swing-up";
  }

  Balancer.prototype.force = function (s) {
    var cp = this.cp, x = s[0], xd = s[1], th = s[2], thd = s[3];
    var thw = wrap(th);
    if (this.mode === "lqr" && Math.abs(thw) > 0.6) this.mode = "swing-up";
    if (this.mode === "swing-up" && Math.abs(thw) < 0.25 && Math.abs(thd) < 2.5) this.mode = "lqr";
    var K = this.K;
    if (this.mode === "lqr") {
      var F0 = -(K[0] * (x - this.xRef) + K[1] * (xd - this.vRef) + K[2] * thw + K[3] * thd);
      return clamp(F0, -this.fMax, this.fMax);
    }
    // Swing-up: pump pole energy toward the upright value while keeping the cart centred.
    var E = cp.energy(s), ct = Math.cos(th);
    var a = this.kE * E * thd * ct;            // dE/dt = -m l cos(th) th' a  =>  drives E -> 0
    a += -this.kX * x - this.kV * xd;
    if (Math.abs(thd) < 0.05 && Math.abs(thw) > 3.0) a += 2.0;   // resting straight down: nudge
    a = clamp(a, -this.aMax, this.aMax);
    // Rail guard: brake hard if the cart could no longer stop before the soft limit.
    var room = xd ? 0.75 * cp.xLim - x * sign(xd) : 1;
    if (xd && (room <= 0 || xd * xd / (2 * this.aMax) >= room)) a = -sign(xd) * this.aMax;
    // Partial feedback linearisation: the force that produces cart acceleration a.
    var ml = cp.m * cp.l, st = Math.sin(th);
    var thdd = (cp.m * G * cp.l * st - cp.c * thd - ml * ct * a) / cp.J;
    var F = (cp.M + cp.m) * a + ml * ct * thdd - ml * st * thd * thd + cp.b * xd;
    return clamp(F, -this.fMax, this.fMax);
  };

  function PendulumSim() {
    this.cp = new CartPole();
    this.hands = new HandForces(this.cp);
    this.balancer = new Balancer(this.cp);
    this.balance = false;
    this.F = 0;
  }
  PendulumSim.SUBSTEP = 1 / 1000;

  PendulumSim.prototype.reset = function () {
    this.cp.reset();
    this.balancer.mode = "swing-up";
    this.balancer.xRef = this.balancer.vRef = 0;
  };

  PendulumSim.prototype.advance = function (frameDt, fingers, grab) {
    frameDt = clamp(frameDt, 1e-3, 0.05);
    var hands = this.hands, bal = this.balancer, cp = this.cp;
    hands.setFrame(fingers, frameDt, grab);
    hands.setGrip(!this.balance);
    var n = Math.max(1, Math.round(frameDt / PendulumSim.SUBSTEP));
    var h = frameDt / n;
    for (var i = 0; i < n; i++) {
      if (grab) {   // balance the pole wherever your hand is dragging the cart
        var gx = grab[0] + (grab[1] - grab[0]) * (i + 0.5) / n;
        bal.xRef = clamp(gx, -cp.xLim, cp.xLim);
        bal.vRef = (grab[1] - grab[0]) / frameDt;
      } else {
        bal.vRef = 0;   // after you let go, hold the cart where you left it
      }
      var F = this.balance ? bal.force(cp.s) : 0;
      if (grab && bal.mode !== "lqr") F = 0;   // no swing-up pumping while you hold the cart
      this.F = F;
      var ext = null;
      if (grab) {
        (function (a, b) {
          ext = function (s, f) { return hands.force(s, a + (b - a) * f); };
        })(i / n, (i + 1) / n);
      }
      cp.step(h, F, ext);
      if (fingers.length) hands.resolveContacts((i + 1) / n);
    }
  };

  /* =============================================================
     Gestures: OK-sign pinch (thumb + index tips touch while the
     other fingers are up), with hysteresis.
     ============================================================= */
  var WRIST = 0, THUMB_TIP = 4, INDEX_TIP = 8, MIDDLE_MCP = 9;
  var TIPS = { 4: 1, 8: 1, 12: 1, 16: 1, 20: 1 };
  var OK_FINGERS = [[12, 10], [16, 14], [20, 18]];
  var HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]
  ];

  function d2(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function d3(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)); }

  function pinchRatio(lm) {
    return d2(lm[THUMB_TIP], lm[INDEX_TIP]) / (d2(lm[WRIST], lm[MIDDLE_MCP]) || 1e-6);
  }
  function okFingersUp(lm, need, thresh) {
    var n = 0;
    for (var i = 0; i < OK_FINGERS.length; i++) {
      var t = OK_FINGERS[i][0], p = OK_FINGERS[i][1];
      if (d3(lm[WRIST], lm[t]) / (d3(lm[WRIST], lm[p]) || 1e-6) > thresh) n++;
    }
    return n >= need;
  }
  function Pinch() { this.down = 0.35; this.up = 0.50; this.active = false; }
  Pinch.prototype.update = function (lm) {
    var r = pinchRatio(lm);
    this.active = this.active
      ? r < this.up && okFingersUp(lm, 1, 0.95)
      : r < this.down && okFingersUp(lm, 2, 1.05);
    return this.active;
  };

  /* =============================================================
     View: world metres <-> canvas pixels. The rail spans the
     centred middle two-thirds of the camera view.
     ============================================================= */
  var RAIL_FRACTION = 2 / 3;
  var HAND_COLORS = { Left: "rgb(63,208,255)", Right: "rgb(255,122,26)", Unknown: "#fff" };

  function View(sim, w, h) {
    this.sim = sim; this.w = w; this.h = h;
    this.scale = w * RAIL_FRACTION / sim.cp.rail;
    this.cx = w / 2; this.cy = h / 2;
  }
  View.prototype.toScreen = function (X, Y) { return [this.cx + X * this.scale, this.cy - Y * this.scale]; };
  View.prototype.toWorld = function (px, py) { return [(px - this.cx) / this.scale, (this.cy - py) / this.scale]; };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  View.prototype.draw = function (ctx, marks) {
    var cp = this.sim.cp, k = this.scale, s = cp.s;
    var half = cp.rail / 2;
    var r0 = this.toScreen(-half, 0), r1 = this.toScreen(half, 0);
    ctx.lineCap = "round";
    // rail (no end stops drawn)
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.stroke();
    // cart
    var c = this.toScreen(s[0], 0), cw = cp.cartW * k, ch = cp.cartH * k;
    roundRect(ctx, c[0] - cw / 2, c[1] - ch / 2, cw, ch, ch * 0.25);
    ctx.fillStyle = "#000"; ctx.fill();
    ctx.strokeStyle = "rgb(140,140,140)"; ctx.lineWidth = 1; ctx.stroke();
    // pole + bob
    var tp = cp.tip(), t = this.toScreen(tp[0], tp[1]);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(3, 2 * cp.rodR * k);
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
    ctx.fillStyle = "rgb(153,153,153)";
    ctx.beginPath(); ctx.arc(c[0], c[1], Math.max(3, 0.014 * k), 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(t[0], t[1], cp.bobR * k, 0, TAU); ctx.fill();
    // motor force arrow while the balancer drives
    if (this.sim.balance && Math.abs(this.sim.F) > 0.3) {
      var L = clamp(this.sim.F * 4, -90, 90);
      ctx.strokeStyle = "rgba(128,242,140,0.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(c[0], c[1] + ch); ctx.lineTo(c[0] + L, c[1] + ch); ctx.stroke();
    }
    // fingertip / pinch markers
    var r = this.sim.hands.fingerR * k;
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i], col = HAND_COLORS[m.label] || HAND_COLORS.Unknown;
      ctx.beginPath();
      if (m.grabbing) {
        ctx.arc(m.x, m.y, r * 1.2, 0, TAU);
        ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
      } else if (m.pinching) {
        ctx.arc(m.x, m.y, r * 0.7, 0, TAU);
        ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.arc(m.x, m.y, r, 0, TAU);
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  };

  /* =============================================================
     Demo: glue between the hands and the simulation.
     ============================================================= */
  function Demo() {
    this.sim = new PendulumSim();
    this.on = true; this.interact = true;
    this.pinches = {}; this.prevTip = {};
    this.grab = null;           // {label, offset}
    this.prevGrabX = null;
    this.marks = [];
    this.view = null;
  }

  Demo.prototype.toggle = function (which) {
    if (which === 1) {
      this.on = !this.on;
      if (this.on) this.sim.reset();
    } else if (which === 2) {
      this.interact = !this.interact;
      this.grab = null;
    } else if (which === 3) {
      this.sim.balance = !this.sim.balance;
      this.sim.balancer.mode = "swing-up";
    }
  };

  /* hands: [{label, landmarks}] with landmarks normalised in the RAW
     (unmirrored) frame; the canvas shows the mirror image. */
  Demo.prototype.update = function (hands, dt, w, h) {
    if (!this.on) return;
    if (!this.view || this.view.w !== w || this.view.h !== h) this.view = new View(this.sim, w, h);
    var V = this.view, cp = this.sim.cp;
    var fingers = [], grab = null, seen = {}, marks = [];
    if (this.interact) {
      for (var i = 0; i < hands.length; i++) {
        var lab = hands[i].label, lm = hands[i].landmarks;
        seen[lab] = 1;
        if (!this.pinches[lab]) this.pinches[lab] = new Pinch();
        var pinching = this.pinches[lab].update(lm);
        var tip = V.toWorld((1 - lm[INDEX_TIP].x) * w, lm[INDEX_TIP].y * h);
        var midX = 1 - (lm[THUMB_TIP].x + lm[INDEX_TIP].x) / 2;
        var midY = (lm[THUMB_TIP].y + lm[INDEX_TIP].y) / 2;
        var gp = V.toWorld(midX * w, midY * h);
        var cartX = cp.s[0];
        if (pinching && !this.grab) {
          // generous grab zone around the cart
          if (Math.abs(gp[0] - cartX) < cp.cartW / 2 + 0.12 && Math.abs(gp[1]) < 0.2) {
            this.grab = { label: lab, offset: cartX - gp[0] };
            this.prevGrabX = cartX;
          }
        }
        if (this.grab && this.grab.label === lab) {
          if (pinching) {
            var gx = gp[0] + this.grab.offset;
            grab = [this.prevGrabX, gx];
            this.prevGrabX = gx;
          } else {
            this.grab = null;
          }
        }
        var grabbing = !!(this.grab && this.grab.label === lab);
        if (!grabbing && !pinching) fingers.push([this.prevTip[lab] || tip, tip]);
        this.prevTip[lab] = tip;
        var mp = (pinching || grabbing) ? V.toScreen(gp[0], gp[1]) : V.toScreen(tip[0], tip[1]);
        marks.push({ x: mp[0], y: mp[1], label: lab, pinching: pinching, grabbing: grabbing });
      }
    }
    for (var key in this.prevTip) {
      if (!seen[key]) {
        delete this.prevTip[key];
        delete this.pinches[key];
        if (this.grab && this.grab.label === key) this.grab = null;
      }
    }
    this.marks = marks;
    if (!dt) return;  // holding still
    // Slow camera (e.g. a phone or CPU-only tracking): split a long frame into
    // <= 50 ms chunks so the pendulum still runs in real time, sweeping the
    // fingers and the grab target across the chunks.
    dt = Math.min(dt, 0.2);
    var n = Math.max(1, Math.ceil(dt / 0.05));
    for (var c = 0; c < n; c++) {
      var a = c / n, b = (c + 1) / n;
      var fc = fingers.map(function (f) { return [lerp2(f[0], f[1], a), lerp2(f[0], f[1], b)]; });
      var gc = grab ? [grab[0] + (grab[1] - grab[0]) * a, grab[0] + (grab[1] - grab[0]) * b] : null;
      this.sim.advance(dt / n, fc, gc);
    }
  };

  function lerp2(p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }

  Demo.prototype.draw = function (ctx) {
    if (this.on && this.view) this.view.draw(ctx, this.interact ? this.marks : []);
  };

  function drawHand(ctx, hand, w, h) {
    var color = HAND_COLORS[hand.label] || HAND_COLORS.Unknown;
    var pts = hand.landmarks.map(function (p) { return [(1 - p.x) * w, p.y * h]; });   // mirrored
    var s = Math.max(w, h) / 1280;
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, 4 * s); ctx.lineCap = "round";
    for (var i = 0; i < HAND_CONNECTIONS.length; i++) {
      var a = pts[HAND_CONNECTIONS[i][0]], b = pts[HAND_CONNECTIONS[i][1]];
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    for (var j = 0; j < pts.length; j++) {
      var r = Math.max(3, (TIPS[j] ? 7 : 4) * s);
      ctx.beginPath(); ctx.arc(pts[j][0], pts[j][1], r, 0, TAU);
      ctx.fillStyle = "#fff"; ctx.fill();
      ctx.lineWidth = Math.max(1, 2 * s); ctx.strokeStyle = color; ctx.stroke();
    }
    var label = hand.label + " " + Math.round(hand.score * 100) + "%";
    ctx.font = "600 " + Math.round(16 * s) + "px system-ui, sans-serif";
    var tw = ctx.measureText(label).width, wx = pts[0][0], wy = pts[0][1] + 36 * s;
    ctx.fillStyle = "rgba(0,0,0,.7)";
    ctx.fillRect(wx - tw / 2 - 6, wy - 16 * s - 4, tw + 12, 20 * s + 8);
    ctx.fillStyle = color; ctx.textAlign = "center";
    ctx.fillText(label, wx, wy);
    ctx.textAlign = "start";
  }

  /* =============================================================
     Page wiring
     ============================================================= */
  var stage = document.getElementById("pd-stage");
  if (!stage) return;
  var canvas = document.getElementById("pd-canvas");
  var ctx = canvas.getContext("2d");
  var video = document.getElementById("pd-video");
  var startBtn = document.getElementById("pd-start");
  var statusEl = document.getElementById("pd-status");
  var fpsEl = document.getElementById("pd-fps");
  var handsEl = document.getElementById("pd-hands");
  var camEl = document.getElementById("pd-cam");
  var needle = document.getElementById("pd-needle");
  var DIAL_MAX = 60, DIAL_SWEEP = 120;   // the needle sweeps -120..+120 degrees for 0..60 fps
  (function drawTicks() {
    var g = document.getElementById("pd-ticks"), NS = "http://www.w3.org/2000/svg";
    for (var v = 0; v <= DIAL_MAX; v += 5) {
      var a = (-DIAL_SWEEP + 2 * DIAL_SWEEP * v / DIAL_MAX) * Math.PI / 180;
      var major = v % 15 === 0, r0 = major ? 12.5 : 14.5, r1 = 17;
      var l = document.createElementNS(NS, "line");
      l.setAttribute("x1", (Math.sin(a) * r0).toFixed(2)); l.setAttribute("y1", (-Math.cos(a) * r0).toFixed(2));
      l.setAttribute("x2", (Math.sin(a) * r1).toFixed(2)); l.setAttribute("y2", (-Math.cos(a) * r1).toFixed(2));
      l.setAttribute("class", major ? "pd-tick pd-tick-major" : "pd-tick");
      g.appendChild(l);
    }
  })();
  function setDial(v) {
    var a = -DIAL_SWEEP + 2 * DIAL_SWEEP * clamp(v, 0, DIAL_MAX) / DIAL_MAX;
    needle.setAttribute("transform", "rotate(" + a.toFixed(1) + ")");
  }
  setDial(0);
  var buttons = {
    1: document.getElementById("pd-b1"),
    2: document.getElementById("pd-b2"),
    3: document.getElementById("pd-b3"),
    r: document.getElementById("pd-reset"),
    s: document.getElementById("pd-swap")
  };

  var demo = new Demo();
  var landmarker = null, camOn = false, swapLabels = false;
  var hands = [], lastVideoTime = -1, lastT = performance.now();
  var fps = 0, frames = 0, tFps = performance.now();

  canvas.width = 1280; canvas.height = 720;

  function setStatus(msg) { statusEl.textContent = msg || ""; statusEl.hidden = !msg; }

  function refreshButtons() {
    buttons[1].setAttribute("aria-pressed", demo.on);
    buttons[2].setAttribute("aria-pressed", demo.interact);
    buttons[3].setAttribute("aria-pressed", demo.sim.balance);
    buttons.s.setAttribute("aria-pressed", swapLabels);
    var mode = demo.sim.balance ? "· " + (demo.sim.balancer.mode === "lqr" ? "lqr" : "swing") : "";
    buttons[3].querySelector(".pd-mode").textContent = mode;
  }

  function act(k) {
    if (k === 1 || k === 2 || k === 3) demo.toggle(k);
    else if (k === "r") demo.sim.reset();
    else if (k === "s") swapLabels = !swapLabels;
    refreshButtons();
  }

  buttons[1].addEventListener("click", function () { act(1); });
  buttons[2].addEventListener("click", function () { act(2); });
  buttons[3].addEventListener("click", function () { act(3); });
  buttons.r.addEventListener("click", function () { act("r"); });
  buttons.s.addEventListener("click", function () { act("s"); });

  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    var k = e.key.toLowerCase();
    if (k === "1" || k === "2" || k === "3") act(+k);
    else if (k === "r" || k === "s") act(k);
    else return;
    e.preventDefault();
  });

  // MediaPipe's code and hand model are about 12 MB, so they are fetched only
  // after a click on Start. They download while the browser asks for camera
  // permission, instead of after it, which saves a lot of waiting on slow wifi.
  var mpPromise = null;
  function loadLandmarker() {
    if (!mpPromise) {
      mpPromise = (async function () {
        var mod = await import(MP_BASE + "/vision_bundle.mjs");
        var fileset = await mod.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        var opts = function (delegate) {
          return {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: delegate },
            runningMode: "VIDEO", numHands: 2,
            minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
          };
        };
        try { return await mod.HandLandmarker.createFromOptions(fileset, opts("GPU")); }
        catch (e) { return await mod.HandLandmarker.createFromOptions(fileset, opts("CPU")); }
      })();
      mpPromise.catch(function () { mpPromise = null; });   // a failed download can be retried
    }
    return mpPromise;
  }

  async function startCamera() {
    startBtn.disabled = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("This browser can't open the camera here (it needs HTTPS and a modern browser).");
      }
      var model = loadLandmarker();
      setStatus("Asking for the camera…");
      var stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false
      });
      video.srcObject = stream;
      await new Promise(function (r) { if (video.readyState >= 1) r(); else video.onloadedmetadata = r; });
      await video.play();
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      stage.style.aspectRatio = canvas.width + " / " + canvas.height;

      setStatus("Loading the hand model (about 12 MB)…");
      landmarker = await model;
      camOn = true;
      startBtn.hidden = true;
      setStatus("");
    } catch (err) {
      console.error(err);
      startBtn.disabled = false;
      var msg = err && err.name === "NotAllowedError"
        ? "Camera access was blocked. Allow it in your browser's site settings, then try again."
        : (err && err.message) || String(err);
      setStatus(msg);
    }
  }
  startBtn.addEventListener("click", startCamera);

  function detect() {
    var ts = performance.now();
    var res = landmarker.detectForVideo(video, ts);
    var handed = res.handedness || res.handednesses || [];
    hands = res.landmarks.map(function (lm, i) {
      var cat = (handed[i] && handed[i][0]) || {};
      var label = cat.categoryName || "Unknown";
      if (swapLabels) label = label === "Left" ? "Right" : label === "Right" ? "Left" : label;
      return { label: label, score: cat.score || 0, landmarks: lm };
    });
  }

  function frame() {
    var now = performance.now();
    var w = canvas.width, h = canvas.height;
    var fresh = false;
    if (camOn && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      try { detect(); } catch (e) { console.error(e); }
      fresh = true;
      frames++;
    }
    // Step the physics once per new camera frame (so finger motion is swept
    // between real samples, as in the app), or every display frame without a camera.
    if (fresh || !camOn) {
      // With motion off, it holds still until the visitor starts the camera.
      demo.update(camOn ? hands : [], camOn || !motion.calm ? (now - lastT) / 1000 : 0, w, h);
      lastT = now;
    }

    if (camOn) {
      ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = "#0b0f14"; ctx.fillRect(0, 0, w, h);
    }
    demo.draw(ctx);
    for (var i = 0; i < hands.length && camOn; i++) drawHand(ctx, hands[i], w, h);

    if (now - tFps > 500) {
      fps = frames / ((now - tFps) / 1000); frames = 0; tFps = now;
      fpsEl.textContent = camOn ? String(Math.round(fps)).padStart(2, "0") : "--";
      handsEl.textContent = camOn ? hands.length : 0;
      camEl.hidden = camOn;
      setDial(camOn ? fps : 0);
      refreshButtons();
    }
    if (onScreen) requestAnimationFrame(frame);
    else running = false;
  }

  // Only animate while the stage is on screen: scrolled away (say, to the
  // playlist), the loop stops and uses no CPU until it comes back.
  var onScreen = true, running = false;
  function run() {
    if (running) return;
    running = true;
    lastT = performance.now();   // don't step the physics across the pause
    requestAnimationFrame(frame);
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) run();
    }).observe(stage);
  }

  refreshButtons();
  run();
})();
