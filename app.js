(() => {
  'use strict';

  const STORAGE_KEY = 'ten_sec_prize_config_v3';

  const DEFAULT_CONFIG = {
    prizeJackpot: 'Diskon Rp 1.000.000',
    prize700: 'Diskon Rp 700.000',
    prize500: 'Diskon Rp 500.000',
    blindMode: false,
    blindAfterSec: 3.0,
    soundEnabled: true,
    merchandise: [
      { id: 'm1', name: 'Tumbler Eksklusif', active: true },
      { id: 'm2', name: 'Tote Bag Spesial', active: true },
      { id: 'm3', name: 'Stiker Pack & Keychain', active: true }
    ]
  };

  let config = loadConfig();
  let draftConfig = null;

  // Game state: 'idle' | 'running' | 'result'
  let gameState = 'idle';
  let startTimeMs = 0;
  let rafId = null;
  let resultOpenedAt = 0;

  // DOM Elements
  const ledDisplay = document.getElementById('led-display');
  const blindOverlay = document.getElementById('blind-overlay');
  const arcadeBtn = document.getElementById('arcade-btn');
  const btnLabel = document.getElementById('btn-label');
  const hintText = document.getElementById('hint-text');
  const ruleSummary = document.getElementById('rule-summary');

  const resultModal = document.getElementById('result-modal');
  const resultCard = document.getElementById('result-card');
  const resultBadge = document.getElementById('result-badge');
  const resultTime = document.getElementById('result-time');
  const resultTitle = document.getElementById('result-title');
  const prizeBox = document.getElementById('prize-box');
  const prizeLabel = document.getElementById('prize-label');
  const prizeName = document.getElementById('prize-name');
  const prizeExpiry = document.getElementById('prize-expiry');
  const btnPlayAgain = document.getElementById('btn-play-again');

  const btnSound = document.getElementById('btn-sound');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnSettings = document.getElementById('btn-settings');
  const secretTrigger = document.querySelector('.hero-title');

  const settingsBackdrop = document.getElementById('settings-backdrop');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const btnSaveSettings = document.getElementById('btn-save-settings');
  const btnResetDefaults = document.getElementById('btn-reset-defaults');
  const inputPrizeJackpot = document.getElementById('input-prize-jackpot');
  const inputPrize700 = document.getElementById('input-prize-700');
  const inputPrize500 = document.getElementById('input-prize-500');
  const inputBlindMode = document.getElementById('input-blind-mode');
  const inputBlindAfter = document.getElementById('input-blind-after');
  const blindAfterWrap = document.getElementById('blind-after-wrap');
  const merchListEl = document.getElementById('merch-list');
  const newMerchInput = document.getElementById('new-merch-input');
  const btnAddMerch = document.getElementById('btn-add-merch');

  // 7-segment bitmask: a, b, c, d, e, f, g
  const DIGIT_SEGMENTS = {
    '0': [1, 1, 1, 1, 1, 1, 0],
    '1': [0, 1, 1, 0, 0, 0, 0],
    '2': [1, 1, 0, 1, 1, 0, 1],
    '3': [1, 1, 1, 1, 0, 0, 1],
    '4': [0, 1, 1, 0, 0, 1, 1],
    '5': [1, 0, 1, 1, 0, 1, 1],
    '6': [1, 0, 1, 1, 1, 1, 1],
    '7': [1, 1, 1, 0, 0, 0, 0],
    '8': [1, 1, 1, 1, 1, 1, 1],
    '9': [1, 1, 1, 1, 0, 1, 1]
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const digitNodes = [];
  let lastRenderedStr = '';

  function buildLedDisplay() {
    ledDisplay.innerHTML = '';
    digitNodes.length = 0;
    lastRenderedStr = '';
    // Format: MM:SS:CC (6 digits + 2 colons)
    const layout = ['d', 'd', ':', 'd', 'd', ':', 'd', 'd'];

    layout.forEach((item) => {
      if (item === ':') {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 20 96');
        svg.classList.add('colon-svg');
        const c1 = document.createElementNS(SVG_NS, 'circle');
        c1.setAttribute('cx', '10');
        c1.setAttribute('cy', '30');
        c1.setAttribute('r', '5');
        c1.classList.add('seg', 'on');
        const c2 = document.createElementNS(SVG_NS, 'circle');
        c2.setAttribute('cx', '10');
        c2.setAttribute('cy', '66');
        c2.setAttribute('r', '5');
        c2.classList.add('seg', 'on');
        svg.append(c1, c2);
        ledDisplay.appendChild(svg);
      } else {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 60 96');
        svg.classList.add('digit-svg');

        // Polygon coordinates for a, b, c, d, e, f, g
        const polys = [
          '10,4 50,4 44,13 16,13',       // a
          '52,6 56,12 56,44 50,47 45,41 45,15', // b
          '50,49 56,52 56,84 52,90 45,81 45,55', // c
          '16,83 44,83 50,92 10,92',     // d
          '4,52 10,49 15,55 15,81 8,90 4,84',    // e
          '4,12 8,6 15,15 15,41 10,47 4,44',     // f
          '11,48 16,43 44,43 49,48 44,53 16,53'  // g
        ];

        const segEls = polys.map((points) => {
          const p = document.createElementNS(SVG_NS, 'polygon');
          p.setAttribute('points', points);
          p.classList.add('seg');
          svg.appendChild(p);
          return p;
        });

        digitNodes.push(segEls);
        ledDisplay.appendChild(svg);
      }
    });
  }

  function renderCentiseconds(totalCs) {
    const clamped = Math.max(0, Math.min(totalCs, 599999));
    const minutes = Math.floor(clamped / 6000);
    const seconds = Math.floor((clamped % 6000) / 100);
    const cs = clamped % 100;

    const str =
      String(minutes).padStart(2, '0') +
      String(seconds).padStart(2, '0') +
      String(cs).padStart(2, '0');

    if (str !== lastRenderedStr) {
      for (let i = 0; i < 6; i++) {
        if (str[i] === lastRenderedStr[i]) continue;
        const mask = DIGIT_SEGMENTS[str[i]];
        const segs = digitNodes[i];
        for (let s = 0; s < 7; s++) {
          if (mask[s]) {
            segs[s].classList.add('on');
          } else {
            segs[s].classList.remove('on');
          }
        }
      }
      lastRenderedStr = str;
    }
    return formatTimeString(clamped);
  }

  function formatTimeString(totalCs) {
    const minutes = Math.floor(totalCs / 6000);
    const seconds = Math.floor((totalCs % 6000) / 100);
    const cs = totalCs % 100;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}:${String(cs).padStart(2, '0')}`;
  }

  // Web Audio Synthesizer (zero external audio files needed)
  let audioCtx = null;
  function getAudioCtx() {
    if (!config.soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', delay = 0, gainVal = 0.16) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playStartSound() {
    playTone(660, 0.09, 'triangle', 0, 0.18);
    playTone(880, 0.11, 'triangle', 0.06, 0.16);
  }

  function playJackpotSound() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => playTone(n, 0.28, 'triangle', i * 0.08, 0.2));
  }

  function playNearSound() {
    playTone(587.33, 0.16, 'sine', 0, 0.18);
    playTone(880, 0.26, 'sine', 0.11, 0.18);
  }

  function playMissSound() {
    playTone(220, 0.18, 'sawtooth', 0, 0.1);
    playTone(175, 0.26, 'sawtooth', 0.12, 0.1);
  }

  // Confetti Engine
  const confettiCanvas = document.getElementById('confetti-canvas');
  const cCtx = confettiCanvas.getContext('2d');
  let confettiParticles = [];
  let confettiRaf = null;

  function resizeCanvas() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function launchConfetti() {
    const colors = ['#ff1e8a', '#00a3ff', '#f27d16', '#78c81e', '#ffffff'];
    confettiParticles = Array.from({ length: 130 }, () => ({
      x: Math.random() * confettiCanvas.width,
      y: -20 - Math.random() * 140,
      w: 7 + Math.random() * 7,
      h: 5 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));
    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    tickConfetti();
  }

  function tickConfetti() {
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    let alive = false;
    for (const p of confettiParticles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.rot += p.vRot;
      if (p.y < confettiCanvas.height + 30) alive = true;
      cCtx.save();
      cCtx.translate(p.x, p.y);
      cCtx.rotate(p.rot);
      cCtx.fillStyle = p.color;
      cCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cCtx.restore();
    }
    if (alive) {
      confettiRaf = requestAnimationFrame(tickConfetti);
    } else {
      cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      confettiRaf = null;
    }
  }

  // Game Loop
  function startGame() {
    if (gameState !== 'idle') return;
    gameState = 'running';
    startTimeMs = performance.now();
    ledDisplay.classList.remove('is-jackpot', 'is-near', 'is-miss');
    arcadeBtn.classList.remove('state-idle');
    arcadeBtn.classList.add('state-running');
    btnLabel.textContent = 'STOP!';
    if (hintText) {
      hintText.innerHTML = 'Tekan tombol merah atau <strong>SPASI</strong> tepat di target!';
    }
    playStartSound();
    updateTimer();
  }

  function updateTimer() {
    if (gameState !== 'running') return;
    const elapsedMs = performance.now() - startTimeMs;
    const totalCs = Math.round(elapsedMs / 10);
    renderCentiseconds(totalCs);

    if (config.blindMode && elapsedMs >= config.blindAfterSec * 1000) {
      blindOverlay.classList.remove('hidden');
    }

    rafId = requestAnimationFrame(updateTimer);
  }

  function stopGame() {
    if (gameState !== 'running') return;
    const stopMs = performance.now();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    gameState = 'result';
    resultOpenedAt = stopMs;
    blindOverlay.classList.add('hidden');

    const elapsedMs = stopMs - startTimeMs;
    const totalCs = Math.round(elapsedMs / 10);
    const formatted = renderCentiseconds(totalCs);

    evaluateResult(totalCs, formatted);
  }

  function pickRandom(items) {
    const active = items.filter((item) => item.active && item.name.trim() !== '');
    if (active.length === 0) return null;
    return active[Math.floor(Math.random() * active.length)].name;
  }

  function getExpiryWarningText(days = 3) {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + days);
    const formattedDate = expiryDate.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return `⚠ Berlaku sampai ${days} hari ke depan (hingga ${formattedDate})`;
  }

  function evaluateResult(totalCs, formatted) {
    resultCard.classList.remove('tier-jackpot', 'tier-near', 'tier-merch', 'tier-miss');
    ledDisplay.classList.remove('is-jackpot', 'is-near', 'is-merch', 'is-miss');
    resultTime.textContent = formatted;
    if (prizeExpiry) {
      prizeExpiry.textContent = getExpiryWarningText(3);
      prizeExpiry.classList.remove('hidden');
    }

    if (totalCs === 1000) {
      // Tepat 10.00 -> Diskon 1 Juta
      resultCard.classList.add('tier-jackpot');
      ledDisplay.classList.add('is-jackpot');
      resultBadge.textContent = 'JACKPOT! TEPAT 10.00!';
      resultTitle.textContent = 'Luar Biasa! Kamu Tepat 10.00 Detik!';
      prizeBox.classList.remove('hidden');
      prizeLabel.textContent = 'HADIAH UTAMA';
      prizeName.textContent = config.prizeJackpot || DEFAULT_CONFIG.prizeJackpot;
      playJackpotSound();
      launchConfetti();
    } else if ((totalCs >= 951 && totalCs <= 999) || (totalCs >= 1001 && totalCs <= 1010)) {
      // 09.51 - 09.99 atau 10.01 - 10.10 -> Diskon 700rb
      resultCard.classList.add('tier-near');
      ledDisplay.classList.add('is-near');
      resultBadge.textContent = 'SUPER DEKAT!';
      resultTitle.textContent = 'Selamat! Kamu Dapat Hadiah Diskon!';
      prizeBox.classList.remove('hidden');
      prizeLabel.textContent = 'HADIAH DISKON';
      prizeName.textContent = config.prize700 || DEFAULT_CONFIG.prize700;
      playNearSound();
    } else if ((totalCs >= 900 && totalCs <= 950) || (totalCs >= 1011 && totalCs <= 1030)) {
      // 09.00 - 09.50 atau 10.11 - 10.30 -> Diskon 500rb
      resultCard.classList.add('tier-near');
      ledDisplay.classList.add('is-near');
      resultBadge.textContent = 'MANTAP!';
      resultTitle.textContent = 'Selamat! Kamu Dapat Hadiah Diskon!';
      prizeBox.classList.remove('hidden');
      prizeLabel.textContent = 'HADIAH DISKON';
      prizeName.textContent = config.prize500 || DEFAULT_CONFIG.prize500;
      playNearSound();
    } else if (totalCs >= 1) {
      // Sisanya (0.01 - 08.99 dan 10.31+) -> Exclusive English 1 Merchandise
      resultCard.classList.add('tier-merch');
      ledDisplay.classList.add('is-merch');
      resultBadge.textContent = 'DAPAT MERCHANDISE!';
      resultTitle.textContent = 'Selamat! Kamu Dapat Merchandise!';
      prizeBox.classList.remove('hidden');
      prizeLabel.textContent = 'HADIAH MERCHANDISE';
      prizeName.textContent = 'Exclusive English 1 Merchandise';
      playNearSound();
    } else {
      // 0.00 -> Belum Beruntung
      resultCard.classList.add('tier-miss');
      ledDisplay.classList.add('is-miss');
      resultBadge.textContent = 'BELUM BERUNTUNG';
      resultTitle.textContent = 'Timer Belum Berjalan! Coba Lagi Yuk!';
      prizeBox.classList.add('hidden');
      playMissSound();
    }

    resultModal.classList.remove('hidden');
  }

  function resetToIdle() {
    gameState = 'idle';
    resultModal.classList.add('hidden');
    blindOverlay.classList.add('hidden');
    ledDisplay.classList.remove('is-jackpot', 'is-near', 'is-merch', 'is-miss');
    arcadeBtn.classList.remove('state-running');
    arcadeBtn.classList.add('state-idle');
    btnLabel.textContent = 'START';
    if (hintText) {
      hintText.innerHTML = 'Tekan tombol hijau atau <strong>SPASI</strong> untuk memulai';
    }
    lastRenderedStr = '';
    renderCentiseconds(0);
  }

  // Trigger on pointerdown for zero-latency touch/mouse response
  arcadeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (gameState === 'idle') {
      startGame();
    } else if (gameState === 'running') {
      stopGame();
    }
  });

  btnPlayAgain.addEventListener('click', () => {
    resetToIdle();
  });

  // Keyboard support (Spacebar / Enter)
  window.addEventListener('keydown', (e) => {
    if (!settingsBackdrop.classList.contains('hidden')) {
      if (e.key === 'Escape') closeSettings();
      return;
    }

    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.repeat) return;
      e.preventDefault();
      if (gameState === 'idle') {
        arcadeBtn.classList.add('is-pressed');
        startGame();
      } else if (gameState === 'running') {
        arcadeBtn.classList.add('is-pressed');
        stopGame();
      } else if (gameState === 'result') {
        // Brief guard so rapid double-tap doesn't accidentally skip result
        if (performance.now() - resultOpenedAt > 450) {
          resetToIdle();
        }
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      arcadeBtn.classList.remove('is-pressed');
    }
  });

  // Sound & Fullscreen controls
  function syncSoundIcon() {
    iconSoundOn.classList.toggle('hidden', !config.soundEnabled);
    iconSoundOff.classList.toggle('hidden', config.soundEnabled);
  }

  btnSound.addEventListener('click', () => {
    config.soundEnabled = !config.soundEnabled;
    saveConfig(config);
    syncSoundIcon();
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  // Settings Management
  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_CONFIG),
        ...parsed,
        merchandise: Array.isArray(parsed.merchandise) ? parsed.merchandise : structuredClone(DEFAULT_CONFIG.merchandise)
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  function updateRuleSummary() {
    // Biarkan teks subtitle mengikuti isi manual di index.html
  }

  function openSettings() {
    if (gameState === 'running') return;
    draftConfig = structuredClone(config);
    inputPrizeJackpot.value = draftConfig.prizeJackpot || DEFAULT_CONFIG.prizeJackpot;
    inputPrize700.value = draftConfig.prize700 || DEFAULT_CONFIG.prize700;
    inputPrize500.value = draftConfig.prize500 || DEFAULT_CONFIG.prize500;
    inputBlindMode.checked = draftConfig.blindMode;
    inputBlindAfter.value = draftConfig.blindAfterSec;
    blindAfterWrap.classList.toggle('hidden', !draftConfig.blindMode);

    renderPrizeEditor(merchListEl, draftConfig.merchandise);
    settingsBackdrop.classList.remove('hidden');
  }

  function closeSettings() {
    settingsBackdrop.classList.add('hidden');
    draftConfig = null;
  }

  function renderPrizeEditor(container, items) {
    container.innerHTML = '';
    items.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = `prize-item${item.active ? '' : ' is-disabled'}`;

      const left = document.createElement('div');
      left.className = 'prize-item-left';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.active;
      cb.addEventListener('change', () => {
        item.active = cb.checked;
        row.classList.toggle('is-disabled', !item.active);
      });

      const span = document.createElement('span');
      span.className = 'prize-item-name';
      span.textContent = item.name;

      left.append(cb, span);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Hapus';
      removeBtn.addEventListener('click', () => {
        items.splice(index, 1);
        renderPrizeEditor(container, items);
      });

      row.append(left, removeBtn);
      container.appendChild(row);
    });
  }

  btnSettings.addEventListener('click', openSettings);
  btnCloseSettings.addEventListener('click', closeSettings);

  // Secret triggers to open Settings while gear button is hidden
  if (secretTrigger) {
    let tapCount = 0;
    let tapTimer = null;
    secretTrigger.addEventListener('click', () => {
      tapCount += 1;
      clearTimeout(tapTimer);
      if (tapCount >= 3) {
        tapCount = 0;
        openSettings();
      } else {
        tapTimer = setTimeout(() => {
          tapCount = 0;
        }, 650);
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (settingsBackdrop.classList.contains('hidden')) {
        openSettings();
      } else {
        closeSettings();
      }
    }
  });
  settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === settingsBackdrop) closeSettings();
  });

  inputBlindMode.addEventListener('change', () => {
    blindAfterWrap.classList.toggle('hidden', !inputBlindMode.checked);
  });

  btnAddMerch.addEventListener('click', () => {
    const val = newMerchInput.value.trim();
    if (!val || !draftConfig) return;
    draftConfig.merchandise.push({ id: `m_${Date.now()}`, name: val, active: true });
    newMerchInput.value = '';
    renderPrizeEditor(merchListEl, draftConfig.merchandise);
  });

  btnSaveSettings.addEventListener('click', () => {
    if (!draftConfig) return;
    const blindAfter = parseFloat(inputBlindAfter.value);

    draftConfig.prizeJackpot = inputPrizeJackpot.value.trim() || DEFAULT_CONFIG.prizeJackpot;
    draftConfig.prize700 = inputPrize700.value.trim() || DEFAULT_CONFIG.prize700;
    draftConfig.prize500 = inputPrize500.value.trim() || DEFAULT_CONFIG.prize500;
    draftConfig.blindMode = inputBlindMode.checked;
    draftConfig.blindAfterSec = Number.isFinite(blindAfter) && blindAfter > 0 ? blindAfter : 3.0;

    config = draftConfig;
    saveConfig(config);
    updateRuleSummary();
    closeSettings();
  });

  btnResetDefaults.addEventListener('click', () => {
    draftConfig = structuredClone(DEFAULT_CONFIG);
    inputPrizeJackpot.value = draftConfig.prizeJackpot;
    inputPrize700.value = draftConfig.prize700;
    inputPrize500.value = draftConfig.prize500;
    inputBlindMode.checked = draftConfig.blindMode;
    inputBlindAfter.value = draftConfig.blindAfterSec;
    blindAfterWrap.classList.toggle('hidden', !draftConfig.blindMode);
    renderPrizeEditor(merchListEl, draftConfig.merchandise);
  });

  // Init
  buildLedDisplay();
  renderCentiseconds(0);
  syncSoundIcon();
  updateRuleSummary();
})();
