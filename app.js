// SJTU-VPP 3.1.1 主控程序（支持简体中文 / English 实时切换）
// 涵盖：三级信息架构渲染、无障碍纯文本摘要更新、图表/数据表格双视图切换、单体建筑抽屉、分页政策调控与“一键概览”自动轮播演示

(function () {
  const D = window.SJTU_DATA;
  const I18N = window.SJTU_I18N;

  const SJTU_RED = '#ef4444';
  const VPP_CYAN = '#22d3ee';
  const DATA_GREEN = '#34d399';
  const DATA_ORANGE = '#fb923c';
  const DATA_AMBER = '#facc15';

  const state = {
    lang: 'zh',             // 'zh' | 'en'
    month: 12,
    currentHour: 19,
    selectedZoneId: 'ALL',
    drawerOpen: false,
    drawerMode: '24h',      // '24h' | 'year' | 'table'
    dailyView: 'chart',     // 'chart' | 'table'
    annualView: 'chart',    // 'chart' | 'table'
    activePillarTab: 'building',
    dormRegime: 'vpp_coin',
    activePreset: 'optimal',
    playing24h: false,
    playTimer: null,
    tourRunning: false,
    tourPaused: false,
    tourIdx: 0,
    tourTimer: null,
    policies: {}
  };

  let latestSim = null;

  function isEn() {
    return state.lang === 'en';
  }
  function t(key) {
    return (I18N && I18N[state.lang] && I18N[state.lang][key]) || key;
  }
  function getMonthText(mc) {
    if (isEn() && I18N.monthsEn && I18N.monthsEn[mc.month - 1]) {
      return I18N.monthsEn[mc.month - 1];
    }
    return { name: mc.name, badge: mc.badge, tempText: mc.tempText };
  }
  function getZoneText(z) {
    if (isEn() && I18N.zonesEn && I18N.zonesEn[z.id]) {
      return I18N.zonesEn[z.id];
    }
    return z;
  }
  function getPolicyText(pol) {
    if (isEn() && I18N.policiesEn && I18N.policiesEn[pol.id]) {
      return I18N.policiesEn[pol.id];
    }
    return pol;
  }
  function getDormRegimeText(rg) {
    if (isEn() && I18N.dormRegimesEn && I18N.dormRegimesEn[rg.id]) {
      return I18N.dormRegimesEn[rg.id];
    }
    return rg;
  }

  // 初始化默认最优方案
  D.pillars.forEach((pillar) => {
    pillar.policies.forEach((pol) => {
      state.policies[pol.id] = pol.optimalVal;
    });
  });

  // “一键概览”6 步自动轮播剧本（数字全部由最新仿真结果动态注入，绝不写死）
  const TOUR_STEPS = [
    {
      title: '1. 迎峰度冬晚高峰现状痛点',
      desc: '12月 19:00 上海电网尖峰时段（¥1.48/度），全校无序用电全天峰值达 {basePeakMw} MW（{basePeakH}:00），大量空旷教室与热水辅热重叠。',
      apply() {
        applyPreset('baseline', true);
        state.month = 12;
        state.currentHour = 19;
        closeBuildingDrawer(true);
      }
    },
    {
      title: '2. 启动 VPP 四位一体协同方案',
      desc: '不建昂贵锂电池站，靠屋顶＋车棚绿电与柔性调度，全天峰值立削 {shaveMw} MW（-{shavePct}%，{basePeakH}h→{netPeakH}h），年减碳 {annualCo2Wan} 万吨（{annualCo2} 吨），扣 O&M 与碳币后 {payback} 年回本！',
      apply() {
        applyPreset('optimal', true);
        state.month = 12;
        state.currentHour = 19;
        closeBuildingDrawer(true);
      }
    },
    {
      title: '3. 致远游泳馆：千吨池水零成本物理储热',
      desc: '平段微升恒温池水 0.6℃，17:00–20:00 晚高峰热泵直接停机保温 4 小时（右侧已展开单体抽屉）。',
      apply() {
        applyPreset('optimal', true);
        state.month = 12;
        state.currentHour = 19;
        openBuildingDrawer('sports');
      }
    },
    {
      title: '4. 东区教学楼：智慧课表联动晚自习并楼',
      desc: '18:30 后自动关停低上座率空旷楼层空调照明，由“交我办”引导自习集中至开放绿能层，源头消灭空转浪费。',
      apply() {
        state.month = 12;
        state.currentHour = 20;
        openBuildingDrawer('east_teach');
      }
    },
    {
      title: '5. 西区宿舍·子衿街：凌晨5折充电与双轨闭环碳币',
      desc: '5,751 辆电瓶车改在凌晨 02:00 低谷自动通电；寝室高峰省电享双轨碳币（22天响应日 ¥2.0/度、日常 ¥0.4/度，365天全额闭环核算）。',
      apply() {
        state.month = 12;
        state.currentHour = 2;
        openBuildingDrawer('west_dorm');
      }
    },
    {
      title: '6. 7月迎峰度夏：午间光伏＋错峰蓄热与冷岛协同',
      desc: '切换至 7 月 13:00 夏季午尖峰：屋顶与车棚光伏直抵冷气尖峰，蓄热错峰避开午尖峰，全天峰值压降 {shaveMw} MW（-{shavePct}%）。',
      apply() {
        state.month = 7;
        state.currentHour = 13;
        closeBuildingDrawer(true);
      }
    }
  ];

  function formatTourTemplate(tpl, sim) {
    if (!sim || !tpl) return tpl || '';
    const k = sim.kpis;
    const a = sim.annual;
    return tpl
      .replace(/\{basePeakMw\}/g, k.basePeakMw.toFixed(2))
      .replace(/\{basePeakH\}/g, String(k.basePeakHour))
      .replace(/\{netPeakH\}/g, String(k.netPeakHour))
      .replace(/\{shaveMw\}/g, k.maxPeakShavedMw.toFixed(2))
      .replace(/\{shavePct\}/g, k.peakShavedPct.toFixed(1))
      .replace(/\{annualCo2\}/g, a.annualTotalCarbonSavedTons.toLocaleString())
      .replace(/\{annualCo2Wan\}/g, (a.annualTotalCarbonSavedTons / 10000).toFixed(2))
      .replace(/\{payback\}/g, k.paybackYears.toFixed(1));
  }

  // ==================== 预设方案与状态切换 ====================
  function applyPreset(preset, silentRender) {
    state.activePreset = preset;
    D.pillars.forEach((pillar) => {
      pillar.policies.forEach((pol) => {
        if (preset === 'baseline' || preset === 'forced') {
          state.policies[pol.id] = pol.defaultVal;
        } else if (preset === 'optimal') {
          state.policies[pol.id] = pol.optimalVal;
        }
      });
    });

    if (preset === 'baseline') state.dormRegime = 'none';
    else if (preset === 'forced') state.dormRegime = 'forced';
    else if (preset === 'optimal') state.dormRegime = 'vpp_coin';

    syncPresetUI();
    renderPillarTabPanel();
    if (!silentRender) renderAll();
  }

  function syncPresetUI() {
    document.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === state.activePreset);
    });
  }

  function setMonth(m) {
    state.month = Math.max(1, Math.min(12, Number(m)));
    syncMonthUI();
    renderAll();
  }

  function syncMonthUI() {
    document.querySelectorAll('.m-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.m) === state.month);
    });
    const sel = document.getElementById('monthSelectMobile');
    if (sel) sel.value = String(state.month);
  }

  function setHour(h) {
    state.currentHour = ((Number(h) % 24) + 24) % 24;
    document.getElementById('hourRangeInput').value = String(state.currentHour);
    renderAll();
  }

  // ==================== 初始化月份条、无障碍建筑快捷列与分页调控台 ====================
  function initMonthControls() {
    const strip = document.getElementById('monthStrip');
    const selectMob = document.getElementById('monthSelectMobile');
    const shortSub = t('monthShortSub');

    strip.innerHTML = D.monthConfigs
      .map((mc) => {
        const mt = getMonthText(mc);
        let sCls = 'm-winter';
        if (mc.visualTheme === 'spring_mild') sCls = 'm-spring';
        else if (mc.visualTheme === 'summer_heat') sCls = 'm-summer';
        else if (mc.visualTheme === 'autumn_leaves') sCls = 'm-autumn';
        return `<button type="button" class="m-btn ${sCls}${mc.month === state.month ? ' active' : ''}" data-m="${mc.month}" title="${mt.badge}｜${mt.tempText}"><span class="m-num">${mt.name}</span><span class="m-tag">${shortSub[mc.month]}</span></button>`;
      })
      .join('');

    selectMob.innerHTML = D.monthConfigs
      .map((mc) => {
        const mt = getMonthText(mc);
        return `<option value="${mc.month}"${mc.month === state.month ? ' selected' : ''}>${mt.badge}</option>`;
      })
      .join('');

    strip.querySelectorAll('.m-btn').forEach((btn) => {
      btn.addEventListener('click', () => setMonth(btn.dataset.m));
    });
    selectMob.onchange = (e) => setMonth(e.target.value);
  }

  function initZoneQuickBar() {
    const bar = document.getElementById('zoneQuickBar');
    let html = `<span class="zq-label">${t('quickBarLabel')}</span>`;
    html += `<button type="button" class="zq-btn${state.selectedZoneId === 'ALL' ? ' active' : ''}" data-zid="ALL">${t('quickAll')}</button>`;
    D.zones.forEach((z) => {
      const zt = getZoneText(z);
      const active = state.selectedZoneId === z.id ? ' active' : '';
      html += `<button type="button" class="zq-btn${active}" data-zid="${z.id}">${z.icon} ${zt.shortName.replace('🔒', '')} <span class="zq-plus" aria-hidden="true">＋</span></button>`;
    });
    bar.innerHTML = html;

    bar.querySelectorAll('.zq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zid = btn.dataset.zid;
        dismissOnboardingTip();
        if (zid === 'ALL') {
          closeBuildingDrawer();
        } else {
          openBuildingDrawer(zid);
        }
      });
    });
  }

  function syncZoneQuickBar() {
    document.querySelectorAll('.zq-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.zid === state.selectedZoneId);
    });
  }

  function dismissOnboardingTip() {
    const tip = document.getElementById('onboardingTip');
    if (tip && !tip.hidden) tip.hidden = true;
  }

  // ==================== 三级信息架构：单体建筑详情抽屉 ====================
  function openBuildingDrawer(zoneId) {
    if (!zoneId || zoneId === 'ALL') {
      closeBuildingDrawer();
      return;
    }
    dismissOnboardingTip();
    state.selectedZoneId = zoneId;
    state.drawerOpen = true;
    document.getElementById('buildingDrawer').hidden = false;
    document.getElementById('drawerBackdrop').hidden = false;
    syncZoneQuickBar();
    renderAll();
  }

  function closeBuildingDrawer(silent) {
    state.selectedZoneId = 'ALL';
    state.drawerOpen = false;
    document.getElementById('buildingDrawer').hidden = true;
    document.getElementById('drawerBackdrop').hidden = true;
    syncZoneQuickBar();
    if (!silent) renderAll();
  }

  // ==================== “一键概览”自动轮播控制 ====================
  function startGuidedTour() {
    dismissOnboardingTip();
    state.tourRunning = true;
    state.tourPaused = false;
    state.tourIdx = 0;

    const btn = document.getElementById('startTourBtn');
    btn.classList.add('running');
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = t('tourRunning');

    document.getElementById('tourBanner').hidden = false;
    document.getElementById('tourPauseBtn').textContent = t('tourPause');

    runTourStep(0);
    scheduleNextTourStep();
  }

  function scheduleNextTourStep() {
    clearInterval(state.tourTimer);
    if (!state.tourRunning || state.tourPaused) return;
    state.tourTimer = setInterval(() => {
      const next = (state.tourIdx + 1) % TOUR_STEPS.length;
      runTourStep(next);
    }, 5200);
  }

  function updateTourBannerText() {
    const step = TOUR_STEPS[state.tourIdx];
    const stepText = isEn() && I18N.tourEn && I18N.tourEn[state.tourIdx] ? I18N.tourEn[state.tourIdx] : step;
    document.getElementById('tourStepPill').textContent = isEn()
      ? `Tour ${state.tourIdx + 1} / ${TOUR_STEPS.length}`
      : `导览 ${state.tourIdx + 1} / ${TOUR_STEPS.length}`;
    document.getElementById('tourStepTitle').textContent = stepText.title;
    document.getElementById('tourStepDesc').textContent = formatTourTemplate(stepText.desc, latestSim);
    document.getElementById('tourProgressFill').style.width = `${(((state.tourIdx + 1) / TOUR_STEPS.length) * 100).toFixed(1)}%`;
  }

  function runTourStep(idx) {
    state.tourIdx = ((idx % TOUR_STEPS.length) + TOUR_STEPS.length) % TOUR_STEPS.length;
    const step = TOUR_STEPS[state.tourIdx];
    step.apply();
    syncMonthUI();
    renderAll();
    updateTourBannerText();
  }

  function stopGuidedTour() {
    state.tourRunning = false;
    state.tourPaused = false;
    clearInterval(state.tourTimer);

    const btn = document.getElementById('startTourBtn');
    btn.classList.remove('running');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = t('tourBtn');

    document.getElementById('tourBanner').hidden = true;
  }

  // ==================== 四大主体＋宿舍碳普惠 分页式调控面板 ====================
  function renderPillarTabPanel() {
    const panel = document.getElementById('pillarTabPanel');
    const tabKey = state.activePillarTab;

    document.querySelectorAll('.ptab-btn').forEach((b) => {
      const active = b.dataset.ptab === tabKey;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (tabKey === 'dorm') {
      const da = latestSim ? latestSim.dormAccount : null;
      const regimes = ['vpp_coin', 'forced', 'none'].map((id) => D.dormRegimes[id]);
      const en = isEn();

      panel.innerHTML = `
        <div class="dorm-regime-grid">
          <div class="dorm-choice-list">
            ${regimes.map((rg) => {
              const rgt = getDormRegimeText(rg);
              return `
              <button type="button" class="dorm-opt-btn${state.dormRegime === rg.id ? ' active' : ''}" data-rg="${rg.id}">
                <div class="dob-top">
                  <span>${rgt.name}</span>
                  <span class="dob-pill">${rgt.badge}</span>
                </div>
                <p style="font-size:12.5px;color:#cbd5e1;line-height:1.45">${rgt.ruleSummary}</p>
              </button>
            `;
            }).join('')}
          </div>

          <div class="dorm-summary-card">
            <div>
              <h3 style="font-size:15px;margin-bottom:4px;color:#f8fafc">${en ? '🎁 Closed-Loop Daily Carbon Reward Pool' : '🎁 当月日均师生碳普惠奖金池（365天闭环）'}</h3>
              <p style="font-size:12.5px;color:#94a3b8" id="dormPanelPoolNote">
                ${da && state.dormRegime === 'vpp_coin'
                  ? (en
                    ? `Peak savings ${da.dormPeakSavedKwh.toLocaleString()} kWh/d → VPP Event Day ¥${da.vppDayPoolDailyYuan.toLocaleString()} (¥2.0/kWh) | Normal Peak Day ¥${da.normalDayPoolDailyYuan.toLocaleString()} (¥0.4/kWh) · Monthly avg ¥${da.studentCarbonPoolDailyYuan.toLocaleString()}/d:`
                    : `宿舍高峰省电 ${da.dormPeakSavedKwh.toLocaleString()} 度/日：迎峰响应日奖池 ¥${da.vppDayPoolDailyYuan.toLocaleString()}（¥2.0/度）、日常高峰日 ¥${da.normalDayPoolDailyYuan.toLocaleString()}（¥0.4/度），当月折算日均 ¥${da.studentCarbonPoolDailyYuan.toLocaleString()} 元：`)
                  : (en
                    ? `Reward pool is ¥0 when Carbon Account is off (select “MySJTU Dorm Carbon Account” to activate).`
                    : `未启用个人碳账户时奖金池为 ¥0 元（切换至“交我办·个人碳账户”即可查看激励回馈）。`)}
              </p>
            </div>
            <div class="voucher-cards-row">
              <div class="vc-box"><strong id="dpChicken">${da ? da.chickenLegVouchers.toLocaleString() : 0}</strong><span>${en ? '🍗 Meal Vouchers' : '🍗 食堂鸡腿券'}</span></div>
              <div class="vc-box"><strong id="dpMilkTea">${da ? da.milkTeaVouchers.toLocaleString() : 0}</strong><span>${en ? '🧋 Milk-Tea' : '🧋 子衿街奶茶券'}</span></div>
              <div class="vc-box"><strong id="dpShower">${da ? da.freeShowerCounts.toLocaleString() : 0}</strong><span>${en ? '🚿 Free Showers' : '🚿 免费洗澡额度'}</span></div>
            </div>
            <p style="font-size:11.5px;color:#94a3b8">
              ${en
                ? `⚖️ <strong>365-Day Financial Closure:</strong> Strictly aligned to Shanghai peak hours (excluding 21:00 flat). Annual student coin payout (¥${latestSim ? latestSim.annual.annualDormCoinPayoutWan : 0}×10k) is 100% deducted from university net ROI.`
                : `⚖️ <strong>365天账本闭环：</strong>严格对齐上海高峰时段（不含 21:00 平段）与 5 日同气温 CBL 基线；校方全年实发碳币支出（${latestSim ? latestSim.annual.annualDormCoinPayoutWan : 0} 万元）已全额从年度净收益中扣除！`}
            </p>
          </div>
        </div>
      `;

      panel.querySelectorAll('.dorm-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.dormRegime = btn.dataset.rg;
          state.activePreset = 'custom';
          syncPresetUI();
          renderAll();
          renderPillarTabPanel();
        });
      });
      return;
    }

    const pillar = D.pillars.find((p) => p.id === tabKey);
    if (!pillar) return;

    panel.innerHTML = `
      <div class="policy-cards-grid">
        ${pillar.policies.map((pol) => {
          const val = state.policies[pol.id];
          const pt = getPolicyText(pol);
          return `
            <div class="p-card" data-pol-card="${pol.id}">
              <div class="pc-head">
                <label class="pc-title" for="slider-${pol.id}">${pt.name}</label>
                <span class="pc-val" id="val-${pol.id}">${val}${pol.unit}</span>
              </div>
              <input
                type="range"
                id="slider-${pol.id}"
                class="pc-range"
                data-pol="${pol.id}"
                min="${pol.min}"
                max="${pol.max}"
                step="${pol.step}"
                value="${val}"
              />
              <div class="pc-tags">
                <span class="pc-badge">${pt.tag}</span>
                <span>${pt.seasonHint}</span>
              </div>
              <details class="pc-detail-fold">
                <summary>${t('detailFold')}</summary>
                <p>${pt.desc}</p>
              </details>
            </div>
          `;
        }).join('')}
      </div>
    `;

    panel.querySelectorAll('.p-card').forEach((card) => {
      const pol = pillar.policies.find((x) => x.id === card.dataset.polCard);
      if (!pol) return;
      card.addEventListener('mouseenter', () => window.SJTUGameMap.highlightAffectedZones(pol.affectedZones));
      card.addEventListener('mouseleave', () => window.SJTUGameMap.highlightAffectedZones([]));
    });

    panel.querySelectorAll('.pc-range').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const polId = e.target.dataset.pol;
        const pol = pillar.policies.find((x) => x.id === polId);
        const num = Number(e.target.value);
        state.policies[polId] = num;
        state.activePreset = 'custom';
        syncPresetUI();
        const vEl = document.getElementById(`val-${polId}`);
        if (vEl && pol) vEl.textContent = `${num}${pol.unit}`;
        if (pol) window.SJTUGameMap.highlightAffectedZones(pol.affectedZones);
        renderAll();
      });
    });
  }

  // ==================== 一级、二级 KPI 与无障碍纯文本摘要更新 ====================
  function renderTier1AndTier2Metrics(sim) {
    const k = sim.kpis;
    const a = sim.annual;
    const mc = sim.monthConfig;
    const mt = getMonthText(mc);
    const tp = sim.tariffProfile;
    const da = sim.dormAccount;
    const h = state.currentHour;
    const hh = `${String(h).padStart(2, '0')}:00`;
    const en = isEn();

    // 一级首屏 3 大核心 KPI
    const liveNetMw = sim.netGridKw[h] / 1000;
    const liveBaseMw = sim.baseTotalKw[h] / 1000;
    const liveDeltaMw = liveNetMw - liveBaseMw;

    document.getElementById('hkPowerTitle').textContent = en ? `Power (${hh})` : `功率 (${hh})`;
    document.getElementById('hkPowerVal').textContent = liveNetMw.toFixed(2);
    document.getElementById('hkPowerMeta').textContent =
      liveDeltaMw < -0.05
        ? (en ? `Base ${liveBaseMw.toFixed(1)} · Cut ${Math.abs(liveDeltaMw).toFixed(1)}` : `基线 ${liveBaseMw.toFixed(1)} · 降 ${Math.abs(liveDeltaMw).toFixed(1)}`)
        : (liveDeltaMw > 0.05
          ? (en ? `Base ${liveBaseMw.toFixed(1)} · Fill +${liveDeltaMw.toFixed(1)}` : `基线 ${liveBaseMw.toFixed(1)} · 填 +${liveDeltaMw.toFixed(1)}`)
          : (en ? `Base ${liveBaseMw.toFixed(1)} MW` : `基线 ${liveBaseMw.toFixed(1)} MW`));

    const shaveEl = document.getElementById('hkShaveVal');
    shaveEl.textContent = k.maxPeakShavedMw > 0.02 ? `-${k.maxPeakShavedMw.toFixed(2)}` : '0.00';
    shaveEl.className = k.maxPeakShavedMw > 0.02 ? 'hk-num text-green' : 'hk-num';
    const shaveMetaEl = document.getElementById('hkShaveMeta');
    shaveMetaEl.textContent =
      k.maxPeakShavedMw > 0.02
        ? (en
          ? `Peak ${k.basePeakHour}h→${k.netPeakHour}h (-${k.peakShavedPct.toFixed(1)}%)`
          : `峰值 ${k.basePeakHour}h→${k.netPeakHour}h (-${k.peakShavedPct.toFixed(1)}%)`)
        : (en ? `${mt.name} baseline` : `${mt.name}基线无削峰`);
    shaveMetaEl.title = en
      ? `Full-day campus peak drops from ${k.basePeakMw.toFixed(2)} MW (${k.basePeakHour}:00) to ${k.netPeakMw.toFixed(2)} MW (${k.netPeakHour}:00)`
      : `全天最大峰值由 ${k.basePeakMw.toFixed(2)} MW (${k.basePeakHour}:00) 压降至 ${k.netPeakMw.toFixed(2)} MW (${k.netPeakHour}:00)`;

    const carbEl = document.getElementById('hkCarbonVal');
    carbEl.textContent = k.totalPolicyCarbonSavedTons.toFixed(1);
    carbEl.className = k.totalPolicyCarbonSavedTons > 0.05 ? 'hk-num text-green' : 'hk-num';
    document.getElementById('hkCarbonMeta').textContent =
      a.annualTotalCarbonSavedTons > 0
        ? (en ? `${(a.annualTotalCarbonSavedTons / 1000).toFixed(2)}k t/yr` : `年 ${(a.annualTotalCarbonSavedTons / 10000).toFixed(2)} 万吨`)
        : (en ? `0 t/yr (Base)` : `年 0 吨 (基线)`);

    // 无障碍纯文本摘要即时同步
    const schemeLabel = state.activePreset === 'baseline'
      ? (en ? 'Status-Quo Baseline' : '现状无序基线')
      : (state.activePreset === 'forced'
        ? (en ? 'Mandatory Power Curbs' : '行政强制拉闸对照')
        : (en ? '4-Pillar VPP Optimal Plan' : 'VPP 协同调度方案'));

    document.getElementById('plainTextSummary').textContent = en
      ? `[Live Summary] Plan: ${schemeLabel} | Time: ${mt.name} ${hh} (Tariff ¥${tp.tariff[h].toFixed(2)}/kWh). ` +
        `Grid Power: ${liveNetMw.toFixed(2)} MW (Baseline ${liveBaseMw.toFixed(2)} MW), Peak Shaved: ${k.maxPeakShavedMw.toFixed(2)} MW (-${k.peakShavedPct.toFixed(1)}%), Daily Policy CO₂ Cut: ${k.totalPolicyCarbonSavedTons.toFixed(1)} t. ` +
        `Annual Ledger (Jan–Dec): Grid Electricity ${(a.annualNetManTotal / 10000).toFixed(2)}×100M kWh (down from ${(a.annualBaseManTotal / 10000).toFixed(2)}×100M kWh; saved ${(a.annualSavedManTotal / 100).toFixed(2)}M kWh, local green ${(a.annualGreenManTotal / 100).toFixed(2)}M kWh), ` +
        `Annual Policy CO₂ Cut: ${a.annualTotalCarbonSavedTons.toLocaleString()} t, Annual Savings: ¥${Math.round(k.annualTotalBenefitWan).toLocaleString()}×10k, Comfort & Safety Score: ${k.comfortScore}/100.`
      : `【当前状态摘要】方案：${schemeLabel}｜浏览时刻：${mc.name} ${hh}（电价 ¥${tp.tariff[h].toFixed(2)}/度）。` +
        `实时网供功率 ${liveNetMw.toFixed(2)} MW（基线 ${liveBaseMw.toFixed(2)} MW），${mc.name}典型日尖峰削峰 ${k.maxPeakShavedMw.toFixed(2)} MW（-${k.peakShavedPct.toFixed(1)}%），当日新增政策减碳 ${k.totalPolicyCarbonSavedTons.toFixed(1)} 吨 CO₂。` +
        `1～12月全年总账：外购电量 ${(a.annualNetManTotal / 10000).toFixed(2)} 亿度（较基线 ${(a.annualBaseManTotal / 10000).toFixed(2)} 亿度省电 ${a.annualSavedManTotal.toLocaleString()} 万度，校内绿电自给 ${a.annualGreenManTotal.toLocaleString()} 万度），` +
        `全年纯新增政策减碳 ${a.annualTotalCarbonSavedTons.toLocaleString()} 吨 CO₂，年综合经济收益约 ${Math.round(k.annualTotalBenefitWan).toLocaleString()} 万元，师生体验与科研安全评分 ${k.comfortScore} 分。`;

    // 地图顶栏与时间轴状态
    document.getElementById('monthBadgeTitle').textContent = mt.badge;
    document.getElementById('monthClimateSub').textContent = mt.tempText;
    document.getElementById('clockText').textContent = hh;

    const tier = tp.tariffTier[h];
    const tNames = t('tierNames');
    const unitStr = en ? '/kWh' : '/度';
    const tierMap = {
      valley:   { txt: `${tNames.valley} ¥${tp.tariff[h].toFixed(2)}${unitStr}`, bg: 'rgba(16, 185, 129, 0.16)', col: '#6ee7b7', bd: 'rgba(52, 211, 153, 0.42)' },
      flat:     { txt: `${tNames.flat} ¥${tp.tariff[h].toFixed(2)}${unitStr}`,   bg: 'rgba(56, 189, 248, 0.15)', col: '#7dd3fc', bd: 'rgba(56, 189, 248, 0.38)' },
      peak:     { txt: `${tNames.peak} ¥${tp.tariff[h].toFixed(2)}${unitStr}`,   bg: 'rgba(245, 158, 11, 0.18)', col: '#fcd34d', bd: 'rgba(251, 191, 36, 0.45)' },
      critical: { txt: `${tNames.critical} ¥${tp.tariff[h].toFixed(2)}${unitStr}`, bg: 'rgba(244, 63, 94, 0.20)', col: '#fda4af', bd: 'rgba(251, 113, 133, 0.50)' }
    }[tier];
    const tTag = document.getElementById('tariffTag');
    tTag.textContent = tierMap.txt;
    tTag.style.background = tierMap.bg;
    tTag.style.color = tierMap.col;
    tTag.style.borderColor = tierMap.bd;

    const stripCols = { valley: '#10b981', flat: '#38bdf8', peak: '#f59e0b', critical: '#f43f5e' };
    document.getElementById('touColorStrip').innerHTML = tp.tariffTier
      .map((tr) => `<span style="background:${stripCols[tr]}"></span>`)
      .join('');

    let brief = en
      ? 'Overnight Valley · 5,751 e-bikes smart-charge at half-price valley tariff; dark-sky lamps dimmed'
      : '深夜低谷时段 · 5,751 辆电瓶车享半价有序充电，园林路灯微光节能';
    if (h >= 6 && h <= 10) {
      brief = en
        ? 'Morning Term Hours · Lecture halls, libraries & research labs on normal schedules'
        : '上午教学科研期 · 教学楼、图书馆与实验楼常规运行';
    } else if (h >= 11 && h <= 15) {
      brief = en
        ? 'Midday Solar Window · Rooftop PV directly charges pool thermal storage, dorm tanks & carports'
        : '午间绿电窗口 · 屋顶光伏出力直供致远泳池、宿舍热水箱与车棚蓄能';
    } else if (h >= 16 && h <= 17) {
      brief = en
        ? 'Late Afternoon Prep · Canteen cooking ramps up; cold rooms & pool prepare to idle compressors'
        : '傍晚过渡期 · 食堂备餐启动，冷库与泳池准备切换停机保温';
    } else if (h >= 18 && h <= 21) {
      brief = en
        ? 'Evening Grid Peak · Smart classroom merging, pool/cold-room idle shaving & dorm carbon rewards'
        : '晚间电网高峰 · 教学楼动态并楼、泳池冷库停机削峰、宿舍碳普惠响应';
    } else if (h >= 22) {
      brief = en
        ? 'Night Shower Window · Pre-heated insulated dorm water tanks supply hot water without power spikes'
        : '夜间洗浴时段 · 午后预热保温水箱供水，避免夜间高耗电辅热尖刺';
    }
    document.getElementById('sceneBrief').textContent = brief;

    // 二级次级运维指标
    document.getElementById('secAnnualElec').textContent = (a.annualNetManTotal / 10000).toFixed(2);
    document.getElementById('secAnnualElecSub').textContent = en
      ? `Baseline ${(a.annualBaseManTotal / 10000).toFixed(2)}×100M kWh · Saved ${(a.annualSavedManTotal / 100).toFixed(2)}M kWh (Green ${(a.annualGreenManTotal / 100).toFixed(2)}M incl. ${a.annualCarportPvManTotal}×10k carport PV)`
      : `基线 ${(a.annualBaseManTotal / 10000).toFixed(2)} 亿度 · 年省外购电 ${a.annualSavedManTotal.toLocaleString()} 万度（绿电 ${a.annualGreenManTotal} 万度，含车棚光伏 ${a.annualCarportPvManTotal} 万度）`;

    document.getElementById('secRoiBenefit').textContent = Math.round(k.annualTotalBenefitWan).toLocaleString();
    document.getElementById('secRoiSub').textContent =
      k.capexWan > 0
        ? (en
          ? `CapEx ¥${Math.round(k.capexWan).toLocaleString()}×10k · Net after O&M ¥${Math.round(k.annualOmCostWan)}×10k & Coins ¥${Math.round(k.annualDormCoinPayoutWan)}×10k · Payback ~${k.paybackYears.toFixed(1)} yrs`
          : `投资 ${Math.round(k.capexWan).toLocaleString()} 万 · 已扣 O&M ${Math.round(k.annualOmCostWan)} 万与碳币 ${Math.round(k.annualDormCoinPayoutWan)} 万 · 回本约 ${k.paybackYears.toFixed(1)} 年`)
        : (en ? `No retrofit CapEx (baseline or forced curbs)` : `尚未投入改造资金（现状或纯行政限电）`);

    const cValEl = document.getElementById('secComfort');
    cValEl.textContent = String(k.comfortScore);
    cValEl.className = k.comfortScore < 60 ? 'text-red' : '';
    document.getElementById('secComfortSub').textContent =
      k.comfortScore < 60
        ? (en ? `⚠️ Mandatory power cuts severely hurt study & rest! Switch to Dorm Carbon Account` : `⚠️ 强制拉闸严重影响复习与生活体验！建议改用个人碳账户`)
        : (en ? `Hospital & critical labs 24H protected · Flexible incentives keep comfort high` : `校医院与科研红线 24H 保供 · 柔性激励兼顾舒适度`);

    document.getElementById('secVoucherCount').textContent = da.chickenLegVouchers.toLocaleString();
    document.getElementById('secVoucherSub').textContent =
      state.dormRegime === 'vpp_coin'
        ? (en
          ? `Avg ¥${da.studentCarbonPoolDailyYuan.toLocaleString()}/d (VPP Day ¥${da.vppDayPoolDailyYuan.toLocaleString()} · Daily ¥${da.normalDayPoolDailyYuan.toLocaleString()})`
          : `月折算日均 ¥${da.studentCarbonPoolDailyYuan.toLocaleString()}（响应日 ¥${da.vppDayPoolDailyYuan.toLocaleString()} · 日常 ¥${da.normalDayPoolDailyYuan.toLocaleString()}）`)
        : (en ? `Dorm Carbon Account inactive (Pool ¥0)` : `未启用个人碳账户（奖金池 ¥0 元）`);

    // 更新地图 Canvas 的动态无障碍标签
    document.getElementById('campusGameCanvas').setAttribute(
      'aria-label',
      en
        ? `SJTU Minhang Campus interactive map: ${mt.name} ${hh}, grid power ${liveNetMw.toFixed(2)} MW, peak shaved ${k.maxPeakShavedMw.toFixed(2)} MW.`
        : `上海交大闵行校区互动地图：当前为${mc.name}${hh}，全校网供功率 ${liveNetMw.toFixed(2)} 兆瓦，尖峰削峰 ${k.maxPeakShavedMw.toFixed(2)} 兆瓦。`
    );
  }

  // ==================== 图表与无障碍 HTML 数据表格双视图 ====================
  function renderChartsAndTables(sim) {
    const isAll = state.selectedZoneId === 'ALL';
    const zr = isAll ? null : sim.zoneResults[state.selectedZoneId];
    const zt = zr ? getZoneText(zr) : null;
    const mc = sim.monthConfig;
    const mt = getMonthText(mc);
    const en = isEn();

    document.getElementById('chartsBackAllBtn').hidden = isAll;
    document.getElementById('chartsMainHeading').textContent = isAll
      ? (en ? `📈 Campus 24H Power Load & Jan–Dec Energy Trends` : `📈 全校电力负荷与全年 1～12 月能耗趋势`)
      : (en ? `📈 ${zr.icon} ${zt.name} — 24H Load & Jan–Dec Energy Trends` : `📈 ${zr.icon} ${zr.name} — 单体 24H 负荷与全年 1～12 月趋势`);

    document.getElementById('dailyChartTitle').textContent = isAll
      ? (en ? `${mt.name} Typical Day · Campus 24H Load Curve (MW)` : `${mc.name}典型日 全校 24H 电力负荷曲线（MW）`)
      : (en ? `${mt.name} Typical Day · ${zt.shortName} 24H Load (kW)` : `${mc.name}典型日 ${zr.shortName} 24H 负荷曲线（kW）`);

    document.getElementById('annualChartTitle').textContent = isAll
      ? (en ? `Campus Jan–Dec Grid Electricity Trend (×10k kWh/mo)` : `全校全年 1～12 月外购电量趋势（万度/月）`)
      : (en ? `${zt.shortName} Jan–Dec Electricity Trend (×10k kWh/mo)` : `${zr.shortName} 全年 1～12 月用电趋势（万度/月）`);

    // 切换视图显示状态
    const showDailyTable = state.dailyView === 'table';
    document.getElementById('dailyChartView').hidden = showDailyTable;
    document.getElementById('dailyTableView').hidden = !showDailyTable;

    const showAnnualTable = state.annualView === 'table';
    document.getElementById('annualChartView').hidden = showAnnualTable;
    document.getElementById('annualTableView').hidden = !showAnnualTable;

    if (showDailyTable) renderDailyHtmlTable(sim, isAll, zr);
    else drawDailyChartCanvas(sim, isAll, zr);

    if (showAnnualTable) renderAnnualHtmlTable(sim, isAll, zr);
    else drawAnnualChartCanvas(sim, isAll, zr);

    // 四大主体全年减碳分解条
    const a = sim.annual;
    const pc = a.annualPillarCarbonTons;
    const sumP = Math.max(1, pc.energy + pc.building + pc.transport + pc.ecology);

    if (a.annualTotalCarbonSavedTons <= 0) {
      ['barEnergy', 'barBuilding', 'barTransport', 'barEcology'].forEach((id) => {
        document.getElementById(id).style.width = '0%';
      });
    } else {
      document.getElementById('barEnergy').style.width = `${((pc.energy / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barBuilding').style.width = `${((pc.building / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barTransport').style.width = `${((pc.transport / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barEcology').style.width = `${((pc.ecology / sumP) * 100).toFixed(1)}%`;
    }

    document.getElementById('cbbReconcileText').textContent = en
      ? `Total Policy Cut ${a.annualTotalCarbonSavedTons.toLocaleString()} t/yr = 9-Zone Savings ${a.sumZonesYearCarbonTons.toLocaleString()} t + Campus Solar/Biogas ${a.campusSharedGreenCarbonTons.toLocaleString()} t (Existing park sink ${a.annualExistingSinkTons} t/yr separate)`
      : `新增政策总减碳 ${a.annualTotalCarbonSavedTons.toLocaleString()} 吨/年 ＝ 九区节电/回收 ${a.sumZonesYearCarbonTons.toLocaleString()} 吨 ＋ 校级屋顶光电/沼气 ${a.campusSharedGreenCarbonTons.toLocaleString()} 吨（既有园林碳汇 ${a.annualExistingSinkTons} 吨/年单列）`;

    const pn = t('pillarNames');
    const tonUnit = en ? 't' : '吨';
    document.getElementById('cbbLegend').innerHTML = `
      <span><strong style="color:#f59e0b">● ${pn.energy}</strong> ${Math.round(pc.energy).toLocaleString()} ${tonUnit}</span>
      <span><strong style="color:#3b82f6">● ${pn.building}</strong> ${Math.round(pc.building).toLocaleString()} ${tonUnit}</span>
      <span><strong style="color:#06b6d4">● ${pn.transport}</strong> ${Math.round(pc.transport).toLocaleString()} ${tonUnit}</span>
      <span><strong style="color:#10b981">● ${pn.ecology}</strong> ${Math.round(pc.ecology).toLocaleString()} ${tonUnit}</span>
    `;
  }

  function drawDailyChartCanvas(sim, isAll, zr) {
    const canvas = document.getElementById('dailyPowerCanvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 520;
    const h = canvas.clientHeight || 265;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const baseArr = isAll ? sim.baseTotalKw.map((v) => v / 1000) : zr.baseKw;
    const adjArr = isAll ? sim.netGridKw.map((v) => v / 1000) : zr.adjKw;
    const greenArr = isAll ? sim.pvKw.map((v, i) => (v + sim.biogasKw[i]) / 1000) : null;
    const unit = isAll ? 'MW' : 'kW';

    const padL = 44, padR = 16, padT = 16, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const maxVal = Math.max(...baseArr, ...adjArr, 1) * 1.14;

    const xOf = (i) => padL + (i / 23) * pw;
    const yOf = (v) => padT + ph - (v / maxVal) * ph;

    // 1.0 深色分时电价背景色带
    const colW = pw / 23;
    sim.tariffProfile.tariffTier.forEach((tier, i) => {
      const x0 = i === 0 ? padL : xOf(i) - colW / 2;
      const x1 = i === 23 ? padL + pw : xOf(i) + colW / 2;
      if (tier === 'critical') ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
      else if (tier === 'peak') ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      else if (tier === 'valley') ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
      else return;
      ctx.fillRect(x0, padT, x1 - x0, ph);
    });

    // 深色网格线
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px Consolas, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1].forEach((fr) => {
      const val = maxVal * fr;
      const yy = yOf(val);
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + pw, yy);
      ctx.stroke();
      const label = isAll ? val.toFixed(0) : (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val));
      ctx.fillText(label, padL - 6, yy + 4);
    });

    // 绿色削峰减荷面积填充
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      if (i === 0) ctx.moveTo(xOf(i), yOf(baseArr[i]));
      else ctx.lineTo(xOf(i), yOf(baseArr[i]));
    }
    for (let i = 23; i >= 0; i--) {
      ctx.lineTo(xOf(i), yOf(Math.min(baseArr[i], adjArr[i])));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
    ctx.fill();

    // 政策前基线（石板灰虚线）
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    baseArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 本地绿电供给曲线（1.0 经典金黄色）
    if (greenArr && Math.max(...greenArr) > 0.05) {
      ctx.beginPath();
      greenArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = DATA_AMBER;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // 调度后主负荷曲线（1.0 经典电光青 #22d3ee 或建筑专属色）
    const mainCol = isAll ? VPP_CYAN : zr.color;
    ctx.beginPath();
    adjArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 可交互圆点路标
    adjArr.forEach((v, i) => {
      if (i % 3 === 0 || i === state.currentHour) {
        ctx.beginPath();
        ctx.arc(xOf(i), yOf(v), i === state.currentHour ? 5.5 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = i === state.currentHour ? DATA_AMBER : '#080f1d';
        ctx.fill();
        ctx.strokeStyle = i === state.currentHour ? '#ffffff' : mainCol;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    });

    // 当前选中时刻垂直线
    const cx = xOf(state.currentHour);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + ph);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // X 轴时间标签
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    [0, 4, 8, 12, 16, 20, 23].forEach((hr) => {
      ctx.fillText(`${String(hr).padStart(2, '0')}:00`, xOf(hr), h - 8);
    });

    canvas.setAttribute(
      'aria-label',
      `${sim.monthConfig.name} 24小时负荷曲线：基线峰值 ${Math.max(...baseArr).toFixed(1)} ${unit}，调度后峰值 ${Math.max(...adjArr).toFixed(1)} ${unit}。`
    );
  }

  function renderDailyHtmlTable(sim, isAll, zr) {
    const holder = document.getElementById('dailyTableView');
    const unit = isAll ? 'MW' : 'kW';
    const tp = sim.tariffProfile;
    const tierTxt = t('tierShort');
    const en = isEn();
    const mt = getMonthText(sim.monthConfig);

    let rows = '';
    for (let i = 0; i < 24; i++) {
      const b = isAll ? (sim.baseTotalKw[i] / 1000).toFixed(2) : zr.baseKw[i].toLocaleString();
      const a = isAll ? (sim.netGridKw[i] / 1000).toFixed(2) : zr.adjKw[i].toLocaleString();
      const dNum = isAll ? (sim.netGridKw[i] - sim.baseTotalKw[i]) / 1000 : (zr.adjKw[i] - zr.baseKw[i]);
      const dStr = isAll ? (dNum > 0 ? `+${dNum.toFixed(2)}` : dNum.toFixed(2)) : (dNum > 0 ? `+${dNum}` : String(dNum));
      const cls = i === state.currentHour ? ' class="highlight-row"' : '';
      rows += `
        <tr${cls}>
          <td>${String(i).padStart(2, '0')}:00</td>
          <td>${tierTxt[tp.tariffTier[i]]} (¥${tp.tariff[i].toFixed(2)})</td>
          <td>${b}</td>
          <td>${a}</td>
          <td style="color:${dNum < 0 ? DATA_GREEN : (dNum > 0 ? DATA_ORANGE : '#64748b')}">${dStr}</td>
        </tr>
      `;
    }

    holder.innerHTML = `
      <table class="accessible-table">
        <caption>${en ? `${mt.name} Typical Day 24H Hourly Load Table (${unit})` : `${sim.monthConfig.name}典型日 24 小时逐时负荷明细表（单位：${unit}）`}</caption>
        <thead>
          <tr>
            <th scope="col">${en ? 'Hour' : '时刻'}</th>
            <th scope="col">${en ? 'Shanghai TOU' : '上海分时电价'}</th>
            <th scope="col">${en ? `Baseline (${unit})` : `原始基线 (${unit})`}</th>
            <th scope="col">${en ? `VPP (${unit})` : `调度后 (${unit})`}</th>
            <th scope="col">${en ? 'Delta' : '削峰/移峰变化'}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function drawAnnualChartCanvas(sim, isAll, zr) {
    const canvas = document.getElementById('annualBarCanvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 480;
    const h = canvas.clientHeight || 265;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const baseM = isAll ? sim.annual.campusMonthlyBaseMan : zr.annual.monthlyBaseMan;
    const adjM = isAll ? sim.annual.campusMonthlyNetMan : zr.annual.monthlyAdjMan;

    const padL = 44, padR = 14, padT = 16, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const maxVal = Math.max(...baseM, ...adjM, 1) * 1.15;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px Consolas, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1].forEach((fr) => {
      const val = maxVal * fr;
      const yy = padT + ph - (val / maxVal) * ph;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + pw, yy);
      ctx.stroke();
      ctx.fillText(Math.round(val), padL - 6, yy + 4);
    });

    const slotW = pw / 12;
    const bw = Math.max(10, slotW * 0.52);

    for (let m = 0; m < 12; m++) {
      const xc = padL + slotW * (m + 0.5);
      const bx = xc - bw / 2;
      const bH = (baseM[m] / maxVal) * ph;
      const aH = (adjM[m] / maxVal) * ph;
      const isCur = m + 1 === state.month;

      // 基线半透明灰蓝背景柱
      ctx.fillStyle = 'rgba(148, 163, 184, 0.20)';
      ctx.fillRect(bx, padT + ph - bH, bw, bH);

      // 政策后实体柱（当前选中月金黄高亮，其余 1.0 电光青或建筑专属色）
      ctx.fillStyle = isCur ? DATA_AMBER : (isAll ? VPP_CYAN : zr.color);
      ctx.fillRect(bx, padT + ph - aH, bw, aH);

      ctx.fillStyle = isCur ? '#fde047' : '#94a3b8';
      ctx.font = isCur ? '700 11px sans-serif' : '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isEn() ? I18N.monthsEn[m].name : `${m + 1}月`, xc, h - 8);
    }
  }

  function renderAnnualHtmlTable(sim, isAll, zr) {
    const holder = document.getElementById('annualTableView');
    const baseM = isAll ? sim.annual.campusMonthlyBaseMan : zr.annual.monthlyBaseMan;
    const adjM = isAll ? sim.annual.campusMonthlyNetMan : zr.annual.monthlyAdjMan;
    const en = isEn();

    let rows = '';
    for (let m = 0; m < 12; m++) {
      const saved = (baseM[m] - adjM[m]).toFixed(1);
      const cls = m + 1 === state.month ? ' class="highlight-row"' : '';
      const mt = getMonthText(D.monthConfigs[m]);
      rows += `
        <tr${cls}>
          <td>${mt.name}</td>
          <td>${mt.badge.split('·')[1] || mt.badge}</td>
          <td>${baseM[m].toFixed(1)}</td>
          <td>${adjM[m].toFixed(1)}</td>
          <td style="color:${Number(saved) > 0 ? DATA_GREEN : '#64748b'}">${Number(saved) > 0 ? `-${saved}` : '0.0'}</td>
        </tr>
      `;
    }

    holder.innerHTML = `
      <table class="accessible-table">
        <caption>${en ? 'Annual Jan–Dec Monthly Electricity Table (×10k kWh/mo)' : '全年 1～12 月逐月用电量对比明细表（单位：万度/月）'}</caption>
        <thead>
          <tr>
            <th scope="col">${en ? 'Month' : '月份'}</th>
            <th scope="col">${en ? 'Calendar & Climate' : '校历与气候特征'}</th>
            <th scope="col">${en ? 'Baseline' : '基线 (万度)'}</th>
            <th scope="col">${en ? 'VPP' : '调度后 (万度)'}</th>
            <th scope="col">${en ? 'Saved' : '月节电量'}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  // ==================== 右侧单体建筑抽屉内容渲染 ====================
  function renderBuildingDrawer(sim) {
    if (!state.drawerOpen || state.selectedZoneId === 'ALL') return;
    const zr = sim.zoneResults[state.selectedZoneId];
    if (!zr) return;

    const mc = sim.monthConfig;
    const mt = getMonthText(mc);
    const zt = getZoneText(zr);
    const en = isEn();
    const h = state.currentHour;
    const ya = zr.annual;
    const curKw = zr.adjKw[h];
    const baseKw = zr.baseKw[h];
    const diff = curKw - baseKw;

    document.getElementById('drawerPillarKicker').textContent = zt.pillarTag;
    document.getElementById('drawerZoneName').textContent = `${zr.icon} ${zt.name}`;
    document.getElementById('drawerZoneArea').textContent = en
      ? `${zt.areaLabel} · ${ya.campusSharePct}% of Campus Baseline`
      : `${zr.areaLabel} · 全年占全校基线 ${ya.campusSharePct}%`;
    document.getElementById('drawerLandmarks').textContent = en
      ? `📍 Landmarks: ${zt.landmarks}`
      : `📍 涵盖地标：${zr.landmarks}`;

    document.getElementById('bdkHourLbl').textContent = en
      ? `${mt.name} ${String(h).padStart(2, '0')}:00 Power`
      : `${mc.name} ${String(h).padStart(2, '0')}:00 功率`;
    document.getElementById('bdkInstantKw').textContent = `${curKw.toLocaleString()} kW`;
    document.getElementById('bdkInstantDelta').innerHTML =
      diff < -15
        ? `<span class="text-green">▼ ${diff} kW ${en ? 'Shaved' : '削峰减荷'}</span>`
        : (diff > 15
          ? `<span class="text-orange">▲ +${diff} kW ${en ? 'Storage' : '错峰蓄能'}</span>`
          : `${en ? 'Base' : '基线'} ${baseKw.toLocaleString()} kW`);

    document.getElementById('bdkDayKwh').textContent = en
      ? `${(zr.adjDayKwh / 1000).toFixed(1)} MWh`
      : `${(zr.adjDayKwh / 10000).toFixed(2)} 万度`;
    document.getElementById('bdkDayDelta').textContent = en
      ? `vs Base ${zr.diffDayKwh <= 0 ? zr.diffDayKwh.toLocaleString() : '+' + zr.diffDayKwh.toLocaleString()} kWh/d`
      : `较基线 ${zr.diffDayKwh <= 0 ? zr.diffDayKwh.toLocaleString() : '+' + zr.diffDayKwh.toLocaleString()} 度/日`;

    document.getElementById('bdkYearKwh').textContent = en
      ? `${(ya.yearAdjManKwh / 100).toFixed(2)} GWh`
      : `${ya.yearAdjManKwh.toLocaleString()} 万度`;
    document.getElementById('bdkYearShare').textContent = en
      ? `Saved ${(Math.max(0, ya.yearSavedManKwh) / 100).toFixed(2)} GWh/yr`
      : `全年省电 ${Math.max(0, ya.yearSavedManKwh)} 万度`;

    document.getElementById('bdkYearCarbon').textContent = `${ya.yearCarbonSavedTons.toLocaleString()} ${en ? 't' : '吨'}`;
    document.getElementById('bdkYearBill').textContent = en
      ? `Bill Saved ~¥${ya.yearBillSavedWan}×10k/yr`
      : `年省电费约 ${ya.yearBillSavedWan} 万元`;

    document.getElementById('drawerNote').textContent = zt.note;
    document.getElementById('drawerTags').innerHTML = zr.activeTags.length
      ? zr.activeTags.map((tg) => `<span class="bd-tag">${tg}</span>`).join('')
      : `<span class="muted-inline">${en ? `No seasonal intervention in ${mt.name} (standard baseline)` : `${mc.name}无额外季节专项介入（常规基线运行）`}</span>`;

    // 抽屉内迷你图或迷你数据表
    const miniCanvas = document.getElementById('drawerMiniCanvas');
    const miniTable = document.getElementById('drawerMiniTable');

    if (state.drawerMode === 'table') {
      miniCanvas.hidden = true;
      miniTable.hidden = false;
      document.getElementById('bdMiniPeak').textContent = en ? 'Monthly (×10k kWh)' : '逐月明细 (万度)';
      miniTable.innerHTML = `
        <table class="accessible-table">
          <thead><tr><th scope="col">${en ? 'Month' : '月份'}</th><th scope="col">${en ? 'Base' : '基线'}</th><th scope="col">${en ? 'VPP' : '调度后'}</th></tr></thead>
          <tbody>
            ${ya.monthlyBaseMan.map((b, idx) => `
              <tr${idx + 1 === state.month ? ' class="highlight-row"' : ''}>
                <td>${en ? I18N.monthsEn[idx].name : `${idx + 1}月`}</td><td>${b.toFixed(1)}</td><td>${ya.monthlyAdjMan[idx].toFixed(1)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      return;
    }

    miniCanvas.hidden = false;
    miniTable.hidden = true;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = miniCanvas.clientWidth || 340;
    const ch = miniCanvas.clientHeight || 130;
    miniCanvas.width = Math.round(w * dpr);
    miniCanvas.height = Math.round(ch * dpr);
    const ctx = miniCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, ch);

    const pad = 10, pw = w - 20, ph = ch - 26;

    if (state.drawerMode === '24h') {
      document.getElementById('bdMiniPeak').textContent = `${en ? 'Peak' : '峰值'} ${Math.max(...zr.adjKw).toLocaleString()} kW`;
      const maxV = Math.max(...zr.baseKw, ...zr.adjKw, 100) * 1.12;
      const xOf = (i) => pad + (i / 23) * pw;
      const yOf = (v) => pad + ph - (v / maxV) * ph;

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      zr.baseKw.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      zr.adjKw.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = zr.color || VPP_CYAN;
      ctx.lineWidth = 2.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(xOf(h), yOf(zr.adjKw[h]), 4.2, 0, Math.PI * 2);
      ctx.fillStyle = DATA_AMBER;
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px Consolas, sans-serif';
      ctx.textAlign = 'center';
      [0, 6, 12, 18, 23].forEach((hr) => ctx.fillText(`${hr}h`, xOf(hr), ch - 4));
    } else {
      document.getElementById('bdMiniPeak').textContent = en
        ? `Annual ${(ya.yearAdjManKwh / 100).toFixed(2)} GWh`
        : `全年 ${ya.yearAdjManKwh} 万度`;
      const maxM = Math.max(...ya.monthlyBaseMan, ...ya.monthlyAdjMan, 1) * 1.12;
      const slot = pw / 12;
      const bw = Math.max(8, slot * 0.55);
      for (let m = 0; m < 12; m++) {
        const xc = pad + slot * (m + 0.5);
        const bH = (ya.monthlyBaseMan[m] / maxM) * ph;
        const aH = (ya.monthlyAdjMan[m] / maxM) * ph;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.fillRect(xc - bw / 2, pad + ph - bH, bw, bH);
        ctx.fillStyle = m + 1 === state.month ? DATA_AMBER : (zr.color || VPP_CYAN);
        ctx.fillRect(xc - bw / 2, pad + ph - aH, bw, aH);
        if (m % 2 === 0 || m === 11) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(en ? I18N.monthsEn[m].name : `${m + 1}月`, xc, ch - 4);
        }
      }
    }
  }

  // ==================== 地图轻量悬停提示 ====================
  function handleMapHover(zoneId, evt) {
    const tip = document.getElementById('mapHoverTip');
    if (!zoneId || !latestSim) {
      tip.hidden = true;
      return;
    }
    const zr = latestSim.zoneResults[zoneId];
    if (!zr) return;
    const zt = getZoneText(zr);
    const en = isEn();
    const h = state.currentHour;
    const diff = zr.adjKw[h] - zr.baseKw[h];

    tip.style.borderLeftColor = zr.color || VPP_CYAN;
    tip.innerHTML = `
      <div style="font-weight:800;color:${zr.color || '#f8fafc'};margin-bottom:2px">${zr.icon} ${zt.name}</div>
      <div style="color:#e2e8f0">
        ${en ? 'Power:' : '当前功率：'}<strong>${zr.adjKw[h].toLocaleString()} kW</strong>
        ${diff < -15 ? `<span style="color:${DATA_GREEN};font-weight:700"> (▼${diff}kW)</span>` : (diff > 15 ? `<span style="color:${DATA_ORANGE};font-weight:700"> (▲+${diff}kW)</span>` : '')}
      </div>
      <div style="font-size:11px;color:#7dd3fc;font-weight:700;margin-top:3px">${en ? '+ Click to open building details' : '＋ 点击打开单体建筑详情抽屉'}</div>
    `;
    tip.hidden = false;
    if (evt) moveHoverTip(evt);
  }

  function moveHoverTip(e) {
    const tip = document.getElementById('mapHoverTip');
    if (tip.hidden) return;
    let x = e.clientX + 14;
    let y = e.clientY + 14;
    const rect = tip.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 12) x = e.clientX - rect.width - 14;
    if (y + rect.height > window.innerHeight - 12) y = e.clientY - rect.height - 14;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }

  // ==================== 中 / EN 全站双语即时切换 ====================
  function applyLanguage(lang) {
    state.lang = lang === 'en' ? 'en' : 'zh';
    document.documentElement.lang = isEn() ? 'en' : 'zh-CN';
    document.title = t('pageTitle');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && I18N[state.lang] && I18N[state.lang][key]) {
        el.textContent = I18N[state.lang][key];
      }
    });

    const tipText = document.getElementById('onboardingTipText');
    if (tipText) tipText.innerHTML = t('onboardingHtml');

    const methodBody = document.getElementById('methodModalBody');
    if (methodBody) methodBody.innerHTML = isEn() ? I18N.methodHtmlEn : I18N.methodHtmlZh;

    const langBtn = document.getElementById('langToggleBtn');
    if (langBtn) langBtn.classList.toggle('en-active', isEn());

    const resetBtn = document.getElementById('resetVarsBtn');
    if (resetBtn) resetBtn.title = t('resetTitle');

    const playBtn = document.getElementById('play24hBtn');
    if (playBtn) playBtn.textContent = state.playing24h ? t('pause24h') : t('play24h');

    const tourBtn = document.getElementById('startTourBtn');
    if (tourBtn) tourBtn.textContent = state.tourRunning ? t('tourRunning') : t('tourBtn');

    const tourPause = document.getElementById('tourPauseBtn');
    if (tourPause) tourPause.textContent = state.tourPaused ? t('tourResume') : t('tourPause');

    if (state.tourRunning) updateTourBannerText();

    initMonthControls();
    initZoneQuickBar();
    renderPillarTabPanel();
    renderAll();
  }

  // ==================== 全域统一重绘 ====================
  function renderAll() {
    latestSim = window.SJTUSimulator.run({
      month: state.month,
      dormRegime: state.dormRegime,
      policies: state.policies
    });

    window.SJTUGameMap.syncState({
      sim: latestSim,
      hour: state.currentHour,
      visualTheme: latestSim.monthConfig.visualTheme,
      policies: state.policies,
      selectedZoneId: state.selectedZoneId,
      lang: state.lang
    });

    renderTier1AndTier2Metrics(latestSim);
    renderChartsAndTables(latestSim);
    renderBuildingDrawer(latestSim);

    if (state.activePillarTab === 'dorm') {
      const da = latestSim.dormAccount;
      const cEl = document.getElementById('dpChicken');
      if (cEl) {
        cEl.textContent = da.chickenLegVouchers.toLocaleString();
        document.getElementById('dpMilkTea').textContent = da.milkTeaVouchers.toLocaleString();
        document.getElementById('dpShower').textContent = da.freeShowerCounts.toLocaleString();
      }
    }
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    // 中 / EN 双语切换按钮
    const langBtn = document.getElementById('langToggleBtn');
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        applyLanguage(isEn() ? 'zh' : 'en');
      });
    }

    // 左侧变量栏极简 ↺ 恢复默认 按钮
    const resetBtn = document.getElementById('resetVarsBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (state.tourRunning) stopGuidedTour();
        applyPreset('optimal');
      });
    }

    // 预设方案切换
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.tourRunning) stopGuidedTour();
        applyPreset(btn.dataset.preset);
      });
    });

    // 一键概览自动轮播按钮与导览列控制
    document.getElementById('startTourBtn').addEventListener('click', () => {
      if (state.tourRunning) stopGuidedTour();
      else startGuidedTour();
    });

    document.getElementById('tourPrevBtn').addEventListener('click', () => {
      runTourStep(state.tourIdx - 1);
      scheduleNextTourStep();
    });
    document.getElementById('tourNextBtn').addEventListener('click', () => {
      runTourStep(state.tourIdx + 1);
      scheduleNextTourStep();
    });
    document.getElementById('tourPauseBtn').addEventListener('click', (e) => {
      state.tourPaused = !state.tourPaused;
      e.target.textContent = state.tourPaused ? t('tourResume') : t('tourPause');
      if (state.tourPaused) clearInterval(state.tourTimer);
      else scheduleNextTourStep();
    });
    document.getElementById('tourStopBtn').addEventListener('click', stopGuidedTour);

    // 首次引导气泡关闭
    document.getElementById('dismissTipBtn').addEventListener('click', dismissOnboardingTip);

    // 24H 时间轴与自动播放
    document.getElementById('hourRangeInput').addEventListener('input', (e) => setHour(e.target.value));
    document.querySelectorAll('#tlHourLabels button').forEach((b) => {
      b.addEventListener('click', () => setHour(b.dataset.hr));
    });

    const playBtn = document.getElementById('play24hBtn');
    playBtn.addEventListener('click', () => {
      state.playing24h = !state.playing24h;
      playBtn.classList.toggle('playing', state.playing24h);
      if (state.playing24h) {
        playBtn.textContent = t('pause24h');
        state.playTimer = setInterval(() => setHour((state.currentHour + 1) % 24), 900);
      } else {
        playBtn.textContent = t('play24h');
        clearInterval(state.playTimer);
      }
    });

    // 图表 / 数据表格 无障碍双视图切换
    document.querySelectorAll('.view-switch .vs-btn[data-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.dataset.target;
        const vw = btn.dataset.view;
        if (tgt === 'daily') state.dailyView = vw;
        else state.annualView = vw;

        btn.parentElement.querySelectorAll('.vs-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (latestSim) renderChartsAndTables(latestSim);
      });
    });

    // 点击 24H 主曲线切时刻、点击 1–12 月柱切月份
    document.getElementById('dailyPowerCanvas').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const padL = 44, padR = 16;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)));
      setHour(Math.round(ratio * 23));
    });

    document.getElementById('annualBarCanvas').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const padL = 44, padR = 14;
      const idx = Math.floor(((e.clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)) * 12);
      if (idx >= 0 && idx < 12) setMonth(idx + 1);
    });

    document.getElementById('chartsBackAllBtn').addEventListener('click', () => closeBuildingDrawer());

    // 四大主体分页切换（悬停左侧分页时，右侧地图同步聚光显示该体系涵盖的建筑群）
    document.querySelectorAll('.ptab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activePillarTab = btn.dataset.ptab;
        renderPillarTabPanel();
      });
      btn.addEventListener('mouseenter', () => {
        const key = btn.dataset.ptab;
        if (key === 'dorm') {
          window.SJTUGameMap.highlightAffectedZones(['east_dorm', 'west_dorm']);
          return;
        }
        const pillar = D.pillars.find((p) => p.id === key);
        if (pillar) {
          const zSet = new Set();
          pillar.policies.forEach((pol) => pol.affectedZones.forEach((z) => zSet.add(z)));
          window.SJTUGameMap.highlightAffectedZones(Array.from(zSet));
        }
      });
      btn.addEventListener('mouseleave', () => {
        window.SJTUGameMap.highlightAffectedZones([]);
      });
    });

    // 右侧单体建筑抽屉事件
    document.getElementById('closeDrawerBtn').addEventListener('click', () => closeBuildingDrawer());
    document.getElementById('drawerBackdrop').addEventListener('click', () => closeBuildingDrawer());

    document.querySelectorAll('.vs-btn[data-bmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.drawerMode = btn.dataset.bmode;
        btn.parentElement.querySelectorAll('.vs-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (latestSim) renderBuildingDrawer(latestSim);
      });
    });

    document.getElementById('drawerJumpChartBtn').addEventListener('click', () => {
      document.getElementById('buildingDrawer').hidden = true;
      document.getElementById('drawerBackdrop').hidden = true;
      state.drawerOpen = false;
    });

    document.getElementById('drawerJumpCtrlBtn').addEventListener('click', (e) => {
      e.preventDefault();
      const zid = state.selectedZoneId;
      if (zid === 'east_dorm' || zid === 'west_dorm') state.activePillarTab = 'dorm';
      else if (zid === 'ecology') state.activePillarTab = 'ecology';
      else if (zid === 'medical_lab' || zid === 'canteen') state.activePillarTab = 'energy';
      else state.activePillarTab = 'building';
      renderPillarTabPanel();
      closeBuildingDrawer();

      const sidebar = document.getElementById('controlsSection');
      if (sidebar) {
        sidebar.classList.remove('pulse-focus');
        void sidebar.offsetWidth;
        sidebar.classList.add('pulse-focus');
        setTimeout(() => sidebar.classList.remove('pulse-focus'), 1300);
      }
    });

    // 方法学弹窗与 Esc 键无障碍关闭
    const modal = document.getElementById('methodModal');
    document.getElementById('openMethodBtn').addEventListener('click', () => { modal.hidden = false; });
    document.getElementById('closeMethodBtn').addEventListener('click', () => { modal.hidden = true; });
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!modal.hidden) modal.hidden = true;
        else if (state.drawerOpen) closeBuildingDrawer();
        else if (state.tourRunning) stopGuidedTour();
      }
    });

    window.addEventListener('resize', () => {
      if (latestSim) {
        renderChartsAndTables(latestSim);
        renderBuildingDrawer(latestSim);
      }
    });
  }

  function boot() {
    initMonthControls();
    initZoneQuickBar();
    renderPillarTabPanel();
    bindEvents();

    window.SJTUGameMap.init(
      document.getElementById('campusGameCanvas'),
      'assets/sjtu_campus_map.jpg',
      {
        onHoverZone: handleMapHover,
        onMoveZone: (_id, e) => moveHoverTip(e),
        onSelectZone: (zid) => {
          document.getElementById('mapHoverTip').hidden = true;
          if (zid === 'ALL') closeBuildingDrawer();
          else openBuildingDrawer(zid);
        }
      }
    );

    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
