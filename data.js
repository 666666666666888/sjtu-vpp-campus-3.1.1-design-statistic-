// 上海交通大学（闵行校区）SJTU-VPP 2.0 真实校准数据库（1～12 月全周期 × 24h）
// 校准依据：
// 1. 《上海交通大学 2023–2024 年度节能管理工作情况报告》（交大信息公开网）：
//    全校总建筑面积约 247.5 万㎡，年综合能耗 82,875 吨标准煤（33.48 kgce/㎡），年用水 571.16 万吨；
//    闵行主校区占地约 5,000 余亩（309.25 公顷），既有建筑总面积约 130.9 万㎡（其中学生宿舍 100–108 栋共 30.9 万㎡，近 3 万名学生）。
// 2. 交大校园真实设施锚点：生活园区实名登记电动自行车约 5,751 辆；陈瑞球楼、东上院、东中院已建屋顶并网光伏；
//    学生公寓已实现「屋顶太阳能＋空气源热泵」热水联供及高精度智慧电表分户计量；中意绿色能源楼（LEED 金牌）与闵行能源保障楼地源热泵示范。
// 3. 电价政策：《沪发改价管〔2022〕50号》上海市两部制工商业分时电价（12–1月晚尖峰、7–8月午尖峰、9月夏季高峰、春秋常规分时）。
// 4. VPP 政策：《上海市用户侧虚拟电厂建设实施方案（2025–2027年）》及《沪发改规范〔2025〕5号》（调节能力奖励基准 50 元/kW·年，2026年退坡5%为 47.5 元/kW·年，单平台上限 150 万元/年；全年精准削峰响应保守取 22 天）。

