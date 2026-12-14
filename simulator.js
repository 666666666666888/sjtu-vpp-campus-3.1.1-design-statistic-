// 上海交大 SJTU-VPP 3.1.1 真实物理量级与财务闭环计算引擎（1～12 月独立模拟 ＋ 真实逐月累加全年账本）
// 核心物理与经济闭环校准：
// 1. “现状基线”下新增政策减碳严格为 0.0 吨（既有园林自然碳汇 ~687 吨/年单列，绝不混入新增政策减碳）。
// 2. 宿舍碳币 100% 账本闭环：严格对齐上海高峰时段（不含 21:00 平段），全年 22 天 VPP 响应日按 ¥2.0/度发放、343 天日常高峰按 ¥0.4/度发放，全年实发碳币与硬件 O&M 运维费全额从校方年净收益中扣除。
// 3. 光伏遮阳车棚（满配 600 kWp / 260 万元）独立计入光伏发电 pvKw，与屋顶光伏解耦；电瓶车移峰能量 100% 守恒；冷库蓄冷计入 6% 真实热力学冷损；夏季蓄热/换电避开 12–13 时午尖峰。

window.SJTUSimulator = (function () {
  function buildZoneMonthBaseKw(zone, mc) {
    const mIdx = mc.month - 1;
    const mFactor = zone.monthlyFactors[mIdx];

    if (mc.baseCurveMode === 'winter') {
      return zone.winterBaseKw.map((v) => Math.round(v * mFactor));
    }
    if (mc.baseCurveMode === 'summer') {
      return zone.summerBaseKw.map((v) => Math.round(v * mFactor));
    }

    const hvacStripRatio = {
      east_teach: 0.72,
      west_teach: 0.74,
      library: 0.73,
      east_dorm: 0.68,
      west_dorm: 0.68,
      canteen: 0.86,
      sports: 0.82,
      ecology: 0.92,
      medical_lab: 0.86
    }[zone.id] || 0.78;

    return zone.winterBaseKw.map((wVal, h) => {
      const sVal = zone.summerBaseKw[h];
      const avg = (wVal * 0.5 + sVal * 0.5) * hvacStripRatio;
      return Math.round(avg * mFactor);
    });
  }

  function simulateSingleMonth(mIdx, policies, dormRegimeId) {
    const D = window.SJTU_DATA;
    const mc = D.monthConfigs[mIdx];
    const tp = D.tariffProfiles[mc.tariffKey];
    const p = policies;
    const regime = D.dormRegimes[dormRegimeId];

    const heatF = mc.heatingFactor;       // 仅 12, 1, 2 月 > 0
    const coolF = mc.coolingFactor;       // 仅 6, 7, 8, 9 月 > 0
    const coldIslF = mc.coldIslandFactor; // 仅 6, 7, 8, 9 月 > 0
    const actF = mc.activityScale;

    const zoneResults = {};
    const baseTotalKw = new Array(24).fill(0);
    const adjGrossLoadKw = new Array(24).fill(0);

    // 仅统计「新增政策减碳量 (kgCO2/日)」，基线全 0 时严格等于 0！
    const carbonSavedByPillarKg = {
      energy: 0,
      building: 0,
      transport: 0,
      ecology: 0
    };

    let dormPeakSavedKwh = 0;

    // 预计算电瓶车晚间移至光伏遮阳车棚的严格守恒电量（按东西区住宿权重与月度活跃度精确汇总）
    const campusRawEveningCharge = { 17: 265, 18: 560, 19: 670, 20: 595, 21: 390, 22: 200 }; // 合计 2,680 kWh/日
    const campusRawEveningKwh = 2680;
    const carportShareRaw = (p.pv_carport / 100) * 0.42 * mc.pvScale;
    const swapShareRaw = (p.battery_swap / 100) * 0.38;
    const remainingShareRaw = Math.max(0, 1 - carportShareRaw - swapShareRaw);
    const nightShiftShareRaw = remainingShareRaw * (p.ebike_night / 100);
    const totalEbikeMovedRatio = Math.min(0.95, carportShareRaw + swapShareRaw + nightShiftShareRaw);
    const ebikeScaleNorm = (carportShareRaw + swapShareRaw + nightShiftShareRaw) > 0
      ? totalEbikeMovedRatio / (carportShareRaw + swapShareRaw + nightShiftShareRaw)
      : 0;
    const effCarportShare = carportShareRaw * ebikeScaleNorm;
    const effSwapShare = swapShareRaw * ebikeScaleNorm;
    const effNightShare = nightShiftShareRaw * ebikeScaleNorm;

    const eastDormMf = D.zones.find((z) => z.id === 'east_dorm').monthlyFactors[mIdx];
    const westDormMf = D.zones.find((z) => z.id === 'west_dorm').monthlyFactors[mIdx];
    const campusDormWeightedMf = 0.38 * eastDormMf + 0.62 * westDormMf;
    const exactCarportMovedKwh = campusRawEveningKwh * campusDormWeightedMf * effCarportShare;

    D.zones.forEach((zone) => {
      const base = buildZoneMonthBaseKw(zone, mc);
      const adj = base.slice();
      const activeTags = [];
      let zonePolicyElecCarbonKg = 0;

      for (let h = 0; h < 24; h++) {
        baseTotalKw[h] += base[h];
      }

      // ==========================================================
      // 1. 【低碳建筑体系】
      // ==========================================================
      // (1a) 课表联动晚自习动态并楼
      if ((zone.id === 'east_teach' || zone.id === 'west_teach') && p.class_merge > 0) {
        const ratio = p.class_merge / 100;
        const factor = (zone.id === 'east_teach' ? 0.50 : 0.33) * (mc.month === 2 ? 0.35 : (mc.month === 8 ? 0.55 : 1.0));
        [18, 19, 20, 21, 22].forEach((h) => {
          const cut = base[h] * ratio * factor;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`晚自习并楼 (${mc.name})`);
      }

      // (1b) 108栋宿舍（30.9万㎡）太阳能＋热泵水箱错峰蓄热（热力学 COP 分季校准 + 夏季避开 12–13 时午尖峰）
      if ((zone.id === 'east_dorm' || zone.id === 'west_dorm') && p.dorm_water > 0) {
        const ratio = p.dorm_water / 100;
        const scale = (zone.id === 'west_dorm' ? 1.62 : 1.0) * zone.monthlyFactors[mIdx];
        const seasonWaterNeed = heatF > 0 ? 640 : (coolF > 0 ? 300 : 450);
        const nightWaterKw = seasonWaterNeed * scale;
        const copShiftRatio = heatF > 0 ? 0.74 : (coolF > 0 ? 0.90 : 0.82);

        [20, 21, 22, 23].forEach((h) => {
          const cut = nightWaterKw * ratio;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });

        const chargeHours = coolF > 0 ? [15, 16, 17] : [12, 13, 14, 15];
        const totalChargeKwh = nightWaterKw * 4 * copShiftRatio * ratio;
        const perHourAdd = totalChargeKwh / chargeHours.length;
        chargeHours.forEach((h) => {
          adj[h] += perHourAdd;
          const cKg = -perHourAdd * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(coolF > 0 ? `热泵平段蓄热(15–17时)` : `热泵午间高COP蓄热`);
      }

      // (1d) 致远泳池水体蓄热＋气膜馆变压 ＆ 食堂冷库错峰蓄冷（含真实 6% 冷损，夏季错峰排班避开 12–13 时午尖峰与 16 时叠加）
      if (zone.id === 'sports' && p.pool_coldchain > 0) {
        const ratio = p.pool_coldchain / 100;
        const mScale = zone.monthlyFactors[mIdx];
        const poolHeatBase = heatF > 0 ? 440 : (coolF > 0 ? 260 : 350);
        const poolCopRatio = heatF > 0 ? 0.86 : (coolF > 0 ? 0.96 : 0.91);
        // 冬春午间光伏期蓄热 [11–14时]；盛夏避开午尖峰且不与宿舍/冷库在 16 时扎堆，改在清晨低谷平段 [5, 6, 7] + 15 时蓄热
        const poolChargeHours = coolF > 0 ? [5, 6, 7, 15] : [11, 12, 13, 14];
        const totalPoolChargeKwh = poolHeatBase * 4 * poolCopRatio * ratio * mScale;
        const poolPerHourAdd = totalPoolChargeKwh / poolChargeHours.length;

        poolChargeHours.forEach((h) => {
          adj[h] += poolPerHourAdd;
          const cKg = -poolPerHourAdd * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [17, 18, 19, 20].forEach((h) => {
          const cut = poolHeatBase * ratio * mScale;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [22, 23, 0, 1, 2, 3, 4, 5, 6, 7].forEach((h) => {
          const cut = 140 * ratio * mScale;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`泳池错峰蓄热＋气膜变压`);
      }

      if (zone.id === 'canteen' && p.pool_coldchain > 0) {
        const ratio = p.pool_coldchain / 100;
        const coldScale = (coolF > 0 ? 1.15 : (heatF > 0 ? 0.78 : 0.95)) * zone.monthlyFactors[mIdx];
        const peakCutPerH = 280 * ratio * coldScale;
        // 严格遵循热力学第二定律：冷库提前预冷存在约 6% 传热冷损（15–16 时全季均为平段电价 ¥0.66）
        const preCoolPerH = (peakCutPerH * 3 * 1.06) / 2;
        [15, 16].forEach((h) => {
          adj[h] += preCoolPerH;
          const cKg = -preCoolPerH * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [18, 19, 20].forEach((h) => {
          adj[h] -= peakCutPerH;
          const cKg = peakCutPerH * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`后厨冷库平段蓄冷`);
      }

      // (1e) 宿舍「个人碳账户」vs「强制拉闸」——严格对齐上海分时高峰时段 tp.peakHours（不再误含 21:00 平段！）
      if ((zone.id === 'east_dorm' || zone.id === 'west_dorm') && regime.peakCutRatio > 0) {
        const seasonCutWeight = (heatF > 0 || coolF > 0) ? 1.0 : 0.42;
        const targetHours = tp.peakHours;
        targetHours.forEach((h) => {
          const cut = base[h] * regime.peakCutRatio * seasonCutWeight;
          adj[h] -= cut;
          dormPeakSavedKwh += cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(dormRegimeId === 'vpp_coin' ? '🌟 交我办碳币响应' : '⚠️ 强制拉闸限功率');
      }

      // ==========================================================
      // 2. 【低碳交通体系】5,751 辆电瓶车（严格能量守恒移峰）＋ 600 kWp 光伏车棚 ＋ 教工 EV / 纯电校巴 V2G
      // ==========================================================
      if (zone.id === 'east_dorm' || zone.id === 'west_dorm') {
        const share = (zone.id === 'west_dorm' ? 0.62 : 0.38) * zone.monthlyFactors[mIdx];

        if (totalEbikeMovedRatio > 0) {
          let movedEnergyKwh = 0;
          Object.entries(campusRawEveningCharge).forEach(([hStr, kw]) => {
            const h = Number(hStr);
            const cut = kw * share * totalEbikeMovedRatio;
            adj[h] -= cut;
            movedEnergyKwh += cut;
            const cKg = cut * tp.marginalCarbon[h];
            carbonSavedByPillarKg.transport += cKg;
            zonePolicyElecCarbonKg += cKg;
          });

          // 消除整夜浮充待机损耗（约 6% 无效电耗）
          [23, 0, 1, 2, 3, 4].forEach((h) => {
            const floatSave = 28 * share * totalEbikeMovedRatio;
            adj[h] -= floatSave;
            const cKg = floatSave * tp.marginalCarbon[h];
            carbonSavedByPillarKg.transport += cKg;
            zonePolicyElecCarbonKg += cKg;
          });

          if (effNightShare > 0) {
            const nightEnergy = movedEnergyKwh * (effNightShare / totalEbikeMovedRatio);
            const perHourAdd = nightEnergy / 4;
            [1, 2, 3, 4].forEach((h) => {
              adj[h] += perHourAdd;
              const cKg = -perHourAdd * tp.marginalCarbon[h];
              carbonSavedByPillarKg.transport += cKg;
              zonePolicyElecCarbonKg += cKg;
            });
            activeTags.push(`5751辆电瓶车凌晨充电`);
          }

          if (effSwapShare > 0) {
            const swapEnergy = movedEnergyKwh * (effSwapShare / totalEbikeMovedRatio);
            if (coolF > 0) {
              // 夏季换电柜备用电池在凌晨低谷 [1–5时] 满充（电价 ¥0.28 且无热损耗），彻底避开日间空调高峰
              [1, 2, 3, 4, 5].forEach((h) => {
                const add = swapEnergy / 5;
                adj[h] += add;
                const cKg = -add * tp.marginalCarbon[h];
                carbonSavedByPillarKg.transport += cKg;
                zonePolicyElecCarbonKg += cKg;
              });
            } else {
              [11, 12, 13].forEach((h) => {
                const add = (swapEnergy * 0.65) / 3;
                adj[h] += add;
                const cKg = -add * tp.marginalCarbon[h];
                carbonSavedByPillarKg.transport += cKg;
                zonePolicyElecCarbonKg += cKg;
              });
              [2, 3].forEach((h) => {
                const add = (swapEnergy * 0.35) / 2;
                adj[h] += add;
                const cKg = -add * tp.marginalCarbon[h];
                carbonSavedByPillarKg.transport += cKg;
                zonePolicyElecCarbonKg += cKg;
              });
            }
            activeTags.push(`共享换电柜错峰储电`);
          }
        }
      }

      // 行政办公区教职工电动汽车（EV）停车场 ＋ 纯电校巴车队 V2G 尖峰反向放电（满额约 420 kW，度夏/度冬尖峰月执行）
      if (zone.id === 'west_teach' && p.battery_swap > 0 && (heatF > 0 || coolF > 0)) {
        const v2gKw = 420 * (p.battery_swap / 80) * actF;
        const v2gHours = mc.tariffKey === 'summer_critical' ? [12, 13] : [19, 20];
        const rechargeHours = mc.tariffKey === 'summer_critical' ? [15, 16] : [13, 14];
        v2gHours.forEach((h) => {
          adj[h] -= v2gKw;
          const cKg = v2gKw * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        rechargeHours.forEach((h) => {
          adj[h] += v2gKw * 1.07;
          const cKg = -v2gKw * 1.07 * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`教工 EV＋纯电校巴 V2G`);
      }

      // 东中院 & 食堂外光伏遮阳车棚午间补电落点（100% 严格能量守恒承接宿舍分流电量）
      if ((zone.id === 'east_teach' || zone.id === 'canteen') && exactCarportMovedKwh > 0) {
        const zoneCarportShare = zone.id === 'east_teach' ? 0.60 : 0.40;
        const carportAdd = (exactCarportMovedKwh * zoneCarportShare) / 4;
        [11, 12, 13, 14].forEach((h) => {
          adj[h] += carportAdd;
          const cKg = -carportAdd * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`光伏车棚午间直充`);
      }

      // ==========================================================
      // 3. 【低碳能源体系】分月余热回收 ＋ 思源湖水源热泵
      // ==========================================================
      if (p.waste_heat > 0) {
        const ratio = p.waste_heat / 100;
        if (zone.id === 'library' && heatF > 0) {
          for (let h = 7; h <= 21; h++) {
            const save = 310 * ratio * heatF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`机房余热供主图暖气 (12–2月)`);
        }
        if (zone.id === 'east_dorm') {
          const waterHeatSave = (heatF > 0 ? 190 : (coolF > 0 ? 90 : 135)) * zone.monthlyFactors[mIdx];
          for (let h = 11; h <= 22; h++) {
            const save = waterHeatSave * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`机房余热预热洗澡水`);
        }
        if (zone.id === 'canteen') {
          const dishSave = 220 * zone.monthlyFactors[mIdx];
          [7, 8, 11, 12, 13, 17, 18, 19].forEach((h) => {
            const save = dishSave * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          activeTags.push(`冷库冷凝排热烧洗碗水`);
        }
        if (zone.id === 'medical_lab') {
          for (let h = 0; h < 24; h++) {
            const save = 180 * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`🔒红线保供＋机房余热降PUE`);
        }
      } else if (zone.id === 'medical_lab') {
        activeTags.push(`🔒24H医疗与实验红线锁定`);
      }

      const hvacSeasonWeight = Math.max(heatF, coolF);
      if (p.lake_biogas > 0 && hvacSeasonWeight > 0 && (zone.id === 'library' || zone.id === 'west_teach' || zone.id === 'canteen')) {
        const ratio = p.lake_biogas / 100;
        for (let h = 8; h <= 21; h++) {
          const save = base[h] * 0.13 * ratio * hvacSeasonWeight;
          adj[h] -= save;
          const cKg = save * tp.marginalCarbon[h];
          carbonSavedByPillarKg.energy += cKg;
          zonePolicyElecCarbonKg += cKg;
        }
        activeTags.push(`思源湖水源热泵${heatF > 0 ? '供暖' : '供冷'}`);
      }

      // ==========================================================
      // 4. 【低碳生态体系】6–9 月冷岛降温 ＋ 中水回用 ＋ 暗夜护鸟路灯
      // ==========================================================
      if (p.lake_microclimate > 0) {
        const ratio = p.lake_microclimate / 100;
        if (coldIslF > 0 && ['library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm', 'canteen'].includes(zone.id)) {
          for (let h = 10; h <= 21; h++) {
            const save = base[h] * 0.065 * ratio * coldIslF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.ecology += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          if (zone.id === 'library' || zone.id === 'east_teach') {
            activeTags.push(`湖系冷岛降温省冷气 (6–9月)`);
          }
        }
        if (zone.id === 'ecology') {
          for (let h = 0; h < 24; h++) {
            const save = 38 * ratio * actF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.ecology += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`海绵中水湿地回用`);
        }
      }

      if (zone.id === 'ecology' && p.dark_sky_recycle > 0) {
        const ratio = p.dark_sky_recycle / 100;
        [17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6].forEach((h) => {
          const factor = (h >= 0 && h <= 5) ? 0.68 : 0.48;
          const save = base[h] * factor * ratio;
          adj[h] -= save;
          const cKg = save * tp.marginalCarbon[h];
          carbonSavedByPillarKg.ecology += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`暗夜护鸟微光光伏路灯`);
      }

      if (zone.id === 'ecology' && p.fallen_leaves > 0 && mc.biocharAnnualShare > 0) {
        activeTags.push(`秋冬落叶生物炭固碳季`);
      }

      for (let h = 0; h < 24; h++) {
        adj[h] = Math.max(Math.round(base[h] * 0.18), Math.round(adj[h]));
        adjGrossLoadKw[h] += adj[h];
      }

      const baseDayKwh = base.reduce((a, b) => a + b, 0);
      const adjDayKwh = adj.reduce((a, b) => a + b, 0);

      let zoneBaseBill = 0;
      let zoneAdjBill = 0;
      for (let h = 0; h < 24; h++) {
        zoneBaseBill += base[h] * tp.tariff[h];
        zoneAdjBill += adj[h] * tp.tariff[h];
      }

      zoneResults[zone.id] = {
        ...zone,
        baseKw: base,
        adjKw: adj,
        baseDayKwh,
        adjDayKwh,
        diffDayKwh: adjDayKwh - baseDayKwh,
        dayElecCarbonSavedKg: zonePolicyElecCarbonKg,
        dayBillSavedYuan: zoneBaseBill - zoneAdjBill,
        activeTags
      };
    });

    // ==========================================================
    // 5. 本地绿电供给（9.6 MWp 屋顶光电 + 0.60 MWp 光伏遮阳车棚独立发电 + 12.5吨/日食堂厨余沼气 CHP ~135 kW）
    // ==========================================================
    const pvTemplateArr = D.pvTemplates[mc.pvTemplate];
    const rooftopPvKw = new Array(24).fill(0);
    const carportPvKw = new Array(24).fill(0);
    const pvKw = new Array(24).fill(0);
    const biogasKw = new Array(24).fill(0);
    const netGridKw = new Array(24).fill(0);
    const canteenFactor = D.zones.find((z) => z.id === 'canteen').monthlyFactors[mIdx];

    for (let h = 0; h < 24; h++) {
      rooftopPvKw[h] = Math.round(pvTemplateArr[h] * mc.pvScale * (p.rooftop_pv / 100));
      // 满配 60% = 600 kWp (0.60 MWp) 光伏车棚，与屋顶光伏独立解耦，按上海 ~1,120 利用小时校准
      carportPvKw[h] = Math.round(pvTemplateArr[h] * (0.60 / 9.6) * mc.pvScale * (p.pv_carport / 60));
      pvKw[h] = rooftopPvKw[h] + carportPvKw[h];
      // 真实物理校准：日均 12.5 吨厨余 → 白天 135 kW、夜间 85 kW（满载日发电约 2,785 kWh）
      biogasKw[h] = Math.round(((h >= 6 && h <= 22) ? 135 : 85) * canteenFactor * (p.lake_biogas / 100));

      carbonSavedByPillarKg.energy += (rooftopPvKw[h] + biogasKw[h]) * tp.marginalCarbon[h];
      carbonSavedByPillarKg.transport += carportPvKw[h] * tp.marginalCarbon[h];
      netGridKw[h] = Math.max(0, Math.round(adjGrossLoadKw[h] - pvKw[h] - biogasKw[h]));
    }

    const baseTotalDayKwh = baseTotalKw.reduce((a, b) => a + b, 0);
    const netTotalDayKwh = netGridKw.reduce((a, b) => a + b, 0);
    const greenGenDayKwh = pvKw.reduce((a, b) => a + b, 0) + biogasKw.reduce((a, b) => a + b, 0);
    const carportPvDayKwh = carportPvKw.reduce((a, b) => a + b, 0);

    const basePeakKw = Math.max(...baseTotalKw);
    const basePeakHour = baseTotalKw.indexOf(basePeakKw);
    const netPeakKw = Math.max(...netGridKw);
    const netPeakHour = netGridKw.indexOf(netPeakKw);
    const peakWindowShavedKwList = tp.peakHours.map((h) => Math.max(0, baseTotalKw[h] - netGridKw[h]));
    const avgPeakWindowShavedKw = peakWindowShavedKwList.reduce((a, b) => a + b, 0) / tp.peakHours.length;
    const maxPeakShavedKw = Math.max(0, basePeakKw - netPeakKw);

    let baseBillYuan = 0;
    let netBillYuan = 0;
    let baseDynamicCarbonKg = 0;
    let netDynamicCarbonKg = 0;

    for (let h = 0; h < 24; h++) {
      baseBillYuan += baseTotalKw[h] * tp.tariff[h];
      netBillYuan += netGridKw[h] * tp.tariff[h];
      baseDynamicCarbonKg += baseTotalKw[h] * tp.marginalCarbon[h];
      netDynamicCarbonKg += netGridKw[h] * tp.marginalCarbon[h];
    }

    const dailyBillSavedYuan = baseBillYuan - netBillYuan;
    const peakWindowSavedKwh = peakWindowShavedKwList.reduce((a, b) => a + b, 0);
    const vppResponseDaySubsidyYuan = mc.vppResponseDays > 0 ? peakWindowSavedKwh * 3.0 : 0;

    // ==========================================================
    // 6. 生态与 Scope 3 非电力项（真实物理量级校准 + 基线净化！）
    // ==========================================================
    // 1) 秋冬落叶生物炭：约 320 吨干落叶 → 满额全年固碳 260,000 kg (260 吨 CO2)，集中于 11月(45%) 与 12月(55%)
    const monthTotalBiocharKg = 260000 * (p.fallen_leaves / 100) * mc.biocharAnnualShare;
    const biocharDailyKg = Math.round(monthTotalBiocharKg / mc.days);

    // 2) 校园既有林木湿地自然碳汇底盘（全年约 680 吨，单独列出供参考，绝不混入「新增政策减碳」！）
    const sinkSeasonScale = mc.baseCurveMode === 'summer' ? 1.32 : (mc.baseCurveMode === 'mild' ? 1.04 : 0.55);
    const existingNaturalSinkDailyKg = Math.round(1860 * sinkSeasonScale);

    // 3) 驿站快递纸箱瓶罐回收（平日满参与 2,100 kg/日，11月双11 +35%）+ 中水回用省市政水务电碳排 (820 kg/日)
    const novBoost = mc.month === 11 ? 1.35 : 1.0;
    const recycleOnlyDailyKg = Math.round(2100 * actF * novBoost * (p.dark_sky_recycle / 100));
    const greywaterCarbonDailyKg = Math.round(820 * actF * (p.lake_microclimate / 100));
    const recycleScope3DailyKg = recycleOnlyDailyKg + greywaterCarbonDailyKg;

    // 注意：此处只加「新增政策产生」的生物炭与回收中水减碳，不加既有自然碳汇！
    carbonSavedByPillarKg.ecology += biocharDailyKg + recycleScope3DailyKg;

    zoneResults.ecology.dayNonElecCarbonKg = biocharDailyKg + greywaterCarbonDailyKg;
    zoneResults.west_dorm.dayNonElecCarbonKg = Math.round(recycleOnlyDailyKg * 0.62);
    zoneResults.east_dorm.dayNonElecCarbonKg = Math.round(recycleOnlyDailyKg * 0.38);

    const dynamicElecCarbonSavedKg = baseDynamicCarbonKg - netDynamicCarbonKg;
    const staticElecCarbonSavedKg = (baseTotalDayKwh - netTotalDayKwh) * D.staticCarbonFactor;
    const totalPolicyCarbonSavedKg = dynamicElecCarbonSavedKg + biocharDailyKg + recycleScope3DailyKg;

    // 宿舍“交我办·个人碳账户”奖金池（100% 财务闭环双轨发放：22 天 VPP 响应日 ¥2.0/度，343 天日常高峰 ¥0.4/度）
    const isVppCoinActive = dormRegimeId === 'vpp_coin';
    const vppDayDormBonusYuan = isVppCoinActive ? Math.round(dormPeakSavedKwh * regime.vppDaySubsidyPerKwh) : 0;
    const normalDayDormBonusYuan = isVppCoinActive ? Math.round(dormPeakSavedKwh * regime.normalDaySubsidyPerKwh) : 0;
    const dormSelfBillSavedYuan = Math.round(dormPeakSavedKwh * 0.6);
    // 外部专款专用生态激励基金（校外临停燃油车生态费 + 驿站回收变现，自收自支，不占用校方电费财政）
    const gateEcoFeeDailyYuan = isVppCoinActive ? Math.round(1600 * actF * (p.dark_sky_recycle / 100)) : 0;
    const recycleCoinBonusYuan = isVppCoinActive ? Math.round(900 * actF * novBoost * (p.dark_sky_recycle / 100)) : 0;
    const externalPoolDailyYuan = gateEcoFeeDailyYuan + recycleCoinBonusYuan;

    const vppDayPoolDailyYuan = isVppCoinActive ? (vppDayDormBonusYuan + externalPoolDailyYuan) : 0;
    const normalDayPoolDailyYuan = isVppCoinActive ? (normalDayDormBonusYuan + externalPoolDailyYuan) : 0;
    const vppWeight = mc.vppResponseDays / mc.days;
    const dormVppBonusYuan = Math.round(vppDayDormBonusYuan * vppWeight + normalDayDormBonusYuan * (1 - vppWeight));
    const studentCarbonPoolDailyYuan = isVppCoinActive
      ? Math.round(vppDayPoolDailyYuan * vppWeight + normalDayPoolDailyYuan * (1 - vppWeight))
      : 0;

    let comfortScore = 88 + regime.comfortDelta;
    if (p.pv_carport >= 30) comfortScore += 2;
    if (p.battery_swap >= 30) comfortScore += 2;
    if (p.ebike_night >= 50) comfortScore += 1;
    if (p.lake_microclimate >= 50) comfortScore += 1;
    if (p.class_merge > 75) comfortScore -= 2;
    comfortScore = Math.max(32, Math.min(98, Math.round(comfortScore)));

    return {
      mc,
      tp,
      zoneResults,
      baseTotalKw,
      adjGrossLoadKw,
      pvKw,
      rooftopPvKw,
      carportPvKw,
      biogasKw,
      netGridKw,
      baseTotalDayKwh,
      netTotalDayKwh,
      greenGenDayKwh,
      carportPvDayKwh,
      basePeakKw,
      basePeakHour,
      netPeakKw,
      netPeakHour,
      maxPeakShavedKw,
      avgPeakWindowShavedKw,
      dailyBillSavedYuan,
      vppResponseDaySubsidyYuan,
      baseDynamicCarbonKg,
      dynamicElecCarbonSavedKg,
      staticElecCarbonSavedKg,
      biocharDailyKg,
      existingNaturalSinkDailyKg,
      recycleScope3DailyKg,
      totalPolicyCarbonSavedKg,
      comfortScore,
      carbonSavedByPillarKg,
      dormAccount: {
        dormPeakSavedKwh: Math.round(dormPeakSavedKwh),
        dormVppBonusYuan,
        vppDayDormBonusYuan,
        normalDayDormBonusYuan,
        dormSelfBillSavedYuan,
        gateEcoFeeDailyYuan,
        recycleCoinBonusYuan,
        vppDayPoolDailyYuan,
        normalDayPoolDailyYuan,
        studentCarbonPoolDailyYuan,
        chickenLegVouchers: Math.floor(studentCarbonPoolDailyYuan / 8),
        milkTeaVouchers: Math.floor(studentCarbonPoolDailyYuan / 12),
        freeShowerCounts: isVppCoinActive ? Math.floor((studentCarbonPoolDailyYuan + dormSelfBillSavedYuan) / 2.5) : 0,
        vppDayChickenVouchers: Math.floor(vppDayPoolDailyYuan / 8),
        regime
      }
    };
  }

  function run(state) {
    const D = window.SJTU_DATA;
    const p = state.policies;
    const viewedMonthIdx = Math.max(0, Math.min(11, (state.month || 12) - 1));

    const allMonths = [];
    for (let m = 0; m < 12; m++) {
      allMonths.push(simulateSingleMonth(m, p, state.dormRegime));
    }

    const campusMonthlyBaseMan = [];
    const campusMonthlyNetMan = [];
    const campusMonthlyGreenMan = [];

    let annualBaseKwh = 0;
    let annualNetKwh = 0;
    let annualGreenKwh = 0;
    let annualCarportPvKwh = 0;
    let annualBillSavedYuan = 0;
    let annualVppResponseGrossYuan = 0;
    let annualDormCoinPayoutYuan = 0;
    let annualBaseCarbonKg = 0;
    let annualPolicySavedCarbonKg = 0;
    let annualExistingSinkKg = 0;
    let annualBiocharKg = 0;
    let annualRecycleKg = 0;
    let peakSeasonVppCapSumKw = 0;
    let peakSeasonCount = 0;

    const annualPillarCarbonTons = { energy: 0, building: 0, transport: 0, ecology: 0 };

    const zoneAnnualMap = {};
    D.zones.forEach((z) => {
      zoneAnnualMap[z.id] = {
        monthlyBaseMan: [],
        monthlyAdjMan: [],
        yearBaseManKwh: 0,
        yearAdjManKwh: 0,
        yearCarbonKg: 0,
        yearBillYuan: 0
      };
    });

    for (let m = 0; m < 12; m++) {
      const ms = allMonths[m];
      const days = ms.mc.days;
      const vppDays = ms.mc.vppResponseDays;
      const normalDays = Math.max(0, days - vppDays);

      const mBaseMan = (ms.baseTotalDayKwh * days) / 10000;
      const mNetMan = (ms.netTotalDayKwh * days) / 10000;
      const mGreenMan = (ms.greenGenDayKwh * days) / 10000;

      campusMonthlyBaseMan.push(Number(mBaseMan.toFixed(1)));
      campusMonthlyNetMan.push(Number(mNetMan.toFixed(1)));
      campusMonthlyGreenMan.push(Number(mGreenMan.toFixed(1)));

      annualBaseKwh += ms.baseTotalDayKwh * days;
      annualNetKwh += ms.netTotalDayKwh * days;
      annualGreenKwh += ms.greenGenDayKwh * days;
      annualCarportPvKwh += ms.carportPvDayKwh * days;
      annualBillSavedYuan += ms.dailyBillSavedYuan * days;

      // 严格 365 天闭环账本：收入按 22 天 VPP 响应日计，支出按 22 天 ¥2.0/度 + 343 天 ¥0.4/度全额扣除！
      annualVppResponseGrossYuan += ms.vppResponseDaySubsidyYuan * vppDays;
      annualDormCoinPayoutYuan +=
        ms.dormAccount.vppDayDormBonusYuan * vppDays +
        ms.dormAccount.normalDayDormBonusYuan * normalDays;

      if (vppDays >= 4) {
        peakSeasonVppCapSumKw += ms.avgPeakWindowShavedKw;
        peakSeasonCount++;
      }

      annualBaseCarbonKg += ms.baseDynamicCarbonKg * days;
      annualPolicySavedCarbonKg += ms.totalPolicyCarbonSavedKg * days;
      annualExistingSinkKg += ms.existingNaturalSinkDailyKg * days;
      annualBiocharKg += ms.biocharDailyKg * days;
      annualRecycleKg += ms.recycleScope3DailyKg * days;

      annualPillarCarbonTons.energy += (ms.carbonSavedByPillarKg.energy * days) / 1000;
      annualPillarCarbonTons.building += (ms.carbonSavedByPillarKg.building * days) / 1000;
      annualPillarCarbonTons.transport += (ms.carbonSavedByPillarKg.transport * days) / 1000;
      annualPillarCarbonTons.ecology += (ms.carbonSavedByPillarKg.ecology * days) / 1000;

      D.zones.forEach((z) => {
        const zr = ms.zoneResults[z.id];
        const za = zoneAnnualMap[z.id];
        const zbMan = (zr.baseDayKwh * days) / 10000;
        const zaMan = (zr.adjDayKwh * days) / 10000;
        za.monthlyBaseMan.push(Number(zbMan.toFixed(2)));
        za.monthlyAdjMan.push(Number(zaMan.toFixed(2)));
        za.yearBaseManKwh += zbMan;
        za.yearAdjManKwh += zaMan;
        za.yearCarbonKg += (zr.dayElecCarbonSavedKg + (zr.dayNonElecCarbonKg || 0)) * days;
        za.yearBillYuan += zr.dayBillSavedYuan * days;
      });
    }

    // 《沪发改规范〔2025〕5号》：基准 50 元/kW·年，2026年并网退坡 5% 为 47.5 元/kW·年，且单平台每年最高奖励上限 150 万元！
    const certifiedVppKw = peakSeasonCount > 0 ? peakSeasonVppCapSumKw / peakSeasonCount : 0;
    const annualCapacitySubsidyYuan = Math.min(1500000, certifiedVppKw * 47.5);

    // 轻资产 VPP 与四大主体改造投资 CapEx（按上海真实工程 EPC 单价校准，万元）＋ 分资产类别年度运维费 O&M（万元/年）
    const capexClassMerge = p.class_merge > 0 ? 28 : 0;                 // 课表联动与楼宇 BMS 软件升级（O&M 10%）
    const capexDormWater = (p.dorm_water / 100) * 120;                  // 108栋宿舍热泵智控与保温缓冲改造（~1.1万/栋，O&M 3%）
    const capexPoolCold = (p.pool_coldchain / 100) * 75;                // 致远泳池与九大食堂冷库智控终端（O&M 3%）
    const capexEbikeNight = (p.ebike_night / 100) * 180;                // 5,751辆电瓶车约3,000双口分时智慧插座（O&M 3%）
    const capexPvCarport = (p.pv_carport / 60) * 260;                   // 600 kWp 光伏遮阳车棚（4.33元/W，O&M 1.5%）
    const capexBatterySwap = (p.battery_swap / 80) * 280;               // 换电柜接入＋行政区教工 EV/校巴 V2G 双向桩（O&M 3%）
    const capexRooftopPv = (p.rooftop_pv / 100) * 3600;                 // 9.6 MWp 屋顶分布式光伏扩建（3.75元/W，O&M 1.5%）
    const capexWasteHeat = (p.waste_heat / 100) * 580;                  // 超算/图文机房与冷库跨楼热回收管网＋换热站（O&M 4%）
    const capexLakeBiogas = (p.lake_biogas / 100) * 1150;               // 思源湖水源热泵（~650万）＋12.5t/日厨余沼气 CHP 站（~500万，O&M 4%）
    const capexLeaves = (p.fallen_leaves / 100) * 140;                  // 320t/年落叶生物炭无氧热解装置＋粉碎线（O&M 4%）
    const capexLakeMicro = (p.lake_microclimate / 100) * 280;           // 人工湿地中水回用管网与微气候优化（O&M 3%）
    const capexDarkSky = (p.dark_sky_recycle / 100) * 210;              // 暗夜护鸟离网光伏路灯＋驿站回收设备＋校门识别（O&M 3%）

    const capexWan =
      capexClassMerge + capexDormWater + capexPoolCold + capexEbikeNight +
      capexPvCarport + capexBatterySwap + capexRooftopPv + capexWasteHeat +
      capexLakeBiogas + capexLeaves + capexLakeMicro + capexDarkSky;

    const annualOmCostWan =
      (capexRooftopPv + capexPvCarport) * 0.015 +
      (capexWasteHeat + capexLakeBiogas + capexLeaves) * 0.040 +
      (capexDormWater + capexPoolCold + capexEbikeNight + capexBatterySwap + capexLakeMicro + capexDarkSky) * 0.030 +
      capexClassMerge * 0.10;

    const annualBillSavedWan = annualBillSavedYuan / 10000;
    const annualVppResponseGrossWan = annualVppResponseGrossYuan / 10000;
    const annualCapacitySubsidyWan = annualCapacitySubsidyYuan / 10000;
    const annualDormCoinPayoutWan = annualDormCoinPayoutYuan / 10000;

    // 校方全口径年度净收益 = 省电费 + VPP 响应补贴 + VPP 容量补贴 - 全年实发学生碳币 - 年度设备运维费 O&M
    const annualTotalBenefitWan = Math.max(
      0,
      annualBillSavedWan + annualVppResponseGrossWan + annualCapacitySubsidyWan - annualDormCoinPayoutWan - annualOmCostWan
    );
    const paybackYears = capexWan === 0 ? 0 : (annualTotalBenefitWan > 0.5 ? capexWan / annualTotalBenefitWan : 99);

    const annualBaseManTotal = Math.round(annualBaseKwh / 10000);
    const annualNetManTotal = Math.round(annualNetKwh / 10000);

    const cur = allMonths[viewedMonthIdx];
    let sumZonesYearCarbonTons = 0;

    D.zones.forEach((z) => {
      const za = zoneAnnualMap[z.id];
      const zr = cur.zoneResults[z.id];
      const yBase = Number(za.yearBaseManKwh.toFixed(1));
      const yAdj = Number(za.yearAdjManKwh.toFixed(1));
      const yCarb = Math.max(0, Math.round(za.yearCarbonKg / 1000));
      sumZonesYearCarbonTons += yCarb;
      zr.annual = {
        monthlyBaseMan: za.monthlyBaseMan,
        monthlyAdjMan: za.monthlyAdjMan,
        yearBaseManKwh: yBase,
        yearAdjManKwh: yAdj,
        yearSavedManKwh: Number((yBase - yAdj).toFixed(1)),
        yearCarbonSavedTons: yCarb,
        yearBillSavedWan: Number(Math.max(0, za.yearBillYuan / 10000).toFixed(1)),
        campusSharePct: Number(((yBase / Math.max(1, annualBaseManTotal)) * 100).toFixed(1))
      };
    });

    const annualBaseCarbonTons = Math.round(annualBaseCarbonKg / 1000);
    const annualTotalCarbonSavedTons = Math.max(0, Math.round(annualPolicySavedCarbonKg / 1000));
    const annualExistingSinkTons = Math.round(annualExistingSinkKg / 1000);
    const campusSharedGreenCarbonTons = Math.max(0, annualTotalCarbonSavedTons - sumZonesYearCarbonTons);

    return {
      monthConfig: cur.mc,
      tariffProfile: cur.tp,
      zoneResults: cur.zoneResults,
      baseTotalKw: cur.baseTotalKw,
      adjGrossLoadKw: cur.adjGrossLoadKw,
      pvKw: cur.pvKw,
      biogasKw: cur.biogasKw,
      netGridKw: cur.netGridKw,
      annual: {
        months: D.months,
        monthNotes: D.monthConfigs.map((c) => `${c.icon} ${c.badge}｜${c.tempText}`),
        campusMonthlyBaseMan,
        campusMonthlyNetMan,
        campusMonthlyGreenMan,
        annualBaseManTotal,
        annualNetManTotal,
        annualSavedManTotal: annualBaseManTotal - annualNetManTotal,
        annualGreenManTotal: Math.round(annualGreenKwh / 10000),
        annualCarportPvManTotal: Number((annualCarportPvKwh / 10000).toFixed(1)),
        annualBaseCarbonTons,
        annualTotalCarbonSavedTons,       // 纯新增政策减碳量（基线全0时 = 0！）
        sumZonesYearCarbonTons,           // 9大单区节电/移峰/回收减碳合计
        campusSharedGreenCarbonTons,      // 校级并网屋顶光电＋光伏车棚＋沼气发电减碳合计
        annualExistingSinkTons,           // 既有园林自然碳汇底盘 (~687 吨/年)
        annualBiocharTons: Math.round(annualBiocharKg / 1000),
        annualRecycleTons: Math.round(annualRecycleKg / 1000),
        certifiedVppMw: Number((certifiedVppKw / 1000).toFixed(2)),
        annualBillSavedWan: Number(annualBillSavedWan.toFixed(1)),
        annualVppResponseGrossWan: Number(annualVppResponseGrossWan.toFixed(1)),
        annualCapacitySubsidyWan: Number(annualCapacitySubsidyWan.toFixed(1)),
        annualDormCoinPayoutWan: Number(annualDormCoinPayoutWan.toFixed(1)),
        annualOmCostWan: Number(annualOmCostWan.toFixed(1)),
        annualPillarCarbonTons: {
          energy: Math.max(0, annualPillarCarbonTons.energy),
          building: Math.max(0, annualPillarCarbonTons.building),
          transport: Math.max(0, annualPillarCarbonTons.transport),
          ecology: Math.max(0, annualPillarCarbonTons.ecology)
        }
      },
      kpis: {
        baseTotalDayKwh: cur.baseTotalDayKwh,
        netTotalDayKwh: cur.netTotalDayKwh,
        greenGenDayKwh: cur.greenGenDayKwh,
        energySavedPct: ((cur.baseTotalDayKwh - cur.netTotalDayKwh) / Math.max(1, cur.baseTotalDayKwh)) * 100,
        basePeakMw: cur.basePeakKw / 1000,
        basePeakHour: cur.basePeakHour,
        netPeakMw: cur.netPeakKw / 1000,
        netPeakHour: cur.netPeakHour,
        maxPeakShavedMw: cur.maxPeakShavedKw / 1000,
        avgPeakWindowShavedMw: cur.avgPeakWindowShavedKw / 1000,
        peakShavedPct: ((cur.basePeakKw - cur.netPeakKw) / Math.max(1, cur.basePeakKw)) * 100,
        baseDynamicCarbonTons: cur.baseDynamicCarbonKg / 1000,
        dynamicElecCarbonSavedTons: cur.dynamicElecCarbonSavedKg / 1000,
        staticElecCarbonSavedTons: cur.staticElecCarbonSavedKg / 1000,
        totalPolicyCarbonSavedTons: Math.max(0, cur.totalPolicyCarbonSavedKg / 1000),
        existingNaturalSinkDailyTons: cur.existingNaturalSinkDailyKg / 1000,
        dailyBillSavedYuan: cur.dailyBillSavedYuan,
        vppResponseDaySubsidyYuan: cur.vppResponseDaySubsidyYuan,
        annualTotalBenefitWan,
        annualOmCostWan,
        annualDormCoinPayoutWan,
        capexWan,
        paybackYears,
        comfortScore: cur.comfortScore
      },
      dormAccount: cur.dormAccount,
      pillarCarbonTons: {
        energy: Math.max(0, cur.carbonSavedByPillarKg.energy / 1000),
        building: Math.max(0, cur.carbonSavedByPillarKg.building / 1000),
        transport: Math.max(0, cur.carbonSavedByPillarKg.transport / 1000),
        ecology: Math.max(0, cur.carbonSavedByPillarKg.ecology / 1000)
      }
    };
  }

  return { run };
})();
