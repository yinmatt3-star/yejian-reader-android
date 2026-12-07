import { todayKey } from './utils.js';

// v2：清掉早期版本内置的演示数据，只记录真实的阅读时长与翻页数。
const KEY = 'yejian.stats.v2';

export function loadStats() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        days: parsed.days || {},
        totalPages: parsed.totalPages || 0,
      };
    }
  } catch {
    /* 读取失败时从空统计开始 */
  }
  return { days: {}, totalPages: 0 };
}

export function saveStats(stats) {
  try {
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {
    /* ignore */
  }
}

export function addReadingSession(stats, { seconds = 0, pages = 0 } = {}) {
  const days = { ...(stats.days || {}) };
  const key = todayKey();
  const current = days[key] || { minutes: 0, pages: 0 };
  days[key] = {
    minutes: Number(((current.minutes || 0) + seconds / 60).toFixed(3)),
    pages: (current.pages || 0) + pages,
  };
  return {
    days,
    totalPages: (stats.totalPages || 0) + pages,
  };
}
