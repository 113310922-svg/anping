/* 高雄輕軌環狀線 獨立計算引擎 (lrt-engine.js)
   依賴：lrt-data.js (必須), lrt-ticket.js (選用，無則自動依里程計算)
*/
const LRT_ENGINE = (function () {
  // 38 站中英文站名與順行累計里程(km)基準表
  const STATION_META = {
    'C1':   { zh: 'C1 籬仔內',            en: 'Lizihnei',                                      dist: 0.000 },
    'C2':   { zh: 'C2 凱旋瑞田',          en: 'Kaisyuan Rueitian',                             dist: 0.766 },
    'C3':   { zh: 'C3 前鎮之星',          en: 'Cianjhen Star',                                 dist: 1.402 },
    'C4':   { zh: 'C4 凱旋中華',          en: 'Kaisyuan Jhonghua',                             dist: 1.942 },
    'C5':   { zh: 'C5 夢時代',            en: 'Dream Mall',                                    dist: 2.657 },
    'C6':   { zh: 'C6 經貿園區',          en: 'Commerce and Trade Park',                       dist: 3.372 },
    'C7':   { zh: 'C7 軟體園區',          en: 'Software Technology Park',                      dist: 3.928 },
    'C8':   { zh: 'C8 高雄展覽館',        en: 'Kaohsiung Exhibition Center',                   dist: 4.583 },
    'C9':   { zh: 'C9 旅運中心',          en: 'Cruise Terminal',                               dist: 5.099 },
    'C10':  { zh: 'C10 光榮碼頭',         en: 'Glory Pier',                                    dist: 5.793 },
    'C11':  { zh: 'C11 真愛碼頭',         en: 'Love Pier',                                     dist: 6.431 },
    'C12':  { zh: 'C12 駁二大義',         en: 'Dayi Pier-2',                                   dist: 7.067 },
    'C13':  { zh: 'C13 駁二蓬萊',         en: 'Penglai Pier-2',                                dist: 7.556 },
    'C14':  { zh: 'C14 哈瑪星',           en: 'Hamasen',                                       dist: 8.162 },
    'C15':  { zh: 'C15 壽山公園',         en: 'Shoushan Park',                                 dist: 8.730 },
    'C16':  { zh: 'C16 文武聖殿',         en: 'Wenwu Temple',                                  dist: 9.129 },
    'C17':  { zh: 'C17 鼓山區公所',       en: 'Gushan District Office',                        dist: 9.910 },
    'C18':  { zh: 'C18 鼓山',             en: 'Gushan',                                        dist: 10.600 },
    'C19':  { zh: 'C19 馬卡道',           en: 'Makadao',                                       dist: 11.242 },
    'C20':  { zh: 'C20 臺鐵美術館',       en: 'TRA Museum of Fine Arts',                       dist: 11.803 },
    'C21A': { zh: 'C21A 內惟藝術中心',    en: 'Neiwei Arts Center',                            dist: 12.203 },
    'C21':  { zh: 'C21 美術館',           en: 'Kaohsiung Museum of Fine Arts',                 dist: 12.651 },
    'C22':  { zh: 'C22 聯合醫院',         en: 'Kaohsiung Municipal United Hospital',           dist: 13.032 },
    'C23':  { zh: 'C23 龍華國小',         en: 'Longhua Elementary School',                     dist: 13.464 },
    'C24':  { zh: 'C24 愛河之心',         en: 'Heart of Love River',                           dist: 14.479 },
    'C25':  { zh: 'C25 新上國小',         en: 'Sinshang Elementary School',                    dist: 15.052 },
    'C26':  { zh: 'C26 大順民族',         en: 'Dashun Minzu',                                  dist: 15.480 },
    'C27':  { zh: 'C27 灣仔內(大順鼎山)', en: 'Wanzihnei(Dashun Dingshan)',                    dist: 16.164 },
    'C28':  { zh: 'C28 高雄高工',         en: 'Kaohsiung Industrial High School',              dist: 16.843 },
    'C29':  { zh: 'C29 樹德家商',         en: 'Shu-Te Home-Economics & Commercial High School',dist: 17.574 },
    'C30':  { zh: 'C30 科工館',           en: 'Science and Technology Museum',                 dist: 18.382 },
    'C31':  { zh: 'C31 聖功醫院',         en: 'St. Joseph Hospital',                           dist: 19.120 },
    'C32':  { zh: 'C32 凱旋公園',         en: 'Kaisyuan Park',                                 dist: 19.630 },
    'C33':  { zh: 'C33 衛生局',           en: 'Department of Health',                          dist: 20.130 },
    'C34':  { zh: 'C34 五權國小',         en: 'Wucyuan Elementary School',                     dist: 20.620 },
    'C35':  { zh: 'C35 凱旋武昌',         en: 'Kaisyuan Wuchang',                              dist: 21.110 },
    'C36':  { zh: 'C36 凱旋二聖',         en: 'Kaisyuan Ersheng',                              dist: 21.560 },
    'C37':  { zh: 'C37 輕軌機廠',         en: 'LRT Depot',                                     dist: 21.850 }
  };
  const TOTAL_LOOP_KM = 22.100;

  // 1. 取得完整車站清單（含中英文名稱與索引）
  function getStations() {
    if (typeof LRT_STATIONS === 'undefined') return [];
    return LRT_STATIONS.map((s, idx) => {
      const meta = STATION_META[s.id] || {};
      const en = meta.en || '';
      return {
        ...s,
        idx,
        en,
        displayName: en ? `${s.name} ${en}` : s.name
      };
    });
  }

  // 2. 偵測 lrt-ticket.js 資料來源
  function findTicketSource() {
    const names = ['LRT_TICKET', 'LRT_TICKETS', 'LRT_FARES', 'LRT_FARE_DATA', 'TICKET_DATA'];
    for (const n of names) {
      if (typeof window[n] !== 'undefined' && window[n]) return window[n];
    }
    for (const k of Object.keys(window)) {
      try {
        const v = window[k];
        if (Array.isArray(v) && v.length > 0 && v[0] && v[0].OriginStationID && v[0].Fares) return v;
      } catch (e) {}
    }
    return null;
  }

  // 3. 計算兩站距離 (km)
  function calcDistance(origId, destId, dir) {
    const mA = STATION_META[origId];
    const mB = STATION_META[destId];
    if (!mA || !mB) return 0;
    const fwdDist = (mB.dist - mA.dist + TOTAL_LOOP_KM) % TOTAL_LOOP_KM;
    const revDist = (mA.dist - mB.dist + TOTAL_LOOP_KM) % TOTAL_LOOP_KM;
    const d = dir === 'fwd' ? fwdDist : revDist;
    return Math.round(d * 1000) / 1000;
  }

  // 4. 取得票價與距離（優先讀取 lrt-ticket.js，無則自動依里程計算）
  function getTicketInfo(origId, destId, dir) {
    const src = findTicketSource();

    // TDX 陣列格式
    if (Array.isArray(src)) {
      const rec = src.find(x => x.OriginStationID === origId && x.DestinationStationID === destId);
      if (rec && Array.isArray(rec.Fares)) {
        const fullObj = rec.Fares.find(f => (f.TicketType === 1 || f.TicketType === 3) && f.FareClass === 1);
        const halfObj = rec.Fares.find(f => f.FareClass === 4 || f.FareClass === 5 || f.FareClass === 7);
        const full = fullObj ? fullObj.Price : 20;
        const half = halfObj ? halfObj.Price : Math.floor(full / 2);
        const dist = typeof rec.TravelDistance === 'number' ? rec.TravelDistance : calcDistance(origId, destId, dir);
        return {
          full,
          half,
          dist,
          origEn: (rec.OriginStationName && rec.OriginStationName.En) || (STATION_META[origId]?.en || ''),
          destEn: (rec.DestinationStationName && rec.DestinationStationName.En) || (STATION_META[destId]?.en || ''),
          source: 'lrt-ticket.js'
        };
      }
    }

    // 物件對照表格式
    if (src && typeof src === 'object' && !Array.isArray(src)) {
      const rec = src[`${origId}-${destId}`] || src[`${origId}_${destId}`] || (src[origId] && src[origId][destId]);
      if (rec) {
        const full = rec.full ?? rec.price ?? rec.Price ?? 20;
        const half = rec.half ?? Math.floor(full / 2);
        const dist = rec.dist ?? rec.distance ?? rec.TravelDistance ?? calcDistance(origId, destId, dir);
        return {
          full,
          half,
          dist,
          origEn: STATION_META[origId]?.en || '',
          destEn: STATION_META[destId]?.en || '',
          source: 'lrt-ticket.js'
        };
      }
    }

    // 無 lrt-ticket.js 或查無該站組合 -> 依官方里程級距自動計算
    const dist = calcDistance(origId, destId, dir);
    let full = 20;
    if (dist > 9) full = 35;
    else if (dist > 7) full = 30;
    else if (dist > 5) full = 25;

    return {
      full,
      half: Math.floor(full / 2),
      dist,
      origEn: STATION_META[origId]?.en || '',
      destEn: STATION_META[destId]?.en || '',
      source: '里程自動計算'
    };
  }

  // 時間解析與格式化工具
  function parseTimes(str) {
    if (!str) return [];
    return str.split(',').filter(Boolean).map(s => {
      let h = parseInt(s.substring(0, 2), 10), m = parseInt(s.substring(2, 4), 10);
      if (h < 4) h += 24;
      return h * 60 + m;
    }).sort((a, b) => a - b);
  }

  function parseTimeStr(s) {
    let [h, m] = s.split(':').map(Number);
    if (h < 4) h += 24;
    return h * 60 + m;
  }

  function fmt(m) {
    const hh = Math.floor(m / 60) % 24;
    const mm = m % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  // 5. 取得出發站到站時間陣列（實測站沿用，其餘抓最近上游實測站）
  function getStationTimes(stationId, dayType, dir) {
    const key = (dayType === 'weekday' ? 'w' : 'h') + (dir === 'fwd' ? 'f' : 'r');
    const d = LRT_DATA[stationId];
    if (d && d[key]) return parseTimes(d[key]);

    const targetIdx = LRT_STATIONS.findIndex(s => s.id === stationId);
    const targetSt = LRT_STATIONS[targetIdx];
    const n = LRT_STATIONS.length;
    const step = dir === 'fwd' ? -1 : 1;

    let refSt = LRT_STATIONS[0];
    for (let i = 1; i < n; i++) {
      const candIdx = (targetIdx + i * step + n) % n;
      const candSt = LRT_STATIONS[candIdx];
      if (LRT_DATA[candSt.id] && LRT_DATA[candSt.id][key]) {
        refSt = candSt;
        break;
      }
    }

    const off = dir === 'fwd'
      ? (targetSt.f - refSt.f + LOOP) % LOOP
      : (targetSt.r - refSt.r + LOOP) % LOOP;

    return parseTimes(LRT_DATA[refSt.id][key]).map(t => t + off);
  }

  // 6. 核心對外查詢 API：傳入起迄站 ID、日期類型、出發時間字串("HH:MM")
  function queryRoute({ startId, endId, dayType = 'weekday', depTime }) {
    if (typeof LRT_STATIONS === 'undefined' || typeof LRT_DATA === 'undefined') {
      return { error: '找不到 lrt-data.js 資料檔' };
    }
    if (!startId || !endId || startId === endId) {
      return { error: '出發站與到達站不能相同！' };
    }
    if (!depTime) {
      return { error: '請選擇出發時間！' };
    }

    const stations = getStations();
    const sIdx = stations.findIndex(s => s.id === startId);
    const eIdx = stations.findIndex(s => s.id === endId);
    if (sIdx === -1 || eIdx === -1) return { error: '無效的站點代碼' };

    const A = stations[sIdx], B = stations[eIdx];
    const userMin = parseTimeStr(depTime);

    // 選擇較快方向
    const fwdDur = (B.f - A.f + LOOP) % LOOP;
    const revDur = (B.r - A.r + LOOP) % LOOP;
    const dir = fwdDur <= revDur ? 'fwd' : 'rev';
    const ride = dir === 'fwd' ? fwdDur : revDur;
    const dirName = dir === 'fwd' ? '順行（1號線 順時針）' : '逆行（2號線 逆時針）';

    // 取得班次
    const times = getStationTimes(A.id, dayType, dir);
    const next = times.filter(t => t >= userMin).slice(0, 2);
    if (next.length === 0) return { error: '已過末班車' };

    // 經過站數
    let stopCount = 0;
    const n = stations.length;
    if (dir === 'fwd') {
      let i = sIdx; while (i !== eIdx) { i = (i + 1) % n; stopCount++; }
    } else {
      let i = sIdx; while (i !== eIdx) { i = (i - 1 + n) % n; stopCount++; }
    }

    // 票價與距離
    const ticket = getTicketInfo(A.id, B.id, dir);
    const transfers = (typeof TRANSFER !== 'undefined')
      ? [TRANSFER[A.id], TRANSFER[B.id]].filter(Boolean)
      : [];

    return {
      ok: true,
      from: { id: A.id, zh: A.name, en: ticket.origEn || A.en },
      to:   { id: B.id, zh: B.name, en: ticket.destEn || B.en },
      dayType,
      dir,
      dirName,
      duration: ride,
      distance: ticket.dist,
      stopCount,
      fare: {
        full: ticket.full,   // 單程票 / 一般電子票證全票
        half: ticket.half,   // 半票 / 敬老 / 愛心 / 兒童票
        source: ticket.source
      },
      trains: next.map(depMin => ({
        depTime: fmt(depMin),
        arrTime: fmt(depMin + ride)
      })),
      transfers,
      hasDepotWarning: ['C1', 'C2', 'C37'].includes(A.id) || ['C1', 'C2', 'C37'].includes(B.id)
    };
  }

  return {
    getStations,
    getTicketInfo,
    calcDistance,
    queryRoute
  };
})();