window.SJTU_DATA = {
  hours: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`),
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  staticCarbonFactor: 0.57, // 国家生态环境部全国电网平均排放因子 ~0.5703 kgCO2/kWh

  // 上海市 4 套真实月度分时电价与华东电网逐时边际碳排放因子
  tariffProfiles: {
    winter_critical: {
      label: '冬季尖峰电价（19–21时尖峰 ¥1.48｜午间平段 ¥0.66｜低谷 ¥0.28）',
      shortTag: '冬季晚尖峰 ¥1.48',
      peakHours: [18, 19, 20],
      criticalHours: [19, 20],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 0.66,
        1.18,
        1.48, 1.48,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak',
        'flat','flat','flat','flat','flat','flat','flat',
        'peak',
        'critical','critical',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.44, 0.42, 0.41, 0.41, 0.42, 0.45,
        0.54, 0.61, 0.68, 0.67, 0.58, 0.45,
        0.40, 0.39, 0.42, 0.51, 0.60, 0.69,
        0.74, 0.77, 0.76, 0.66, 0.53, 0.47
      ]
    },
    summer_critical: {
      label: '盛夏尖峰电价（12–14时午尖峰 ¥1.48｜18–21时晚高峰 ¥1.18）',
      shortTag: '夏季午尖峰 ¥1.48',
      peakHours: [12, 13, 18, 19, 20],
      criticalHours: [12, 13],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18, 1.18,
        1.48, 1.48,
        1.18,
        0.66, 0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak','peak',
        'critical','critical',
        'peak',
        'flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.45, 0.43, 0.42, 0.42, 0.43, 0.46,
        0.53, 0.59, 0.64, 0.58, 0.48, 0.39,
        0.37, 0.38, 0.44, 0.55, 0.63, 0.70,
        0.75, 0.78, 0.76, 0.68, 0.56, 0.49
      ]
    },
    summer_high: {
      label: '初秋夏季分时（高峰 ¥1.18｜平段 ¥0.66｜低谷 ¥0.28）',
      shortTag: '9月高峰 ¥1.18',
      peakHours: [12, 13, 18, 19, 20],
      criticalHours: [],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18, 1.18, 1.18, 1.18, 1.18,
        0.66, 0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak','peak','peak','peak','peak',
        'flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.44, 0.42, 0.41, 0.41, 0.42, 0.45,
        0.52, 0.58, 0.62, 0.55, 0.46, 0.38,
        0.37, 0.38, 0.43, 0.53, 0.61, 0.68,
        0.73, 0.75, 0.73, 0.65, 0.54, 0.48
      ]
    },
    other_standard: {
      label: '春秋常规分时（高峰 ¥1.06｜平段 ¥0.66｜低谷 ¥0.33）',
      shortTag: '常规分时 ¥1.06',
      peakHours: [18, 19, 20],
      criticalHours: [],
      tariff: [
        0.33, 0.33, 0.33, 0.33, 0.33, 0.33,
        0.66, 0.66,
        1.06, 1.06, 1.06,
        0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 0.66,
        1.06, 1.06, 1.06,
        0.66,
        0.33, 0.33
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak',
        'flat','flat','flat','flat','flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.43, 0.41, 0.40, 0.40, 0.41, 0.44,
        0.51, 0.57, 0.62, 0.56, 0.47, 0.39,
        0.36, 0.36, 0.40, 0.49, 0.58, 0.65,
        0.70, 0.72, 0.70, 0.62, 0.51, 0.46
      ]
    }
  },

  // 闵行校区可利用大跨度屋顶（满铺约 9.6 MWp，按上海年均 ~1,120 等效利用小时数、含阴雨梅雨折减校准月均日出力曲线，kW）
  pvTemplates: {
    winter: [0, 0, 0, 0, 0, 0, 0, 120, 760, 1780, 2720, 3340, 3560, 3300, 2520, 1430, 390, 20, 0, 0, 0, 0, 0, 0],
    mild:   [0, 0, 0, 0, 0, 10, 155, 800, 1900, 3150, 4150, 4680, 4820, 4560, 3810, 2640, 1350, 355, 15, 0, 0, 0, 0, 0],
    summer: [0, 0, 0, 0, 0, 25, 250, 1050, 2360, 3740, 4860, 5440, 5560, 5300, 4520, 3310, 1830, 630, 75, 0, 0, 0, 0, 0]
  },

  // 1～12 月真实校历、气候与分月政策生效矩阵（全年市级 VPP 精准响应合计 22 天）
  monthConfigs: [
    {
      month: 1, name: '1月', icon: '❄️', days: 31,
      badge: '1月 · 深冬期末＆寒假前段',
      tempText: '1°C ~ 8°C｜晚尖峰电价｜供暖生效',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'winter_critical',
      pvTemplate: 'winter', pvScale: 0.96,
      heatingFactor: 1.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 4, activityScale: 0.82
    },
    {
      month: 2, name: '2月', icon: '❄️', days: 28,
      badge: '2月 · 寒假春节负荷低谷',
      tempText: '3°C ~ 10°C｜学生离校回落｜科研医疗保底',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'other_standard',
      pvTemplate: 'winter', pvScale: 1.05,
      heatingFactor: 0.65, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.30
    },
    {
      month: 3, name: '3月', icon: '🌱', days: 31,
      badge: '3月 · 春季开学平段',
      tempText: '9°C ~ 17°C｜空调休眠期｜日常错峰运行',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.92,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.95
    },
    {
      month: 4, name: '4月', icon: '🌱', days: 30,
      badge: '4月 · 仲春舒适教学期',
      tempText: '14°C ~ 22°C｜免冷暖空调｜光伏出力上升',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 1.02,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.98
    },
    {
      month: 5, name: '5月', icon: '🌱', days: 31,
      badge: '5月 · 暮春绿电高发期',
      tempText: '18°C ~ 26°C｜日照充沛｜光伏午间大发',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 1.10,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 1.00
    },
    {
      month: 6, name: '6月', icon: '☀️', days: 30,
      badge: '6月 · 期末满载＆入夏制冷',
      tempText: '23°C ~ 31°C｜湖系冷岛降温与夏季制冷启动',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'other_standard',
      pvTemplate: 'summer', pvScale: 0.88,
      heatingFactor: 0.00, coolingFactor: 0.70, coldIslandFactor: 0.68, biocharAnnualShare: 0.00,
      vppResponseDays: 2, activityScale: 0.98
    },
    {
      month: 7, name: '7月', icon: '☀️', days: 31,
      badge: '7月 · 迎峰度夏最高峰',
      tempText: '28°C ~ 38°C｜午间尖峰电价｜冷岛满额降温',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_critical',
      pvTemplate: 'summer', pvScale: 1.00,
      heatingFactor: 0.00, coolingFactor: 1.00, coldIslandFactor: 1.00, biocharAnnualShare: 0.00,
      vppResponseDays: 6, activityScale: 0.88
    },
    {
      month: 8, name: '8月', icon: '☀️', days: 31,
      badge: '8月 · 暑假回落＆留校科研',
      tempText: '28°C ~ 37°C｜本科离校回落｜科研制冷高负荷',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_critical',
      pvTemplate: 'summer', pvScale: 0.97,
      heatingFactor: 0.00, coolingFactor: 0.90, coldIslandFactor: 0.95, biocharAnnualShare: 0.00,
      vppResponseDays: 5, activityScale: 0.56
    },
    {
      month: 9, name: '9月', icon: '☀️', days: 30,
      badge: '9月 · 秋季迎新全面满载',
      tempText: '23°C ~ 31°C｜全校满员开学｜秋老虎制冷',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_high',
      pvTemplate: 'summer', pvScale: 0.84,
      heatingFactor: 0.00, coolingFactor: 0.65, coldIslandFactor: 0.65, biocharAnnualShare: 0.00,
      vppResponseDays: 1, activityScale: 0.96
    },
    {
      month: 10, name: '10月', icon: '🍂', days: 31,
      badge: '10月 · 金秋舒适教学期',
      tempText: '16°C ~ 24°C｜空调低耗平段｜银杏初黄',
      visualTheme: 'autumn_leaves', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.94,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.96
    },
    {
      month: 11, name: '11月', icon: '🍂', days: 30,
      badge: '11月 · 深秋落叶固碳＆双11回收季',
      tempText: '10°C ~ 18°C｜落叶生物炭启动(45%)｜快递回收高峰',
      visualTheme: 'autumn_leaves', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.84,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.45,
      vppResponseDays: 0, activityScale: 0.98
    },
    {
      month: 12, name: '12月', icon: '❄️', days: 31,
      badge: '12月 · 迎峰度冬满载期末季',
      tempText: '2°C ~ 9°C｜晚19–21时尖峰｜供暖＋落叶固碳(55%)',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'winter_critical',
      pvTemplate: 'winter', pvScale: 0.95,
      heatingFactor: 1.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.55,
      vppResponseDays: 4, activityScale: 1.00
    }
  ],

  // 闵行主校区 9 大功能分区（既有建筑面积合计 130.9 万㎡，其中东西区宿舍精准对齐官方 30.9 万㎡）
  zones: [
    {
      id: 'east_teach',
      name: '东部教学楼群',
      shortName: '东区教学楼',
      icon: '📚',
      landmarks: '东上院、东中院(1.57万㎡)、东下院、陈瑞球楼（已有屋顶并网光伏基础）',
      areaSqm: 112000,
      areaLabel: '建筑 11.2 万㎡',
      pillarTag: '课表联动并楼 · 光伏车棚',
      color: '#3b82f6',
      monthlyFactors: [0.78, 0.22, 0.92, 0.90, 0.92, 0.95, 0.74, 0.35, 0.92, 0.90, 0.94, 1.00],
      note: '大一早八核心区；教学月晚间大量低上座率教室整层空转开空调照明，课表联动并楼零成本削峰。',
      winterBaseKw: [
        220, 200, 200, 200, 200, 250, 500, 1380, 2180, 2320, 2260, 1760,
        1420, 2120, 2250, 2200, 1840, 1520, 1980, 2040, 1940, 1600, 700, 310
      ],
      summerBaseKw: [
        250, 230, 230, 230, 230, 280, 560, 1500, 2420, 2680, 2780, 2260,
        1940, 2620, 2800, 2690, 2230, 1720, 2100, 2150, 2010, 1620, 750, 340
      ]
    },
    {
      id: 'west_teach',
      name: '上中下院与行政群',
      shortName: '上中下院/行政',
      icon: '🏫',
      landmarks: '上院、中院、下院、行政A/B楼、老行政楼',
      areaSqm: 92000,
      areaLabel: '建筑 9.2 万㎡',
      pillarTag: '课表并楼 · 湖水热泵 · EV V2G',
      color: '#818cf8',
      monthlyFactors: [0.80, 0.30, 0.92, 0.90, 0.92, 0.94, 0.78, 0.48, 0.92, 0.90, 0.93, 1.00],
      note: '西南教学楼与行政办公群，白天行政与授课负荷集中，教职工停车场具备电动汽车（EV）有序充放电潜力。',
      winterBaseKw: [
        190, 180, 180, 180, 180, 210, 420, 1050, 1680, 1790, 1740, 1450,
        1220, 1630, 1740, 1690, 1510, 1170, 1300, 1330, 1220, 940, 460, 250
      ],
      summerBaseKw: [
        210, 200, 200, 200, 200, 240, 480, 1190, 1950, 2150, 2250, 1870,
        1610, 2120, 2260, 2180, 1870, 1380, 1410, 1440, 1300, 980, 510, 290
      ]
    },
    {
      id: 'library',
      name: '三大图书馆与文博区',
      shortName: '主图/包图/文博',
      icon: '📖',
      landmarks: '主图书馆(3.5万㎡/4000座)、包玉刚图书馆、李政道图书馆、文博楼',
      areaSqm: 96000,
      areaLabel: '建筑 9.6 万㎡',
      pillarTag: '机房冬季余热供暖 · 湖水热泵 · 冷岛降温',
      color: '#06b6d4',
      monthlyFactors: [0.86, 0.38, 0.92, 0.90, 0.93, 0.98, 0.88, 0.65, 0.92, 0.90, 0.94, 1.00],
      note: '大型公共馆舍，08:00–22:30 持续高负荷；12–2月引入隔壁图文机房余热供暖，冬夏采用思源湖水源热泵与冷岛协同节能。',
      winterBaseKw: [
        310, 290, 290, 290, 290, 340, 560, 1190, 1740, 1920, 1980, 1870,
        1760, 1940, 2020, 2040, 1980, 1870, 2010, 2100, 2070, 1920, 1130, 440
      ],
      summerBaseKw: [
        340, 320, 320, 320, 320, 380, 640, 1380, 2040, 2320, 2500, 2560,
        2610, 2660, 2680, 2590, 2430, 2250, 2350, 2400, 2330, 2100, 1250, 510
      ]
    },
    {
      id: 'east_dorm',
      name: '东区学生宿舍群',
      shortName: '东区宿舍群',
      icon: '🛏️',
      landmarks: '东一～东四区公寓、蓁蓁楼（已配屋顶太阳能＋热泵水箱与高精度分户电表）',
      areaSqm: 118000,
      areaLabel: '建筑 11.8 万㎡',
      pillarTag: '午后水箱蓄热 · 夜间充电 · 碳账户',
      color: '#facc15',
      monthlyFactors: [0.84, 0.26, 0.90, 0.86, 0.88, 0.95, 0.86, 0.58, 0.94, 0.86, 0.90, 1.00],
      note: '与西区合计 100–108 栋共 30.9 万㎡（住近 3 万人）；晚间空调、21–23时洗澡电辅热与电瓶车插电形成晚尖峰。',
      winterBaseKw: [
        980, 740, 590, 540, 520, 570, 1080, 1510, 1130, 910, 860, 950,
        1230, 1160, 980, 950, 1140, 1710, 2460, 2850, 3020, 3280, 3050, 1850
      ],
      summerBaseKw: [
        1820, 1570, 1360, 1250, 1200, 1160, 1410, 1640, 1350, 1230, 1280, 1550,
        2060, 2150, 1850, 1630, 1710, 2170, 2950, 3350, 3530, 3640, 3350, 2450
      ]
    },
    {
      id: 'west_dorm',
      name: '西区宿舍与子衿街生活圈',
      shortName: '西区宿舍/子衿街',
      icon: '🏘️',
      landmarks: '西一～西五区公寓、西8-10、子衿街商业街、菜鸟驿站、西区车棚',
      areaSqm: 191000,
      areaLabel: '建筑 19.1 万㎡',
      pillarTag: '个人碳账户 · 有序充换电 · 驿站回收',
      color: '#f97316',
      monthlyFactors: [0.84, 0.28, 0.90, 0.86, 0.88, 0.96, 0.88, 0.60, 0.94, 0.86, 0.91, 1.00],
      note: '闵行最大住宿片区（约占全校住宿 62%）与子衿街生活圈；现有公寓智慧电表可直接支撑「交我办」动态基线碳账户。',
      winterBaseKw: [
        1580, 1190, 950, 860, 830, 910, 1710, 2360, 1810, 1480, 1410, 1570,
        2010, 1890, 1600, 1560, 1850, 2750, 3980, 4610, 4910, 5280, 4880, 2950
      ],
      summerBaseKw: [
        2930, 2540, 2190, 2010, 1920, 1830, 2240, 2590, 2150, 1990, 2080, 2520,
        3300, 3420, 2980, 2650, 2790, 3500, 4730, 5370, 5680, 5850, 5390, 3960
      ]
    },
    {
      id: 'canteen',
      name: '九大食堂餐饮中心群',
      shortName: '一～七餐/哈乐/玉兰',
      icon: '🍱',
      landmarks: '一餐～七餐(二餐7800㎡/2022座)、哈乐餐厅、玉兰苑',
      areaSqm: 72000,
      areaLabel: '建筑 7.2 万㎡',
      pillarTag: '冷库错峰蓄冷 · 厨余沼气 · 排热烧水',
      color: '#f43f5e',
      monthlyFactors: [0.82, 0.34, 0.94, 0.92, 0.94, 0.96, 0.84, 0.58, 0.96, 0.92, 0.95, 1.00],
      note: '全校单位面积电耗最高建筑群；日均约 12.5 吨餐厨垃圾可厌氧产沼气热电联产（~135kW），冷库下午预冷避开晚尖峰。',
      winterBaseKw: [
        520, 490, 490, 510, 570, 1220, 2080, 2400, 1780, 1410, 2230, 2920,
        2820, 1660, 1190, 1410, 2470, 3010, 2870, 1980, 1380, 1020, 710, 550
      ],
      summerBaseKw: [
        620, 590, 580, 600, 670, 1330, 2250, 2620, 2030, 1660, 2560, 3340,
        3290, 2030, 1490, 1710, 2820, 3430, 3290, 2330, 1650, 1230, 820, 650
      ]
    },
    {
      id: 'sports',
      name: '致远游泳馆与体育场馆群',
      shortName: '致远泳馆/气膜馆',
      icon: '🏊',
      landmarks: '致远游泳馆(1.04万㎡双恒温泳池)、气膜体育中心、霍英东体育馆、南体',
      areaSqm: 65000,
      areaLabel: '建筑 6.5 万㎡',
      pillarTag: '千吨泳池午间蓄热 · 气膜馆变压',
      color: '#2dd4bf',
      monthlyFactors: [0.92, 0.48, 0.90, 0.86, 0.88, 0.94, 0.98, 0.84, 0.92, 0.86, 0.92, 1.00],
      note: '致远馆几千吨恒温池水比热容极大，午间光伏期微升 0.6℃ 即可在晚高峰停机保温 4 小时，是零成本物理储热王牌！',
      winterBaseKw: [
        540, 510, 500, 500, 500, 540, 690, 940, 1160, 1230, 1280, 1240,
        1220, 1280, 1330, 1390, 1490, 1610, 1710, 1750, 1660, 1310, 770, 570
      ],
      summerBaseKw: [
        490, 460, 450, 450, 450, 490, 620, 820, 1040, 1160, 1240, 1290,
        1330, 1340, 1360, 1410, 1480, 1580, 1700, 1730, 1650, 1290, 740, 520
      ]
    },
    {
      id: 'ecology',
      name: '思源湖水系与五大园林生态区',
      shortName: '思源湖/致远湖/园林',
      icon: '🌊',
      landmarks: '思源湖、致远湖、涵泽湖、植物标本园、北鲲园、11座校门与园区路灯',
      areaSqm: 1450000,
      areaLabel: '景观水域 145 万㎡',
      isLandscape: true,
      pillarTag: '6–9月冷岛降温 · 11–12月落叶生物炭',
      color: '#22c55e',
      monthlyFactors: [0.94, 0.78, 0.90, 0.88, 0.90, 0.96, 1.00, 0.95, 0.94, 0.90, 0.94, 1.00],
      note: '6–9月湖系冷岛降低微气候温度减轻全校空调负荷；11–12月约 320 吨干落叶热解制生物炭永久固碳 ~260 吨 CO₂/年。',
      winterBaseKw: [
        480, 480, 470, 470, 470, 460, 410, 260, 240, 250, 260, 260,
        260, 270, 270, 280, 330, 530, 580, 580, 570, 550, 520, 490
      ],
      summerBaseKw: [
        460, 460, 450, 450, 440, 330, 270, 280, 300, 330, 340, 360,
        360, 360, 350, 340, 330, 360, 550, 580, 580, 560, 510, 480
      ]
    },
    {
      id: 'medical_lab',
      name: '校医院与理工科研红线区',
      shortName: '🔒校医院/科研红线',
      icon: '🏥',
      landmarks: '校医院(24H冷链)、理科/工科/生医实验楼群、中意绿色能源楼、能源保障楼、图文机房',
      areaSqm: 563000,
      areaLabel: '建筑 56.3 万㎡',
      pillarTag: '🔒24H安全红线保供 · 机房余热外送',
      color: '#c084fc',
      monthlyFactors: [0.92, 0.68, 0.92, 0.90, 0.92, 0.96, 1.00, 0.92, 0.95, 0.90, 0.93, 0.98],
      note: '占闵行校区近半基荷（含 -80℃ 样本库、精密仪器与 24H 急诊），设为不可拉闸安全红线；仅回收机房余热降 PUE。',
      winterBaseKw: [
        7400, 7250, 7150, 7100, 7100, 7280, 8080, 9420, 11100, 11700, 11850, 11450,
        11020, 11600, 11950, 11850, 11520, 10850, 10260, 9920, 9500, 8920, 8080, 7650
      ],
      summerBaseKw: [
        7900, 7740, 7610, 7530, 7530, 7740, 8580, 10180, 12100, 12950, 13380, 13120,
        12860, 13290, 13540, 13380, 12780, 11860, 11190, 10760, 10260, 9590, 8660, 8200
      ]
    }
  ],

  // 四大主体（能源、建筑、交通、生态）共 12 项真实校准政策变量
  pillars: [
    {
      id: 'energy',
      name: '能源',
      fullName: '低碳能源体系',
      subtitle: '屋顶光电扩建 · 思源一号/机房冷库余热梯级利用 · 水源热泵与厨余沼气',
      icon: '☀️',
      themeColor: '#f59e0b',
      policies: [
        {
          id: 'rooftop_pv',
          name: '大屋顶分布式光电扩建（9.6 MWp 潜力）',
          tag: '🌱绿电＋⚡源荷匹配',
          seasonHint: '全年发电（5–8月最高）',
          min: 0, max: 100, step: 5, unit: '%',
          defaultVal: 0, optimalVal: 75,
          affectedZones: ['east_teach', 'canteen', 'sports', 'east_dorm'],
          desc: '在陈瑞球楼、东上/中院既有并网光伏基础上，扩展至霍体、九大食堂等大跨度屋顶，午间直供泳池与水箱蓄热消纳。'
        },
        {
          id: 'waste_heat',
          name: '超算/图文机房＋食堂冷库「跨楼余热回收」',
          tag: '🌱余热梯级利用',
          seasonHint: '主图供暖限 12–2月｜热水全年',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 80,
          affectedZones: ['library', 'east_dorm', 'canteen', 'medical_lab'],
          desc: '12–2月将 24h 超算与图文机房温水余热接入隔壁主图暖气；全年回收机房与食堂冷库冷凝排热，预热东区宿舍洗澡水与洗碗水。'
        },
        {
          id: 'lake_biogas',
          name: '思源湖水源热泵＋食堂 12.5t/日厨余沼气',
          tag: '🌱多能互补＆转废为能',
          seasonHint: '热泵限冬夏空调季｜沼气随就餐率',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 75,
          affectedZones: ['library', 'west_teach', 'canteen', 'ecology'],
          desc: '对标中意绿色能源楼与能源保障楼热泵经验，冬夏湖水热交换省电 35%；九大食堂日均 12.5 吨厨余厌氧产沼气微燃机出力 ~135 kW。'
        }
      ]
    },
    {
      id: 'building',
      name: '建筑',
      fullName: '低碳建筑体系',
      subtitle: '课表联动减空转 · 致远泳池/宿舍水箱/食堂冷库变「免费储能池」',
      icon: '🏛️',
      themeColor: '#3b82f6',
      policies: [
        {
          id: 'class_merge',
          name: '教学楼「智慧课表联动」晚自习动态并楼',
          tag: '🌱减空转＋⚡晚峰降载',
          seasonHint: '教学月高强生效（寒暑假自动折减）',
          min: 0, max: 80, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 70,
          affectedZones: ['east_teach', 'west_teach'],
          desc: '18:30 后自动关停低上座率空旷楼层空调照明，由「交我办」引导晚自习集中至东中院开放层与图书馆。'
        },
        {
          id: 'dorm_water',
          name: '108栋宿舍「太阳能＋热泵水箱错峰蓄热」',
          tag: '⚡错峰蓄热＋🌱高COP',
          seasonHint: '冬春午间蓄热｜夏避午尖峰改15–17时',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 90,
          affectedZones: ['east_dorm', 'west_dorm'],
          desc: '升级交大宿舍既有太阳能＋空气源热泵水箱控制：冬春在 12:00–15:00 高温高 COP 蓄热，盛夏避开 12–14 时午尖峰改在 15:00–17:00 平段蓄热，抹平 20–23 时洗澡电辅热尖刺。'
        },
        {
          id: 'pool_coldchain',
          name: '致远泳池千吨水蓄热＋食堂冷库错峰蓄冷',
          tag: '⚡零成本物理储能 VPP',
          seasonHint: '全年运行（避开冬晚/夏午双尖峰）',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 90,
          affectedZones: ['sports', 'canteen'],
          desc: '致远泳池平段微升 0.6℃、九大食堂冷库 15–16 时平段预冷（含 6% 真实冷损），18:00–20:00 晚高峰停机保温削峰（含气膜馆夜间低频变压）。'
        }
      ]
    },
    {
      id: 'transport',
      name: '交通',
      fullName: '低碳交通体系',
      subtitle: '5,751 辆电瓶车凌晨有序充电 · 午间光伏棚 · 教工 EV 与纯电校巴 V2G',
      icon: '🚲',
      themeColor: '#06b6d4',
      policies: [
        {
          id: 'ebike_night',
          name: '5,751辆电瓶车「凌晨低谷 5 折智慧插座」',
          tag: '⚡有序充电削峰填谷',
          seasonHint: '全年随在校骑行率（日移峰 ~2,680度）',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['east_dorm', 'west_dorm'],
          desc: '对接“交我办”实名车牌桩，傍晚插枪待机、凌晨 01:00–05:00 低谷自动通电享半价，充满断电消除浮充火灾隐患。'
        },
        {
          id: 'pv_carport',
          name: '东中院/食堂外「光伏遮阳车棚（600 kWp）」',
          tag: '🌱独立发电＋⚡日间分流',
          seasonHint: '600 kWp 独立光伏发电（满配 260 万）',
          min: 0, max: 60, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 50,
          affectedZones: ['east_teach', 'canteen', 'east_dorm', 'west_dorm'],
          desc: '新建最高 600 kWp 光伏遮阳车棚（年发绿电 ~67 万度），为上课就餐电瓶车遮阳挡雨并提供 11:00–14:30 光伏直充，能量严格守恒分流晚间车棚压力。'
        },
        {
          id: 'battery_swap',
          name: '宿舍共享换电柜＋教工 EV／纯电校巴 V2G',
          tag: '⚡车网互动 V2G 顶峰',
          seasonHint: '换电全年错峰｜EV/校巴度冬度夏 V2G',
          min: 0, max: 80, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 65,
          affectedZones: ['west_dorm', 'east_dorm', 'west_teach'],
          desc: '子衿街换电柜避峰充绿电免抢桩；迎峰度夏/度冬尖峰时段调度行政区教职工电动汽车（EV）与纯电校巴执行 V2G 反向放电（满额 ~420 kW）！'
        }
      ]
    },
    {
      id: 'ecology',
      name: '生态',
      fullName: '低碳生态体系',
      subtitle: '6–9月湖系冷岛降温 · 11–12月落叶生物炭(~260t) · 驿站回收与暗夜护鸟',
      icon: '🌿',
      themeColor: '#10b981',
      policies: [
        {
          id: 'lake_microclimate',
          name: '四大湖系「6–9月冷岛微气候＋中水湿地」',
          tag: '🌱水能协同＆降温省空调',
          seasonHint: '冷岛降空调严格限 6–9月｜中水全年',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 80,
          affectedZones: ['ecology', 'library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm'],
          desc: '6–9月思源湖/致远湖等冷岛效应降低局部热岛 ~1.5℃，减少周边建筑冷气负荷；洗浴灰水人工湿地净化回用（对标年用水 571 万吨节水目标）。'
        },
        {
          id: 'fallen_leaves',
          name: '秋冬 320t 干落叶制「生物炭」永久负碳',
          tag: '🌱永久负碳 PyCCS (~260t/年)',
          seasonHint: '严格限 11月(45%)、12月(55%) 产出',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['ecology'],
          desc: '按闵行绿地真实产量校准：秋冬收集约 320 吨干落叶枯枝无氧热解为生物炭回填五大园林土壤，每年永久锁碳约 260 吨 CO₂。'
        },
        {
          id: 'dark_sky_recycle',
          name: '暗夜护鸟光伏路灯＋驿站回收＆绿色校门',
          tag: '🌱Scope 3 循环＆生物多样性',
          seasonHint: '路灯全年｜双11回收上浮 35%',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['ecology', 'west_dorm', 'east_dorm'],
          desc: '湖畔改离网光伏感应路灯（深夜 20% 暖光护鸟）；菜鸟驿站纸箱瓶罐回收减 Scope 3 碳排（~615t/年）；校外临停燃油车生态费补贴学生碳账户。'
        }
      ]
    }
  ],

  // 宿舍尖峰用电三档治理制度（依托交大既有公寓高精度分户智能电表落地，账本 100% 闭环）
  dormRegimes: {
    none: {
      id: 'none',
      name: '① 现状：固定电费无激励',
      shortName: '现状无激励',
      badge: '0 削峰 / 0 奖金',
      peakCutRatio: 0,
      vppDaySubsidyPerKwh: 0,
      normalDaySubsidyPerKwh: 0,
      subsidyPerKwh: 0,
      comfortDelta: 0,
      ruleSummary: '寝室按固定约 0.6 元/度交电费，对电网尖峰缺电与高碳火电无感知，个人碳账户未启用（奖金池 0 元）。'
    },
    forced: {
      id: 'forced',
      name: '② 反面：行政强制拉闸限功率',
      shortName: '强制拉闸限电',
      badge: '体验 -48 / 0 奖金',
      peakCutRatio: 0.24,
      vppDaySubsidyPerKwh: 0,
      normalDaySubsidyPerKwh: 0,
      subsidyPerKwh: 0,
      comfortDelta: -48,
      ruleSummary: '一刀切断空调或强制限功率，虽硬砍 24% 宿舍高峰负荷，但无任何激励回馈且严重损害复习与睡眠品质！'
    },
    vpp_coin: {
      id: 'vpp_coin',
      name: '③ 推荐：交我办·个人碳账户分红',
      shortName: '交我办碳币分红',
      badge: '响应日 ¥2.0 / 日常 ¥0.4',
      peakCutRatio: 0.18,
      vppDaySubsidyPerKwh: 2.0,    // 全年 22 天市级 VPP 响应日：从电网 ¥3.0/度补贴分成 ¥2.0/度给学生
      normalDaySubsidyPerKwh: 0.4, // 其余 343 天日常高峰：从校方峰谷购电差价中分成 ¥0.4/度，永不倒挂
      subsidyPerKwh: 2.0,
      comfortDelta: +4,
      ruleSummary: '依托既有分户智能电表，严格对齐上海高峰时段（不含 21:00 平段）与 5 日同气温 CBL 基线：22 天迎峰响应日省 1 度赚 ¥2.0 碳币，343 天日常高峰赚 ¥0.4 碳币，全年支出全额计入校方财务闭环！'
    }
  }
};
