(() => {
  'use strict';

  const canvas = document.getElementById('scene-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const W = 180;
  const H = 228;

  const stageEl = document.getElementById('app');
  const touchZone = document.getElementById('touch-zone');
  const topBadge = document.getElementById('top-badge');
  const dialogMain = document.getElementById('dialog-main');
  const dialogSub = document.getElementById('dialog-sub');
  const actionBar = document.getElementById('action-bar');
  const replayBtn = document.getElementById('replay-btn');
  const muteBtn = document.getElementById('mute-btn');
  const muteIcon = document.getElementById('mute-icon');
  const flashOverlay = document.getElementById('flash-overlay');
  const shockBadge = document.getElementById('shock-badge');

  // --- Helpers ---
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutQuad = (t) => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  };

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const k = clamp(t, 0, 1);
    const r = Math.round(a[0] + (b[0] - a[0]) * k);
    const g = Math.round(a[1] + (b[1] - a[1]) * k);
    const bl = Math.round(a[2] + (b[2] - a[2]) * k);
    return `rgb(${r},${g},${bl})`;
  }

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function pixelEllipse(cx, cy, rx, ry, color) {
    ctx.fillStyle = color;
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      const dxSq = 1 - dy * dy;
      if (dxSq < 0) continue;
      const span = Math.sqrt(dxSq) * rx;
      const sx = Math.round(cx - span);
      const ex = Math.round(cx + span);
      if (ex >= sx) {
        ctx.fillRect(sx, y, ex - sx + 1, 1);
      }
    }
  }

  // --- 8-bit Web Audio Sound Engine ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, start, dur, type = 'square', vol = 0.08, endFreq = null) {
      const ac = this.ensure();
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + dur);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }

    playBlow() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const dur = 0.85;
      const bufferSize = Math.floor(ac.sampleRate * dur);
      const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ac.createBufferSource();
      noise.buffer = buffer;

      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + dur);
      filter.Q.value = 1.8;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);

      // Soft candle puff-out blips
      [0.42, 0.52, 0.6, 0.68, 0.76].forEach((offset, idx) => {
        this.playTone(520 - idx * 45, now + offset, 0.07, 'triangle', 0.05, 190);
      });
    }

    playAgingChaos() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;

      // Shock sting
      this.playTone(880, now, 0.09, 'square', 0.09, 220);
      this.playTone(620, now + 0.09, 0.14, 'sawtooth', 0.08, 130);

      // Rapid descending cursed 8-bit aging arpeggio
      const notes = [659, 622, 587, 554, 523, 493, 466, 440, 392, 349, 311, 277, 246, 207, 174];
      notes.forEach((n, i) => {
        this.playTone(n, now + 0.24 + i * 0.085, 0.09, 'square', 0.065, n * 0.88);
      });

      // Comical hair-pluck / popping sounds
      [0.45, 0.72, 0.95, 1.15, 1.38, 1.56].forEach((off, idx) => {
        this.playTone(300 + idx * 40, now + off, 0.06, 'triangle', 0.07, 720);
      });
    }

    playCursedFanfare() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;

      // Fake celebratory pickup -> cursed sad trombone "띠로리~"
      this.playTone(392, now, 0.12, 'square', 0.075);
      this.playTone(523.25, now + 0.13, 0.16, 'square', 0.08);
      // Waa-waa-waa-waaaaa
      this.playTone(392, now + 0.36, 0.24, 'sawtooth', 0.075, 378);
      this.playTone(369.99, now + 0.62, 0.24, 'sawtooth', 0.075, 356);
      this.playTone(349.23, now + 0.88, 0.24, 'sawtooth', 0.075, 336);
      this.playTone(329.63, now + 1.14, 0.68, 'sawtooth', 0.08, 282);
    }

    playSingleHairDrop() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      this.playTone(540, now, 0.14, 'triangle', 0.04, 240);
    }
  }

  const sound = new SoundEngine();

  // --- Scene State ---
  const STATES = {
    IDLE: 'IDLE',
    BLOWING: 'BLOWING',
    AGING: 'AGING',
    GRANDMA: 'GRANDMA',
  };

  let state = STATES.IDLE;
  let stateTime = 0;
  let globalTime = 0;
  let lastTs = 0;
  let shockTriggered = false;
  let fanfareTriggered = false;
  let nextStrayHairAt = 0;

  // --- Dynamic Particles ---
  const stars = [
    { x: 26, y: 24, phase: 0.2 },
    { x: 52, y: 21, phase: 1.5 },
    { x: 74, y: 28, phase: 2.8 },
    { x: 112, y: 20, phase: 0.9 },
    { x: 136, y: 27, phase: 3.6 },
    { x: 152, y: 38, phase: 2.1 },
    { x: 42, y: 42, phase: 4.1 },
    { x: 126, y: 46, phase: 1.1 },
    { x: 29, y: 60, phase: 5.0 },
    { x: 148, y: 64, phase: 2.4 },
  ];

  const snowflakes = Array.from({ length: 48 }, (_, i) => ({
    x: 18 + Math.random() * 144,
    y: 16 + Math.random() * 98,
    vy: 8 + Math.random() * 14,
    vx: -4 + Math.random() * 6,
    size: i % 7 === 0 ? 2 : 1,
    phase: Math.random() * Math.PI * 2,
  }));

  const candles = [
    { x: 70, y: 151, h: 14, color: '#ff96b4', stripe: '#fff0f5', lit: true, blowOutAt: 0.45 },
    { x: 80, y: 147, h: 16, color: '#8be0ff', stripe: '#eefaff', lit: true, blowOutAt: 0.56 },
    { x: 90, y: 145, h: 17, color: '#ffe074', stripe: '#fffbe0', lit: true, blowOutAt: 0.65 },
    { x: 100, y: 147, h: 16, color: '#9cf0b2', stripe: '#edfff2', lit: true, blowOutAt: 0.74 },
    { x: 110, y: 151, h: 14, color: '#d7a6ff', stripe: '#f7ecff', lit: true, blowOutAt: 0.82 },
  ];

  let windParticles = [];
  let smokeParticles = [];
  let fallingHairs = [];
  let landedHairs = [];
  let confetti = [];
  let sweatDrops = [];
  let hairSpawnAccum = 0;

  function resetParticles() {
    windParticles = [];
    smokeParticles = [];
    fallingHairs = [];
    landedHairs = [];
    confetti = [];
    sweatDrops = [];
    hairSpawnAccum = 0;
    candles.forEach((c) => {
      c.lit = true;
    });
  }

  function spawnHairChunk(cx, cy, count = 1, singleDramatic = false) {
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const startX = singleDramatic ? cx + (-4 + Math.random() * 8) : cx + side * (5 + Math.random() * 20);
      const startY = singleDramatic ? cy - 22 : cy - 18 + Math.random() * 26;
      const isClump = !singleDramatic && Math.random() < 0.3;
      fallingHairs.push({
        x: startX,
        y: startY,
        vx: singleDramatic ? side * 4 : side * (8 + Math.random() * 20),
        vy: singleDramatic ? 6 : -14 - Math.random() * 18,
        gravity: singleDramatic ? 14 : 62 + Math.random() * 25,
        len: singleDramatic ? 9 : isClump ? 7 : 5 + Math.floor(Math.random() * 5),
        clump: isClump,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleFreq: singleDramatic ? 5 : 9 + Math.random() * 5,
        landY: 162 + Math.random() * 54,
        color: Math.random() < 0.75 ? '#eef0f6' : '#c8ccd8',
      });
    }
  }

  function spawnConfetti() {
    confetti = Array.from({ length: 34 }, () => ({
      x: 8 + Math.random() * (W - 16),
      y: -8 - Math.random() * 90,
      vy: 14 + Math.random() * 22,
      vx: -8 + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
      w: Math.random() < 0.5 ? 2 : 3,
      h: 2,
      color: ['#e8e8f0', '#ffd466', '#ff8fb1', '#9ec5fe', '#bfc3cf'][Math.floor(Math.random() * 5)],
    }));
  }

  function triggerFlash() {
    flashOverlay.classList.remove('flash-active');
    void flashOverlay.offsetWidth;
    flashOverlay.classList.add('flash-active');
  }

  function setStageClass(cls) {
    stageEl.classList.remove('state-idle', 'state-blowing', 'state-aging', 'state-grandma');
    stageEl.classList.add(cls);
  }

  function startBlowSequence() {
    if (state !== STATES.IDLE) return;
    state = STATES.BLOWING;
    stateTime = 0;
    shockTriggered = false;
    fanfareTriggered = false;

    setStageClass('state-blowing');
    dialogMain.textContent = '후~~~~~ 💨';
    dialogSub.innerHTML = '소원을 비는 중...';
    sound.playBlow();
  }

  function resetToIdle() {
    state = STATES.IDLE;
    stateTime = 0;
    shockTriggered = false;
    fanfareTriggered = false;
    resetParticles();

    setStageClass('state-idle');
    topBadge.textContent = '★ HAPPY BIRTHDAY ★';
    dialogMain.textContent = '예가인님 생일 축하 합니다';
    dialogSub.innerHTML = '<span class="blink-dot">▶</span> 화면을 터치하여 초를 부세요';
    actionBar.classList.add('hidden');
    shockBadge.classList.add('hidden');
  }

  // --- Input Events (Instagram WebView & Mobile friendly) ---
  function handlePrimaryTap(e) {
    if (e.target.closest('#mute-btn') || e.target.closest('#replay-btn')) return;
    if (state === STATES.IDLE) {
      e.preventDefault();
      startBlowSequence();
    }
  }

  touchZone.addEventListener('pointerdown', handlePrimaryTap);
  document.getElementById('dialog-box').addEventListener('pointerdown', handlePrimaryTap);
  touchZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startBlowSequence();
    }
  });

  replayBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resetToIdle();
  });

  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sound.muted = !sound.muted;
    muteIcon.textContent = sound.muted ? '🔇' : '🔊';
  });

  // --- Update Simulation ---
  function update(dt) {
    globalTime += dt;
    stateTime += dt;

    // Snowflakes outside window (always peacefully falling!)
    for (const f of snowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(globalTime * 1.6 + f.phase) * 5) * dt;
      if (f.y > 116) {
        f.y = 15;
        f.x = 18 + Math.random() * 144;
      }
      if (f.x < 17) f.x = 162;
      if (f.x > 163) f.x = 18;
    }

    // State machine
    if (state === STATES.BLOWING) {
      // Spawn wind streaks from mouth to cake
      if (stateTime < 0.88 && Math.random() < 0.72) {
        windParticles.push({
          x: 86 + Math.random() * 8,
          y: 97 + Math.random() * 3,
          vx: -28 + Math.random() * 56,
          vy: 56 + Math.random() * 34,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.2,
          len: 5 + Math.floor(Math.random() * 6),
        });
      }

      // Extinguish candles one by one
      for (const c of candles) {
        if (c.lit && stateTime >= c.blowOutAt) {
          c.lit = false;
          for (let s = 0; s < 5; s++) {
            smokeParticles.push({
              x: c.x + (-1 + Math.random() * 2),
              y: c.y - 2,
              vx: -4 + Math.random() * 8,
              vy: -12 - Math.random() * 10,
              life: 0,
              maxLife: 1.1 + Math.random() * 0.8,
              size: 2,
            });
          }
        }
      }

      if (stateTime >= 1.15) {
        state = STATES.AGING;
        stateTime = 0;
        setStageClass('state-aging');
        triggerFlash();
        shockBadge.classList.remove('hidden');
        dialogMain.textContent = '어...?! 잠깐만...!!';
        dialogSub.textContent = '갑자기 머리가... 얼굴이...?!';
        sound.playAgingChaos();
        // Immediate burst of white hair shedding
        spawnHairChunk(90, 82, 14);
        sweatDrops.push({ x: 64, y: 74, vy: 18, life: 0, maxLife: 0.9 });
        sweatDrops.push({ x: 115, y: 72, vy: 22, life: 0, maxLife: 0.9 });
      }
    } else if (state === STATES.AGING) {
      // Secondary shock flash halfway through aging
      if (!shockTriggered && stateTime >= 0.85) {
        shockTriggered = true;
        triggerFlash();
        spawnHairChunk(90, 84, 18);
        sweatDrops.push({ x: 62, y: 78, vy: 24, life: 0, maxLife: 0.9 });
        sweatDrops.push({ x: 118, y: 76, vy: 20, life: 0, maxLife: 0.9 });
      }

      // Continuous frantic white hair shedding
      if (stateTime < 1.85) {
        hairSpawnAccum += dt * 36;
        while (hairSpawnAccum >= 1) {
          hairSpawnAccum -= 1;
          spawnHairChunk(90, 84, 1);
        }
      }

      // Lingering candle smoke
      if (Math.random() < 0.28) {
        const c = candles[Math.floor(Math.random() * candles.length)];
        smokeParticles.push({
          x: c.x,
          y: c.y - 2,
          vx: -3 + Math.random() * 6,
          vy: -10 - Math.random() * 6,
          life: 0,
          maxLife: 1.2,
          size: 2,
        });
      }

      if (stateTime >= 2.15) {
        state = STATES.GRANDMA;
        stateTime = 0;
        setStageClass('state-grandma');
        shockBadge.classList.add('hidden');
        topBadge.textContent = '26세가 얼마 남지 않았어요 !!';
        dialogMain.textContent = '축하합니다';
        dialogSub.textContent = '27살이 16일 남았어요';
        actionBar.classList.remove('hidden');
        spawnConfetti();
        if (!fanfareTriggered) {
          fanfareTriggered = true;
          sound.playCursedFanfare();
        }
        // Schedule hilarious occasional stray white hair drop
        nextStrayHairAt = 2.6;
      }
    } else if (state === STATES.GRANDMA) {
      // Subtle lingering smoke
      if (Math.random() < 0.08) {
        const c = candles[Math.floor(Math.random() * candles.length)];
        smokeParticles.push({
          x: c.x,
          y: c.y - 2,
          vx: -2 + Math.random() * 4,
          vy: -8 - Math.random() * 5,
          life: 0,
          maxLife: 1.3,
          size: 1,
        });
      }

      // Occasional single dramatic white hair drifting off her balding scalp
      if (stateTime >= nextStrayHairAt) {
        nextStrayHairAt = stateTime + 3.4 + Math.random() * 2.2;
        spawnHairChunk(90, 90, 1, true);
        sound.playSingleHairDrop();
      }
    }

    // Update wind particles
    for (let i = windParticles.length - 1; i >= 0; i--) {
      const p = windParticles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife) windParticles.splice(i, 1);
    }

    // Update smoke particles
    for (let i = smokeParticles.length - 1; i >= 0; i--) {
      const s = smokeParticles[i];
      s.life += dt;
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(globalTime * 4 + i) * 5) * dt;
      if (s.life >= s.maxLife) smokeParticles.splice(i, 1);
    }

    // Update falling white hairs -> land on cake & table!
    for (let i = fallingHairs.length - 1; i >= 0; i--) {
      const h = fallingHairs[i];
      h.vy += h.gravity * dt;
      h.x += (h.vx + Math.sin(globalTime * h.wobbleFreq + h.wobblePhase) * 14) * dt;
      h.y += h.vy * dt;
      h.vx *= 0.96;
      if (h.y >= h.landY) {
        if (landedHairs.length < 55) {
          landedHairs.push({
            x: clamp(h.x, 12, W - 18),
            y: clamp(h.landY, 162, H - 10),
            len: h.len,
            clump: h.clump,
            color: h.color,
          });
        }
        fallingHairs.splice(i, 1);
      }
    }

    // Update sweat drops
    for (let i = sweatDrops.length - 1; i >= 0; i--) {
      const d = sweatDrops[i];
      d.life += dt;
      d.y += d.vy * dt;
      if (d.life >= d.maxLife) sweatDrops.splice(i, 1);
    }

    // Update ironic confetti
    for (const c of confetti) {
      c.y += c.vy * dt;
      c.x += (c.vx + Math.sin(globalTime * 3 + c.phase) * 10) * dt;
      if (c.y > H + 6) {
        c.y = -6;
        c.x = 8 + Math.random() * (W - 16);
      }
    }
  }

  // --- Computed Animation Parameters ---
  function getAnimParams() {
    let age = 0;
    let blowAmt = 0;
    let wildHair = 0;
    let baldness = 0;
    let candleWarmth = 1;

    if (state === STATES.IDLE) {
      candleWarmth = 0.92 + Math.sin(globalTime * 9) * 0.08;
    } else if (state === STATES.BLOWING) {
      blowAmt = stateTime < 0.92 ? easeOutCubic(stateTime / 0.25) : 1 - clamp((stateTime - 0.92) / 0.2, 0, 1);
      const litCount = candles.filter((c) => c.lit).length;
      candleWarmth = (litCount / candles.length) * (0.85 + Math.sin(globalTime * 22) * 0.15);
    } else if (state === STATES.AGING) {
      const p = clamp(stateTime / 2.1, 0, 1);
      age = easeInOutQuad(p);
      // Hair grows wild & white first (0.05..0.55), then sheds rapidly into baldness (0.28..1.0)
      wildHair = p < 0.45 ? easeOutCubic(p / 0.45) : 1 - easeInOutQuad((p - 0.45) / 0.55);
      baldness = easeInOutQuad(clamp((p - 0.22) / 0.78, 0, 1));
      candleWarmth = 0;
    } else if (state === STATES.GRANDMA) {
      age = 1;
      wildHair = 0;
      baldness = 1;
      candleWarmth = 0;
    }

    return { age, blowAmt, wildHair, baldness, candleWarmth };
  }

  // --- Render Layers ---
  function drawRoomAndWindow(candleWarmth) {
    // Cozy wallpaper background (warms with candlelight, chills when extinguished)
    const wallTop = lerpColor('#1d192b', '#332333', candleWarmth);
    const wallBot = lerpColor('#181424', '#3b2629', candleWarmth);
    px(0, 0, W, 165, wallTop);
    px(0, 88, W, 78, wallBot);

    // Subtle vertical pixel wallpaper stripes
    const stripeCol = lerpColor('#231e33', '#3e2a39', candleWarmth);
    for (let x = 4; x < W; x += 10) {
      px(x, 0, 2, 165, stripeCol);
    }

    // Wainscoting wood wall trim
    px(0, 126, W, 4, lerpColor('#352833', '#5c3c2e', candleWarmth));
    px(0, 130, W, 35, lerpColor('#261d28', '#422a22', candleWarmth));

    // --- Large Winter Window (x: 16..164, y: 14..116) ---
    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 14, 148, 102);
    ctx.clip();

    // Night sky gradient inside window
    px(16, 14, 148, 36, '#0b1229');
    px(16, 50, 148, 34, '#111e3d');
    px(16, 84, 148, 34, '#1a2d54');

    // Crescent pixel moon (top-left of window)
    pixelEllipse(35, 31, 7, 7, '#fff4c2');
    pixelEllipse(38, 29, 6, 6, '#0b1229');

    // Twinkling stars
    for (const s of stars) {
      const tw = Math.sin(globalTime * 2.8 + s.phase);
      const col = tw > 0.3 ? '#fffbe6' : tw > -0.3 ? '#b5c9f5' : '#5f76a8';
      px(s.x, s.y, 1, 1, col);
      if (tw > 0.72) {
        px(s.x - 1, s.y, 3, 1, 'rgba(255,251,230,0.45)');
        px(s.x, s.y - 1, 1, 3, 'rgba(255,251,230,0.45)');
      }
    }

    // Distant snowy night skyline & pine silhouettes
    px(16, 102, 148, 16, '#15223d');
    // Left house & pine
    px(22, 92, 22, 18, '#1a2846');
    px(20, 90, 26, 3, '#d7e5f7'); // snowy roof
    px(26, 97, 3, 4, '#ffd97a');
    px(34, 97, 3, 4, '#ffd97a');
    // Right house & trees
    px(134, 88, 24, 22, '#1a2846');
    px(132, 86, 28, 3, '#d7e5f7');
    px(140, 94, 4, 4, '#ffd97a');
    px(149, 94, 4, 4, '#ffe7a3');
    // Snowy hills
    pixelEllipse(52, 114, 34, 9, '#cadcf2');
    pixelEllipse(128, 115, 38, 10, '#d8e7fa');
    px(16, 110, 148, 8, '#dce9fa');

    // Falling snow particles inside window
    for (const f of snowflakes) {
      if (f.x >= 17 && f.x <= 162 && f.y >= 15 && f.y <= 115) {
        px(f.x, f.y, f.size, f.size, f.size > 1 ? '#ffffff' : '#dceaff');
      }
    }
    ctx.restore();

    // Window wooden mullions (crossbars) + accumulated frost/snow
    const frameDark = lerpColor('#2c202e', '#452b20', candleWarmth);
    const frameMid = lerpColor('#443342', '#6b4430', candleWarmth);
    const frameHi = lerpColor('#5c4759', '#8a5b42', candleWarmth);

    // Center vertical & horizontal panes
    px(88, 14, 4, 104, frameMid);
    px(89, 14, 1, 104, frameHi);
    px(16, 66, 148, 4, frameMid);
    px(18, 65, 144, 1, '#e8f2ff'); // snow ridge on crossbar

    // Outer window wooden frame
    px(12, 10, 156, 6, frameMid);
    px(12, 10, 156, 2, frameHi);
    px(12, 10, 6, 112, frameMid);
    px(162, 10, 6, 112, frameMid);
    px(10, 116, 160, 7, frameDark);
    px(11, 115, 158, 3, frameHi);
    // Snow on bottom exterior sill
    px(18, 113, 144, 3, '#eff6ff');

    // Side cozy curtains
    const curtDark = lerpColor('#312338', '#522c38', candleWarmth);
    const curtMid = lerpColor('#45324d', '#733f4d', candleWarmth);
    const curtHi = lerpColor('#5c4466', '#945765', candleWarmth);
    // Left curtain
    px(0, 8, 18, 134, curtDark);
    px(3, 8, 5, 134, curtMid);
    px(11, 8, 5, 134, curtMid);
    px(15, 8, 2, 134, curtHi);
    // Right curtain
    px(162, 8, 18, 134, curtDark);
    px(164, 8, 5, 134, curtMid);
    px(172, 8, 5, 134, curtMid);
    px(163, 8, 2, 134, curtHi);

    // Cute festive bunting string across top of window
    px(16, 16, 148, 1, '#c8a986');
    const flagColors = ['#ff8fb1', '#ffd466', '#8be0ff', '#a3f0b8', '#ff9f68'];
    for (let i = 0; i < 9; i++) {
      const fx = 22 + i * 16;
      const fy = 17 + (i % 2);
      const col = flagColors[i % flagColors.length];
      px(fx, fy, 7, 2, col);
      px(fx + 1, fy + 2, 5, 2, col);
      px(fx + 2, fy + 4, 3, 2, col);
      px(fx + 3, fy + 6, 1, 1, col);
    }

    // Warm glowing candle halo across the room behind her
    if (candleWarmth > 0.05) {
      const grad = ctx.createRadialGradient(90, 142, 8, 90, 128, 92);
      grad.addColorStop(0, `rgba(255, 198, 92, ${0.34 * candleWarmth})`);
      grad.addColorStop(0.55, `rgba(255, 148, 72, ${0.14 * candleWarmth})`);
      grad.addColorStop(1, 'rgba(255, 120, 60, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, 175);
    }
  }

  // Draw the woman (matching uploaded photo) smoothly morphing into super-aged grandma!
  function drawCharacter(params) {
    const { age, blowAmt, wildHair, baldness, candleWarmth } = params;

    // Gentle breathing when idle; hunching slump & trembling shudder when old!
    const idleBob = state === STATES.IDLE ? Math.sin(globalTime * 2.2) * 0.9 : 0;
    const hunchY = age * 7.5;
    const blowLeanY = blowAmt * 2.5;
    const grandmaShudder = state === STATES.GRANDMA ? Math.sin(globalTime * 19) * 0.45 : 0;
    const agingShakeX = state === STATES.AGING ? Math.sin(globalTime * 48) * 1.4 : 0;

    const cx = Math.round(90 + grandmaShudder + agingShakeX);
    const headY = Math.round(83 + idleBob + hunchY + blowLeanY);
    const bodyY = Math.round(113 + idleBob * 0.6 + hunchY * 0.65);

    // Palette transitions (young photo likeness -> aged grandma)
    const hairDark = lerpColor('#1d1313', '#bfc3cf', clamp(age * 1.45, 0, 1));
    const hairMid = lerpColor('#2f201e', '#e1e4ed', clamp(age * 1.45, 0, 1));
    const hairHi = lerpColor('#523a35', '#ffffff', clamp(age * 1.45, 0, 1));

    const skinBase = lerpColor('#fde0cf', '#dfc0a4', age);
    const skinHi = lerpColor('#fff1e7', '#efd5bc', age);
    const skinShadow = lerpColor('#e5b199', '#b0866a', age);
    const skinDeep = lerpColor('#c78d75', '#876049', age);

    // Oversized dark brown wool blazer coat (directly matching her uploaded photo!)
    const coatDark = '#291e19';
    const coatMid = '#47362d';
    const coatHi = '#614b3f';
    const coatTweed = '#554137';
    const innerTop = '#211917';

    // === 1. BACK HAIR LAYER (sleek crown + lush voluminous S-wave long hair -> thins & falls when aging) ===
    const backHairVolume = 1 - baldness * 0.88;
    if (backHairVolume > 0.06) {
      const hairBot = Math.round(headY + 24 + 46 * backHairVolume);

      // Smooth natural rounded crown dome (NO bulky bump on top!)
      pixelEllipse(cx, headY - 3, Math.round(21 * (0.76 + 0.24 * backHairVolume)), 20, hairDark);
      pixelEllipse(cx, headY - 4, Math.round(19 * (0.76 + 0.24 * backHairVolume)), 18, hairMid);

      // Continuous lush voluminous big S-wave hair mass flowing past shoulders
      for (let y = headY - 2; y < hairBot; y++) {
        const dy = y - headY;
        const progress = clamp(dy / Math.max(1, hairBot - headY), 0, 1);
        // Gentle big S-wave silhouette: fuller at cheeks & shoulders, soft tapered layered tips
        const sCurve = Math.sin(dy * 0.145) * 2.2 * backHairVolume;
        const shoulderFull = dy > 16 ? Math.sin(clamp((dy - 16) / 36, 0, 1) * Math.PI) * 5.5 * backHairVolume : 0;
        const tipTaper = progress > 0.78 ? 1 - (progress - 0.78) / 0.22 * 0.45 : 1;
        const baseHalfW = (21.5 + shoulderFull) * (0.58 + 0.42 * backHairVolume) * tipTaper;
        const leftEdge = Math.round(cx - baseHalfW + sCurve);
        const rightEdge = Math.round(cx + baseHalfW + sCurve * 0.7);
        const span = Math.max(8, rightEdge - leftEdge);

        px(leftEdge, y, span, 1, hairDark);
        // Soft wavy inner shading & glossy wave sheen
        if (span > 16 && backHairVolume > 0.25) {
          px(leftEdge + 2, y, 4, 1, hairMid);
          px(rightEdge - 6, y, 4, 1, hairMid);
          if (Math.sin(dy * 0.22) > 0.45) {
            px(leftEdge + 3, y, 2, 1, hairHi);
            px(rightEdge - 5, y, 2, 1, hairHi);
          }
        }
      }
    }

    // Wild frizzy white hair shooting OUTWARD during rapid aging ("흰머리가 자라면서")!
    if (wildHair > 0.04) {
      const reach = Math.round(16 * wildHair);
      const spikes = [
        [-1, -1.1], [-0.55, -1.25], [0, -1.3], [0.55, -1.25], [1, -1.1],
        [-1.3, -0.5], [1.3, -0.5], [-1.35, 0.1], [1.35, 0.1],
        [-1.25, 0.65], [1.25, 0.65],
      ];
      spikes.forEach(([dx, dy], idx) => {
        const jitter = Math.sin(globalTime * 28 + idx * 1.7) * 2;
        const len = reach + (idx % 3) * 3;
        for (let step = 0; step < len; step += 2) {
          const sx = cx + dx * (18 + step) + jitter * 0.4;
          const sy = headY - 2 + dy * (17 + step) + Math.sin(step * 0.5 + idx) * 1.5;
          px(sx, sy, 2, 2, step % 4 === 0 ? '#ffffff' : '#d8dce8');
        }
      });
    }

    // === 2. TORSO / OVERSIZED DARK BROWN WOOL BLAZER ===
    const shoulderW = Math.round(42 - age * 4);
    const shoulderY = bodyY + Math.round(age * 4);

    // Coat shoulders & main body
    pixelEllipse(cx, shoulderY + 14, shoulderW, 20, coatDark);
    pixelEllipse(cx, shoulderY + 15, shoulderW - 2, 18, coatMid);
    px(cx - shoulderW + 2, shoulderY + 14, (shoulderW - 2) * 2, 42, coatMid);
    px(cx - shoulderW, shoulderY + 16, 3, 40, coatDark);
    px(cx + shoulderW - 3, shoulderY + 16, 3, 40, coatDark);

    // Tweed wool subtle texture pixels
    for (let ty = shoulderY + 12; ty < 164; ty += 5) {
      for (let tx = cx - shoulderW + 6; tx < cx + shoulderW - 6; tx += 9) {
        px(tx + ((ty % 2) * 3), ty, 2, 1, coatTweed);
      }
    }

    // Shoulder top highlights
    px(cx - shoulderW + 6, shoulderY + 2, 16, 2, coatHi);
    px(cx + shoulderW - 22, shoulderY + 2, 16, 2, coatHi);

    // Inner dark knit V-neckline
    for (let i = 0; i < 24; i++) {
      const vw = Math.max(1, Math.round(13 - i * 0.52));
      px(cx - vw, shoulderY + 1 + i, vw * 2, 1, innerTop);
    }

    // Structured blazer lapels (matching photo's iconic dark brown jacket!)
    for (let i = 0; i < 24; i++) {
      const lx = cx - 15 + Math.round(i * 0.42);
      const rx = cx + 15 - Math.round(i * 0.42);
      px(lx - 6, shoulderY + 2 + i, 6, 2, coatHi);
      px(lx - 7, shoulderY + 2 + i, 1, 2, coatDark);
      px(rx, shoulderY + 2 + i, 6, 2, coatHi);
      px(rx + 6, shoulderY + 2 + i, 1, 2, coatDark);
    }
    // Coat button
    px(cx - 2, shoulderY + 28, 3, 3, '#261a14');
    px(cx - 1, shoulderY + 29, 1, 1, '#6b5344');

    // Neck (thinning & wrinkled when old)
    const neckW = Math.round(7 - age * 1.5);
    px(cx - neckW, headY + 17, neckW * 2, 14, skinShadow);
    px(cx - neckW + 2, headY + 20, neckW * 2 - 4, 10, skinBase);
    if (age > 0.4) {
      // Neck wrinkles
      px(cx - 4, headY + 24, 8, 1, skinDeep);
      px(cx - 3, headY + 27, 6, 1, skinDeep);
    }

    // === 3. EARS (hidden naturally beneath lush hair when young, visible when balding!) ===
    if (baldness > 0.28) {
      pixelEllipse(cx - 19, headY + 4, 3, 5, skinShadow);
      pixelEllipse(cx - 18, headY + 4, 2, 4, skinBase);
      pixelEllipse(cx + 19, headY + 4, 3, 5, skinShadow);
      pixelEllipse(cx + 18, headY + 4, 2, 4, skinBase);
    }

    // === 4. HEAD & FACE SHAPE ===
    // Delicate soft youthful face (matching photo) -> gaunt cheeks & sagging jowls when aged!
    const faceRx = age < 0.5 ? 19 : 18;
    pixelEllipse(cx, headY, faceRx, 20, skinShadow); // subtle outline/shadow
    pixelEllipse(cx, headY - 1, faceRx - 1, 19, skinBase);

    // Cute soft heart/oval cheeks & chin when young; sagging jowls when old
    if (age < 0.5) {
      pixelEllipse(cx, headY + 10, 14, 9, skinBase);
      pixelEllipse(cx, headY + 14, 10, 6, skinBase);
    } else {
      // Sagging grandma jowls & narrower gaunt temples
      pixelEllipse(cx - 9, headY + 13, 8, 8, skinBase);
      pixelEllipse(cx + 9, headY + 13, 8, 8, skinBase);
      pixelEllipse(cx, headY + 14, 13, 8, skinBase);
      // Hollow sunken cheek shadows!
      pixelEllipse(cx - 11, headY + 7, 3, 4, skinShadow);
      pixelEllipse(cx + 11, headY + 7, 3, 4, skinShadow);
    }

    // Puffed cheeks when blowing out candles!
    if (blowAmt > 0.05) {
      const puff = Math.round(blowAmt * 3);
      pixelEllipse(cx - 12 - puff * 0.4, headY + 8, 6 + puff, 5 + puff * 0.5, skinBase);
      pixelEllipse(cx + 12 + puff * 0.4, headY + 8, 6 + puff, 5 + puff * 0.5, skinBase);
      pixelEllipse(cx - 11, headY + 8, 4 + puff * 0.5, 3, '#f6a2a2');
      pixelEllipse(cx + 11, headY + 8, 4 + puff * 0.5, 3, '#f6a2a2');
    }

    // Warm subtle face highlight (nose bridge & gentle forehead sheen)
    px(cx - 4, headY - 9, 8, 2, skinHi);
    if (candleWarmth > 0.1) {
      // Warm orange candlelight bounce along chin & lower cheeks
      px(cx - 9, headY + 15, 18, 3, `rgba(255, 194, 112, ${0.28 * candleWarmth})`);
    }

    // Shiny balding scalp glint when grandma!
    if (baldness > 0.45) {
      const alpha = clamp((baldness - 0.45) / 0.55, 0, 1);
      pixelEllipse(cx, headY - 11, 15, 10, skinBase);
      px(cx - 5, headY - 17, 7, 2, `rgba(255, 250, 240, ${0.85 * alpha})`);
      px(cx - 3, headY - 19, 4, 2, `rgba(255, 255, 255, ${0.7 * alpha})`);
    }

    // === 5. FACIAL FEATURES (Eyes, Blush, Nose, Mouth, Wrinkles) ===
    const blinkCycle = globalTime % 3.6;
    const isBlinking = state === STATES.IDLE && blinkCycle > 3.46;

    // Rosy youthful blush (fades out as she ages)
    if (age < 0.7 && blowAmt < 0.2) {
      const blushAlpha = (1 - age / 0.7) * 0.65;
      ctx.fillStyle = `rgba(244, 138, 146, ${blushAlpha})`;
      ctx.fillRect(cx - 14, headY + 5, 5, 3);
      ctx.fillRect(cx + 9, headY + 5, 5, 3);
    }

    // Eyebrows (soft dark arches -> bushy drooping white grandma brows)
    const browCol = lerpColor('#3c2923', '#e2e4ec', clamp(age * 1.35, 0, 1));
    const browDrop = Math.round(age * 2);
    const browLift = Math.round(blowAmt * 2);
    // Left brow
    px(cx - 13, headY - 6 - browLift + browDrop, 6, 1 + (age > 0.5 ? 1 : 0), browCol);
    px(cx - 14, headY - 5 - browLift + browDrop + (age > 0.5 ? 1 : 0), 2, 1, browCol);
    // Right brow
    px(cx + 7, headY - 6 - browLift + browDrop, 6, 1 + (age > 0.5 ? 1 : 0), browCol);
    px(cx + 12, headY - 5 - browLift + browDrop + (age > 0.5 ? 1 : 0), 2, 1, browCol);

    // Eyes
    const eyeY = headY - 1 + Math.round(age * 1.5);
    if (blowAmt > 0.35) {
      // Cute tightly squinted blowing eyes (> <)
      px(cx - 12, eyeY - 1, 4, 1, '#261817');
      px(cx - 9, eyeY, 2, 1, '#261817');
      px(cx - 12, eyeY + 1, 4, 1, '#261817');

      px(cx + 8, eyeY - 1, 4, 1, '#261817');
      px(cx + 7, eyeY, 2, 1, '#261817');
      px(cx + 8, eyeY + 1, 4, 1, '#261817');
    } else if (isBlinking) {
      // Soft closed happy blink
      px(cx - 13, eyeY + 1, 6, 1, '#2a1b19');
      px(cx + 7, eyeY + 1, 6, 1, '#2a1b19');
    } else if (age < 0.55) {
      // Young pretty dark almond eyes (from photo!)
      // Left eye
      px(cx - 13, eyeY - 1, 6, 1, '#1e1414'); // upper lash
      px(cx - 12, eyeY, 5, 4, '#ffffff'); // sclera
      px(cx - 11, eyeY, 4, 4, '#241817'); // dark iris
      px(cx - 11, eyeY, 1, 1, '#ffffff'); // catchlight
      px(cx - 9, eyeY + 2, 1, 1, '#6b4d44'); // warm iris bottom
      px(cx - 12, eyeY + 4, 5, 1, skinHi); // cute aegyo-sal highlight

      // Right eye
      px(cx + 7, eyeY - 1, 6, 1, '#1e1414');
      px(cx + 7, eyeY, 5, 4, '#ffffff');
      px(cx + 7, eyeY, 4, 4, '#241817');
      px(cx + 8, eyeY, 1, 1, '#ffffff');
      px(cx + 9, eyeY + 2, 1, 1, '#6b4d44');
      px(cx + 7, eyeY + 4, 5, 1, skinHi);
    } else {
      // SUPER AGED GRANDMA EYES: heavy drooping eyelids, huge dark eye bags, tiny shocked pupils!
      // Deep dark puffy eye bags
      px(cx - 14, eyeY + 3, 8, 2, '#916c58');
      px(cx - 13, eyeY + 5, 6, 1, '#755342');
      px(cx + 6, eyeY + 3, 8, 2, '#916c58');
      px(cx + 7, eyeY + 5, 6, 1, '#755342');

      // Droopy wrinkled upper lids
      px(cx - 14, eyeY - 2, 7, 2, skinShadow);
      px(cx - 14, eyeY - 1, 7, 1, '#5e4033');
      px(cx + 7, eyeY - 2, 7, 2, skinShadow);
      px(cx + 7, eyeY - 1, 7, 1, '#5e4033');

      // Sclera & tiny shocked grandma pupils
      px(cx - 13, eyeY, 6, 3, '#f2ede4');
      px(cx + 7, eyeY, 6, 3, '#f2ede4');
      const pupilJit = state === STATES.AGING ? Math.round(Math.sin(globalTime * 40)) : 0;
      px(cx - 11 + pupilJit, eyeY + 1, 2, 2, '#221716');
      px(cx + 9 + pupilJit, eyeY + 1, 2, 2, '#221716');

      // Crow's feet (눈가 주름!)
      px(cx - 16, eyeY, 2, 1, skinDeep);
      px(cx - 16, eyeY + 2, 2, 1, skinDeep);
      px(cx - 15, eyeY - 1, 1, 1, skinDeep);
      px(cx + 14, eyeY, 2, 1, skinDeep);
      px(cx + 14, eyeY + 2, 2, 1, skinDeep);
      px(cx + 14, eyeY - 1, 1, 1, skinDeep);
    }

    // Nose
    if (age < 0.5) {
      px(cx, headY + 4, 1, 3, skinShadow);
      px(cx - 1, headY + 6, 2, 1, skinShadow);
    } else {
      // Slightly longer droopy aged nose
      px(cx - 1, headY + 4, 2, 4, skinShadow);
      px(cx - 2, headY + 7, 4, 2, skinShadow);
      px(cx - 1, headY + 6, 2, 2, skinBase);
      px(cx - 2, headY + 8, 1, 1, skinDeep);
      px(cx + 1, headY + 8, 1, 1, skinDeep);
    }

    // === DEEP WRINKLES & AGE SPOTS (progressive carving!) ===
    if (age > 0.25) {
      const wAlpha = clamp((age - 0.25) / 0.55, 0, 1);
      ctx.fillStyle = `rgba(122, 82, 58, ${0.85 * wAlpha})`;
      // 3 deep forehead furrows
      ctx.fillRect(cx - 10, headY - 14, 20, 1);
      ctx.fillRect(cx - 12, headY - 11, 24, 1);
      ctx.fillRect(cx - 9, headY - 8, 18, 1);
      // Glabella frown creases between brows
      ctx.fillRect(cx - 2, headY - 6, 1, 4);
      ctx.fillRect(cx + 1, headY - 6, 1, 4);

      if (age > 0.45) {
        // Deep nasolabial folds (팔자주름)
        const nAlpha = clamp((age - 0.45) / 0.45, 0, 1);
        ctx.fillStyle = `rgba(116, 76, 54, ${0.9 * nAlpha})`;
        for (let i = 0; i < 8; i++) {
          ctx.fillRect(cx - 5 - Math.round(i * 0.6), headY + 7 + i, 1, 2);
          ctx.fillRect(cx + 4 + Math.round(i * 0.6), headY + 7 + i, 1, 2);
        }
        // Cheek & chin sag creases
        ctx.fillRect(cx - 13, headY + 12, 4, 1);
        ctx.fillRect(cx + 9, headY + 12, 4, 1);
        ctx.fillRect(cx - 6, headY + 18, 12, 1);

        // Age spots (검버섯!)
        ctx.fillStyle = `rgba(125, 86, 62, ${0.75 * nAlpha})`;
        ctx.fillRect(cx - 12, headY + 8, 2, 2);
        ctx.fillRect(cx + 11, headY + 6, 2, 2);
        ctx.fillRect(cx + 9, headY - 13, 2, 2);
        ctx.fillRect(cx - 8, headY + 13, 2, 1);
      }
    }

    // Mouth
    const mouthY = headY + 12;
    if (blowAmt > 0.2) {
      // Cute "O" blowing mouth
      px(cx - 2, mouthY - 1, 4, 4, '#b85057');
      px(cx - 1, mouthY, 2, 2, '#5e2329');
    } else if (age < 0.5) {
      // Soft coral-pink sweet smile (matching photo!)
      px(cx - 4, mouthY, 8, 2, '#df7478');
      px(cx - 3, mouthY + 1, 6, 1, '#c95c63');
      px(cx - 2, mouthY, 3, 1, '#f4a4a6'); // glossy lip highlight
      px(cx - 5, mouthY - 1, 1, 1, '#c78a7a'); // gentle smile corners
      px(cx + 4, mouthY - 1, 1, 1, '#c78a7a');
    } else {
      // HILARIOUS WRINKLED TOOTHLESS / GAP-TOOTHED SHOCKED GRANDMA MOUTH!
      const tremble = state === STATES.GRANDMA ? (Math.floor(globalTime * 8) % 2) : 0;
      px(cx - 6, mouthY, 12, 4, '#5e3133'); // open hollow grandma mouth
      px(cx - 7, mouthY + 1, 1, 3, skinDeep); // drooping mouth corners
      px(cx + 6, mouthY + 1, 1, 3, skinDeep);
      // Wrinkled thin lip outline
      px(cx - 6, mouthY - 1, 12, 1, '#a67264');
      px(cx - 5, mouthY + 4, 10, 1, '#a67264');
      // 1 lonely comedic pixel tooth!
      px(cx - 2 + tremble, mouthY, 2, 2, '#f5efd6');
      // Vertical grandma lip wrinkles
      px(cx - 4, mouthY - 2, 1, 2, skinDeep);
      px(cx, mouthY - 2, 1, 2, skinDeep);
      px(cx + 3, mouthY - 2, 1, 2, skinDeep);
    }

    // === 6. FRONT HAIR: SLEEK PARTED CROWN + OPEN FOREHEAD + LUSH S-WAVE CURTAIN BANGS (matching photo!) ===
    if (baldness < 0.85) {
      const fKeep = 1 - baldness;
      const partX = cx - 2; // natural slightly off-center 6:4 parting from photo
      const crownTop = headY - 22 - Math.round(baldness * 3);

      // Sleek natural top hair cap & graceful side-swept open forehead parting (NO puffy double bun!)
      const partRows = Math.round(37 * fKeep);
      for (let i = 0; i < partRows; i++) {
        const y = crownTop + i;
        // Smooth natural rounded outer head silhouette widening seamlessly into side waves
        let outerHalf;
        if (i < 17) {
          const t = i / 17;
          outerHalf = Math.round(11 + Math.sqrt(clamp(t, 0, 1)) * 12);
        } else {
          const waveOut = Math.sin((i - 17) * 0.2) * 1.4;
          outerHalf = Math.round(23 + waveOut);
        }
        outerHalf = Math.round(outerHalf * (0.68 + 0.32 * fKeep));

        if (i < 7) {
          // Smooth natural hairline crown (balanced forehead height matching photo!)
          px(cx - outerHalf, y, outerHalf * 2, 1, hairDark);
          if (i >= 1 && outerHalf > 7) {
            px(cx - outerHalf + 3, y, (outerHalf - 3) * 2, 1, hairMid);
          }
          // Subtle natural off-center root part line at bottom of cap
          if (i >= 5 && age < 0.45) {
            px(partX, y, 1, 1, hairDark);
          }
        } else {
          // Soft arched open forehead with sweeping S-curve curtain bangs framing temples & cheeks
          const openT = clamp((i - 7) / 13, 0, 1);
          const arch = Math.pow(openT, 0.54);
          // Delicate inward cheek-framing swoop
          const cheekHug = i > 22 ? Math.sin(clamp((i - 22) / 15, 0, 1) * Math.PI) * 2.0 : 0;

          const innerL = Math.round(partX - arch * 14.0 + cheekHug);
          const innerR = Math.round(partX + 1 + arch * 15.0 - cheekHug);
          const outerL = cx - outerHalf;
          const outerR = cx + outerHalf;

          const lw = Math.max(1, innerL - outerL);
          if (lw > 0) {
            px(outerL, y, lw, 1, hairDark);
            if (lw > 4) px(outerL + 2, y, Math.max(2, lw - 4), 1, hairMid);
          }
          const rw = Math.max(1, outerR - innerR);
          if (rw > 0) {
            px(innerR, y, rw, 1, hairDark);
            if (rw > 4) px(innerR + 2, y, Math.max(2, rw - 4), 1, hairMid);
          }
        }
      }

      // Delicate silky curved specular shine along the smooth upper crown (young only)
      if (age < 0.45) {
        px(cx - 12, crownTop + 4, 5, 1, hairHi);
        px(cx - 14, crownTop + 5, 4, 1, hairHi);
        px(cx + 5, crownTop + 4, 6, 1, hairHi);
        px(cx + 9, crownTop + 5, 5, 1, hairHi);
      }

      // Seamless continuous front S-wave locks draping richly over her dark brown blazer shoulders!
      if (fKeep > 0.25) {
        const lockLen = Math.round(48 * fKeep);
        for (let i = 0; i < lockLen; i++) {
          const y = headY + 12 + i;
          const p = i / Math.max(1, lockLen);
          const waveL = Math.sin(i * 0.15) * 2.4;
          const waveR = Math.sin(i * 0.15 + 0.5) * 2.4;
          const fullness = Math.sin(clamp(p, 0, 1) * Math.PI * 0.85 + 0.25);
          const thicknessL = Math.max(2, Math.round((8.5 + fullness * 3.5) * fKeep * (p > 0.72 ? 1 - (p - 0.72) / 0.28 * 0.72 : 1)));
          const thicknessR = Math.max(2, Math.round((9.0 + fullness * 3.5) * fKeep * (p > 0.72 ? 1 - (p - 0.72) / 0.28 * 0.72 : 1)));

          // Seamless continuation from outerHalf (~23) without cheek notch
          const lx = Math.round(cx - 23 + waveL + p * 2.5);
          px(lx, y, thicknessL, 1, hairDark);
          if (thicknessL > 5) {
            px(lx + 2, y, Math.max(2, thicknessL - 4), 1, hairMid);
            if (Math.sin(i * 0.26) > 0.55 && age < 0.45) {
              px(lx + 3, y, 2, 1, hairHi);
            }
          }

          const rx = Math.round(cx + 23 - thicknessR + waveR - p * 2.5);
          px(rx, y, thicknessR, 1, hairDark);
          if (thicknessR > 5) {
            px(rx + 2, y, Math.max(2, thicknessR - 4), 1, hairMid);
            if (Math.sin(i * 0.26 + 0.8) > 0.55 && age < 0.45) {
              px(rx + Math.max(2, thicknessR - 5), y, 2, 1, hairHi);
            }
          }
        }
      }
    }

    // === 7. GRANDMA BALDING WISPY WHITE HAIRS (hilarious signature look!) ===
    if (baldness > 0.35) {
      const wAlpha = clamp((baldness - 0.35) / 0.5, 0, 1);
      const wCol = `rgba(242, 244, 250, ${wAlpha})`;
      const wShadow = `rgba(186, 190, 204, ${wAlpha})`;
      const sway = Math.round(Math.sin(globalTime * 3.5) * 1);

      // 3 pathetic lonely wispy white hairs sticking out of the balding crown!
      // Strand 1 (left-top curling)
      px(cx - 4, headY - 21, 1, 4, wShadow);
      px(cx - 5 + sway, headY - 24, 1, 3, wCol);
      px(cx - 7 + sway, headY - 25, 2, 1, wCol);
      // Strand 2 (center tall curly ahoge)
      px(cx + 1, headY - 21, 1, 5, wCol);
      px(cx + 2 + sway, headY - 26, 1, 5, wCol);
      px(cx + 3 + sway, headY - 27, 2, 1, wCol);
      // Strand 3 (right drooping strand)
      px(cx + 6, headY - 20, 1, 3, wShadow);
      px(cx + 7 + sway, headY - 22, 2, 1, wCol);
      px(cx + 9 + sway, headY - 21, 1, 2, wCol);

      // Sparse frizzy grandma white side-tufts sticking out around ears!
      pixelEllipse(cx - 21, headY - 2, 5, 6, wShadow);
      pixelEllipse(cx - 21, headY - 3, 4, 5, wCol);
      px(cx - 26, headY - 4, 3, 1, wCol);
      px(cx - 25, headY + 1, 3, 1, wCol);
      px(cx - 23, headY + 5, 2, 4, wCol);

      pixelEllipse(cx + 21, headY - 2, 5, 6, wShadow);
      pixelEllipse(cx + 21, headY - 3, 4, 5, wCol);
      px(cx + 23, headY - 4, 3, 1, wCol);
      px(cx + 22, headY + 1, 3, 1, wCol);
      px(cx + 21, headY + 5, 2, 4, wCol);

      // Anime gloom / shock lines hovering over balding forehead in final state
      if (state === STATES.GRANDMA || stateTime > 1.2) {
        const gloomY = headY - 19;
        ctx.fillStyle = 'rgba(72, 86, 138, 0.55)';
        for (let gx = cx - 14; gx <= cx + 12; gx += 4) {
          ctx.fillRect(gx, gloomY, 1, 8 + (gx % 3));
        }
      }
    }

    // Comic shock rays around head during AGING
    if (state === STATES.AGING) {
      const rayCol = Math.floor(globalTime * 16) % 2 === 0 ? '#fff466' : '#ff5b77';
      px(cx - 32, headY - 24, 6, 2, rayCol);
      px(cx + 26, headY - 24, 6, 2, rayCol);
      px(cx - 36, headY - 6, 5, 2, rayCol);
      px(cx + 31, headY - 6, 5, 2, rayCol);
    }

    // Sweat drops
    for (const d of sweatDrops) {
      px(d.x, d.y, 2, 4, '#8be0ff');
      px(d.x - 1, d.y + 2, 4, 3, '#8be0ff');
      px(d.x, d.y + 2, 1, 2, '#ffffff');
    }
  }

  function drawTableAndCake(params) {
    const { candleWarmth, blowAmt } = params;

    // === WOODEN TABLE (y: 162..228) ===
    const tableTop = lerpColor('#4f3126', '#754830', candleWarmth);
    const tableMid = lerpColor('#3f261e', '#613a26', candleWarmth);
    const tableDark = lerpColor('#2c1914', '#47291a', candleWarmth);

    px(0, 162, W, 3, lerpColor('#664233', '#945f41', candleWarmth)); // table top edge
    px(0, 165, W, 63, tableTop);
    // Horizontal pixel wood grain planks
    for (let y = 174; y < H; y += 11) {
      px(0, y, W, 1, tableDark);
      px(0, y + 1, W, 1, tableMid);
    }
    // Table shadow under plate
    pixelEllipse(90, 203, 42, 9, 'rgba(18, 8, 6, 0.45)');

    // === CAKE PLATE ===
    pixelEllipse(90, 198, 39, 9, '#b9c6db');
    pixelEllipse(90, 196, 37, 8, '#eef3fa');
    pixelEllipse(90, 195, 30, 5, '#d8e2f0');

    // === BIRTHDAY CAKE (centered x: 90, base y: 194) ===
    // Cake body (plump white cream shortcake with pink berry stripe)
    px(61, 169, 58, 25, '#f2dfc8');
    px(62, 169, 56, 24, '#fff4e3');
    // Pink strawberry jam middle stripe
    px(62, 180, 56, 3, '#ff9bb3');
    px(62, 182, 56, 1, '#e87492');
    // Bottom cream piping rim
    for (let x = 62; x <= 114; x += 5) {
      pixelEllipse(x + 2, 193, 3, 2, '#fffaf0');
    }

    // Cake top oval frosting
    pixelEllipse(90, 169, 29, 7, '#fffaf0');
    pixelEllipse(90, 168, 27, 5, '#ffffff');

    // Cream drips down the front
    const drips = [
      [64, 6], [70, 9], [77, 5], [84, 8], [92, 6], [99, 10], [107, 6], [113, 8],
    ];
    for (const [dx, dh] of drips) {
      px(dx, 170, 4, dh, '#fffaf0');
      px(dx + 1, 170 + dh, 2, 1, '#eed8c0');
    }

    // Cute strawberries on top edge
    const berries = [
      [68, 167], [79, 171], [90, 172], [101, 171], [112, 167],
    ];
    for (const [bx, by] of berries) {
      px(bx - 2, by - 3, 5, 4, '#e6394e');
      px(bx - 1, by - 4, 3, 1, '#e6394e');
      px(bx - 1, by - 2, 1, 1, '#ff99a8'); // glossy highlight
      px(bx - 2, by - 5, 5, 1, '#4ca856'); // green leaf
      px(bx, by - 6, 1, 1, '#4ca856');
    }

    // Colorful sprinkles
    const sprinkles = [
      [73, 166, '#ff8fb1'], [84, 165, '#8be0ff'], [96, 166, '#ffd466'],
      [105, 165, '#9cf0b2'], [70, 176, '#ffd466'], [87, 177, '#8be0ff'],
      [104, 176, '#ff8fb1'], [93, 187, '#9cf0b2'], [76, 187, '#ffd466'],
    ];
    for (const [sx, sy, sc] of sprinkles) {
      px(sx, sy, 2, 1, sc);
    }

    // === CANDLES & ANIMATED FLAMES ===
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      // Candle stick
      px(c.x - 1, c.y, 3, c.h, c.color);
      px(c.x - 1, c.y + 3, 3, 2, c.stripe);
      px(c.x - 1, c.y + 8, 3, 2, c.stripe);
      // Wick
      px(c.x, c.y - 2, 1, 2, '#2d1e1c');

      if (c.lit) {
        const flick = Math.sin(globalTime * 18 + i * 1.9);
        const windBend = blowAmt > 0.1 ? Math.round((i - 2) * blowAmt * 3 + flick * blowAmt * 3) : Math.round(flick * 0.7);
        const fx = c.x + windBend;
        const fy = c.y - 6 + Math.round(blowAmt * 2);

        // Soft glowing flame aura
        ctx.fillStyle = 'rgba(255, 200, 74, 0.28)';
        ctx.fillRect(fx - 4, fy - 3, 9, 9);

        // Outer orange flame
        px(fx - 1, fy - 1, 3, 5, '#ff8c2e');
        px(fx, fy - 3, 1, 2, '#ff8c2e');
        // Inner yellow flame
        px(fx - 1, fy + 1, 3, 3, '#ffe259');
        px(fx, fy - 1, 1, 2, '#ffe259');
        // White hot core
        px(fx, fy + 1, 1, 2, '#ffffff');
      }
    }

    // Landed fallen white hairs resting hilariously on cake frosting & wooden table!
    for (const h of landedHairs) {
      px(h.x, h.y, h.len, 1, h.color);
      px(h.x + Math.floor(h.len * 0.4), h.y + 1, Math.max(2, Math.floor(h.len * 0.6)), 1, h.color);
      if (h.clump) {
        px(h.x + 1, h.y - 1, h.len - 2, 1, '#d2d6e2');
        px(h.x + 2, h.y + 2, 3, 1, '#eef0f6');
      }
    }
  }

  function drawForegroundEffects() {
    // Blowing wind streaks
    for (const p of windParticles) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = `rgba(225, 245, 255, ${alpha * 0.85})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, p.len);
      ctx.fillRect(Math.round(p.x + 1), Math.round(p.y + 2), 1, p.len);
    }

    // Candle smoke wisps
    for (const s of smokeParticles) {
      const alpha = (1 - s.life / s.maxLife) * 0.7;
      ctx.fillStyle = `rgba(215, 222, 236, ${alpha})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }

    // Falling white hair strands in mid-air!
    for (const h of fallingHairs) {
      px(h.x, h.y, h.len, 1, h.color);
      px(h.x + 2, h.y + 1, Math.max(2, h.len - 2), 1, h.color);
      if (h.clump) {
        px(h.x + 1, h.y - 1, h.len - 2, 1, '#ffffff');
        px(h.x + 3, h.y + 2, 3, 1, '#c8ccd8');
      }
    }

    // Ironic confetti in final grandma state
    if (state === STATES.GRANDMA) {
      for (const c of confetti) {
        px(c.x, c.y, c.w, c.h, c.color);
      }
    }

    // Subtle tap cue hint floating near cake in IDLE
    if (state === STATES.IDLE) {
      const bob = Math.round(Math.sin(globalTime * 4.5) * 2);
      const tx = 132;
      const ty = 152 + bob;
      // Cute pixel "TAP!" bubble
      px(tx, ty, 32, 13, '#1f162e');
      px(tx + 1, ty + 1, 30, 11, '#fff8eb');
      px(tx + 2, ty + 2, 28, 9, '#ff5f87');
      // Pointer triangle
      px(tx + 5, ty + 13, 5, 2, '#1f162e');
      px(tx + 6, ty + 13, 3, 1, '#ff5f87');
      // Pixel letters "TAP"
      // T
      px(tx + 6, ty + 4, 5, 1, '#fffbe6');
      px(tx + 8, ty + 5, 1, 4, '#fffbe6');
      // A
      px(tx + 13, ty + 4, 3, 1, '#fffbe6');
      px(tx + 12, ty + 5, 1, 4, '#fffbe6');
      px(tx + 16, ty + 5, 1, 4, '#fffbe6');
      px(tx + 13, ty + 6, 3, 1, '#fffbe6');
      // P
      px(tx + 19, ty + 4, 1, 5, '#fffbe6');
      px(tx + 20, ty + 4, 3, 1, '#fffbe6');
      px(tx + 23, ty + 5, 1, 1, '#fffbe6');
      px(tx + 20, ty + 6, 3, 1, '#fffbe6');
      // !
      px(tx + 26, ty + 4, 1, 3, '#fffbe6');
      px(tx + 26, ty + 8, 1, 1, '#fffbe6');
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const params = getAnimParams();
    drawRoomAndWindow(params.candleWarmth);
    drawCharacter(params);
    drawTableAndCake(params);
    drawForegroundEffects();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  resetToIdle();
  requestAnimationFrame(loop);
})();
