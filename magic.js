/* Сказочный фон и анимации BookMagic.
   Фон: звёзды и волшебная пыльца на canvas. Плывут вверх и мерцают, расступаются у курсора,
   смещаются при прокрутке и движении мыши; за курсором тянутся искры, клик или тап рассыпает их веером,
   изредка пролетает падающая звезда. Анимации блоков: GSAP + ScrollTrigger.
   При «уменьшить движение» фон рисуется один раз и стоит, блоки видны сразу. */
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouseLike = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const tok = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const rnd = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const mod = (a, n) => ((a % n) + n) % n;
  const TAU = Math.PI * 2;
  const gold = tok('--gold'), violet = tok('--violet-2'), pink = tok('--pink'), lime = tok('--lime'), white = tok('--card');

  // заготовки рисуются один раз: мягкое свечение и звёздочка с четырьмя лучами
  const sprite = (color, star) => {
    const s = 64, m = s / 2, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(m, m, 0, m, m, m);
    glow.addColorStop(0, rgba(color, star ? 0.55 : 0.8));
    glow.addColorStop(star ? 0.35 : 0.4, rgba(color, star ? 0.12 : 0.3));
    glow.addColorStop(1, rgba(color, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, s, s);
    if (star) {
      const r = m * 0.95, k = r * 0.13;
      g.beginPath();
      g.moveTo(m, m - r);
      g.quadraticCurveTo(m + k, m - k, m + r, m);
      g.quadraticCurveTo(m + k, m + k, m, m + r);
      g.quadraticCurveTo(m - k, m + k, m - r, m);
      g.quadraticCurveTo(m - k, m - k, m, m - r);
      g.fillStyle = color;
      g.fill();
      g.beginPath();
      g.arc(m, m, r * 0.12, 0, TAU);
      g.fillStyle = white;
      g.fill();
    }
    return c;
  };
  const stars = [gold, gold, violet, pink].map((c) => sprite(c, true));
  const dust = [violet, pink, gold].map((c) => sprite(c, false));
  const sparkImgs = [gold, gold, violet, pink, lime].map((c) => sprite(c, true));

  const layer = (cls) => {
    const c = document.createElement('canvas');
    c.className = cls;
    c.setAttribute('aria-hidden', 'true');
    document.body.append(c);
    return c;
  };
  const bg = layer('magic'), fx = layer('magic-fx');
  const b = bg.getContext('2d'), f = fx.getContext('2d');

  let W = 0, H = 0, dpr = 1, motes = [], scrollS = scrollY, nextComet = performance.now() + 4000, fxDirty = false, raf = 0;
  const sparks = [], comets = [];
  const pointer = { x: -1e4, y: -1e4, tx: 0, ty: 0, nx: 0, ny: 0 };
  const PAD = 60, REACH = 150; // запас за краем экрана; радиус, в котором пыльца расступается

  const mote = () => {
    const roll = Math.random(), star = roll < 0.55, haze = roll > 0.93, z = rnd(0.35, 1);
    return {
      star, z, x: rnd(0, W), y: rnd(0, H),
      r: star ? rnd(6, 15) * z : haze ? rnd(70, 130) : rnd(12, 34) * z, // haze: крупные размытые пятна света
      a: star ? rnd(0.55, 1) : haze ? rnd(0.08, 0.16) : rnd(0.16, 0.4),
      img: pick(star ? stars : dust),
      rot: rnd(0, TAU), spin: rnd(-0.008, 0.008), tw: rnd(0, TAU), tws: rnd(0.01, 0.04),
      vx: rnd(-0.12, 0.12), vy: -rnd(0.04, 0.22), px: 0, py: 0, pvx: 0, pvy: 0,
    };
  };
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth;
    H = bg.clientHeight || innerHeight;
    for (const c of [bg, fx]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    motes = Array.from({ length: Math.min(140, Math.round((W * H) / 10000)) }, mote);
  };

  const drawMotes = (move) => {
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, bg.width, bg.height);
    for (const m of motes) {
      if (move) { m.x += m.vx; m.y += m.vy * (0.5 + m.z); m.rot += m.spin; m.tw += m.tws; }
      const sx = mod(m.x + pointer.nx * 50 * m.z, W + PAD * 2) - PAD + m.px;
      const sy = mod(m.y - scrollS * 0.3 * m.z + pointer.ny * 36 * m.z, H + PAD * 2) - PAD + m.py;
      let glow = 1;
      if (move) {
        const dx = sx - pointer.x, dy = sy - pointer.y, d = Math.hypot(dx, dy);
        if (d < REACH && d > 0.1) {
          const k = (1 - d / REACH) * 0.9;
          m.pvx += (dx / d) * k; m.pvy += (dy / d) * k;
          glow += (1 - d / REACH) * 1.2;
        }
        m.pvx *= 0.9; m.pvy *= 0.9;
        m.px = (m.px + m.pvx) * 0.97; m.py = (m.py + m.pvy) * 0.97;
      }
      b.globalAlpha = Math.min(1, m.a * (0.6 + 0.4 * Math.sin(m.tw)) * glow);
      const s = m.r * 2;
      if (m.star) {
        const c = Math.cos(m.rot) * dpr, n = Math.sin(m.rot) * dpr;
        b.setTransform(c, n, -n, c, sx * dpr, sy * dpr);
        b.drawImage(m.img, -m.r, -m.r, s, s);
      } else {
        b.setTransform(dpr, 0, 0, dpr, 0, 0);
        b.drawImage(m.img, sx - m.r, sy - m.r, s, s);
      }
    }
  };

  const drawComets = (now) => {
    if (now > nextComet) {
      nextComet = now + rnd(6000, 13000);
      const dir = Math.random() < 0.5 ? 1 : -1, ang = rnd(0.25, 0.5);
      comets.push({ x: (dir > 0 ? rnd(-0.1, 0.5) : rnd(0.5, 1.1)) * W, y: rnd(0, 0.35) * H, vx: Math.cos(ang) * 11 * dir, vy: Math.sin(ang) * 11, life: 1 });
    }
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = comets.length; i--;) {
      const c = comets[i];
      c.x += c.vx; c.y += c.vy; c.life -= 0.012;
      if (c.life <= 0) { comets.splice(i, 1); continue; }
      const tx = c.x - c.vx * 12, ty = c.y - c.vy * 12, g = b.createLinearGradient(c.x, c.y, tx, ty);
      g.addColorStop(0, rgba(gold, 0.9 * c.life));
      g.addColorStop(1, rgba(gold, 0));
      b.globalAlpha = 1;
      b.strokeStyle = g;
      b.lineWidth = 2;
      b.lineCap = 'round';
      b.beginPath(); b.moveTo(c.x, c.y); b.lineTo(tx, ty); b.stroke();
      b.globalAlpha = c.life;
      b.drawImage(stars[0], c.x - 10, c.y - 10, 20, 20);
    }
  };

  const spark = (x, y, vx, vy, big) => {
    if (sparks.length > 220) sparks.shift();
    sparks.push({ x, y, vx, vy, r: rnd(big ? 4 : 3, big ? 11 : 7), life: 1, decay: rnd(0.012, 0.025), rot: rnd(0, TAU), spin: rnd(-0.15, 0.15), img: pick(sparkImgs) });
  };
  const burst = (x, y) => {
    for (let i = 0; i < 24; i++) {
      const a = rnd(0, TAU), v = rnd(1.5, 5);
      spark(x, y, Math.cos(a) * v, Math.sin(a) * v - 1.2, true);
    }
  };
  const drawSparks = () => {
    if (!sparks.length && !fxDirty) return;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, fx.width, fx.height);
    fxDirty = sparks.length > 0;
    for (let i = sparks.length; i--;) {
      const p = sparks[i];
      p.vy += 0.06; p.vx *= 0.97; p.vy *= 0.97;
      p.x += p.vx; p.y += p.vy; p.rot += p.spin; p.life -= p.decay;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      const r = p.r * (0.4 + 0.6 * p.life), c = Math.cos(p.rot) * dpr, n = Math.sin(p.rot) * dpr;
      f.globalAlpha = p.life;
      f.setTransform(c, n, -n, c, p.x * dpr, p.y * dpr);
      f.drawImage(p.img, -r, -r, r * 2, r * 2);
    }
  };

  const frame = (now) => {
    pointer.nx += (pointer.tx - pointer.nx) * 0.04;
    pointer.ny += (pointer.ty - pointer.ny) * 0.04;
    scrollS += (scrollY - scrollS) * 0.08;
    drawMotes(true);
    drawComets(now);
    drawSparks();
    raf = requestAnimationFrame(frame);
  };
  const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };

  size();
  let resizeT;
  addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      if (innerWidth === W && bg.clientHeight === H) return; // на телефоне панель адреса меняет высоту окна, фон от этого не пересобираем
      size();
      if (still) drawMotes(false);
    }, 150);
  });

  if (still) {
    drawMotes(false);
  } else {
    let lastX = 0, lastY = 0;
    const away = () => { pointer.x = pointer.y = -1e4; };
    addEventListener('pointermove', (e) => {
      pointer.x = e.clientX; pointer.y = e.clientY;
      pointer.tx = e.clientX / W - 0.5; pointer.ty = e.clientY / H - 0.5;
      if (e.pointerType !== 'mouse') return;
      const d = Math.hypot(e.clientX - lastX, e.clientY - lastY);
      if (d < 12) return;
      lastX = e.clientX; lastY = e.clientY;
      for (let i = Math.min(3, Math.floor(d / 16)) || 1; i--;) spark(e.clientX + rnd(-4, 4), e.clientY + rnd(-4, 4), rnd(-0.6, 0.6), rnd(-0.8, 0.2), false);
    }, { passive: true });
    addEventListener('pointerdown', (e) => burst(e.clientX, e.clientY), { passive: true });
    addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && away());
    addEventListener('pointercancel', away);
    root.addEventListener('pointerleave', away);
    document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : run()));
    run();
  }

  // анимации блоков
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger) { root.classList.remove('js'); return; }
  if (still) return; // CSS не прячет блоки, когда движение отключено
  gsap.registerPlugin(ScrollTrigger);

  const art = document.querySelector('.hero__art');
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .fromTo(art, { autoAlpha: 0, scale: 0.9, y: 30 }, { autoAlpha: 1, scale: 1, y: 0, duration: 1.4 })
    .fromTo('.hero [data-reveal]:not(.hero__art)', { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.15)
    .add(() => {
      gsap.to(art, { yPercent: -3, rotation: 0.8, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      if (!mouseLike) return;
      const xTo = gsap.quickTo(art, 'x', { duration: 1.2, ease: 'power3' });
      const yTo = gsap.quickTo(art, 'y', { duration: 1.2, ease: 'power3' });
      addEventListener('pointermove', (e) => { xTo((e.clientX / innerWidth - 0.5) * 26); yTo((e.clientY / innerHeight - 0.5) * 18); }, { passive: true });
    });

  const blocks = gsap.utils.toArray('main > :not(.hero) [data-reveal], .cta [data-reveal]');
  const above = blocks.filter((el) => el.getBoundingClientRect().bottom < 0);
  gsap.set(above, { autoAlpha: 1 }); // страницу открыли уже прокрученной: то, что выше, просто показываем
  ScrollTrigger.batch(blocks.filter((el) => !above.includes(el)), {
    start: 'top 88%',
    once: true,
    // после появления снимаем transform и translate: GSAP ставит translate: none, а он гасит подъём карточек при наведении
    onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, y: 44 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, clearProps: 'transform,translate,rotate,scale' }),
  });
  gsap.fromTo('.shelf__in', { scale: 0.92 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.shelf', start: 'top bottom', end: 'center center', scrub: 1 } });
  gsap.to('.cta__gift', { yPercent: -6, rotation: 4, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
})();
