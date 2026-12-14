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
  const barkBubble = document.getElementById('bark-bubble');

  // --- Helpers ---
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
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

  function drawPixelHeart(cx, cy, color, big = false) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    if (!big) {
      px(x - 2, y - 1, 2, 2, color);
      px(x + 1, y - 1, 2, 2, color);
      px(x - 2, y, 5, 2, color);
      px(x - 1, y + 2, 3, 1, color);
      px(x, y + 3, 1, 1, color);
    } else {
      px(x - 3, y - 2, 3, 2, color);
      px(x + 1, y - 2, 3, 2, color);
      px(x - 3, y, 7, 2, color);
      px(x - 2, y + 2, 5, 1, color);
      px(x - 1, y + 3, 3, 1, color);
      px(x, y + 4, 1, 1, color);
      px(x - 2, y - 1, 1, 1, '#ffffff');
    }
  }

  // --- Warm Sound Engine (Cute Frenchie "멍멍!" Bark + Blow + Music-Box Birthday Melody) ---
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

    playSingleBark(startTime, pitchMul = 1.0) {
      const ac = this.ensure();
      if (!ac) return;

      // Vocal formant core ("멍!")
      const osc = ac.createOscillator();
      const sub = ac.createOscillator();
      const formant = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';

      const f0 = 310 * pitchMul;
      const fPeak = 490 * pitchMul;
      const fEnd = 175 * pitchMul;

      osc.frequency.setValueAtTime(f0, startTime);
      osc.frequency.exponentialRampToValueAtTime(fPeak, startTime + 0.032);
      osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + 0.13);

      sub.frequency.setValueAtTime(f0 * 0.5, startTime);
      sub.frequency.exponentialRampToValueAtTime(fPeak * 0.5, startTime + 0.032);
      sub.frequency.exponentialRampToValueAtTime(fEnd * 0.5, startTime + 0.13);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(860 * pitchMul, startTime);
      formant.frequency.exponentialRampToValueAtTime(420 * pitchMul, startTime + 0.13);
      formant.Q.value = 2.4;

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.28, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.145);

      osc.connect(formant);
      sub.connect(formant);
      formant.connect(gain);
      gain.connect(ac.destination);

      osc.start(startTime);
      sub.start(startTime);
      osc.stop(startTime + 0.16);
      sub.stop(startTime + 0.16);

      // Cute husky Frenchie puff attack noise
      const nDur = 0.06;
      const bufSize = Math.floor(ac.sampleRate * nDur);
      const buf = ac.createBuffer(1, bufSize, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const nFilter = ac.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 1100 * pitchMul;
      nFilter.Q.value = 1.6;
      const nGain = ac.createGain();
      nGain.gain.setValueAtTime(0.001, startTime);
      nGain.gain.linearRampToValueAtTime(0.11, startTime + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.001, startTime + nDur);
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(ac.destination);
      noise.start(startTime);
    }

    // Play cute double bark "멍멍!"
    playBark() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const basePitch = 0.94 + Math.random() * 0.14;
      this.playSingleBark(now, basePitch);
      this.playSingleBark(now + 0.165, basePitch * 1.07);
    }

    playLickPop() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playBlow() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const dur = 0.85;
      const bufferSize = Math.floor(ac.sampleRate * dur);
      const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const noise = ac.createBufferSource();
      noise.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(310, now + dur);
      filter.Q.value = 1.8;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
    }

    playBellNote(freq, start, dur, vol = 0.075) {
      const ac = this.ensure();
      if (!ac) return;
      const osc = ac.createOscillator();
      const overtone = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      overtone.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      const overGain = ac.createGain();
      overGain.gain.value = 0.25;

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(ac.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + dur + 0.03);
      overtone.stop(start + dur + 0.03);
    }

    // Sweet warm music-box Happy Birthday chime for snow zoom finale!
    playHappyBirthdayChime() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime + 0.1;
      const melody = [
        [392.0, 0.0, 0.24],   // G4
        [392.0, 0.26, 0.18],  // G4
        [440.0, 0.46, 0.42],  // A4
        [392.0, 0.90, 0.42],  // G4
        [523.25, 1.34, 0.42], // C5
        [493.88, 1.78, 0.78], // B4

        [392.0, 2.72, 0.24],  // G4
        [392.0, 2.98, 0.18],  // G4
        [440.0, 3.18, 0.42],  // A4
        [392.0, 3.62, 0.42],  // G4
        [587.33, 4.06, 0.42], // D5
        [523.25, 4.50, 0.95], // C5
      ];
      for (const [f, off, dur] of melody) {
        this.playBellNote(f, now + off, dur, 0.08);
      }
    }
  }

  const sound = new SoundEngine();

  // --- State Machine (NO Grandma!) ---
  const STATES = {
    IDLE: 'IDLE',
    PUPPY_HUG: 'PUPPY_HUG', // 1) Puppy jumps into owner's arms & licks cheek, owner eye-smiles!
    BLOWING: 'BLOWING',     // 2) Owner blows out birthday candles!
    SNOW_ZOOM: 'SNOW_ZOOM', // 3) Enlarged snowy outdoor winter sky + sweet birthday ending!
  };

  let state = STATES.IDLE;
  let stateTime = 0;
  let globalTime = 0;
  let lastTs = 0;
  let nextLickSoundAt = 0;
  let chimePlayed = false;

  // Interactive dog bark reaction state
  let dogBarkTimer = 0;
  let barkCount = 0;
  // Screen-space bounding box (in 0..180, 0..228 canvas coords) updated every frame
  let dogScreenBounds = { x: 18, y: 122, w: 46, h: 52 };

  // --- Particles ---
  const stars = [
    { x: 24, y: 20, phase: 0.2 },
    { x: 48, y: 18, phase: 1.5 },
    { x: 72, y: 26, phase: 2.8 },
    { x: 108, y: 19, phase: 0.9 },
    { x: 134, y: 24, phase: 3.6 },
    { x: 154, y: 36, phase: 2.1 },
    { x: 38, y: 42, phase: 4.1 },
    { x: 124, y: 44, phase: 1.1 },
    { x: 28, y: 58, phase: 5.0 },
    { x: 148, y: 60, phase: 2.4 },
    { x: 64, y: 48, phase: 0.5 },
    { x: 100, y: 34, phase: 3.1 },
    { x: 84, y: 16, phase: 1.9 },
    { x: 142, y: 16, phase: 4.6 },
  ];

  // Rich snowflakes outside window (and enlarged snow scene!)
  const snowflakes = Array.from({ length: 68 }, (_, i) => ({
    x: 16 + Math.random() * 148,
    y: 12 + Math.random() * 106,
    vy: 9 + Math.random() * 16,
    vx: -5 + Math.random() * 7,
    size: i % 8 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
    phase: Math.random() * Math.PI * 2,
  }));

  // Extra lush foreground snow flakes when zoomed into the outdoor winter sky
  const zoomSnowflakes = Array.from({ length: 75 }, (_, i) => ({
    x: Math.random() * W,
    y: Math.random() * H,
    vy: 14 + Math.random() * 26,
    vx: -8 + Math.random() * 12,
    size: i % 6 === 0 ? 4 : i % 3 === 0 ? 2 : 1,
    phase: Math.random() * Math.PI * 2,
  }));

  const candles = [
    { x: 70, y: 151, h: 14, color: '#ff96b4', stripe: '#fff0f5', lit: true, blowOutAt: 0.42 },
    { x: 80, y: 147, h: 16, color: '#8be0ff', stripe: '#eefaff', lit: true, blowOutAt: 0.53 },
    { x: 90, y: 145, h: 17, color: '#ffe074', stripe: '#fffbe0', lit: true, blowOutAt: 0.64 },
    { x: 100, y: 147, h: 16, color: '#9cf0b2', stripe: '#edfff2', lit: true, blowOutAt: 0.74 },
    { x: 110, y: 151, h: 14, color: '#d7a6ff', stripe: '#f7ecff', lit: true, blowOutAt: 0.84 },
  ];

  let windParticles = [];
  let smokeParticles = [];
  let hearts = [];

  function resetParticles() {
    windParticles = [];
    smokeParticles = [];
    hearts = [];
    candles.forEach((c) => {
      c.lit = true;
    });
  }

  function spawnHeart(x, y, count = 1, big = false) {
    for (let i = 0; i < count; i++) {
      hearts.push({
        x: x + (-8 + Math.random() * 16),
        y: y + (-5 + Math.random() * 8),
        vx: -10 + Math.random() * 20,
        vy: -16 - Math.random() * 16,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.55,
        big: big || Math.random() < 0.35,
        color: ['#ff7da5', '#ff9ec2', '#ffd466', '#ffb6d0'][Math.floor(Math.random() * 4)],
      });
    }
  }

  function setStageClass(cls) {
    stageEl.classList.remove('state-idle', 'state-hug', 'state-blowing', 'state-snow');
    stageEl.classList.add(cls);
  }

  function positionBarkBubble() {
    const bx = clamp(dogScreenBounds.x + dogScreenBounds.w * 0.5, 32, W - 32);
    const by = clamp(dogScreenBounds.y - 4, 24, H - 14);
    barkBubble.style.left = `${(bx / W) * 100}%`;
    barkBubble.style.top = `${(by / H) * 100}%`;
  }

  function triggerDogBark() {
    barkCount += 1;
    dogBarkTimer = 0.68;
    sound.playBark();
    const lines = ['멍멍!', '멍멍! ♥', '왕왕!', '멍멍! 🐾'];
    barkBubble.textContent = lines[(barkCount - 1) % lines.length];
    positionBarkBubble();
    barkBubble.classList.remove('hidden');
    // Restart pop animation
    barkBubble.style.animation = 'none';
    void barkBubble.offsetWidth;
    barkBubble.style.animation = '';

    spawnHeart(
      dogScreenBounds.x + dogScreenBounds.w * 0.5,
      dogScreenBounds.y + 4,
      3,
      true
    );
  }

  function startBirthdaySequence() {
    if (state !== STATES.IDLE) return;
    state = STATES.PUPPY_HUG;
    stateTime = 0;
    nextLickSoundAt = 0.62;
    chimePlayed = false;

    setStageClass('state-hug');
    topBadge.textContent = '♥ 멍멍이 생일 뽀뽀 ♥';
    dialogMain.textContent = '우다다— 멍멍! 🐶💕';
    dialogSub.textContent = '품에 폭 안겨서 볼을 핥고 있어요!';
    sound.playBark();
  }

  function resetToIdle() {
    state = STATES.IDLE;
    stateTime = 0;
    dogBarkTimer = 0;
    chimePlayed = false;
    resetParticles();

    setStageClass('state-idle');
    topBadge.textContent = '★ HAPPY BIRTHDAY ★';
    dialogMain.textContent = '예가인님 생일 축하 합니다';
    dialogSub.innerHTML = '<span class="blink-dot">▶</span> 화면을 터치하여 초를 부세요 (🐶 터치=멍멍!)';
    actionBar.classList.add('hidden');
    barkBubble.classList.add('hidden');
  }

  // --- Pointer Hit-Testing (Dog Tap = "멍멍!" anytime, Screen Tap = Start Birthday Flow) ---
  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cx = ((clientX - rect.left) / rect.width) * W;
    const cy = ((clientY - rect.top) / rect.height) * H;
    return { cx, cy };
  }

  function isHitDog(cx, cy) {
    const pad = 10;
    return (
      cx >= dogScreenBounds.x - pad &&
      cx <= dogScreenBounds.x + dogScreenBounds.w + pad &&
      cy >= dogScreenBounds.y - pad &&
      cy <= dogScreenBounds.y + dogScreenBounds.h + pad
    );
  }

  touchZone.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#mute-btn') || e.target.closest('#replay-btn')) return;
    e.preventDefault();
    const { cx, cy } = getCanvasCoords(e.clientX, e.clientY);

    if (isHitDog(cx, cy)) {
      triggerDogBark();
      return;
    }

    if (state === STATES.IDLE) {
      startBirthdaySequence();
    }
  });

  document.getElementById('dialog-box').addEventListener('pointerdown', (e) => {
    if (state === STATES.IDLE) {
      e.preventDefault();
      startBirthdaySequence();
    }
  });

  touchZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (state === STATES.IDLE) startBirthdaySequence();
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

  // --- Simulation Update ---
  function update(dt) {
    globalTime += dt;
    stateTime += dt;

    if (dogBarkTimer > 0) {
      dogBarkTimer = Math.max(0, dogBarkTimer - dt);
      positionBarkBubble();
      if (dogBarkTimer === 0) {
        barkBubble.classList.add('hidden');
      }
    }

    // Window snow
    for (const f of snowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(globalTime * 1.5 + f.phase) * 5) * dt;
      if (f.y > 116) {
        f.y = 14;
        f.x = 16 + Math.random() * 148;
      }
      if (f.x < 16) f.x = 163;
      if (f.x > 164) f.x = 17;
    }

    // Expanded snow flakes for zoomed finale
    for (const f of zoomSnowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(globalTime * 1.4 + f.phase) * 9) * dt;
      if (f.y > H + 4) {
        f.y = -4;
        f.x = Math.random() * W;
      }
      if (f.x < -4) f.x = W + 4;
      if (f.x > W + 4) f.x = -4;
    }

    // State transitions
    if (state === STATES.PUPPY_HUG) {
      // Puppy licks owner's cheek repeatedly with hearts & cute lick pops!
      if (stateTime >= nextLickSoundAt && stateTime < 2.25) {
        nextLickSoundAt += 0.44;
        sound.playLickPop();
        spawnHeart(86, 84, 2, false);
      }

      if (stateTime >= 2.55) {
        state = STATES.BLOWING;
        stateTime = 0;
        setStageClass('state-blowing');
        topBadge.textContent = '★ 소원을 빌어보세요 ★';
        dialogMain.textContent = '후~~~~~ 💨';
        dialogSub.textContent = '강아지를 안고 촛불을 불었어요!';
        sound.playBlow();
      }
    } else if (state === STATES.BLOWING) {
      if (stateTime < 0.9 && Math.random() < 0.72) {
        windParticles.push({
          x: 86 + Math.random() * 8,
          y: 97 + Math.random() * 3,
          vx: -26 + Math.random() * 52,
          vy: 54 + Math.random() * 32,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.2,
          len: 5 + Math.floor(Math.random() * 5),
        });
      }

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
              maxLife: 1.1 + Math.random() * 0.7,
              size: 2,
            });
          }
        }
      }

      if (stateTime >= 1.25) {
        state = STATES.SNOW_ZOOM;
        stateTime = 0;
        setStageClass('state-snow');
        topBadge.textContent = '❄ HAPPY BIRTHDAY ❄';
        dialogMain.textContent = '예가인님 생일 축하 합니다 ♥';
        dialogSub.textContent = '눈 내리는 겨울 밤, 행복만 가득하세요 ✨';
        actionBar.classList.remove('hidden');
        if (!chimePlayed) {
          chimePlayed = true;
          sound.playHappyBirthdayChime();
        }
      }
    } else if (state === STATES.SNOW_ZOOM) {
      // Gentle occasional floating love heart between owner & puppy
      if (Math.random() < 0.025) {
        spawnHeart(88, 134, 1, false);
      }
    }

    // Update wind
    for (let i = windParticles.length - 1; i >= 0; i--) {
      const p = windParticles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife) windParticles.splice(i, 1);
    }

    // Update smoke
    for (let i = smokeParticles.length - 1; i >= 0; i--) {
      const s = smokeParticles[i];
      s.life += dt;
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(globalTime * 4 + i) * 5) * dt;
      if (s.life >= s.maxLife) smokeParticles.splice(i, 1);
    }

    // Update hearts
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.life += dt;
      h.x += (h.vx + Math.sin(globalTime * 5 + i) * 7) * dt;
      h.y += h.vy * dt;
      if (h.life >= h.maxLife) hearts.splice(i, 1);
    }
  }

  // --- Draw Cream French Bulldog Pixel Art (faithful to uploaded photo!) ---
  // cx, cy = center of dog's head; opts: { hugged, licking, barkAmt, facingRight, scale }
  function drawFrenchBulldog(cx, cy, opts = {}) {
    const { hugged = false, licking = false, barkAmt = 0, facingRight = true } = opts;
    const bounce = barkAmt > 0 ? -Math.round(Math.sin(barkAmt * Math.PI * 3) * 4) : 0;
    const x = Math.round(cx);
    const y = Math.round(cy + bounce);
    const dir = facingRight ? 1 : -1;

    // Cream French Bulldog exact palette from uploaded photo!
    const furBase = '#f4e6ca';
    const furHi = '#fff8ea';
    const furMid = '#e1cda8';
    const furDark = '#b89f7c';
    const earTip = '#7e6351';
    const earPink = '#dfa49c';
    const muzzleDark = '#3a3231';
    const noseBlack = '#1f1818';
    const vestBase = '#ede2cb';
    const vestDot = '#cbb694';

    // === BODY (Cozy cream quilted vest + chubby Frenchie torso) ===
    if (!hugged) {
      // Sitting comfortably on the wooden table/chair beside the owner & cake
      pixelEllipse(x - dir * 2, y + 17, 13, 12, furDark);
      pixelEllipse(x - dir * 2, y + 17, 12, 11, vestBase);
      // Quilted vest bear/paw pattern speckles
      px(x - 7, y + 14, 2, 1, vestDot);
      px(x - 2, y + 17, 2, 1, vestDot);
      px(x + 3, y + 15, 2, 1, vestDot);
      px(x - 5, y + 21, 2, 1, vestDot);
      px(x + 1, y + 22, 2, 1, vestDot);
      // Vest neckline trim
      px(x - 8, y + 10, 14, 2, '#d9c8aa');
      // Cute front cream paws resting forward
      pixelEllipse(x - 5, y + 26, 4, 3, furMid);
      pixelEllipse(x - 5, y + 25, 3, 2, furBase);
      pixelEllipse(x + 4, y + 26, 4, 3, furMid);
      pixelEllipse(x + 4, y + 25, 3, 2, furBase);
    } else {
      // Snuggled up in owner's arms!
      pixelEllipse(x - dir * 3, y + 13, 11, 10, furDark);
      pixelEllipse(x - dir * 3, y + 13, 10, 9, vestBase);
      px(x - 6, y + 12, 2, 1, vestDot);
      px(x, y + 15, 2, 1, vestDot);
      // Little paws tucked on owner's chest
      pixelEllipse(x + dir * 6, y + 11, 4, 3, furBase);
      pixelEllipse(x - dir * 5, y + 15, 3, 3, furBase);
    }

    // === ICONIC FRENCHIE BIG UPRIGHT BAT EARS ===
    const earWiggle = barkAmt > 0 ? Math.round(Math.sin(globalTime * 42) * 1.5) : Math.round(Math.sin(globalTime * 2.5) * 0.5);
    // Left bat ear
    pixelEllipse(x - 9, y - 11 + earWiggle, 4, 7, earTip);
    pixelEllipse(x - 9, y - 10 + earWiggle, 3, 6, furBase);
    pixelEllipse(x - 9, y - 9 + earWiggle, 2, 4, earPink);
    // Right bat ear
    pixelEllipse(x + 9, y - 11 - earWiggle, 4, 7, earTip);
    pixelEllipse(x + 9, y - 10 - earWiggle, 3, 6, furBase);
    pixelEllipse(x + 9, y - 9 - earWiggle, 2, 4, earPink);

    // === ROUND CHUBBY CREAM HEAD & PLUMP NECK ===
    pixelEllipse(x, y + 1, 13, 11, furDark);
    pixelEllipse(x, y, 12, 10, furBase);
    // Chubby jowls & cream chin fold
    pixelEllipse(x - 6, y + 5, 6, 5, furBase);
    pixelEllipse(x + 6, y + 5, 6, 5, furBase);
    pixelEllipse(x, y + 7, 9, 4, furMid);
    pixelEllipse(x, y + 6, 8, 4, furBase);
    // Forehead cream highlight & gentle Frenchie brow creases
    px(x - 5, y - 7, 10, 3, furHi);
    px(x - 3, y - 4, 6, 1, furMid);
    px(x - 2, y - 2, 4, 1, furMid);

    // === BIG DARK ROUND EYES (or happy closed ^ ^ when licking!) ===
    const eyeY = y - 1;
    if (licking) {
      // Blissful happy squinting puppy eyes while licking owner!
      px(x - 7, eyeY, 4, 1, '#261b19');
      px(x - 6, eyeY - 1, 2, 1, '#261b19');
      px(x + 3, eyeY, 4, 1, '#261b19');
      px(x + 4, eyeY - 1, 2, 1, '#261b19');
      // Rosy happy blush
      px(x - 9, eyeY + 2, 3, 2, '#f5a3b0');
      px(x + 6, eyeY + 2, 3, 2, '#f5a3b0');
    } else {
      // Big soulful shiny Frenchie eyes from the uploaded photo!
      px(x - 8, eyeY - 1, 4, 4, '#241917');
      px(x - 7, eyeY, 3, 3, '#140e0e');
      px(x - 7, eyeY, 1, 1, '#ffffff'); // glossy sparkle!

      px(x + 4, eyeY - 1, 4, 4, '#241917');
      px(x + 4, eyeY, 3, 3, '#140e0e');
      px(x + 5, eyeY, 1, 1, '#ffffff'); // glossy sparkle!
    }

    // === SIGNATURE SQUISHED DARK MUZZLE & SMIRK ===
    const mx = x + (licking ? dir * 2 : 0);
    // Soft pale muzzle cushion & fold lines
    pixelEllipse(mx - 3, y + 4, 4, 3, furHi);
    pixelEllipse(mx + 3, y + 4, 4, 3, furHi);
    // Dark brown-black button nose
    px(mx - 2, y + 1, 5, 3, noseBlack);
    px(mx - 1, y + 1, 3, 1, '#4c4240'); // cute nose shine
    // Dark shaded Frenchie beard/chin under nose (distinctive feature in photo!)
    px(mx - 4, y + 4, 9, 3, muzzleDark);
    px(mx - 3, y + 7, 7, 1, '#5d5351');
    // Cute upward smile corners!
    px(mx - 5, y + 5, 1, 1, noseBlack);
    px(mx + 5, y + 5, 1, 1, noseBlack);

    // === ANIMATED LICKING TONGUE OR BARKING MOUTH ===
    if (licking) {
      // Pink tongue actively licking out toward owner's cheek!
      const lickCycle = Math.sin(globalTime * 15);
      const ext = lickCycle > -0.2 ? Math.round(4 + (lickCycle + 0.2) * 4) : 2;
      px(mx + dir * 2, y + 3, dir * ext, 3, '#ff7fa3');
      px(mx + dir * (2 + Math.floor(ext * 0.5)), y + 2, dir * Math.max(2, Math.floor(ext * 0.5)), 2, '#ffaec6');
      // Cute sparkle droplet on cheek contact
      if (lickCycle > 0.35) {
        px(mx + dir * (ext + 2), y + 1, 2, 2, '#fff5fa');
      }
    } else if (barkAmt > 0) {
      // Adorable open barking mouth with tiny pink tongue!
      px(mx - 3, y + 5, 7, 4, '#59232a');
      px(mx - 2, y + 7, 5, 3, '#ff85a6');
      px(mx - 1, y + 8, 3, 1, '#ffb5ca');
    }

    // === CUTE MINI SANTA HAT (nested adorably between both bat ears!) ===
    const hatJiggle = barkAmt > 0 ? Math.round(Math.sin(globalTime * 36) * 1.5) : 0;
    // Red conical Santa cap curving jauntily to the right
    px(x - 6, y - 12, 13, 3, '#d93240');
    px(x - 5, y - 15, 11, 3, '#e83e4c');
    px(x - 4, y - 15, 5, 2, '#ff6370'); // bright highlight
    px(x - 3, y - 18, 9, 3, '#e83e4c');
    px(x - 1, y - 20, 7, 2, '#d93240');
    px(x + 2, y - 21, 5, 2, '#c42736');
    // Drooping tip toward right side
    px(x + 6, y - 19 + hatJiggle, 3, 3, '#d93240');
    px(x + 7, y - 17 + hatJiggle, 2, 2, '#b82230');
    // Fluffy white fur trim band across forehead
    px(x - 7, y - 10, 15, 3, '#fffdf7');
    px(x - 6, y - 8, 13, 1, '#dce3ee');
    px(x - 8, y - 9, 1, 2, '#eef2f8');
    px(x + 8, y - 9, 1, 2, '#eef2f8');
    // Bouncy white pom-pom at the tip!
    pixelEllipse(x + 9, y - 15 + hatJiggle, 2.5, 2.5, '#dce3ee');
    pixelEllipse(x + 9, y - 15 + hatJiggle, 2, 2, '#ffffff');

    // Return approximate local bounding box of the dog for tap hit-testing
    return {
      x: x - 14,
      y: y - 22,
      w: 28,
      h: hugged ? 42 : 51,
    };
  }

  // --- Draw Cozy Room & Snowy Window ---
  function drawRoomAndWindow(candleWarmth) {
    const wallTop = lerpColor('#1d2038', '#332436', candleWarmth);
    const wallBot = lerpColor('#171a2e', '#3a272c', candleWarmth);
    px(0, 0, W, 165, wallTop);
    px(0, 88, W, 78, wallBot);

    const stripeCol = lerpColor('#232742', '#3e2b3c', candleWarmth);
    for (let x = 4; x < W; x += 10) {
      px(x, 0, 2, 165, stripeCol);
    }

    px(0, 126, W, 4, lerpColor('#352a38', '#5c3c2e', candleWarmth));
    px(0, 130, W, 35, lerpColor('#261e2b', '#422a22', candleWarmth));

    // Clipped winter night window (x: 16..164, y: 14..116)
    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 14, 148, 102);
    ctx.clip();

    px(16, 14, 148, 36, '#0b1229');
    px(16, 50, 148, 34, '#111e3d');
    px(16, 84, 148, 34, '#1a2d54');

    // Crescent moon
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

    // Distant snowy village skyline
    px(16, 102, 148, 16, '#15223d');
    px(22, 92, 22, 18, '#1a2846');
    px(20, 90, 26, 3, '#d7e5f7');
    px(26, 97, 3, 4, '#ffd97a');
    px(34, 97, 3, 4, '#ffd97a');

    px(134, 88, 24, 22, '#1a2846');
    px(132, 86, 28, 3, '#d7e5f7');
    px(140, 94, 4, 4, '#ffd97a');
    px(149, 94, 4, 4, '#ffe7a3');

    pixelEllipse(52, 114, 34, 9, '#cadcf2');
    pixelEllipse(128, 115, 38, 10, '#d8e7fa');
    px(16, 110, 148, 8, '#dce9fa');

    // Falling snow outside window
    for (const f of snowflakes) {
      if (f.size >= 3) {
        px(f.x - 1, f.y, 3, 1, '#ffffff');
        px(f.x, f.y - 1, 1, 3, '#ffffff');
      } else {
        px(f.x, f.y, f.size, f.size, f.size > 1 ? '#ffffff' : '#dceaff');
      }
    }
    ctx.restore();

    // Wooden mullions & frame
    const frameDark = lerpColor('#2c2233', '#452b20', candleWarmth);
    const frameMid = lerpColor('#443548', '#6b4430', candleWarmth);
    const frameHi = lerpColor('#5c4960', '#8a5b42', candleWarmth);

    px(88, 14, 4, 102, frameMid);
    px(89, 14, 1, 102, frameHi);
    px(16, 66, 148, 4, frameMid);
    px(18, 65, 144, 1, '#e8f2ff');

    px(12, 10, 156, 6, frameMid);
    px(12, 10, 156, 2, frameHi);
    px(12, 10, 6, 112, frameMid);
    px(162, 10, 6, 112, frameMid);
    px(10, 116, 160, 7, frameDark);
    px(11, 115, 158, 3, frameHi);
    px(18, 113, 144, 3, '#eff6ff');

    // Cozy curtains
    const curtDark = lerpColor('#31253c', '#522c38', candleWarmth);
    const curtMid = lerpColor('#453452', '#733f4d', candleWarmth);
    const curtHi = lerpColor('#5c476b', '#945765', candleWarmth);
    px(0, 8, 18, 134, curtDark);
    px(3, 8, 5, 134, curtMid);
    px(11, 8, 5, 134, curtMid);
    px(15, 8, 2, 134, curtHi);

    px(162, 8, 18, 134, curtDark);
    px(164, 8, 5, 134, curtMid);
    px(172, 8, 5, 134, curtMid);
    px(163, 8, 2, 134, curtHi);

    // Festive bunting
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

    // === COZY MINI CHRISTMAS TREE (standing in right background corner!) ===
    const tx = 148;
    const treeBaseY = 161;
    // Small terracotta planter pot
    px(tx - 5, treeBaseY - 7, 11, 7, '#8f4a32');
    px(tx - 6, treeBaseY - 9, 13, 2, '#b8684b');
    px(tx - 4, treeBaseY - 6, 3, 5, '#a85a3e');
    // Tree trunk
    px(tx - 1, treeBaseY - 13, 3, 4, '#593522');

    // 3 lush layered pixel pine tiers
    const tiers = [
      { topY: treeBaseY - 43, rows: 12, maxHalf: 8 },
      { topY: treeBaseY - 34, rows: 13, maxHalf: 11 },
      { topY: treeBaseY - 24, rows: 13, maxHalf: 14 },
    ];
    for (const tier of tiers) {
      for (let r = 0; r < tier.rows; r++) {
        const half = Math.max(1, Math.round(((r + 1) / tier.rows) * tier.maxHalf));
        const ry = tier.topY + r;
        px(tx - half, ry, half * 2 + 1, 1, '#185435');
        if (half > 2) {
          px(tx - half + 1, ry, Math.max(2, half * 2 - 2), 1, '#247548');
        }
        if (half > 4 && r % 3 === 1) {
          px(tx - half + 2, ry, Math.max(1, half - 2), 1, '#36995f');
        }
      }
    }

    // Subtle tinsel garland & twinkling pixel ornaments
    const ornaments = [
      { ox: -3, oy: -36, col: '#ff5c7c', ph: 0.2 },
      { ox: 2, oy: -33, col: '#ffe26a', ph: 1.4 },
      { ox: -6, oy: -26, col: '#8be0ff', ph: 2.3 },
      { ox: 0, oy: -25, col: '#ff5c7c', ph: 3.5 },
      { ox: 6, oy: -24, col: '#ffe26a', ph: 0.8 },
      { ox: -8, oy: -16, col: '#ffe26a', ph: 2.8 },
      { ox: -2, oy: -17, col: '#ff9ec2', ph: 4.1 },
      { ox: 4, oy: -15, col: '#8be0ff', ph: 1.1 },
      { ox: 9, oy: -14, col: '#ff5c7c', ph: 3.0 },
    ];
    for (const o of ornaments) {
      const glow = Math.sin(globalTime * 4.2 + o.ph) > -0.15;
      px(tx + o.ox, treeBaseY + o.oy, 2, 2, glow ? o.col : '#7a6855');
      if (glow) {
        px(tx + o.ox, treeBaseY + o.oy, 1, 1, '#fffbe8');
      }
    }

    // Glowing golden pixel star on top of the mini tree!
    const starTwinkle = Math.sin(globalTime * 5) > 0;
    const sy = treeBaseY - 46;
    ctx.fillStyle = starTwinkle ? 'rgba(255, 232, 118, 0.35)' : 'rgba(255, 215, 90, 0.2)';
    ctx.fillRect(tx - 4, sy - 3, 9, 9);
    px(tx, sy - 2, 1, 5, '#ffe46b');
    px(tx - 2, sy, 5, 1, '#ffe46b');
    px(tx - 1, sy - 1, 3, 3, '#fff6a8');
    px(tx, sy, 1, 1, '#ffffff');

    if (candleWarmth > 0.05) {
      const grad = ctx.createRadialGradient(90, 142, 8, 90, 128, 92);
      grad.addColorStop(0, `rgba(255, 198, 92, ${0.34 * candleWarmth})`);
      grad.addColorStop(0.55, `rgba(255, 148, 72, ${0.14 * candleWarmth})`);
      grad.addColorStop(1, 'rgba(255, 120, 60, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, 175);
    }
  }

  // --- Draw Young Owner (예가인님) with Eye-Smile (눈웃음!) & Hug Arms ---
  function drawOwner(opts = {}) {
    const {
      cx = 92,
      headBaseY = 83,
      bodyBaseY = 113,
      eyeSmile = false,
      blowAmt = 0,
      candleWarmth = 1,
      headTiltX = 0,
      hugging = false,
    } = opts;

    const idleBob = Math.sin(globalTime * 2.2) * 0.9;
    const headX = Math.round(cx + headTiltX);
    const headY = Math.round(headBaseY + idleBob + blowAmt * 2.5);
    const bodyY = Math.round(bodyBaseY + idleBob * 0.6);

    const hairDark = '#1d1313';
    const hairMid = '#2f201e';
    const hairHi = '#523a35';
    const skinBase = '#fde0cf';
    const skinHi = '#fff1e7';
    const skinShadow = '#e5b199';

    const coatDark = '#291e19';
    const coatMid = '#47362d';
    const coatHi = '#614b3f';
    const coatTweed = '#554137';
    const innerTop = '#211917';

    // 1. Back sleek crown + lush voluminous big S-wave hair (matching photo!)
    const hairBot = headY + 70;
    pixelEllipse(headX, headY - 3, 21, 20, hairDark);
    pixelEllipse(headX, headY - 4, 19, 18, hairMid);

    for (let y = headY - 2; y < hairBot; y++) {
      const dy = y - headY;
      const progress = clamp(dy / Math.max(1, hairBot - headY), 0, 1);
      const sCurve = Math.sin(dy * 0.145) * 2.2;
      const shoulderFull = dy > 16 ? Math.sin(clamp((dy - 16) / 36, 0, 1) * Math.PI) * 5.5 : 0;
      const tipTaper = progress > 0.78 ? 1 - (progress - 0.78) / 0.22 * 0.45 : 1;
      const baseHalfW = (21.5 + shoulderFull) * tipTaper;
      const leftEdge = Math.round(headX - baseHalfW + sCurve);
      const rightEdge = Math.round(headX + baseHalfW + sCurve * 0.7);
      const span = Math.max(8, rightEdge - leftEdge);

      px(leftEdge, y, span, 1, hairDark);
      if (span > 16) {
        px(leftEdge + 2, y, 4, 1, hairMid);
        px(rightEdge - 6, y, 4, 1, hairMid);
        if (Math.sin(dy * 0.22) > 0.45) {
          px(leftEdge + 3, y, 2, 1, hairHi);
          px(rightEdge - 5, y, 2, 1, hairHi);
        }
      }
    }

    // 2. Oversized dark brown wool blazer
    const shoulderW = 42;
    pixelEllipse(cx, bodyY + 14, shoulderW, 20, coatDark);
    pixelEllipse(cx, bodyY + 15, shoulderW - 2, 18, coatMid);
    px(cx - shoulderW + 2, bodyY + 14, (shoulderW - 2) * 2, 46, coatMid);
    px(cx - shoulderW, bodyY + 16, 3, 44, coatDark);
    px(cx + shoulderW - 3, bodyY + 16, 3, 44, coatDark);

    for (let ty = bodyY + 12; ty < bodyY + 54; ty += 5) {
      for (let tx = cx - shoulderW + 6; tx < cx + shoulderW - 6; tx += 9) {
        px(tx + ((ty % 2) * 3), ty, 2, 1, coatTweed);
      }
    }
    px(cx - shoulderW + 6, bodyY + 2, 16, 2, coatHi);
    px(cx + shoulderW - 22, bodyY + 2, 16, 2, coatHi);

    // Inner dark knit neckline
    for (let i = 0; i < 24; i++) {
      const vw = Math.max(1, Math.round(13 - i * 0.52));
      px(cx - vw, bodyY + 1 + i, vw * 2, 1, innerTop);
    }
    // Lapels
    for (let i = 0; i < 24; i++) {
      const lx = cx - 15 + Math.round(i * 0.42);
      const rx = cx + 15 - Math.round(i * 0.42);
      px(lx - 6, bodyY + 2 + i, 6, 2, coatHi);
      px(lx - 7, bodyY + 2 + i, 1, 2, coatDark);
      px(rx, bodyY + 2 + i, 6, 2, coatHi);
      px(rx + 6, bodyY + 2 + i, 1, 2, coatDark);
    }

    // Neck
    px(headX - 7, headY + 16, 14, 13, skinShadow);
    px(headX - 5, headY + 19, 10, 9, skinBase);

    // (Ears naturally covered beneath her long wavy hair, matching photo)

    // Soft youthful face
    pixelEllipse(headX, headY, 19, 20, skinShadow);
    pixelEllipse(headX, headY - 1, 18, 19, skinBase);
    pixelEllipse(headX, headY + 10, 14, 9, skinBase);
    pixelEllipse(headX, headY + 14, 10, 6, skinBase);

    // Puffed cheeks when blowing
    if (blowAmt > 0.05) {
      const puff = Math.round(blowAmt * 3);
      pixelEllipse(headX - 12 - puff * 0.4, headY + 8, 6 + puff, 5 + puff * 0.5, skinBase);
      pixelEllipse(headX + 12 + puff * 0.4, headY + 8, 6 + puff, 5 + puff * 0.5, skinBase);
      pixelEllipse(headX - 11, headY + 8, 4 + puff * 0.5, 3, '#f6a2a2');
      pixelEllipse(headX + 11, headY + 8, 4 + puff * 0.5, 3, '#f6a2a2');
    }

    px(headX - 4, headY - 9, 8, 2, skinHi);
    if (candleWarmth > 0.1) {
      px(headX - 9, headY + 15, 18, 3, `rgba(255, 194, 112, ${0.26 * candleWarmth})`);
    }

    // Rosy blush (brighter when happily eye-smiling!)
    if (blowAmt < 0.2) {
      const blushAlpha = eyeSmile ? 0.85 : 0.62;
      ctx.fillStyle = `rgba(246, 136, 152, ${blushAlpha})`;
      ctx.fillRect(headX - 15, headY + 4, 6, 3);
      ctx.fillRect(headX + 9, headY + 4, 6, 3);
      if (eyeSmile) {
        // Extra cute blush shine pixel
        px(headX - 13, headY + 4, 1, 1, '#ffd4dc');
        px(headX + 12, headY + 4, 1, 1, '#ffd4dc');
      }
    }

    // Eyebrows
    const browLift = eyeSmile ? 1 : Math.round(blowAmt * 2);
    px(headX - 13, headY - 6 - browLift, 6, 1, '#3c2923');
    px(headX - 14, headY - 5 - browLift, 2, 1, '#3c2923');
    px(headX + 7, headY - 6 - browLift, 6, 1, '#3c2923');
    px(headX + 12, headY - 5 - browLift, 2, 1, '#3c2923');

    // Eyes: Warm joyful crescent 눈웃음 (^ ^) vs Blowing (> <) vs Bright Idle eyes!
    const blinkCycle = globalTime % 3.6;
    const isBlinking = state === STATES.IDLE && blinkCycle > 3.46;
    const eyeY = headY - 1;

    if (blowAmt > 0.35) {
      px(headX - 12, eyeY - 1, 4, 1, '#261817');
      px(headX - 9, eyeY, 2, 1, '#261817');
      px(headX - 12, eyeY + 1, 4, 1, '#261817');

      px(headX + 8, eyeY - 1, 4, 1, '#261817');
      px(headX + 7, eyeY, 2, 1, '#261817');
      px(headX + 8, eyeY + 1, 4, 1, '#261817');
    } else if (eyeSmile) {
      // SUPER WARM ADORABLE CRESCENT EYE-SMILE (눈웃음 ◠ ◠)!
      // Left crescent arc
      px(headX - 13, eyeY + 2, 2, 1, '#241716');
      px(headX - 12, eyeY + 1, 4, 1, '#241716');
      px(headX - 11, eyeY, 2, 1, '#241716');
      px(headX - 8, eyeY + 1, 2, 1, '#241716');
      px(headX - 7, eyeY + 2, 1, 1, '#241716');
      px(headX - 12, eyeY + 3, 5, 1, skinHi); // smiling aegyo-sal!

      // Right crescent arc
      px(headX + 7, eyeY + 2, 1, 1, '#241716');
      px(headX + 8, eyeY + 1, 2, 1, '#241716');
      px(headX + 9, eyeY, 2, 1, '#241716');
      px(headX + 10, eyeY + 1, 3, 1, '#241716');
      px(headX + 12, eyeY + 2, 2, 1, '#241716');
      px(headX + 8, eyeY + 3, 5, 1, skinHi); // smiling aegyo-sal!
    } else if (isBlinking) {
      px(headX - 13, eyeY + 1, 6, 1, '#2a1b19');
      px(headX + 7, eyeY + 1, 6, 1, '#2a1b19');
    } else {
      // Pretty dark almond eyes
      px(headX - 13, eyeY - 1, 6, 1, '#1e1414');
      px(headX - 12, eyeY, 5, 4, '#ffffff');
      px(headX - 11, eyeY, 4, 4, '#241817');
      px(headX - 11, eyeY, 1, 1, '#ffffff');
      px(headX - 9, eyeY + 2, 1, 1, '#6b4d44');
      px(headX - 12, eyeY + 4, 5, 1, skinHi);

      px(headX + 7, eyeY - 1, 6, 1, '#1e1414');
      px(headX + 7, eyeY, 5, 4, '#ffffff');
      px(headX + 7, eyeY, 4, 4, '#241817');
      px(headX + 8, eyeY, 1, 1, '#ffffff');
      px(headX + 9, eyeY + 2, 1, 1, '#6b4d44');
      px(headX + 7, eyeY + 4, 5, 1, skinHi);
    }

    // Nose
    px(headX, headY + 4, 1, 3, skinShadow);
    px(headX - 1, headY + 6, 2, 1, skinShadow);

    // Mouth
    const mouthY = headY + 12;
    if (blowAmt > 0.2) {
      px(headX - 2, mouthY - 1, 4, 4, '#b85057');
      px(headX - 1, mouthY, 2, 2, '#5e2329');
    } else if (eyeSmile) {
      // Bright happy open laughing smile!
      px(headX - 5, mouthY - 1, 10, 2, '#df6d75');
      px(headX - 4, mouthY, 8, 3, '#c84b59');
      px(headX - 3, mouthY, 6, 1, '#ffffff'); // happy smile teeth glint
      px(headX - 3, mouthY + 2, 6, 1, '#ff9aa8');
      px(headX - 6, mouthY - 2, 1, 1, '#c78a7a');
      px(headX + 5, mouthY - 2, 1, 1, '#c78a7a');
    } else {
      px(headX - 4, mouthY, 8, 2, '#df7478');
      px(headX - 3, mouthY + 1, 6, 1, '#c95c63');
      px(headX - 2, mouthY, 3, 1, '#f4a4a6');
      px(headX - 5, mouthY - 1, 1, 1, '#c78a7a');
      px(headX + 4, mouthY - 1, 1, 1, '#c78a7a');
    }

    // Sleek natural crown + open 6:4 parted forehead + lush S-wave curtain bangs (matching photo!)
    const partX = headX - 2;
    const crownTop = headY - 22;

    for (let i = 0; i < 37; i++) {
      const y = crownTop + i;
      let outerHalf;
      if (i < 17) {
        const t = i / 17;
        outerHalf = Math.round(11 + Math.sqrt(clamp(t, 0, 1)) * 12);
      } else {
        const waveOut = Math.sin((i - 17) * 0.2) * 1.4;
        outerHalf = Math.round(23 + waveOut);
      }

      if (i < 7) {
        px(headX - outerHalf, y, outerHalf * 2, 1, hairDark);
        if (i >= 1 && outerHalf > 7) {
          px(headX - outerHalf + 3, y, (outerHalf - 3) * 2, 1, hairMid);
        }
        if (i >= 5) {
          px(partX, y, 1, 1, hairDark);
        }
      } else {
        const openT = clamp((i - 7) / 13, 0, 1);
        const arch = Math.pow(openT, 0.54);
        const cheekHug = i > 22 ? Math.sin(clamp((i - 22) / 15, 0, 1) * Math.PI) * 2.0 : 0;

        const innerL = Math.round(partX - arch * 14.0 + cheekHug);
        const innerR = Math.round(partX + 1 + arch * 15.0 - cheekHug);
        const outerL = headX - outerHalf;
        const outerR = headX + outerHalf;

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

    // Subtle silky upper crown shine
    px(headX - 12, crownTop + 4, 5, 1, hairHi);
    px(headX - 14, crownTop + 5, 4, 1, hairHi);
    px(headX + 5, crownTop + 4, 6, 1, hairHi);
    px(headX + 9, crownTop + 5, 5, 1, hairHi);

    // Seamless continuous front S-wave locks draping smoothly over shoulders
    const lockLen = 48;
    for (let i = 0; i < lockLen; i++) {
      const y = headY + 12 + i;
      const p = i / lockLen;
      const waveL = Math.sin(i * 0.15) * 2.4;
      const waveR = Math.sin(i * 0.15 + 0.5) * 2.4;
      const fullness = Math.sin(clamp(p, 0, 1) * Math.PI * 0.85 + 0.25);
      const thicknessL = Math.max(2, Math.round((8.5 + fullness * 3.5) * (p > 0.72 ? 1 - (p - 0.72) / 0.28 * 0.72 : 1)));
      const thicknessR = Math.max(2, Math.round((9.0 + fullness * 3.5) * (p > 0.72 ? 1 - (p - 0.72) / 0.28 * 0.72 : 1)));

      const lx = Math.round(headX - 23 + waveL + p * 2.5);
      px(lx, y, thicknessL, 1, hairDark);
      if (thicknessL > 5) {
        px(lx + 2, y, Math.max(2, thicknessL - 4), 1, hairMid);
        if (Math.sin(i * 0.26) > 0.55) px(lx + 3, y, 2, 1, hairHi);
      }

      const rx = Math.round(headX + 23 - thicknessR + waveR - p * 2.5);
      px(rx, y, thicknessR, 1, hairDark);
      if (thicknessR > 5) {
        px(rx + 2, y, Math.max(2, thicknessR - 4), 1, hairMid);
        if (Math.sin(i * 0.26 + 0.8) > 0.55) px(rx + Math.max(2, thicknessR - 5), y, 2, 1, hairHi);
      }
    }

    // Optional front hugging arm helper returned so caller draws arm OVER puppy cleanly!
    return {
      drawHugArms: () => {
        if (!hugging) return;
        // Cozy dark brown coat arms wrapped warmly around her puppy!
        px(cx - 32, bodyY + 26, 28, 10, coatDark);
        px(cx - 30, bodyY + 27, 26, 8, coatMid);
        px(cx - 28, bodyY + 27, 22, 2, coatHi);
        // Right hand gently supporting puppy
        pixelEllipse(cx - 4, bodyY + 32, 5, 4, skinShadow);
        pixelEllipse(cx - 4, bodyY + 31, 4, 3, skinBase);
        // Right sleeve coming across slightly
        px(cx + 8, bodyY + 28, 22, 9, coatDark);
        px(cx + 8, bodyY + 29, 20, 7, coatMid);
        pixelEllipse(cx + 6, bodyY + 33, 5, 4, skinShadow);
        pixelEllipse(cx + 6, bodyY + 32, 4, 3, skinBase);
      },
    };
  }

  // --- Draw Table & Birthday Cake ---
  function drawTableAndCake(candleWarmth, blowAmt) {
    const tableTop = lerpColor('#4f332c', '#754830', candleWarmth);
    const tableMid = lerpColor('#3f2822', '#613a26', candleWarmth);
    const tableDark = lerpColor('#2c1b18', '#47291a', candleWarmth);

    px(0, 162, W, 3, lerpColor('#664538', '#945f41', candleWarmth));
    px(0, 165, W, 63, tableTop);
    for (let y = 174; y < H; y += 11) {
      px(0, y, W, 1, tableDark);
      px(0, y + 1, W, 1, tableMid);
    }
    pixelEllipse(90, 203, 42, 9, 'rgba(18, 8, 6, 0.45)');

    // Plate
    pixelEllipse(90, 198, 39, 9, '#b9c6db');
    pixelEllipse(90, 196, 37, 8, '#eef3fa');
    pixelEllipse(90, 195, 30, 5, '#d8e2f0');

    // Cake
    px(61, 169, 58, 25, '#f2dfc8');
    px(62, 169, 56, 24, '#fff4e3');
    px(62, 180, 56, 3, '#ff9bb3');
    px(62, 182, 56, 1, '#e87492');
    for (let x = 62; x <= 114; x += 5) {
      pixelEllipse(x + 2, 193, 3, 2, '#fffaf0');
    }
    pixelEllipse(90, 169, 29, 7, '#fffaf0');
    pixelEllipse(90, 168, 27, 5, '#ffffff');

    const drips = [
      [64, 6], [70, 9], [77, 5], [84, 8], [92, 6], [99, 10], [107, 6], [113, 8],
    ];
    for (const [dx, dh] of drips) {
      px(dx, 170, 4, dh, '#fffaf0');
      px(dx + 1, 170 + dh, 2, 1, '#eed8c0');
    }

    const berries = [
      [68, 167], [79, 171], [90, 172], [101, 171], [112, 167],
    ];
    for (const [bx, by] of berries) {
      px(bx - 2, by - 3, 5, 4, '#e6394e');
      px(bx - 1, by - 4, 3, 1, '#e6394e');
      px(bx - 1, by - 2, 1, 1, '#ff99a8');
      px(bx - 2, by - 5, 5, 1, '#4ca856');
      px(bx, by - 6, 1, 1, '#4ca856');
    }

    const sprinkles = [
      [73, 166, '#ff8fb1'], [84, 165, '#8be0ff'], [96, 166, '#ffd466'],
      [105, 165, '#9cf0b2'], [70, 176, '#ffd466'], [87, 177, '#8be0ff'],
      [104, 176, '#ff8fb1'], [93, 187, '#9cf0b2'], [76, 187, '#ffd466'],
    ];
    for (const [sx, sy, sc] of sprinkles) {
      px(sx, sy, 2, 1, sc);
    }

    // Candles & Flames
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      px(c.x - 1, c.y, 3, c.h, c.color);
      px(c.x - 1, c.y + 3, 3, 2, c.stripe);
      px(c.x - 1, c.y + 8, 3, 2, c.stripe);
      px(c.x, c.y - 2, 1, 2, '#2d1e1c');

      if (c.lit) {
        const flick = Math.sin(globalTime * 18 + i * 1.9);
        const windBend = blowAmt > 0.1 ? Math.round((i - 2) * blowAmt * 3 + flick * blowAmt * 3) : Math.round(flick * 0.7);
        const fx = c.x + windBend;
        const fy = c.y - 6 + Math.round(blowAmt * 2);

        ctx.fillStyle = 'rgba(255, 200, 74, 0.28)';
        ctx.fillRect(fx - 4, fy - 3, 9, 9);
        px(fx - 1, fy - 1, 3, 5, '#ff8c2e');
        px(fx, fy - 3, 1, 2, '#ff8c2e');
        px(fx - 1, fy + 1, 3, 3, '#ffe259');
        px(fx, fy - 1, 1, 2, '#ffe259');
        px(fx, fy + 1, 1, 2, '#ffffff');
      }
    }
  }

  // --- Draw Enlarged Dreamy Winter Snow Panorama (for SNOW_ZOOM finale!) ---
  function drawExpandedSnowScene(fadeAlpha) {
    if (fadeAlpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = fadeAlpha;

    // Deep starry winter night sky filling the whole enlarged view
    px(0, 0, W, 65, '#091026');
    px(0, 65, W, 65, '#101f44');
    px(0, 130, W, 98, '#1a3261');

    // Big crisp pixel crescent moon (cutout matches sky cleanly, soft glow layered gently over!)
    pixelEllipse(40, 42, 13, 13, '#fff5c4');
    pixelEllipse(46, 38, 11, 11, '#091026');

    const moonGrad = ctx.createRadialGradient(36, 44, 4, 40, 42, 54);
    moonGrad.addColorStop(0, 'rgba(255, 248, 204, 0.24)');
    moonGrad.addColorStop(0.55, 'rgba(150, 195, 255, 0.10)');
    moonGrad.addColorStop(1, 'rgba(150, 195, 255, 0)');
    ctx.fillStyle = moonGrad;
    ctx.fillRect(0, 0, W, 140);

    // Abundant twinkling winter stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const sx = (s.x * 1.15) % (W - 12) + 6;
      const sy = (s.y * 1.35) % 105 + 8;
      const tw = Math.sin(globalTime * 2.6 + s.phase);
      const col = tw > 0.25 ? '#fffbe6' : '#a8c6f7';
      px(sx, sy, 2, 2, col);
      if (tw > 0.65) {
        px(sx - 2, sy, 6, 1, 'rgba(255,251,230,0.55)');
        px(sx, sy - 2, 1, 6, 'rgba(255,251,230,0.55)');
      }
    }

    // Snowy evergreen pines & warm glowing winter town cottages in distance
    const pines = [
      [18, 128, 18], [40, 134, 14], [142, 130, 16], [162, 124, 20],
    ];
    for (const [px0, py0, ph] of pines) {
      for (let r = 0; r < ph; r += 2) {
        const half = Math.max(1, Math.round((r / ph) * 9));
        px(px0 - half, py0 - ph + r, half * 2 + 1, 2, '#142a42');
        if (r % 6 === 0) px(px0 - half + 1, py0 - ph + r, Math.max(1, half * 2 - 1), 1, '#dbeafb');
      }
    }

    // Cozy glowing winter cottages
    px(16, 134, 34, 24, '#182848');
    px(13, 131, 40, 4, '#e8f3ff'); // thick snow roof
    px(22, 141, 5, 6, '#ffe082');
    px(35, 141, 5, 6, '#ffe082');

    px(130, 130, 36, 28, '#182848');
    px(127, 127, 42, 4, '#e8f3ff');
    px(137, 138, 6, 6, '#ffe082');
    px(150, 138, 6, 6, '#ffea9c');

    // Rolling snow hills
    pixelEllipse(44, 168, 56, 20, '#cde0f6');
    pixelEllipse(138, 170, 62, 22, '#dcebfb');
    px(0, 164, W, 64, '#e8f3ff');

    // Subtle dark window silhouette border edges (suggesting looking right out the enlarged window!)
    px(0, 0, 5, H, 'rgba(34, 24, 42, 0.55)');
    px(W - 5, 0, 5, H, 'rgba(34, 24, 42, 0.55)');
    px(0, 0, W, 5, 'rgba(34, 24, 42, 0.55)');

    // Enlarged lush multi-size falling snow across the entire winter sky!
    for (const f of zoomSnowflakes) {
      if (f.size >= 4) {
        // Large fluffy pixel snowflake crystal!
        px(f.x - 2, f.y, 5, 1, '#ffffff');
        px(f.x, f.y - 2, 1, 5, '#ffffff');
        px(f.x - 1, f.y - 1, 3, 3, 'rgba(232, 246, 255, 0.85)');
      } else if (f.size === 2) {
        px(f.x, f.y, 2, 2, '#ffffff');
      } else {
        px(f.x, f.y, 1, 1, '#d6ebff');
      }
    }

    // Warm cozy foreground: Eye-smiling 예가인님 happily hugging her cream Frenchie watching the snow!
    // (Positioned cleanly in the lower center so snow sky occupies the spacious upper 65%!)
    const owner = drawOwner({
      cx: 96,
      headBaseY: 162,
      bodyBaseY: 192,
      eyeSmile: true,
      blowAmt: 0,
      candleWarmth: 0.45,
      headTiltX: -2,
      hugging: true,
    });

    const dogRect = drawFrenchBulldog(74, 184, {
      hugged: true,
      licking: false,
      barkAmt: dogBarkTimer > 0 ? dogBarkTimer / 0.68 : 0,
      facingRight: true,
    });
    owner.drawHugArms();

    // Update interactive dog bounds so tapping the puppy STILL barks "멍멍!" in the snowy finale!
    if (fadeAlpha > 0.55) {
      dogScreenBounds = dogRect;
    }

    // Foreground drifting snowflakes softly overlapping edges for depth
    for (let i = 0; i < 18; i++) {
      const f = zoomSnowflakes[i];
      if (f.y < 145 || f.x < 46 || f.x > 136) {
        px(f.x, f.y, 2, 2, 'rgba(255, 255, 255, 0.9)');
      }
    }

    ctx.restore();
  }

  // --- Draw Foreground Effects (Wind, Smoke, Hearts, Cute Tap Hint) ---
  function drawEffects() {
    for (const p of windParticles) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = `rgba(225, 245, 255, ${alpha * 0.85})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, p.len);
      ctx.fillRect(Math.round(p.x + 1), Math.round(p.y + 2), 1, p.len);
    }

    for (const s of smokeParticles) {
      const alpha = (1 - s.life / s.maxLife) * 0.7;
      ctx.fillStyle = `rgba(215, 224, 240, ${alpha})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }

    for (const h of hearts) {
      const alpha = 1 - h.life / h.maxLife;
      ctx.save();
      ctx.globalAlpha = clamp(alpha * 1.2, 0, 1);
      drawPixelHeart(h.x, h.y, h.color, h.big);
      ctx.restore();
    }

    // Cute interactive cues in IDLE
    if (state === STATES.IDLE) {
      const bob = Math.round(Math.sin(globalTime * 4.5) * 2);
      // "TAP!" near right side of cake on table (cleanly below the mini Christmas tree!)
      const tx = 132;
      const ty = 177 + bob;
      px(tx, ty, 32, 13, '#1f162e');
      px(tx + 1, ty + 1, 30, 11, '#fff8eb');
      px(tx + 2, ty + 2, 28, 9, '#ff5f87');
      px(tx + 5, ty + 13, 5, 2, '#1f162e');
      px(tx + 6, ty + 13, 3, 1, '#ff5f87');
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

      // Subtle bouncing pink heart above Santa-hat puppy so users know puppy is pettable!
      drawPixelHeart(34, 123 - bob, '#ff8fb1', false);
    }
  }

  // --- Main Render ---
  function render() {
    ctx.clearRect(0, 0, W, H);

    // Compute dynamic animation values
    let candleWarmth = 0.92 + Math.sin(globalTime * 9) * 0.08;
    let blowAmt = 0;
    let eyeSmile = false;
    let hugging = false;
    let dogX = 34;
    let dogY = 158;
    let dogHugged = false;
    let dogLicking = false;
    let zoomProgress = 0;
    let expandAlpha = 0;

    if (state === STATES.PUPPY_HUG) {
      // Smooth playful leap from sitting at (34, 158) up into owner's arms at (70, 102)
      const jumpT = easeOutCubic(stateTime / 0.48);
      const jumpArc = Math.sin(clamp(stateTime / 0.48, 0, 1) * Math.PI) * 18;
      dogX = lerp(34, 71, jumpT);
      dogY = lerp(158, 100, jumpT) - jumpArc;
      dogHugged = stateTime > 0.32;
      hugging = stateTime > 0.34;
      dogLicking = stateTime > 0.48;
      eyeSmile = stateTime > 0.32; // 집사가 따뜻한 눈웃음!
    } else if (state === STATES.BLOWING) {
      blowAmt = stateTime < 0.92 ? easeOutCubic(stateTime / 0.24) : 1 - clamp((stateTime - 0.92) / 0.24, 0, 1);
      const litCount = candles.filter((c) => c.lit).length;
      candleWarmth = (litCount / candles.length) * (0.85 + Math.sin(globalTime * 22) * 0.15);
      // Puppy stays snugly held right in owner's left arm while she blows the candles!
      dogX = 68;
      dogY = 114;
      dogHugged = true;
      hugging = true;
      eyeSmile = false;
    } else if (state === STATES.SNOW_ZOOM) {
      candleWarmth = 0;
      dogX = 68;
      dogY = 114;
      dogHugged = true;
      hugging = true;
      eyeSmile = true;
      // Smoothly zoom camera right into the snowy window (0.0s..1.45s), blending into lush enlarged snow sky!
      zoomProgress = easeInOutCubic(clamp(stateTime / 1.5, 0, 1));
      expandAlpha = easeInOutCubic(clamp((stateTime - 0.75) / 0.95, 0, 1));
    }

    const barkAmt = dogBarkTimer > 0 ? dogBarkTimer / 0.68 : 0;

    // 1) Indoor scene (with smooth zoom-in toward the snowy window when entering SNOW_ZOOM!)
    if (expandAlpha < 0.99) {
      ctx.save();
      const scale = lerp(1.0, 1.95, zoomProgress);
      const focusX = 90;
      const focusY = 62; // Center of the snowy night window!
      ctx.translate(focusX, focusY);
      ctx.scale(scale, scale);
      ctx.translate(-focusX, -focusY);

      drawRoomAndWindow(candleWarmth);

      const owner = drawOwner({
        cx: 92,
        headBaseY: 83,
        bodyBaseY: 113,
        eyeSmile,
        blowAmt,
        candleWarmth,
        headTiltX: dogLicking ? -2 : 0,
        hugging,
      });

      // When hugged, draw puppy in front of owner's chest and wrap owner's arms over puppy
      if (dogHugged) {
        const localDogRect = drawFrenchBulldog(dogX, dogY, {
          hugged: true,
          licking: dogLicking,
          barkAmt,
          facingRight: true,
        });
        owner.drawHugArms();
        if (expandAlpha <= 0.55) {
          dogScreenBounds = {
            x: (localDogRect.x - focusX) * scale + focusX,
            y: (localDogRect.y - focusY) * scale + focusY,
            w: localDogRect.w * scale,
            h: localDogRect.h * scale,
          };
        }
      }

      drawTableAndCake(candleWarmth, blowAmt);

      // When sitting in IDLE or mid-leap, draw puppy sitting cleanly on table/left foreground
      if (!dogHugged) {
        const localDogRect = drawFrenchBulldog(dogX, dogY, {
          hugged: false,
          licking: false,
          barkAmt,
          facingRight: true,
        });
        dogScreenBounds = {
          x: (localDogRect.x - focusX) * scale + focusX,
          y: (localDogRect.y - focusY) * scale + focusY,
          w: localDogRect.w * scale,
          h: localDogRect.h * scale,
        };
      }

      ctx.restore();
    }

    // 2) Enlarged snowy night window panorama with cozy eye-smiling owner & Frenchie in foreground!
    if (expandAlpha > 0.01) {
      drawExpandedSnowScene(expandAlpha);
    }

    // 3) Foreground wind, smoke, hearts, hints
    drawEffects();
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
