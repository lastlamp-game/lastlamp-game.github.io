/* 第一屏的小戏：小飞机飞过夜海，影怪首领从海里升起，横切特写它的眼睛，
   飞机开火、首领吃痛后退散掉，岸上的灯站亮起一盏灯。全部用游戏自己的图拆层实时拼。
   不震屏、不闪白；系统开了「减少动态」就定在一帧不动。 */
(function () {
  'use strict';
  var hero = document.querySelector('.hero'), stageEl = document.querySelector('.stage');
  if (!hero || !stageEl) return;
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DIR = 'img/', RATIO = 16 / 9, LOOP = 13;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function easeOut(x) { x = clamp01(x); return 1 - (1 - x) * (1 - x); }
  function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, n) { return a + (b - a) * clamp01(n); }

  var st = { W: 0, H: 0 };
  function measure() {
    var w = hero.clientWidth, h = hero.clientHeight, tall = w / h < 0.9, top;
    hero.classList.toggle('tall', tall);
    if (tall) {                                  // 竖屏：画面只占上半屏，下半屏留给标题
      st.W = w * 1.9; st.H = st.W / RATIO; st.shift = -(st.W - w) * 0.12; top = h * 0.09;
    } else {
      if (w / h > RATIO) { st.W = w; st.H = w / RATIO; } else { st.H = h; st.W = h * RATIO; }
      st.shift = -(st.W - w) * 0.36; top = -(st.H - h) * 0.5;
    }
    stageEl.style.width = st.W + 'px'; stageEl.style.height = st.H + 'px';
    stageEl.style.transform = 'translate3d(' + st.shift + 'px,' + top + 'px,0)';
    st.view0 = -st.shift / st.W; st.view1 = (-st.shift + w) / st.W;     // 屏幕在画面里的左右边
  }
  function layer(file, cls) {
    var el = document.createElement('i'); el.className = 'lay ' + (cls || '');
    el.style.backgroundImage = 'url(' + DIR + file + ')'; stageEl.appendChild(el); return el;
  }
  // 演员：hf 身高占画面高度的比例，fw/fh 一格的宽高，frames 横排几格
  function actor(file, hf, fw, fh, frames) {
    var el = document.createElement('i'); el.className = 'act';
    if (file) { el.style.backgroundImage = 'url(' + DIR + file + ')'; el.style.backgroundSize = ((frames || 1) * 100) + '% 100%'; }
    stageEl.appendChild(el);
    return { el: el, hf: hf, ar: fw / fh, frames: frames || 1 };
  }
  function put(a, cx, cy, opacity, f, extra, scale) {
    a.el.style.opacity = opacity;
    if (!opacity) return;
    var h = a.hf * st.H * (scale || 1), w = h * a.ar;
    a.el.style.width = w + 'px'; a.el.style.height = h + 'px';
    if (a.frames > 1) a.el.style.backgroundPosition = ((f % a.frames) * 100 / (a.frames - 1)) + '% 0';
    a.el.style.transform = 'translate3d(' + (cx * st.W - w / 2) + 'px,' + (cy * st.H - h / 2) + 'px,0)' + (extra || '');
  }

  // —— 台上的东西（先放的在后面）——
  var mid = layer('mid.webp');
  var TOWER_X = 0.105, TOWER_Y = 0.60, TOWER_H = 0.50;
  var tower = actor('l_tower.webp', TOWER_H, 180, 480, 1), glass = actor('l_glass.webp', TOWER_H, 180, 480, 1);
  var STN_X = 0.27, STN_Y = 0.755, STN_H = 0.30;
  var glow = actor('', 0.95, 1, 1, 1); glow.el.className = 'act lampglow';
  var stn = actor('station.webp', STN_H, 524, 476, 1), stnLit = actor('station_lit.webp', STN_H, 524, 476, 1);
  var boss = actor('boss_fly.webp', 0.46, 348, 251, 8), bossHurt = actor('boss_hurt.webp', 0.46, 348, 251, 4);
  var fluffs = [actor('l_fluff.webp', 0.15, 158, 158, 8), actor('l_fluff.webp', 0.15, 158, 158, 8)];
  var PLANE_H = 0.15;
  var scarf = actor('l_scarf.webp', PLANE_H, 240, 144, 4), body = actor('l_plane.webp', PLANE_H, 240, 144, 1), prop = actor('l_prop.webp', PLANE_H * 0.61, 32, 88, 1);
  var shots = []; for (var i = 0; i < 10; i++) { var s = document.createElement('i'); s.className = 'act tracer'; stageEl.appendChild(s); shots.push(s); }
  var bursts = [actor('l_burst.webp', 0.13, 1, 1, 1), actor('l_burst.webp', 0.13, 1, 1, 1)];
  var front = layer('front.webp');
  var band = document.querySelector('.cutin'), eyes = document.querySelector('.cutin .eyes'), line = document.querySelector('.cutin .line');

  // —— 时间表（秒）——
  var T = {
    fluff: [{ t: 1.3, y: 0.30 }, { t: 2.3, y: 0.44 }],   // 两只小影怪被打散的时刻
    rise: 3.2, risen: 4.7,                                // 首领从海里升起
    cut: 4.7, cutEnd: 6.2,                                // 横切特写
    hits: [6.7, 7.3, 7.9, 8.5, 9.1],                      // 首领挨的五下，最后一下打散
    gone: 10.1,
    lamp: 9.9, lampOn: 10.9, lampOff: 12.4               // 灯站亮灯，快到头时暗回去
  };
  var FLY = 0.38;                                          // 子弹飞多久

  function planePos(t) {
    var x = 0.30 + 0.012 * Math.sin(t * 0.9);
    var y = 0.36 + 0.035 * Math.sin(t * 1.15) + 0.012 * Math.sin(t * 2.3);
    if (t > T.rise && t < T.gone) y = lerp(y, 0.40 + 0.02 * Math.sin(t * 2.1), ease((t - T.rise) / 1.2));
    return { x: x, y: y, tilt: 3 * Math.cos(t * 1.15) };
  }
  function bossBase(t) {
    var n = ease((t - T.rise) / (T.risen - T.rise));
    return { x: 0.73 + 0.008 * Math.sin(t * 1.3), y: lerp(1.10, 0.40, n) + 0.014 * Math.sin(t * 1.7) };
  }

  function draw(t) {
    t = ((t % LOOP) + LOOP) % LOOP;
    var k = st.H / st.W;                       // 高度比例换成横向比例时乘它
    // 竖屏：把飞机和首领拉近到屏幕里
    var narrow = st.view1 - st.view0 < 0.7;
    var px0 = narrow ? st.view0 + (st.view1 - st.view0) * 0.36 : 0.30;
    var bx0 = narrow ? st.view0 + (st.view1 - st.view0) * 0.80 : 0.73;

    // 灯塔：玻璃罩一明一暗
    put(tower, TOWER_X, TOWER_Y, 1, 0);
    put(glass, TOWER_X, TOWER_Y, 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.4)), 0);

    // 灯站：打退首领后亮起来
    var lit = t < T.lamp ? 0 : t < T.lampOn ? ease((t - T.lamp) / (T.lampOn - T.lamp)) : 1 - ease((t - T.lampOff) / (LOOP - T.lampOff));
    put(stn, STN_X, STN_Y, 1, 0);
    put(stnLit, STN_X, STN_Y, lit, 0);
    put(glow, STN_X + 0.046, STN_Y + 0.01, lit * (0.85 + 0.15 * Math.sin(t * 5)), 0, '', 0.75 + 0.25 * lit);

    // 飞机
    var p = planePos(t); p.x += px0 - 0.30;
    var rot = ' rotate(' + p.tilt.toFixed(2) + 'deg)';
    put(scarf, p.x - PLANE_H * k * 0.62, p.y - PLANE_H * 0.02, 1, Math.floor(t * 9), rot);
    put(body, p.x, p.y, 1, 0, rot);
    put(prop, p.x + PLANE_H * k * 0.80, p.y + PLANE_H * 0.02, 0.55 + 0.25 * Math.sin(t * 40), 0, rot + ' scaleY(' + (0.9 + 0.1 * Math.sin(t * 31)) + ')');
    var mx = p.x + PLANE_H * k * 0.86, my = p.y + PLANE_H * 0.10;      // 枪口

    // 两只小影怪：飘进来，被打散
    var targets = [];
    for (var i = 0; i < fluffs.length; i++) {
      var F = T.fluff[i], d = t - F.t, fx = lerp(st.view1 + 0.06, bx0 - 0.08, easeOut((t - (F.t - 1.5)) / 1.5)), fy = F.y + 0.012 * Math.sin(t * 3 + i);
      if (t < F.t - 1.5) put(fluffs[i], 0, 0, 0, 0);
      else if (d < 0) put(fluffs[i], fx, fy, 1, Math.floor(t * 10));
      else if (d < 0.5) put(fluffs[i], fx + 0.05 * easeOut(d / 0.3), fy, 1 - d / 0.5, Math.floor(t * 10), ' rotate(' + (20 * d / 0.5) + 'deg)', 1 - 0.35 * d / 0.5);
      else put(fluffs[i], 0, 0, 0, 0);
      targets.push({ t: F.t, x: fx, y: fy });
    }

    // 首领：升起 → 挨打（后仰、退开、再顶回来）→ 散掉
    var b = bossBase(t); b.x += bx0 - 0.73;
    var bo = t >= T.rise && t < T.gone ? 1 : 0, hurt = -1, back = 0, tilt = 0, sc = 1, last = T.hits[T.hits.length - 1];
    for (var h = 0; h < T.hits.length; h++) {
      var dh = t - T.hits[h];
      if (dh >= 0 && dh < 0.55 && h < T.hits.length - 1) {
        hurt = Math.min(3, Math.floor(dh / 0.11));
        back = 0.045 * easeOut(dh / 0.14) * (1 - ease((dh - 0.22) / 0.33));       // 被推开再回来
        tilt = 9 * (1 - clamp01(dh / 0.4));
      }
      targets.push({ t: T.hits[h], x: b.x - 0.07, y: b.y - 0.03 + 0.03 * ((h % 3) - 1) });
    }
    if (t >= last) {                                                             // 最后一下：整个退远、缩小、散掉
      var n = clamp01((t - last) / (T.gone - last));
      hurt = Math.min(3, Math.floor(n * 6) % 4); back = 0.16 * easeOut(n); tilt = 16 * n; sc = 1 - 0.3 * n; bo = 1 - n * n;
    }
    var bext = ' rotate(' + tilt.toFixed(2) + 'deg)';
    put(boss, b.x + back, b.y, hurt < 0 ? bo : 0, Math.floor(t * 9), bext, sc);
    put(bossHurt, b.x + back, b.y, hurt >= 0 ? bo : 0, Math.max(0, hurt), bext, sc);

    // 子弹和命中的火花
    var si = 0, bi = 0;
    for (var q = 0; q < targets.length; q++) {
      var g = targets[q], u = (t - (g.t - FLY)) / FLY;
      if (u >= 0 && u < 1 && si < shots.length) {
        var sx = lerp(mx, g.x, u), sy = lerp(my, g.y, u), len = 0.028 * st.W, ang = Math.atan2((g.y - my) * st.H, (g.x - mx) * st.W);
        var el = shots[si++]; el.style.opacity = 1; el.style.width = len + 'px';
        el.style.transform = 'translate3d(' + (sx * st.W - len) + 'px,' + (sy * st.H) + 'px,0) rotate(' + ang + 'rad)';
      }
      var e = t - g.t;
      if (e >= 0 && e < 0.32 && bi < bursts.length) put(bursts[bi++], g.x, g.y, 1 - e / 0.32, 0, '', 0.6 + 0.9 * easeOut(e / 0.32));
    }
    while (si < shots.length) shots[si++].style.opacity = 0;
    while (bi < bursts.length) put(bursts[bi++], 0, 0, 0, 0);

    // 横切特写：斜带子从右往左撕开，眼睛慢慢推近，再合上
    if (band) {
      var c = t - T.cut, cl = T.cutEnd - T.cut;
      if (c < 0 || c > cl) { band.style.opacity = 0; band.style.visibility = 'hidden'; }
      else {
        var open = easeOut(c / 0.28) * (1 - ease((c - (cl - 0.25)) / 0.25));
        band.style.visibility = 'visible'; band.style.opacity = 1;
        band.style.clipPath = 'polygon(' + (100 - 100 * open) + '% 0, 100% 0, 100% 100%, ' + (100 - 100 * open) + '% 100%)';
        eyes.style.transform = 'translate3d(' + (-2 - 3 * c / cl) + '%,0,0) scale(' + (1.02 + 0.07 * c / cl) + ')';
        line.style.opacity = ease((c - 0.25) / 0.3);
      }
    }
  }

  measure();
  var held = null, start = performance.now(), on = true, raf = 0;
  function frame(now) { raf = 0; if (!on) return; draw(held != null ? held : (now - start) / 1000); if (held == null) raf = requestAnimationFrame(frame); }
  function kick() { if (!raf && on) raf = requestAnimationFrame(frame); }
  window.addEventListener('resize', function () { measure(); if (STILL || held != null) draw(STILL ? 7.5 : held); });
  if (STILL) { draw(7.5); hero.classList.add('ready'); return; }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { on = en[0].isIntersecting; kick(); }).observe(hero);
  // 点一下、按空格或回车：跳过特写
  function skip() { var t = ((performance.now() - start) / 1000) % LOOP; if (t > T.cut && t < T.cutEnd) start -= (T.cutEnd - t) * 1000; }
  hero.addEventListener('pointerdown', skip);
  window.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') skip(); });
  hero.classList.add('ready'); kick();
  window.__hero = { hold: function (t) { held = t; draw(t); }, play: function () { held = null; kick(); }, T: T };
})();
