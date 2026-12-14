// SJTU-VPP 3.1 校园互动地图引擎（3.0 清爽「＋」号路标架构 × 1.0 深邃战术玻璃铭牌与四季氛围配色）

window.SJTUGameMap = (function () {
  const LOGICAL_W = 1376;
  const LOGICAL_H = 768;

  const SJTU_RED = '#ef4444';
  const VPP_CYAN = '#22d3ee';
  const DATA_GREEN = '#34d399';
  const DATA_ORANGE = '#fb923c';

  let canvas = null;
  let ctx = null;
  let baseImg = null;
  let imgLoaded = false;
  let callbacks = { onHoverZone: null, onMoveZone: null, onSelectZone: null };

  let sim = null;
  let targetHour = 19;
  let displayHour = 19;
  let visualTheme = 'winter_snow';
  let policies = {};
  let lang = 'zh';
  let hoveredZoneId = null;
  let selectedZoneId = 'ALL';
  let highlightedZones = new Set();

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const zoneAnim = {};
  const weatherParticles = [];
  let viewTransform = { scale: 1, ox: 0, oy: 0 };

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }

  // 9 大分区精准零重叠多边形（微调食堂与东区教学楼铭牌间距，视觉更舒展）
  const ZONES_REGIONS = [
    {
      id: 'east_teach',
      label: '东区教学楼',
      badgePos: { x: 810, y: 602 },
      polygons: [
        [[744, 434], [872, 434], [872, 748], [744, 748]]
      ]
    },
    {
      id: 'library',
      label: '主图·包图·文博',
      badgePos: { x: 780, y: 326 },
      polygons: [
        [[692, 268], [868, 268], [868, 380], [692, 380]],
        [[172, 434], [318, 434], [318, 520], [172, 520]],
        [[1268, 444], [1360, 444], [1360, 558], [1268, 558]]
      ]
    },
    {
      id: 'west_teach',
      label: '上中下院·行政',
      badgePos: { x: 393, y: 498 },
      polygons: [
        [[332, 434], [454, 434], [454, 564], [332, 564]],
        [[172, 672], [318, 672], [318, 756], [172, 756]],
        [[1074, 274], [1202, 274], [1202, 372], [1074, 372]]
      ]
    },
    {
      id: 'east_dorm',
      label: '东区学生宿舍',
      badgePos: { x: 608, y: 148 },
      polygons: [
        [[546, 14], [652, 14], [652, 148], [686, 148], [686, 264], [546, 264]],
        [[546, 434], [720, 434], [720, 504], [632, 504], [632, 598], [546, 598]]
      ]
    },
    {
      id: 'west_dorm',
      label: '西区宿舍·子衿街',
      badgePos: { x: 256, y: 324 },
      polygons: [
        [[254, 14], [456, 14], [456, 148], [344, 148], [344, 256], [254, 256]],
        [[166, 264], [348, 264], [348, 384], [166, 384]]
      ]
    },
    {
      id: 'canteen',
      label: '一～七餐·食堂群',
      badgePos: { x: 666, y: 546 },
      polygons: [
        [[636, 508], [720, 508], [720, 596], [636, 596]],
        [[352, 264], [456, 264], [456, 384], [352, 384]],
        [[1268, 272], [1360, 272], [1360, 364], [1268, 364]]
      ]
    },
    {
      id: 'sports',
      label: '致远泳馆·体育群',
      badgePos: { x: 88, y: 506 },
      polygons: [
        [[12, 436], [158, 436], [158, 756], [12, 756]],
        [[12, 12], [246, 12], [246, 254], [12, 254]],
        [[348, 152], [456, 152], [456, 256], [348, 256]],
        [[340, 570], [456, 570], [456, 756], [340, 756]],
        [[656, 14], [868, 14], [868, 148], [656, 148]],
        [[546, 602], [720, 602], [720, 754], [546, 754]]
      ]
    },
    {
      id: 'ecology',
      label: '思源/致远湖·园林',
      badgePos: { x: 1140, y: 536 },
      polygons: [
        [[690, 150], [870, 150], [870, 264], [690, 264]],
        [[546, 268], [686, 268], [686, 380], [546, 380]],
        [[176, 524], [328, 524], [328, 668], [176, 668]],
        [[1024, 434], [1258, 434], [1258, 558], [1192, 558], [1192, 754], [1088, 754], [1088, 566], [1024, 566]]
      ]
    },
    {
      id: 'medical_lab',
      label: '🔒校医院·科研群',
      badgePos: { x: 1165, y: 204 },
      polygons: [
        [[12, 262], [158, 262], [158, 430], [12, 430]],
        [[968, 14], [1362, 14], [1362, 266], [968, 266]],
        [[968, 436], [1020, 436], [1020, 566], [1084, 566], [1084, 710], [968, 710]],
        [[1196, 562], [1360, 562], [1360, 712], [1196, 712]]
      ]
    }
  ];

  // 强化冬季雪地覆霜斑块（让 12–2 月冬季雪景一眼清晰有感）
  const SNOW_BANKS = [
    { x: 1140, y: 530, rx: 86, ry: 80, a: 0.40 },
    { x: 625, y: 680, rx: 78, ry: 64, a: 0.36 },
    { x: 128, y: 125, rx: 90, ry: 84, a: 0.35 },
    { x: 402, y: 202, rx: 52, ry: 44, a: 0.38 },
    { x: 780, y: 205, rx: 88, ry: 54, a: 0.34 },
    { x: 780, y: 322, rx: 76, ry: 42, a: 0.28 },
    { x: 256, y: 600, rx: 84, ry: 66, a: 0.30 },
    { x: 1090, y: 78, rx: 118, ry: 54, a: 0.34 },
    { x: 1275, y: 78, rx: 88, ry: 54, a: 0.36 },
    { x: 350, y: 76, rx: 96, ry: 56, a: 0.28 }
  ];

  const BUS_ROUTE = [
    { x: 540, y: 408 }, { x: 1300, y: 408 }, { x: 1300, y: 148 },
    { x: 962, y: 148 }, { x: 962, y: 408 }, { x: 734, y: 408 },
    { x: 734, y: 748 }, { x: 540, y: 748 }
  ];
  const buses = [
    { t: 0.12, speed: 0.00058 },
    { t: 0.62, speed: 0.00058 }
  ];

  function initState() {
    ZONES_REGIONS.forEach((z) => {
      zoneAnim[z.id] = {
        focusAlpha: 0,
        displayKw: 1000,
        loadRatio: 0.45
      };
    });

    // 135 颗多层景深白雪（前景明显六角晶体雪花 ＋ 中远景柔和雪点）
    for (let i = 0; i < 135; i++) {
      const layer = Math.random();
      weatherParticles.push({
        x: Math.random() * LOGICAL_W,
        y: Math.random() * LOGICAL_H,
        vx: (Math.random() - 0.32) * 0.52,
        vy: 0.65 + layer * 1.35,
        radius: 2.0 + layer * 3.6,
        alpha: 0.56 + layer * 0.42,
        crystal: layer > 0.62,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function tracePolygon(c, pts) {
    c.beginPath();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.closePath();
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawCornerBrackets(c, pts, color, pulse, lw) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(([x, y]) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    });
    const x = minX - pulse;
    const y = minY - pulse;
    const w = (maxX - minX) + pulse * 2;
    const h = (maxY - minY) + pulse * 2;
    const len = Math.min(18, w * 0.24, h * 0.24);

    c.save();
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y + len); c.lineTo(x, y); c.lineTo(x + len, y);
    c.moveTo(x + w - len, y); c.lineTo(x + w, y); c.lineTo(x + w, y + len);
    c.moveTo(x + w, y + h - len); c.lineTo(x + w, y + h); c.lineTo(x + w - len, y + h);
    c.moveTo(x + len, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h - len);
    c.stroke();
    c.restore();
  }

  function drawSnowCrystal(c, x, y, r, rot, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    c.beginPath();
    for (let k = 0; k < 3; k++) {
      const ang = (k * Math.PI) / 3;
      const dx = Math.cos(ang) * r;
      const dy = Math.sin(ang) * r;
      c.moveTo(-dx, -dy);
      c.lineTo(dx, dy);
    }
    c.stroke();
    c.restore();
  }

  function getNightFactor(hr) {
    const h = ((hr % 24) + 24) % 24;
    if (h >= 8 && h <= 16) return 0.0;
    if (h >= 21 || h <= 4) return 1.0;
    if (h > 4 && h < 8) return 1.0 - (h - 4) / 4;
    return (h - 16) / 5;
  }

  function pointInPolygon(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1];
      const xj = pts[j][0], yj = pts[j][1];
      const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function renderFrame(nowMs) {
    requestAnimationFrame(renderFrame);
    if (!canvas || !ctx || !sim || document.hidden) return;

    const nowSec = nowMs / 1000;

    let diffH = targetHour - displayHour;
    if (diffH < -12) diffH += 24;
    if (diffH > 12) diffH -= 24;
    displayHour = prefersReducedMotion ? targetHour : (displayHour + diffH * 0.2 + 24) % 24;

    const hIdx = Math.round(displayHour) % 24;
    const nightF = getNightFactor(displayHour);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    // 强制等比例缩放（永远保持 1376:768 正比例，无论视窗怎么拉宽拉扁都绝不拉伸变形！）
    const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    const ox = (cw - LOGICAL_W * scale) / 2;
    const oy = (ch - LOGICAL_H * scale) / 2;
    viewTransform = { scale, ox, oy };

    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, cw, ch);

    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // 裁切在地图实际正比例范围内，避免雪花或阴影溢出
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.clip();

    // 1. 高清校园平面底图
    if (imgLoaded && baseImg) {
      ctx.drawImage(baseImg, 0, 0, LOGICAL_W, LOGICAL_H);
    } else {
      ctx.fillStyle = '#071120';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // 2. 1.0 经典冬季覆霜雪景与夜晚深蓝氛围层（轻量零卡顿）
    if (visualTheme === 'winter_snow') {
      ctx.fillStyle = 'rgba(218, 234, 255, 0.13)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      SNOW_BANKS.forEach((sb) => {
        ctx.save();
        ctx.translate(sb.x, sb.y);
        ctx.scale(1, sb.ry / sb.rx);
        const grad = ctx.createRadialGradient(0, 0, sb.rx * 0.1, 0, 0, sb.rx);
        grad.addColorStop(0, `rgba(248, 250, 252, ${sb.a})`);
        grad.addColorStop(0.65, `rgba(226, 232, 240, ${(sb.a * 0.5).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, sb.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    if (nightF > 0.02) {
      ctx.fillStyle = `rgba(6, 14, 34, ${(nightF * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // 3. 1.0 遊戏聚光灯遮罩（悬停、选中或滑杆连动时柔和压暗周围）
    const activeFocusId = hoveredZoneId || (selectedZoneId !== 'ALL' ? selectedZoneId : null);
    if (activeFocusId || highlightedZones.size > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);

      ZONES_REGIONS.forEach((z) => {
        const keepLit = activeFocusId
          ? (z.id === activeFocusId || z.id === selectedZoneId)
          : highlightedZones.has(z.id);
        if (keepLit) {
          z.polygons.forEach((pts) => {
            pts.forEach(([x, y], idx) => {
              if (idx === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.closePath();
          });
        }
      });

      ctx.fillStyle = 'rgba(4, 9, 22, 0.44)';
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 4. 湖面波紋与「交大红」环校纯电巴士
    if (!prefersReducedMotion) {
      const lakeCenters = [
        { x: 256, y: 590, rx: 36, ry: 24 },
        { x: 616, y: 322, rx: 40, ry: 26 },
        { x: 1052, y: 545, rx: 20, ry: 38 }
      ];
      lakeCenters.forEach((lk, idx) => {
        const wave = (nowSec * 0.5 + idx * 0.3) % 1;
        ctx.beginPath();
        ctx.ellipse(lk.x, lk.y, lk.rx * (0.35 + wave * 0.65), lk.ry * (0.35 + wave * 0.65), 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(224, 242, 254, ${(0.42 * (1 - wave)).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      buses.forEach((bus) => {
        bus.t = (bus.t + bus.speed) % 1;
        const segs = BUS_ROUTE.length;
        const scaled = bus.t * segs;
        const idx = Math.floor(scaled);
        const frac = scaled - idx;
        const p0 = BUS_ROUTE[idx];
        const p1 = BUS_ROUTE[(idx + 1) % segs];
        const bx = p0.x + (p1.x - p0.x) * frac;
        const by = p0.y + (p1.y - p0.y) * frac;

        ctx.fillStyle = '#dc2626';
        roundRectPath(ctx, bx - 8.5, by - 4.5, 17, 9, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }

    // 5. 建筑分区专属色发光选框与四角战术瞄准框（仅互动时浮现，无常驻杂乱虚线框）
    ZONES_REGIONS.forEach((z) => {
      const zr = sim.zoneResults[z.id];
      const anim = zoneAnim[z.id];
      const isHovered = hoveredZoneId === z.id;
      const isSelected = selectedZoneId === z.id;
      const isSliderLit = highlightedZones.has(z.id);

      const targetAlpha = isSelected ? 1.0 : (isHovered ? 0.88 : (isSliderLit ? 0.74 : 0.0));
      anim.focusAlpha = prefersReducedMotion ? targetAlpha : anim.focusAlpha + (targetAlpha - anim.focusAlpha) * 0.22;

      const curKw = zr.adjKw[hIdx];
      const peakKw = Math.max(...zr.baseKw, 500);
      anim.displayKw = prefersReducedMotion ? curKw : anim.displayKw + (curKw - anim.displayKw) * 0.22;
      anim.loadRatio = prefersReducedMotion ? Math.min(1, curKw / peakKw) : anim.loadRatio + (Math.min(1, curKw / peakKw) - anim.loadRatio) * 0.2;

      if (anim.focusAlpha > 0.02) {
        const a = anim.focusAlpha;
        const zCol = zr.color || VPP_CYAN;

        z.polygons.forEach((pts) => {
          ctx.save();
          tracePolygon(ctx, pts);
          ctx.fillStyle = hexToRgba(zCol, (0.21 * a).toFixed(3));
          ctx.fill();

          ctx.strokeStyle = hexToRgba(zCol, Math.min(1, a * 1.1).toFixed(2));
          ctx.lineWidth = isSelected ? 3.5 : 2.6;
          ctx.stroke();

          if (isSelected) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }
          ctx.restore();

          const pulse = prefersReducedMotion ? 2 : Math.sin(nowSec * 5.0) * 2.5;
          drawCornerBrackets(ctx, pts, hexToRgba(zCol, a.toFixed(2)), 3 + pulse, isSelected ? 3.0 : 2.4);
        });
      }
    });

    // 6. 1.0 深色战术玻璃铭牌 ＋ 3.0 呼吸脉冲「＋」号可交互角标
    const pulseWave = prefersReducedMotion ? 0.4 : (Math.sin(nowSec * 2.8) + 1) / 2;

    ZONES_REGIONS.forEach((z) => {
      const zr = sim.zoneResults[z.id];
      const anim = zoneAnim[z.id];
      const isHovered = hoveredZoneId === z.id;
      const isSelected = selectedZoneId === z.id;
      const diff = zr.adjKw[hIdx] - zr.baseKw[hIdx];
      const zCol = zr.color || VPP_CYAN;

      const pillW = 166;
      const pillH = 30;
      const lift = isSelected ? 4 : (isHovered ? 2.5 : 0);
      const px = z.badgePos.x - pillW / 2;
      const py = z.badgePos.y - pillH / 2 - lift;
      const plusCx = px + pillW - 14;
      const plusCy = py + 13.5;

      ctx.save();

      // 「＋」角标微妙呼吸脉冲光圈
      if (!isSelected && !prefersReducedMotion) {
        const ringR = 9 + pulseWave * 5.5;
        ctx.beginPath();
        ctx.arc(plusCx, plusCy, ringR, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(zCol, (0.30 * (1 - pulseWave * 0.65)).toFixed(2));
        ctx.fill();
      }

      // 投影底层
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      roundRectPath(ctx, px, py + 2.5, pillW, pillH, 9);
      ctx.fill();

      // 1.0 经典深邃蓝黑铭牌主体
      ctx.fillStyle = isSelected ? 'rgba(18, 28, 50, 0.98)' : 'rgba(8, 13, 26, 0.91)';
      roundRectPath(ctx, px, py, pillW, pillH, 9);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#ffffff' : (isHovered ? zCol : hexToRgba(zCol, 0.72));
      ctx.lineWidth = isSelected ? 2.2 : (isHovered ? 2.0 : 1.4);
      ctx.stroke();

      // 1.0 经典底部迷你负荷进度条
      ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
      ctx.fillRect(px + 9, py + 23.5, pillW - 32, 3);
      ctx.fillStyle = zCol;
      ctx.fillRect(px + 9, py + 23.5, Math.max(8, (pillW - 32) * anim.loadRatio), 3);

      // 左侧状态语义色圆点（绿=削峰、橙=蓄能、紫=红线）
      const dotCol = z.id === 'medical_lab'
        ? '#c084fc'
        : (diff < -35 ? DATA_GREEN : (diff > 35 ? DATA_ORANGE : zCol));
      ctx.beginPath();
      ctx.arc(px + 12, py + 13.5, 4.0, 0, Math.PI * 2);
      ctx.fillStyle = dotCol;
      ctx.fill();

      // 建筑名称（支持简体中文 / English 实时切换）
      const mapLabel = (lang === 'en' && window.SJTU_I18N && window.SJTU_I18N.zonesEn[z.id])
        ? window.SJTU_I18N.zonesEn[z.id].mapLabel
        : z.label;
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10.8px "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(mapLabel, px + 20, py + 17);

      // 实时功率简读
      const kwVal = Math.round(anim.displayKw);
      const pwrText = kwVal >= 1000 ? `${(kwVal / 1000).toFixed(1)}M` : `${kwVal}k`;
      ctx.fillStyle = diff < -35 ? DATA_GREEN : (diff > 35 ? DATA_ORANGE : '#e2e8f0');
      ctx.font = '800 10.5px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(pwrText, px + pillW - 27, py + 17);

      // 右侧「＋」交互圆形角标
      ctx.beginPath();
      ctx.arc(plusCx, plusCy, 8, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? SJTU_RED : (isHovered ? zCol : hexToRgba(zCol, 0.24));
      ctx.fill();

      ctx.fillStyle = isSelected ? '#ffffff' : (isHovered ? '#060c18' : '#f8fafc');
      ctx.font = '800 12px Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isSelected ? '✓' : '+', plusCx, plusCy + 4.2);

      ctx.restore();
    });

    // 7. 强化版四季微气候特效（12–2月明显漫天白雪、10–11月金秋落叶、6–9月湖系冷岛水雾）
    if (!prefersReducedMotion) {
      weatherParticles.forEach((sp) => {
        if (visualTheme === 'winter_snow') {
          sp.x += sp.vx + Math.sin(nowSec * 1.4 + sp.phase) * 0.55;
          sp.y += sp.vy;
          if (sp.x > LOGICAL_W) sp.x = 0;
          if (sp.x < 0) sp.x = LOGICAL_W;
          if (sp.y > LOGICAL_H) { sp.y = -8; sp.x = Math.random() * LOGICAL_W; }

          if (sp.crystal) {
            drawSnowCrystal(ctx, sp.x, sp.y, sp.radius * 1.35, nowSec * 0.85 + sp.phase, sp.alpha);
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.radius * 0.85, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${sp.alpha.toFixed(2)})`;
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 6;
            ctx.fill();
            ctx.restore();
          }
        } else if (visualTheme === 'autumn_leaves' && sp.alpha > 0.65) {
          sp.x += 0.38 + Math.sin(nowSec * 1.6 + sp.phase) * 0.35;
          sp.y += sp.vy * 0.62;
          if (sp.x > LOGICAL_W) sp.x = 0;
          if (sp.y > LOGICAL_H) sp.y = -6;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(nowSec * 1.5 + sp.phase);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.86)';
          ctx.beginPath();
          ctx.ellipse(0, 0, sp.radius * 1.15, sp.radius * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (visualTheme === 'summer_heat' && (policies.lake_microclimate || 0) > 0 && sp.crystal) {
          sp.y -= sp.vy * 0.36;
          if (sp.y < 0) sp.y = LOGICAL_H;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.radius * 0.65, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.32)';
          ctx.fill();
        }
      });
    }

    ctx.restore();
  }

  function hitTestZone(clientX, clientY) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const lx = (cx - viewTransform.ox) / viewTransform.scale;
    const ly = (cy - viewTransform.oy) / viewTransform.scale;
    if (lx < 0 || lx > LOGICAL_W || ly < 0 || ly > LOGICAL_H) return null;

    for (let i = ZONES_REGIONS.length - 1; i >= 0; i--) {
      const z = ZONES_REGIONS[i];
      if (Math.abs(lx - z.badgePos.x) <= 85 && Math.abs(ly - z.badgePos.y) <= 17) {
        return z.id;
      }
    }

    const priorityOrder = ['canteen', 'library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm', 'sports', 'medical_lab', 'ecology'];
    for (const zid of priorityOrder) {
      const z = ZONES_REGIONS.find((item) => item.id === zid);
      if (!z) continue;
      for (const pts of z.polygons) {
        if (pointInPolygon(lx, ly, pts)) {
          return z.id;
        }
      }
    }
    return null;
  }

  function init(canvasEl, imgSrc, cb) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    callbacks = cb || {};

    baseImg = new Image();
    baseImg.onload = () => { imgLoaded = true; };
    baseImg.src = imgSrc;

    initState();

    canvas.addEventListener('mousemove', (e) => {
      const hit = hitTestZone(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit !== hoveredZoneId) {
        hoveredZoneId = hit;
        if (callbacks.onHoverZone) callbacks.onHoverZone(hit, e);
      } else if (hit && callbacks.onMoveZone) {
        callbacks.onMoveZone(hit, e);
      }
    });

    canvas.addEventListener('mouseleave', () => {
      if (hoveredZoneId !== null) {
        hoveredZoneId = null;
        if (callbacks.onHoverZone) callbacks.onHoverZone(null, null);
      }
    });

    canvas.addEventListener('click', (e) => {
      const hit = hitTestZone(e.clientX, e.clientY);
      if (callbacks.onSelectZone) {
        callbacks.onSelectZone(hit || 'ALL');
      }
    });

    requestAnimationFrame(renderFrame);
  }

  function syncState(next) {
    if (next.sim) sim = next.sim;
    if (typeof next.hour === 'number') targetHour = next.hour;
    if (next.visualTheme) visualTheme = next.visualTheme;
    if (next.policies) policies = next.policies;
    if (next.lang) lang = next.lang;
    if (next.selectedZoneId) selectedZoneId = next.selectedZoneId;
  }

  function highlightAffectedZones(zoneIds) {
    highlightedZones = new Set(zoneIds || []);
  }

  return {
    init,
    syncState,
    highlightAffectedZones
  };
})();
