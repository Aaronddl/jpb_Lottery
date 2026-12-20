(() => {
  'use strict';

  const MIN_COUNT = 1;
  const MAX_COUNT = 50;
  const DEFAULT_COUNT = 10;
  const LEVER_THRESHOLD = 0.8;
  const HANDLE_WIDTH = 98;
  const DEFAULT_PULL_RGB = '255, 150, 82';

  const CINE_SHOTS = [
    { id: 1, at: 0, cam: 'CAM 01', label: '近地轨道', en: 'ORBITAL APPROACH', note: '深空目标捕获 · 六星契约体进入近地轨道' },
    { id: 2, at: 2200, cam: 'CAM 02', label: '大气层突入', en: 'ATMOSPHERIC ENTRY', note: '等离子鞘包裹 · 再入轨迹锁定' },
    { id: 3, at: 4500, cam: 'CAM 03', label: '低空追踪', en: 'LOW-ALTITUDE TRACK', note: '地表光学跟拍 · 落点：契约展示台' },
    { id: 4, at: 6700, cam: 'CAM 04', label: '展示台环绕', en: 'ALTAR ORBIT', note: '环绕机位 · 契约体减速悬停' },
    { id: 5, at: 8600, cam: 'CAM 05', label: '降临落座', en: 'IMPACT LANDING', note: '触台共鸣 · 六星神启' },
  ];
  const CINE_TOTAL_MS = 10500;

  const state = {
    poolId: null,
    count: DEFAULT_COUNT,
    guaranteedId: null,
    results: [],
    index: 0,
    mode: 'idle',
    revealOpen: false,
    charging: false,
  };

  const drag = {
    active: false,
    pointerId: null,
    startX: 0,
    startRatio: 0,
    trackWidth: 1,
    ratio: 0,
  };

  let rarityTimer = null;
  let chargeTimer = null;
  let toastTimer = null;
  let flashTimer = null;
  let shakeTimer = null;
  let revealToken = 0;
  let cineTickTimer = null;
  let cineStart = 0;
  let cineShotIndex = 0;

  const $ = (id) => document.getElementById(id);
  const dom = {
    poolNav: $('poolNav'),
    heroPanel: $('heroPanel'),
    heroBg: $('heroBg'),
    heroFigure: $('heroFigure'),
    heroEmbers: $('heroEmbers'),
    heroSigil: $('heroSigil'),
    heroEpisode: $('heroEpisode'),
    heroEn: $('heroEn'),
    heroTitle: $('heroTitle'),
    heroTagline: $('heroTagline'),
    heroDesc: $('heroDesc'),
    heroFeaturedName: $('heroFeaturedName'),
    heroFeaturedTitle: $('heroFeaturedTitle'),
    sixStrip: $('sixStrip'),
    sixCount: $('sixCount'),
    devActiveChip: $('devActiveChip'),
    pullCountLabel: $('pullCountLabel'),
    console: $('console'),
    leverArea: $('leverArea'),
    leverHandle: $('leverHandle'),
    leverHint: $('leverHint'),
    handleLabel: $('handleLabel'),
    devBtn: $('devBtn'),
    devModal: $('devModal'),
    devCloseBtn: $('devCloseBtn'),
    devDoneBtn: $('devDoneBtn'),
    devResetBtn: $('devResetBtn'),
    devPoolIndex: $('devPoolIndex'),
    devPoolNum: $('devPoolNum'),
    devPoolName: $('devPoolName'),
    devPoolEn: $('devPoolEn'),
    countInput: $('countInput'),
    countMinus: $('countMinus'),
    countPlus: $('countPlus'),
    countPresets: $('countPresets'),
    guaranteeSelect: $('guaranteeSelect'),
    guaranteePreview: $('guaranteePreview'),
    reveal: $('reveal'),
    revealFlash: $('revealFlash'),
    revealEmbers: $('revealEmbers'),
    revealStage: $('revealStage'),
    revealKicker: $('revealKicker'),
    revealPoolName: $('revealPoolName'),
    revealStep: $('revealStep'),
    revealProgress: $('revealProgress'),
    showAllBtn: $('showAllBtn'),
    resultBackBtn: $('resultBackBtn'),
    rarityPhase: $('rarityPhase'),
    cinematicPhase: $('cinematicPhase'),
    cardPhase: $('cardPhase'),
    resultsPhase: $('resultsPhase'),
    toast: $('toast'),
  };

  /* ---------- Utilities ---------- */

  function clampCount(value) {
    const num = Math.round(Number(value));
    if (!Number.isFinite(num)) return DEFAULT_COUNT;
    return Math.max(MIN_COUNT, Math.min(MAX_COUNT, num));
  }

  function cnNumber(n) {
    const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    if (n <= 10) return digits[n];
    if (n < 20) return `十${digits[n - 10]}`;
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${digits[tens]}十${ones ? digits[ones] : ''}`;
  }

  function formatPullLabel(n) {
    return n === 1 ? '单抽 · 1 抽' : `${cnNumber(n)}连 · ${n} 抽`;
  }

  function cardStyleVars(rarity) {
    const info = RARITIES[rarity];
    return `--c-color:${info.color};--c-hi:${info.colorHi};--c-lo:${info.colorLo};--c-rgb:${info.rgb};`;
  }

  /* ---------- Draw logic ---------- */

  function rollRarity() {
    const roll = Math.random() * 100;
    if (roll < RATE_TABLE[6]) return 6;
    if (roll < RATE_TABLE[6] + RATE_TABLE[5]) return 5;
    return 4;
  }

  function randomCard(pool, rarity) {
    const candidates = getPoolCards(pool).filter((card) => card.rarity === rarity);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function drawCards(poolId, count, guaranteedId = null) {
    const pool = POOL_BY_ID[poolId];
    if (!pool) throw new Error(`未知卡池: ${poolId}`);

    const total = clampCount(count);
    const allowedIds = new Set(getPoolCards(pool).map((card) => card.id));
    const guaranteed = guaranteedId && allowedIds.has(guaranteedId) ? CARD_BY_ID[guaranteedId] : null;
    const results = [];
    const randomCount = guaranteed ? total - 1 : total;

    for (let i = 0; i < randomCount; i += 1) {
      results.push(randomCard(pool, rollRarity()));
    }
    if (guaranteed) results.push(guaranteed);

    return results;
  }

  function getRarest(results) {
    return results.reduce((max, card) => Math.max(max, card.rarity), 4);
  }

  function preloadCards(cards) {
    cards.forEach((card) => {
      const img = new Image();
      img.src = card.art;
    });
  }

  /* ---------- Main page rendering ---------- */

  function renderPoolNav() {
    dom.poolNav.innerHTML = POOLS.map((pool) => `
      <button
        class="pool-tab"
        type="button"
        role="tab"
        id="tab-${pool.id}"
        data-pool="${pool.id}"
        aria-selected="${pool.id === state.poolId}"
        aria-controls="heroPanel"
        style="--accent:${pool.accent};--accent-rgb:${pool.accentRgb};--accent-2:${pool.accent2};"
      >
        <span class="pool-tab-index">${pool.index}</span>
        <span class="pool-tab-copy">
          <span class="pool-tab-name">${pool.name}</span>
          <span class="pool-tab-en">${pool.en}</span>
        </span>
        <span class="pool-tab-mark" aria-hidden="true"></span>
      </button>
    `).join('');

    dom.poolNav.querySelectorAll('.pool-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchPool(btn.dataset.pool));
    });
  }

  function renderHeroEmbers() {
    let html = '';
    for (let i = 0; i < 18; i += 1) {
      const x = 5 + Math.random() * 92;
      const size = 2 + Math.random() * 3.2;
      const dur = 6 + Math.random() * 7;
      const delay = -Math.random() * dur;
      const drift = (Math.random() - 0.45) * 84;
      const opacity = 0.32 + Math.random() * 0.52;
      html += `<span class="ember" style="--x:${x.toFixed(1)}%;--s:${size.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;--drift:${drift.toFixed(0)}px;--rise:560px;--o:${opacity.toFixed(2)}"></span>`;
    }
    dom.heroEmbers.innerHTML = html;
  }

  function renderSixStrip() {
    const pool = POOL_BY_ID[state.poolId];
    const sixCards = pool.six.map((id) => CARD_BY_ID[id]);
    dom.sixCount.textContent = `${sixCards.length} 位`;
    dom.sixStrip.innerHTML = sixCards.map((card) => `
      <div class="six-item" data-card="${card.id}">
        <div class="six-thumb">
          <img src="${card.art}" alt="${card.name}" draggable="false">
          <span>6★</span>
        </div>
        <div class="six-copy">
          <span class="six-name">${card.name}</span>
          <span class="six-title">
            <span>${card.title}</span>
            <i></i>
            <span class="six-trait">词条 · ${card.trait}</span>
          </span>
        </div>
      </div>
    `).join('');
  }

  function updateDevChip() {
    if (!state.guaranteedId || !CARD_BY_ID[state.guaranteedId]) {
      dom.devActiveChip.hidden = true;
      dom.devActiveChip.textContent = '';
      return;
    }
    const card = CARD_BY_ID[state.guaranteedId];
    dom.devActiveChip.hidden = false;
    dom.devActiveChip.textContent = `必出 · ${card.name}`;
  }

  function loadPool(poolId, options = {}) {
    const { animate = true, announce = false, clearGuarantee = true } = options;
    const pool = POOL_BY_ID[poolId];
    if (!pool) return;

    const hadGuarantee = Boolean(state.guaranteedId);
    state.poolId = poolId;
    if (clearGuarantee) state.guaranteedId = null;

    dom.poolNav.querySelectorAll('.pool-tab').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.pool === poolId));
    });

    const featured = CARD_BY_ID[pool.featured];
    dom.heroPanel.style.setProperty('--accent', pool.accent);
    dom.heroPanel.style.setProperty('--accent-rgb', pool.accentRgb);
    dom.heroPanel.style.setProperty('--accent-2', pool.accent2);
    dom.heroPanel.dataset.pool = pool.id;
    dom.heroBg.style.backgroundImage = `url("${featured.art}")`;
    dom.heroFigure.src = featured.art;
    dom.heroSigil.textContent = pool.index;
    dom.heroEpisode.textContent = `${pool.episode} · 限定契约卡池`;
    dom.heroEn.textContent = pool.en;
    dom.heroTitle.textContent = pool.name;
    dom.heroTagline.textContent = pool.tagline;
    dom.heroDesc.textContent = pool.desc;
    dom.heroFeaturedName.textContent = featured.name;
    dom.heroFeaturedTitle.textContent = `${featured.title} · 词条「${featured.trait}」`;

    if (animate) {
      dom.heroPanel.classList.remove('animate');
      void dom.heroPanel.offsetWidth;
      dom.heroPanel.classList.add('animate');
    }

    renderHeroEmbers();
    renderSixStrip();
    renderDevModal();
    updateDevChip();

    if (announce) {
      let message = `已切换卡池：${pool.name}`;
      if (hadGuarantee && clearGuarantee) message += ' · 必出指定已清除';
      showToast(message);
    }
  }

  function switchPool(poolId) {
    if (state.charging || state.revealOpen) return;
    if (poolId === state.poolId) return;
    loadPool(poolId, { animate: true, announce: true, clearGuarantee: true });
  }

  /* ---------- Developer menu ---------- */

  function applyCount(value, options = {}) {
    const { keepInput = false } = options;
    const clamped = clampCount(value);
    state.count = clamped;

    if (!keepInput) dom.countInput.value = String(clamped);
    dom.pullCountLabel.textContent = formatPullLabel(clamped);
    dom.countMinus.disabled = clamped <= MIN_COUNT;
    dom.countPlus.disabled = clamped >= MAX_COUNT;

    dom.countPresets.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.count) === clamped);
    });
  }

  function renderGuaranteeSelect() {
    const pool = POOL_BY_ID[state.poolId];
    const cardsInPool = getPoolCards(pool);
    const groups = [6, 5, 4].map((rarity) => {
      const cards = cardsInPool.filter((card) => card.rarity === rarity);
      const options = cards.map((card) => (
        `<option value="${card.id}">${rarity}★ ${card.name} · 词条「${card.trait}」</option>`
      )).join('');
      return `<optgroup label="${RARITIES[rarity].label} · 基础概率 ${RATE_TABLE[rarity]}%">${options}</optgroup>`;
    }).join('');

    dom.guaranteeSelect.innerHTML = `<option value="">不指定 · 全部按基础概率随机</option>${groups}`;

    const validGuarantee = state.guaranteedId && cardsInPool.some((card) => card.id === state.guaranteedId)
      ? state.guaranteedId
      : '';
    dom.guaranteeSelect.value = validGuarantee;
  }

  function renderGuaranteePreview() {
    const card = state.guaranteedId ? CARD_BY_ID[state.guaranteedId] : null;
    const pool = POOL_BY_ID[state.poolId];
    const isInPool = card && getPoolCards(pool).some((item) => item.id === card.id);

    if (!card || !isInPool) {
      dom.guaranteePreview.className = 'guarantee-preview is-empty';
      dom.guaranteePreview.removeAttribute('style');
      dom.guaranteePreview.innerHTML = '<svg aria-hidden="true"><use href="#i-spark"/></svg><span>未指定 · 本次全部按基础概率随机抽取</span>';
      return;
    }

    const info = RARITIES[card.rarity];
    dom.guaranteePreview.className = `guarantee-preview has-card r${card.rarity}`;
    dom.guaranteePreview.style.cssText = cardStyleVars(card.rarity);
    dom.guaranteePreview.innerHTML = `
      <div class="gp-thumb">
        <img src="${card.art}" alt="${card.name}">
      </div>
      <div class="gp-copy">
        <span class="gp-rarity"><i></i>${info.label} · ${info.themeName} · 词条「${card.trait}」</span>
        <strong class="gp-name">${card.name}</strong>
        <span class="gp-trait">${card.traitDesc}</span>
      </div>
      <button class="gp-clear" type="button" data-action="clear-guarantee">清除</button>
    `;
  }

  function setGuaranteed(cardId, options = {}) {
    const { announce = true } = options;
    const pool = POOL_BY_ID[state.poolId];
    const isValid = cardId && getPoolCards(pool).some((card) => card.id === cardId);
    state.guaranteedId = isValid ? cardId : null;
    dom.guaranteeSelect.value = state.guaranteedId || '';
    renderGuaranteePreview();
    updateDevChip();

    if (announce) {
      if (state.guaranteedId) {
        showToast(`已指定本次必出：${CARD_BY_ID[state.guaranteedId].name}`);
      } else {
        showToast('已清除必出指定');
      }
    }
  }

  function renderDevModal() {
    const pool = POOL_BY_ID[state.poolId];
    dom.devPoolIndex.textContent = pool.index;
    dom.devPoolNum.textContent = pool.index;
    dom.devPoolName.textContent = pool.name;
    dom.devPoolEn.textContent = pool.en;
    renderGuaranteeSelect();
    renderGuaranteePreview();
    applyCount(state.count);
  }

  function openDevModal() {
    if (state.charging || state.revealOpen) return;
    dom.devModal.hidden = false;
    document.body.classList.add('locked');
    renderDevModal();
    requestAnimationFrame(() => {
      dom.countInput.focus({ preventScroll: true });
    });
  }

  function closeDevModal() {
    if (dom.devModal.hidden) return;
    dom.devModal.hidden = true;
    if (!state.revealOpen) document.body.classList.remove('locked');
    dom.devBtn.focus({ preventScroll: true });
  }

  function resetDevDefaults() {
    applyCount(DEFAULT_COUNT);
    setGuaranteed(null, { announce: false });
    showToast('开发设置已恢复默认：10 连抽、无必出指定');
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.add('show');
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('show');
    }, 2400);
  }

  /* ---------- Lever ---------- */

  function syncLeverAria(percent, ratio) {
    dom.leverHandle.setAttribute('aria-valuenow', String(percent));
    if (state.charging) {
      dom.leverHandle.setAttribute('aria-valuetext', '契约共鸣中');
    } else if (ratio >= LEVER_THRESHOLD) {
      dom.leverHandle.setAttribute('aria-valuetext', `已拉动 ${percent}%，松开即可启动契约`);
    } else if (percent === 0) {
      dom.leverHandle.setAttribute('aria-valuetext', '未拉动');
    } else {
      dom.leverHandle.setAttribute('aria-valuetext', `已拉动 ${percent}%`);
    }
  }

  function setLeverRatio(value) {
    const ratio = Math.max(0, Math.min(1, value));
    drag.ratio = ratio;
    const percent = Math.round(ratio * 100);
    dom.leverArea.style.setProperty('--lever-ratio', ratio.toFixed(4));
    dom.leverArea.style.setProperty('--glow', (0.22 + 0.78 * ratio).toFixed(3));
    if (!state.charging) {
      dom.leverHint.textContent = ratio >= LEVER_THRESHOLD
        ? '已到达终点 · 松开拉杆启动契约'
        : '拉至右侧终点 · 启动契约';
    }
    syncLeverAria(percent, ratio);
  }

  function snapLeverBack() {
    setLeverRatio(0);
  }

  function resetLever() {
    clearTimeout(chargeTimer);
    chargeTimer = null;
    state.charging = false;
    drag.active = false;
    drag.pointerId = null;
    drag.ratio = 0;

    dom.leverArea.classList.remove('dragging', 'charged');
    dom.console.classList.remove('charging');
    dom.console.style.removeProperty('--pull-rgb');
    dom.leverArea.style.setProperty('--pull-rgb', DEFAULT_PULL_RGB);
    dom.leverArea.style.setProperty('--lever-ratio', '0');
    dom.leverArea.style.setProperty('--glow', '0.22');
    dom.handleLabel.textContent = '拉动';
    dom.leverHint.textContent = '拉至右侧终点 · 启动契约';
    dom.leverHandle.removeAttribute('aria-disabled');
    syncLeverAria(0, 0);
  }

  function onHandlePointerDown(event) {
    if (state.charging || state.revealOpen) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();

    drag.active = true;
    drag.pointerId = event.pointerId;
    drag.startX = event.clientX;
    drag.startRatio = drag.ratio;
    const areaWidth = dom.leverArea.getBoundingClientRect().width;
    drag.trackWidth = Math.max(1, areaWidth - HANDLE_WIDTH);

    dom.leverArea.classList.add('dragging');
    try {
      dom.leverHandle.setPointerCapture(event.pointerId);
    } catch (error) {
      /* pointer capture is best-effort */
    }
  }

  function onHandlePointerMove(event) {
    if (!drag.active || event.pointerId !== drag.pointerId) return;
    const delta = event.clientX - drag.startX;
    setLeverRatio(drag.startRatio + delta / drag.trackWidth);
  }

  function finishDrag(event, cancelled) {
    if (!drag.active || (event && event.pointerId !== drag.pointerId)) return;
    drag.active = false;
    dom.leverArea.classList.remove('dragging');
    try {
      if (event) dom.leverHandle.releasePointerCapture(event.pointerId);
    } catch (error) {
      /* already released */
    }
    drag.pointerId = null;

    if (!cancelled && drag.ratio >= LEVER_THRESHOLD) {
      triggerPull();
    } else if (!state.charging) {
      snapLeverBack();
    }
  }

  function onHandleKeyDown(event) {
    if (state.charging || state.revealOpen) return;

    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setLeverRatio(drag.ratio + 0.1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setLeverRatio(drag.ratio - 0.1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setLeverRatio(0);
    } else if (event.key === 'End' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setLeverRatio(1);
      triggerPull();
    }
  }

  function onHandleClick(event) {
    if (state.charging || state.revealOpen) return;
    if (event.detail !== 0) return;
    setLeverRatio(1);
    triggerPull();
  }

  function triggerPull() {
    if (state.charging || state.revealOpen) return;

    drag.active = false;
    drag.pointerId = null;
    dom.leverArea.classList.remove('dragging');
    setLeverRatio(1);

    state.charging = true;
    const poolId = state.poolId;
    const guaranteedId = state.guaranteedId;
    const results = drawCards(poolId, state.count, guaranteedId);
    state.results = results;
    state.index = 0;

    const rarest = getRarest(results);
    const info = RARITIES[rarest];

    dom.console.style.setProperty('--pull-rgb', info.rgb);
    dom.leverArea.style.setProperty('--pull-rgb', info.rgb);
    dom.leverArea.style.setProperty('--glow', '1');
    dom.leverArea.classList.add('charged');
    dom.console.classList.add('charging');
    dom.handleLabel.textContent = '共鸣';
    dom.leverHint.textContent = `槽光已亮起 · ${info.themeName}共鸣`;
    dom.leverHandle.setAttribute('aria-disabled', 'true');
    syncLeverAria(100, 1);

    preloadCards(results);

    if (guaranteedId) {
      state.guaranteedId = null;
      dom.guaranteeSelect.value = '';
      renderGuaranteePreview();
      updateDevChip();
    }

    const chargeMs = rarest === 6 ? 1150 : rarest === 5 ? 960 : 840;
    clearTimeout(chargeTimer);
    chargeTimer = setTimeout(() => {
      chargeTimer = null;
      state.charging = false;
      dom.leverHandle.removeAttribute('aria-disabled');
      openReveal();
    }, chargeMs);
  }

  /* ---------- Reveal flow ---------- */

  function clearRarityTimer() {
    if (rarityTimer) {
      clearTimeout(rarityTimer);
      rarityTimer = null;
    }
  }

  function applyRarityTheme(rarity) {
    const info = RARITIES[rarity];
    dom.reveal.style.setProperty('--r-color', info.color);
    dom.reveal.style.setProperty('--r-hi', info.colorHi);
    dom.reveal.style.setProperty('--r-lo', info.colorLo);
    dom.reveal.style.setProperty('--r-rgb', info.rgb);
  }

  function renderRevealEmbers(rarity) {
    const count = rarity === 6 ? 42 : rarity === 5 ? 26 : 16;
    let html = '';
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * 100;
      const size = 2 + Math.random() * 3.6;
      const dur = 4.5 + Math.random() * 5;
      const delay = -Math.random() * dur;
      const drift = (Math.random() - 0.5) * 150;
      const opacity = 0.35 + Math.random() * 0.6;
      html += `<span class="ember" style="--x:${x.toFixed(1)}%;--s:${size.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;--drift:${drift.toFixed(0)}px;--o:${opacity.toFixed(2)}"></span>`;
    }
    dom.revealEmbers.innerHTML = html;
  }

  function triggerFlash(rarity) {
    clearTimeout(flashTimer);
    clearTimeout(shakeTimer);
    dom.revealFlash.classList.remove('flash-on');
    dom.reveal.classList.remove('shake');

    if (rarity >= 5) {
      void dom.revealFlash.offsetWidth;
      dom.revealFlash.classList.add('flash-on');
      flashTimer = setTimeout(() => dom.revealFlash.classList.remove('flash-on'), 950);
    }

    if (rarity === 6) {
      void dom.revealStage.offsetWidth;
      dom.reveal.classList.add('shake');
      shakeTimer = setTimeout(() => dom.reveal.classList.remove('shake'), 680);
    }
  }

  function renderProgress() {
    const total = state.results.length;
    dom.revealProgress.classList.toggle('compact', total > 14);
    dom.revealProgress.classList.toggle('dense', total > 30);

    let html = '';
    for (let i = 0; i < total; i += 1) {
      let cls = '';
      let style = '';
      if (state.mode === 'results' || i < state.index) {
        const info = RARITIES[state.results[i].rarity];
        cls = 'done';
        style = ` style="--seg-color:${info.color}"`;
      } else if (i === state.index) {
        cls = 'current';
      }
      html += `<i class="${cls}"${style}></i>`;
    }
    dom.revealProgress.innerHTML = html;
  }

  function buildRarityMarkup(card) {
    const info = RARITIES[card.rarity];
    const stars = Array.from({ length: info.stars }, (_, i) => (
      `<span style="--i:${i}">★</span>`
    )).join('');

    return `
      <div class="rarity-orbit" aria-hidden="true"></div>
      <p class="rarity-kicker">CONTRACT RESONANCE · 契约共鸣</p>
      <div class="rarity-glyph">
        <div class="rarity-word">${info.label}</div>
        <div class="rarity-en">${info.en}</div>
      </div>
      <div class="rarity-stars" aria-label="${info.label}">${stars}</div>
      <div class="rarity-meta">
        <span class="theme-dot" aria-hidden="true"></span>
        主题色 · <b>${info.themeName}</b>
        <span class="meta-sep" aria-hidden="true"></span>
        <span>${info.phrase}</span>
      </div>
      <p class="rarity-tip">稀有度与主题色已显现 · 即将揭示完整卡牌</p>
    `;
  }

  function buildCardMarkup(card, variant, index = 0) {
    const info = RARITIES[card.rarity];
    const stars = '★'.repeat(info.stars);

    if (variant === 'big') {
      return `
        <article class="gacha-card big-card r${card.rarity}" data-card-id="${card.id}" data-rarity="${card.rarity}" aria-label="${info.label}卡牌，${card.name}，词条${card.trait}">
          <div class="card-frame">
            <img class="card-art" src="${card.art}" alt="${card.name}立绘" draggable="false">
            <div class="card-shade"></div>
            <div class="card-foil"></div>
            <div class="card-top">
              <span class="card-rarity-badge"><b>${card.rarity}★</b><span>${info.label}</span></span>
              <span class="card-no">${card.code}</span>
            </div>
            <div class="card-bottom">
              <div class="card-trait-row">
                <span class="trait-chip"><em>词条</em> · ${card.trait}</span>
                <span class="card-stars" aria-label="${info.label}">${stars}</span>
              </div>
              <h2 class="card-given">${card.given}</h2>
              <p class="card-sub"><span>${card.epithet}</span><i></i><span>${card.title}</span></p>
            </div>
          </div>
        </article>
      `;
    }

    return `
      <article class="gacha-card result-card r${card.rarity}" style="--i:${Math.min(index, 14)}" data-card-id="${card.id}" data-rarity="${card.rarity}" aria-label="${info.label}卡牌，${card.name}，词条${card.trait}">
        <div class="card-frame">
          <img class="card-art" src="${card.art}" alt="${card.name}立绘" loading="lazy" draggable="false">
          <div class="card-shade"></div>
          <div class="card-foil"></div>
          <div class="card-top">
            <span class="card-rarity-badge"><b>${card.rarity}★</b><span>${info.label}</span></span>
            <span class="card-no">#${String(index + 1).padStart(2, '0')}</span>
          </div>
          <div class="card-bottom">
            <div class="card-trait-row">
              <span class="trait-chip"><em>词条</em>·${card.trait}</span>
              <span class="card-stars" aria-label="${info.label}">${stars}</span>
            </div>
            <h3 class="card-given">${card.given}</h3>
            <p class="card-sub"><span>${card.epithet}</span><i></i><span>${card.title}</span></p>
          </div>
        </div>
      </article>
    `;
  }

  /* ---------- Six-star entrance cinematic ---------- */

  function clearCinematicTimers() {
    if (cineTickTimer) {
      clearInterval(cineTickTimer);
      cineTickTimer = null;
    }
  }

  function buildStarfield(count) {
    let html = '';
    for (let i = 0; i < count; i += 1) {
      const x = (Math.random() * 100).toFixed(2);
      const y = (Math.random() * 100).toFixed(2);
      const s = (1 + Math.random() * 1.9).toFixed(2);
      const o = (0.35 + Math.random() * 0.65).toFixed(2);
      const tw = (1.8 + Math.random() * 3.4).toFixed(2);
      const td = (-Math.random() * 4).toFixed(2);
      const roll = Math.random();
      const col = roll < 0.16 ? '255,196,150' : roll < 0.4 ? '172,206,255' : '255,255,255';
      html += `<i class="star" style="--x:${x}%;--y:${y}%;--s:${s}px;--o:${o};--tw:${tw}s;--td:${td}s;--sc:${col}"></i>`;
    }
    return html;
  }

  function buildCinematicMarkup(card) {
    const starsOrbit = buildStarfield(96);
    const starsEntry = buildStarfield(38);
    const starsGround = buildStarfield(36);
    const starsAltar = buildStarfield(26);
    const starsLanding = buildStarfield(24);

    let plasma = '';
    const plasmaCount = 28;
    const plasmaCols = ['255,228,196', '255,176,102', '255,112,52', '255,206,140'];
    for (let i = 0; i < plasmaCount; i += 1) {
      const angle = ((360 / plasmaCount) * i + (Math.random() * 9 - 4.5)).toFixed(1);
      const len = (11 + Math.random() * 23).toFixed(1);
      const width = (1.2 + Math.random() * 2.2).toFixed(2);
      const dur = (0.42 + Math.random() * 0.46).toFixed(2);
      const delay = (-Math.random() * 0.8).toFixed(2);
      const op = (0.4 + Math.random() * 0.55).toFixed(2);
      plasma += `<i style="--a:${angle}deg;--len:${len}vmin;--w:${width}px;--d:${dur}s;--dl:${delay}s;--o:${op};--pc:${plasmaCols[i % plasmaCols.length]}"></i>`;
    }

    let entrySparks = '';
    for (let i = 0; i < 20; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 14 + Math.random() * 46;
      const dx = (Math.cos(ang) * dist).toFixed(1);
      const dy = (Math.sin(ang) * dist * 0.8 + 10).toFixed(1);
      const size = (1.6 + Math.random() * 3.2).toFixed(1);
      const dur = (0.6 + Math.random() * 0.8).toFixed(2);
      const delay = (-Math.random() * 1.2).toFixed(2);
      entrySparks += `<i style="--dx:${dx}vmin;--dy:${dy}vmin;--s:${size}px;--d:${dur}s;--dl:${delay}s"></i>`;
    }

    const cloudSpecs = [
      ['-4%', '12%', '38%', '7%', '8s', '-2s'],
      ['30%', '26%', '44%', '9%', '10s', '-5s'],
      ['62%', '9%', '34%', '6%', '7.5s', '-1s'],
      ['12%', '44%', '46%', '8%', '9s', '-6s'],
      ['54%', '38%', '52%', '9%', '11s', '-3s'],
    ];
    const clouds = cloudSpecs.map(([x, y, w, h, d, dl], i) => (
      `<i style="--x:${x};--y:${y};--w:${w};--h:${h};--d:${d};--dl:${dl};--i:${i}"></i>`
    )).join('');

    let dust = '';
    for (let i = 0; i < 26; i += 1) {
      const x = (18 + Math.random() * 64).toFixed(1);
      const y = (52 + Math.random() * 34).toFixed(1);
      const s = (1.4 + Math.random() * 3).toFixed(1);
      const dx = ((Math.random() - 0.5) * 9).toFixed(1);
      const d = (1.8 + Math.random() * 2.4).toFixed(2);
      const dl = (-Math.random() * 3).toFixed(2);
      dust += `<i style="--x:${x}%;--y:${y}%;--s:${s}px;--dx:${dx}vmin;--d:${d}s;--dl:${dl}s"></i>`;
    }

    let embers = '';
    for (let i = 0; i < 30; i += 1) {
      const x = (24 + Math.random() * 52).toFixed(1);
      const y = (54 + Math.random() * 24).toFixed(1);
      const dx = ((Math.random() - 0.5) * 28).toFixed(1);
      const dy = -(8 + Math.random() * 36).toFixed(1);
      const s = (1.6 + Math.random() * 3.6).toFixed(1);
      const d = (0.8 + Math.random() * 1.0).toFixed(2);
      const dl = (0.5 + Math.random() * 0.28).toFixed(2);
      embers += `<i style="--x:${x}%;--y:${y}%;--s:${s}px;--dx:${dx}vmin;--dy:${dy}vmin;--d:${d}s;--dl:${dl}s"></i>`;
    }

    const timeline = CINE_SHOTS.map(() => '<i></i>').join('');

    return `
      <p class="cine-sr">六星卡牌入场动画：自近地轨道突入大气层，降落至契约展示台。</p>
      <div class="cine" id="cineRoot" data-shot="1" aria-hidden="true">
        <div class="cine-shot shot-orbit is-active" data-shot="1">
          <div class="orbit-sky">
            <div class="starfield orbit-stars">${starsOrbit}</div>
            <div class="orbit-nebula a"></div>
            <div class="orbit-nebula b"></div>
            <div class="orbit-sun"></div>
          </div>
          <div class="orbit-camera">
            <div class="earth">
              <div class="earth-disc">
                <div class="earth-land"></div>
                <div class="earth-clouds"></div>
                <div class="earth-night"></div>
              </div>
              <div class="earth-rim"></div>
              <div class="earth-orbit-arc a"></div>
              <div class="earth-orbit-arc b"></div>
            </div>
            <div class="orbit-card">
              <div class="orbit-card-trail"></div>
              <div class="orbit-card-halo"></div>
              <div class="orbit-card-body"><img src="${card.art}" alt="" draggable="false"></div>
              <div class="orbit-brackets"><i></i><i></i><i></i><i></i></div>
              <div class="orbit-tag">6★ CONTRACT · 契约体</div>
            </div>
          </div>
        </div>

        <div class="cine-shot shot-entry" data-shot="2">
          <div class="entry-space"><div class="starfield entry-stars">${starsEntry}</div></div>
          <div class="entry-planet">
            <div class="entry-cloudband"></div>
            <div class="entry-surfaceglow"></div>
          </div>
          <div class="entry-limb"></div>
          <div class="entry-vignette"></div>
          <div class="entry-cam-zoom">
            <div class="entry-camera">
              <div class="entry-plasma">${plasma}</div>
              <div class="entry-sparks">${entrySparks}</div>
              <div class="entry-card">
                <div class="entry-card-inner">
                  <div class="entry-card-aura"></div>
                  <div class="entry-card-body"><img src="${card.art}" alt="" draggable="false"></div>
                  <div class="entry-card-ring"></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="cine-shot shot-ground" data-shot="3">
          <div class="ground-camera">
            <div class="ground-sky">
              <div class="starfield low-stars">${starsGround}</div>
              <div class="ground-sun"></div>
              <div class="ground-clouds">${clouds}</div>
            </div>
            <div class="ground-land"></div>
            <div class="ground-ridge back"></div>
            <div class="ground-ridge front"></div>
            <div class="ground-altar">
              <span class="ga-glow"></span>
              <span class="ga-ring"></span>
              <span class="ga-pillar l2"></span>
              <span class="ga-pillar l1"></span>
              <span class="ga-pillar r1"></span>
              <span class="ga-pillar r2"></span>
              <span class="ga-dais"></span>
            </div>
            <div class="ground-meteor">
              <div class="meteor-trail"></div>
              <div class="meteor-flare"></div>
              <div class="meteor-body"><img src="${card.art}" alt="" draggable="false"></div>
            </div>
            <div class="ground-fg"></div>
          </div>
          <div class="ground-warmth"></div>
        </div>

        <div class="cine-shot shot-descent" data-shot="4">
          <div class="altar-sky"></div>
          <div class="starfield altar-stars">${starsAltar}</div>
          <div class="altar-far">
            <div class="altar-moon"></div>
            <div class="altar-haze"></div>
            <i class="af-pillar p1"></i><i class="af-pillar p2"></i><i class="af-pillar p3"></i><i class="af-pillar p4"></i>
          </div>
          <div class="altar-ground"></div>
          <div class="altar-viewport">
            <div class="altar-camera">
              <div class="altar-platform">
                <div class="altar-step s1"></div>
                <div class="altar-step s2"></div>
                <div class="altar-ring r1"></div>
                <div class="altar-ring r2"></div>
                <div class="altar-ring r3"></div>
                <div class="altar-runering"></div>
                <div class="altar-core"></div>
              </div>
              <div class="altar-forepillar left"></div>
              <div class="altar-forepillar right"></div>
              <div class="altar-dust">${dust}</div>
              <div class="desc-card">
                <div class="desc-aura"></div>
                <div class="desc-beam"></div>
                <div class="desc-body"><img src="${card.art}" alt="" draggable="false"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="cine-shot shot-landing" data-shot="5">
          <div class="land-sky"></div>
          <div class="starfield land-stars">${starsLanding}</div>
          <div class="land-env">
            <div class="land-haze"></div>
            <div class="land-gate"></div>
            <i class="land-bgp p1"></i><i class="land-bgp p2"></i><i class="land-bgp p3"></i><i class="land-bgp p4"></i>
          </div>
          <div class="land-floor"></div>
          <div class="land-viewport">
            <div class="land-cam-zoom">
              <div class="land-camera">
                <div class="land-stage">
                  <div class="land-step s1"></div>
                  <div class="land-step s2"></div>
                  <div class="land-ring r1"></div>
                  <div class="land-ring r2"></div>
                  <div class="land-ring r3"></div>
                  <div class="land-runes"></div>
                  <div class="land-core"></div>
                  <div class="land-shock s1"></div>
                  <div class="land-shock s2"></div>
                  <div class="land-shock s3"></div>
                </div>
                <div class="land-pillar left"></div>
                <div class="land-pillar right"></div>
                <div class="land-beam left"></div>
                <div class="land-beam right"></div>
              </div>
            </div>
          </div>
          <div class="land-hero">
            <div class="land-hero-zoom">
              <div class="land-hero-shake">
                <div class="land-impact"></div>
                <div class="land-card">
                  <div class="land-card-aura"></div>
                  <div class="land-card-body"><img src="${card.art}" alt="" draggable="false"></div>
                </div>
                <div class="land-embers">${embers}</div>
              </div>
            </div>
          </div>
          <div class="land-flash"></div>
          <div class="land-vignette"></div>
        </div>

        <div class="cine-grain"></div>
        <div class="cine-bar top"></div>
        <div class="cine-bar bottom"></div>
        <div class="cine-lock">
          <span class="cl-kicker">SIX-STAR TRAJECTORY</span>
          <span class="cl-main">TARGET LOCKED · 6★</span>
        </div>
        <div class="cine-hud">
          <div class="cine-hud-meta">
            <span class="cine-rec"><i></i>REC</span>
            <span class="cine-signal">CONTRACT SIGNAL · 6★</span>
            <span class="cine-clock" id="cineClock">T+00.0s</span>
          </div>
          <div class="cine-hud-main">
            <span class="cine-cam" id="cineCam">CAM 01</span>
            <div class="cine-hud-titles">
              <strong id="cineLabel">近地轨道</strong>
              <small id="cineEn">ORBITAL APPROACH</small>
            </div>
          </div>
          <p class="cine-note" id="cineNote">深空目标捕获 · 六星契约体进入近地轨道</p>
          <div class="cine-timeline">${timeline}</div>
        </div>
        <div class="cine-cut"></div>
      </div>
    `;
  }

  function applyCinematicShot(index, options = {}) {
    const { silent = false } = options;
    const shot = CINE_SHOTS[index];
    if (!shot) return;
    cineShotIndex = index;

    const root = document.getElementById('cineRoot');
    if (!root) return;
    root.dataset.shot = String(shot.id);
    root.querySelectorAll('.cine-shot').forEach((el) => {
      el.classList.toggle('is-active', Number(el.dataset.shot) === shot.id);
    });

    const cam = document.getElementById('cineCam');
    const label = document.getElementById('cineLabel');
    const en = document.getElementById('cineEn');
    const note = document.getElementById('cineNote');
    if (cam) cam.textContent = shot.cam;
    if (label) label.textContent = shot.label;
    if (en) en.textContent = shot.en;
    if (note) note.textContent = shot.note;
    root.querySelectorAll('.cine-timeline i').forEach((el, i) => {
      el.classList.toggle('is-active', i === index);
      el.classList.toggle('is-done', i < index);
    });

    if (!silent) {
      const cut = root.querySelector('.cine-cut');
      if (cut) {
        cut.classList.remove('is-cut');
        void cut.offsetWidth;
        cut.classList.add('is-cut');
      }
    }
  }

  function startCinematic() {
    clearRarityTimer();
    clearCinematicTimers();
    clearTimeout(flashTimer);
    clearTimeout(shakeTimer);
    dom.revealFlash.classList.remove('flash-on');
    dom.reveal.classList.remove('shake');

    const token = (revealToken += 1);
    const card = state.results[state.index];
    state.mode = 'cinematic';

    dom.reveal.dataset.mode = 'cinematic';
    dom.reveal.dataset.rarity = '6';
    dom.revealKicker.textContent = '六星降临';
    dom.revealPoolName.textContent = POOL_BY_ID[state.poolId].name;
    dom.revealStep.textContent = `第 ${state.index + 1} / ${state.results.length} 抽 · 六星入场`;
    dom.showAllBtn.hidden = false;
    dom.resultBackBtn.hidden = true;

    applyRarityTheme(6);
    renderProgress();
    renderRevealEmbers(6);
    dom.rarityPhase.innerHTML = '';
    dom.cardPhase.innerHTML = '';
    dom.resultsPhase.innerHTML = '';
    dom.cinematicPhase.innerHTML = buildCinematicMarkup(card);
    dom.cinematicPhase.setAttribute('aria-label', `六星卡牌入场动画：${card.name}自近地轨道突入大气层并降落至展示台`);
    dom.revealStage.scrollTop = 0;
    dom.revealStage.scrollLeft = 0;

    applyCinematicShot(0, { silent: true });
    cineStart = performance.now();
    cineShotIndex = 0;
    const clock = document.getElementById('cineClock');

    cineTickTimer = setInterval(() => {
      if (token !== revealToken || state.mode !== 'cinematic' || !state.revealOpen) {
        clearCinematicTimers();
        return;
      }
      const elapsed = performance.now() - cineStart;
      if (clock) {
        clock.textContent = `T+${(Math.min(elapsed, CINE_TOTAL_MS) / 1000).toFixed(1).padStart(4, '0')}s`;
      }
      let next = 0;
      for (let i = 0; i < CINE_SHOTS.length; i += 1) {
        if (elapsed >= CINE_SHOTS[i].at) next = i;
      }
      if (next !== cineShotIndex) applyCinematicShot(next);
      if (elapsed >= CINE_TOTAL_MS) {
        clearCinematicTimers();
        if (token === revealToken && state.mode === 'cinematic' && state.revealOpen) showCard();
      }
    }, 50);
  }

  function showRarity() {
    clearRarityTimer();
    clearCinematicTimers();
    const token = (revealToken += 1);
    state.mode = 'rarity';

    const card = state.results[state.index];
    dom.reveal.dataset.mode = 'rarity';
    dom.reveal.dataset.rarity = String(card.rarity);
    dom.revealKicker.textContent = '契约揭示';
    dom.revealPoolName.textContent = POOL_BY_ID[state.poolId].name;
    dom.revealStep.textContent = `第 ${state.index + 1} / ${state.results.length} 抽`;
    dom.showAllBtn.hidden = false;
    dom.resultBackBtn.hidden = true;

    applyRarityTheme(card.rarity);
    renderProgress();
    renderRevealEmbers(card.rarity);
    dom.rarityPhase.innerHTML = buildRarityMarkup(card);
    dom.cinematicPhase.innerHTML = '';
    dom.cinematicPhase.removeAttribute('aria-label');
    dom.cardPhase.innerHTML = '';
    dom.resultsPhase.innerHTML = '';
    dom.revealStage.scrollTop = 0;

    triggerFlash(card.rarity);

    const delay = card.rarity === 6 ? 1750 : card.rarity === 5 ? 1300 : 1050;
    rarityTimer = setTimeout(() => {
      rarityTimer = null;
      if (token === revealToken && state.mode === 'rarity' && state.revealOpen) {
        if (card.rarity === 6) {
          startCinematic();
        } else {
          showCard();
        }
      }
    }, delay);
  }

  function showCard() {
    clearRarityTimer();
    clearCinematicTimers();
    clearTimeout(flashTimer);
    clearTimeout(shakeTimer);
    dom.revealFlash.classList.remove('flash-on');
    dom.reveal.classList.remove('shake');
    revealToken += 1;

    state.mode = 'card';
    const card = state.results[state.index];
    const info = RARITIES[card.rarity];
    const isLast = state.index === state.results.length - 1;
    const nextLabel = isLast ? '查看全部' : '下一张';

    dom.reveal.dataset.mode = 'card';
    dom.reveal.dataset.rarity = String(card.rarity);
    dom.revealKicker.textContent = '契约揭示';
    dom.revealStep.textContent = `第 ${state.index + 1} / ${state.results.length} 抽 · ${info.label}`;
    renderProgress();

    dom.rarityPhase.innerHTML = '';
    dom.cinematicPhase.innerHTML = '';
    dom.cinematicPhase.removeAttribute('aria-label');
    dom.resultsPhase.innerHTML = '';
    dom.cardPhase.innerHTML = `
      <div class="card-showcase">
        ${buildCardMarkup(card, 'big')}
      </div>
      <div class="card-confirm">
        <button class="confirm-btn" id="confirmCardBtn" type="button">
          <span>确认收下</span>
          <span class="confirm-next"><span>${nextLabel}</span><svg aria-hidden="true"><use href="#i-arrow"/></svg></span>
        </button>
        <p class="confirm-hint">${isLast ? '点击确认，查看本次全部契约卡 · 或按 Enter' : '点击确认后揭示下一张 · 或按 Enter'}</p>
      </div>
    `;
    dom.revealStage.scrollTop = 0;

    const confirmBtn = $('confirmCardBtn');
    confirmBtn.addEventListener('click', confirmCard);
    requestAnimationFrame(() => {
      if (state.mode === 'card' && state.revealOpen) {
        confirmBtn.focus({ preventScroll: true });
      }
    });
  }

  function confirmCard() {
    if (!state.revealOpen || state.mode !== 'card') return;
    revealToken += 1;

    if (state.index < state.results.length - 1) {
      state.index += 1;
      showRarity();
    } else {
      showResults();
    }
  }

  function buildResultsMarkup() {
    const pool = POOL_BY_ID[state.poolId];
    const counts = { 6: 0, 5: 0, 4: 0 };
    state.results.forEach((card) => {
      counts[card.rarity] += 1;
    });

    const summary = [6, 5, 4]
      .filter((rarity) => counts[rarity] > 0)
      .map((rarity) => {
        const info = RARITIES[rarity];
        return `<span class="summary-chip" style="--srgb:${info.rgb};--scolor:${info.color};--shi:${info.colorHi}"><i></i>${info.label} <b>×${counts[rarity]}</b></span>`;
      })
      .join('');

    const cardsHtml = state.results.map((card, idx) => buildCardMarkup(card, 'result', idx)).join('');

    return `
      <div class="results-head">
        <div>
          <p class="results-kicker">CONTRACT COMPLETE · 召唤完成</p>
          <h2 class="results-title">契约已成</h2>
          <p class="results-sub">${pool.name} · 本次共召唤 <strong>${state.results.length}</strong> 张契约卡</p>
        </div>
        <div class="results-summary" aria-label="稀有度统计">${summary}</div>
      </div>
      <div class="results-grid" id="resultsGrid">${cardsHtml}</div>
    `;
  }

  function showResults() {
    clearRarityTimer();
    clearCinematicTimers();
    clearTimeout(flashTimer);
    clearTimeout(shakeTimer);
    dom.revealFlash.classList.remove('flash-on');
    dom.reveal.classList.remove('shake');
    revealToken += 1;
    state.mode = 'results';

    const rarest = getRarest(state.results);
    dom.reveal.dataset.mode = 'results';
    dom.reveal.dataset.rarity = String(rarest);
    dom.revealKicker.textContent = '契约已成';
    dom.revealPoolName.textContent = POOL_BY_ID[state.poolId].name;
    dom.revealStep.textContent = `共 ${state.results.length} 抽 · 召唤完成`;
    dom.showAllBtn.hidden = true;
    dom.resultBackBtn.hidden = false;

    applyRarityTheme(rarest);
    dom.rarityPhase.innerHTML = '';
    dom.cinematicPhase.innerHTML = '';
    dom.cinematicPhase.removeAttribute('aria-label');
    dom.cardPhase.innerHTML = '';
    dom.resultsPhase.innerHTML = buildResultsMarkup();
    renderProgress();
    dom.revealStage.scrollTop = 0;

    dom.resultBackBtn.focus({ preventScroll: true });
  }

  function openReveal() {
    state.revealOpen = true;
    document.body.classList.add('locked');
    dom.reveal.hidden = false;
    dom.reveal.setAttribute('aria-hidden', 'false');
    dom.revealPoolName.textContent = POOL_BY_ID[state.poolId].name;
    dom.revealStage.scrollTop = 0;
    showRarity();
  }

  function closeReveal() {
    if (!state.revealOpen) return;
    clearRarityTimer();
    clearCinematicTimers();
    clearTimeout(flashTimer);
    clearTimeout(shakeTimer);
    revealToken += 1;

    state.revealOpen = false;
    state.mode = 'idle';
    if (document.activeElement && dom.reveal.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    dom.reveal.hidden = true;
    dom.reveal.setAttribute('aria-hidden', 'true');
    dom.reveal.classList.remove('shake');
    dom.revealFlash.classList.remove('flash-on');
    dom.rarityPhase.innerHTML = '';
    dom.cinematicPhase.innerHTML = '';
    dom.cinematicPhase.removeAttribute('aria-label');
    dom.cardPhase.innerHTML = '';
    dom.resultsPhase.innerHTML = '';
    dom.revealEmbers.innerHTML = '';
    document.body.classList.remove('locked');
    resetLever();
  }

  /* ---------- Events + bootstrap ---------- */

  function bindEvents() {
    dom.devBtn.addEventListener('click', openDevModal);
    dom.devCloseBtn.addEventListener('click', closeDevModal);
    dom.devDoneBtn.addEventListener('click', closeDevModal);
    dom.devResetBtn.addEventListener('click', resetDevDefaults);
    dom.devModal.addEventListener('click', (event) => {
      if (event.target === dom.devModal) closeDevModal();
    });

    dom.countMinus.addEventListener('click', () => applyCount(state.count - 1));
    dom.countPlus.addEventListener('click', () => applyCount(state.count + 1));
    dom.countInput.addEventListener('input', (event) => {
      const raw = event.target.value.trim();
      if (raw === '') return;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return;
      applyCount(parsed, { keepInput: true });
    });
    dom.countInput.addEventListener('change', () => applyCount(dom.countInput.value));
    dom.countInput.addEventListener('blur', () => applyCount(dom.countInput.value));
    dom.countInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        dom.countInput.blur();
      }
    });
    dom.countPresets.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-count]');
      if (!btn) return;
      applyCount(Number(btn.dataset.count));
    });

    dom.guaranteeSelect.addEventListener('change', () => setGuaranteed(dom.guaranteeSelect.value || null));
    dom.guaranteePreview.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="clear-guarantee"]')) setGuaranteed(null);
    });

    dom.leverHandle.addEventListener('pointerdown', onHandlePointerDown);
    dom.leverHandle.addEventListener('pointermove', onHandlePointerMove);
    dom.leverHandle.addEventListener('pointerup', (event) => finishDrag(event, false));
    dom.leverHandle.addEventListener('pointercancel', (event) => finishDrag(event, true));
    dom.leverHandle.addEventListener('keydown', onHandleKeyDown);
    dom.leverHandle.addEventListener('click', onHandleClick);
    window.addEventListener('blur', () => {
      if (drag.active) {
        drag.active = false;
        dom.leverArea.classList.remove('dragging');
        if (!state.charging) snapLeverBack();
      }
    });

    dom.showAllBtn.addEventListener('click', () => {
      if (state.revealOpen && state.mode !== 'results') showResults();
    });
    dom.resultBackBtn.addEventListener('click', closeReveal);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.repeat && state.revealOpen && state.mode === 'card') {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);

    document.addEventListener('keydown', (event) => {
      if (!dom.devModal.hidden) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDevModal();
        }
        return;
      }
      if (!state.revealOpen) {
        if (event.key === 'Escape' && state.charging) {
          event.preventDefault();
          resetLever();
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        closeReveal();
        return;
      }

      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      const interactive = tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea';

      if (interactive) {
        return;
      }

      if (event.repeat) return;

      if (state.mode === 'card' && event.key === 'Enter') {
        event.preventDefault();
        confirmCard();
      } else if (state.mode === 'results' && event.key === 'Escape') {
        event.preventDefault();
        closeReveal();
      }
    });
  }

  function init() {
    renderPoolNav();
    bindEvents();
    applyCount(DEFAULT_COUNT);
    loadPool(POOLS[0].id, { animate: true, announce: false, clearGuarantee: true });
    resetLever();

    POOLS.forEach((pool) => {
      const img = new Image();
      img.src = CARD_BY_ID[pool.featured].art;
    });

    window.addEventListener('load', () => {
      setTimeout(() => {
        preloadCards(CARDS);
      }, 250);
    });
  }

  window.__gachaDebug = {
    state,
    drawCards,
    rollRarity,
    getRarest,
    applyCount,
    setGuaranteed,
    loadPool,
    switchPool,
    triggerPull,
    showCard,
    showResults,
    startCinematic,
    closeReveal,
    CINE_SHOTS,
    CINE_TOTAL_MS,
    RATE_TABLE,
    RARITIES,
    POOLS,
    CARDS,
  };

  init();
})();
