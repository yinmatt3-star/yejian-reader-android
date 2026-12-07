import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
} from 'lucide-react';
import { coverForBook } from '../lib/covers.js';
import { formatReadingMinutes, todayKey } from '../lib/utils.js';

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const RANGE_START = new Date(2026, 11, 1);
const RANGE_END = new Date(2126, 11, 31);
const MIN_YEAR = RANGE_START.getFullYear();
const MAX_YEAR = RANGE_END.getFullYear();
const MODES = [
  { id: 'week', label: '周' },
  { id: 'month', label: '月' },
  { id: 'year', label: '年' },
];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function startOfWeek(date) {
  const day = startOfDay(date);
  const offset = (day.getDay() + 6) % 7;
  day.setDate(day.getDate() - offset);
  return day;
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dayMinutes(stats, date) {
  return Math.max(0, Number(stats?.days?.[todayKey(date)]?.minutes) || 0);
}

function dayPages(stats, date) {
  return Math.max(0, Number(stats?.days?.[todayKey(date)]?.pages) || 0);
}

function sumDays(stats, dates) {
  return dates.reduce(
    (result, date) => {
      const minutes = dayMinutes(stats, date);
      if (minutes > 0) result.activeDays += 1;
      result.minutes += minutes;
      result.pages += dayPages(stats, date);
      return result;
    },
    { minutes: 0, pages: 0, activeDays: 0 },
  );
}

function computeStreak(days = {}) {
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = todayKey(cursor);
    if ((days[key]?.minutes || 0) > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function barHeight(minutes, max) {
  if (minutes <= 0) return 0;
  return Math.max(4, (minutes / Math.max(20, max)) * 100);
}

// 统计卡片里的累计值用更紧凑的写法（“小时 / 分”），
// 窄屏上不会把“分钟”挤到第二行。
function compactReadingMinutes(minutes) {
  const value = Number(minutes) || 0;
  if (value < 60) return formatReadingMinutes(value);
  const hours = Math.floor(value / 60);
  const rest = Math.round(value % 60);
  return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
}

function PeriodBar({ label, total, onPrev, onNext, prevDisabled, nextDisabled }) {
  return (
    <div className="period-bar">
      <button
        type="button"
        className="period-nav"
        onClick={onPrev}
        aria-label="上一个周期"
        disabled={prevDisabled}
      >
        <ChevronLeft size={16} />
      </button>
      <span className="period-label">{label}</span>
      <button
        type="button"
        className="period-nav"
        onClick={onNext}
        aria-label="下一个周期"
        disabled={nextDisabled}
      >
        <ChevronRight size={16} />
      </button>
      <span className="period-total">{formatReadingMinutes(total)}</span>
    </div>
  );
}

function PeriodSummary({ items }) {
  return (
    <div className="period-summary">
      {items.map((item) => (
        <span key={item.label}>
          <strong>{item.value}</strong>
          <small>{item.label}</small>
        </span>
      ))}
    </div>
  );
}

export default function StatsView({ stats, books, onOpen }) {
  const now = useMemo(() => {
    const date = new Date();
    if (date < RANGE_START) return new Date(RANGE_START);
    if (date > RANGE_END) return new Date(RANGE_END);
    return date;
  }, []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const minWeekStart = useMemo(() => startOfWeek(RANGE_START), []);
  const maxWeekStart = useMemo(() => startOfWeek(RANGE_END), []);

  const [mode, setMode] = useState('week');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [monthCursor, setMonthCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [yearCursor, setYearCursor] = useState(currentYear);
  const [selectedKey, setSelectedKey] = useState(() => todayKey());

  const changeMode = (next) => {
    setMode(next);
    setWeekStart(startOfWeek(new Date()));
    setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
    setYearCursor(currentYear);
    setSelectedKey(todayKey());
  };

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = addDays(weekStart, index);
        return {
          key: todayKey(date),
          date,
          label: WEEK_LABELS[index],
          minutes: dayMinutes(stats, date),
          isToday: sameDay(date, now),
        };
      }),
    [now, stats, weekStart],
  );
  const weekTotals = sumDays(stats, weekDays.map((day) => day.date));
  const weekMax = Math.max(20, ...weekDays.map((day) => day.minutes));
  const weekEnd = addDays(weekStart, 6);
  const weekLabel = `${weekStart.getFullYear() !== currentYear ? `${weekStart.getFullYear()}年` : ''}${
    weekStart.getMonth() + 1
  }月${weekStart.getDate()}日 – ${weekEnd.getMonth() + 1}月${weekEnd.getDate()}日`;

  const monthYear = monthCursor.getFullYear();
  const monthIndex = monthCursor.getMonth();
  const monthDates = useMemo(() => {
    const total = new Date(monthYear, monthIndex + 1, 0).getDate();
    return Array.from({ length: total }, (_, index) => new Date(monthYear, monthIndex, index + 1));
  }, [monthIndex, monthYear]);
  const monthTotals = sumDays(stats, monthDates);
  const monthMax = Math.max(1, ...monthDates.map((date) => dayMinutes(stats, date)));
  const leadingBlanks = (new Date(monthYear, monthIndex, 1).getDay() + 6) % 7;
  const selectedDate = monthDates.find((date) => todayKey(date) === selectedKey) || null;
  const selectedMinutes = selectedDate ? dayMinutes(stats, selectedDate) : 0;
  const selectedPages = selectedDate ? dayPages(stats, selectedDate) : 0;

  const yearMonths = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => {
        const total = new Date(yearCursor, index + 1, 0).getDate();
        const dates = Array.from(
          { length: total },
          (_, day) => new Date(yearCursor, index, day + 1),
        );
        return { month: index, ...sumDays(stats, dates) };
      }),
    [stats, yearCursor],
  );
  const yearTotals = yearMonths.reduce(
    (result, month) => ({
      minutes: result.minutes + month.minutes,
      pages: result.pages + month.pages,
      activeDays: result.activeDays + month.activeDays,
    }),
    { minutes: 0, pages: 0, activeDays: 0 },
  );
  const yearMax = Math.max(20, ...yearMonths.map((month) => month.minutes));
  const years = useMemo(
    () => Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, index) => MIN_YEAR + index),
    [],
  );

  const todayMinutes = dayMinutes(stats, now);
  const totalMinutes = Object.values(stats?.days || {}).reduce(
    (sum, day) => sum + (Number(day.minutes) || 0),
    0,
  );
  const totalPages = stats?.totalPages || 0;
  const streak = computeStreak(stats?.days);
  const finished = books.filter((book) => book.finished).length;
  const readingNow = books
    .filter((book) => !book.finished && (book.progress || 0) > 0)
    .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0))
    .slice(0, 3);

  const cards = [
    { label: '今日阅读', value: formatReadingMinutes(todayMinutes), icon: CalendarDays, tone: 'blue' },
    { label: '累计阅读', value: compactReadingMinutes(totalMinutes), icon: Clock3, tone: 'purple' },
    { label: '连续阅读', value: `${streak} 天`, icon: Flame, tone: 'orange' },
    { label: '读完书籍', value: `${finished} 本`, icon: BookCheck, tone: 'green' },
  ];

  const canGoPrevWeek = weekStart.getTime() > minWeekStart.getTime();
  const canGoNextWeek = weekStart.getTime() < maxWeekStart.getTime();
  const canGoPrevMonth = monthCursor.getTime() > RANGE_START.getTime();
  const canGoNextMonth = monthCursor.getTime() < new Date(MAX_YEAR, 11, 1).getTime();
  const canGoPrevYear = yearCursor > MIN_YEAR;
  const canGoNextYear = yearCursor < MAX_YEAR;

  return (
    <main className="library-view stats-view">
      <header className="library-header stats-header">
        <div className="library-heading">
          <h1>阅读统计</h1>
        </div>
      </header>
      <p className="stats-range-caption">2026.12 — 2126.12</p>

      <div className="stat-cards">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <section className={`stat-card stat-card--${card.tone}`} key={card.label}>
              <div className="stat-icon">
                <Icon size={17} strokeWidth={1.8} />
              </div>
              <span className="stat-label">{card.label}</span>
              <strong>{card.value}</strong>
            </section>
          );
        })}
      </div>

      <div className="stats-range" role="tablist" aria-label="统计周期">
        {MODES.map((item) => (
          <button
            type="button"
            key={item.id}
            role="tab"
            aria-selected={mode === item.id}
            className={mode === item.id ? 'is-active' : ''}
            onClick={() => changeMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className={`chart-card stats-chart ${mode === 'month' ? 'stats-chart--month' : ''}`}>
        {mode === 'week' ? (
          <>
            <PeriodBar
              label={weekLabel}
              total={weekTotals.minutes}
              onPrev={() => setWeekStart(addDays(weekStart, -7))}
              onNext={() => setWeekStart(addDays(weekStart, 7))}
              prevDisabled={!canGoPrevWeek}
              nextDisabled={!canGoNextWeek}
            />
            <div className="chart-bars">
              {weekDays.map((day) => {
                const height = barHeight(day.minutes, weekMax);
                const label =
                  day.minutes >= 1 ? Math.round(day.minutes) : day.minutes > 0 ? '<1' : '';
                return (
                  <div
                    className={`chart-column ${day.isToday ? 'is-today' : ''}`}
                    key={day.key}
                  >
                    <div className="chart-value">{label}</div>
                    <div className="chart-track">
                      <span style={{ height: `${height}%` }} />
                    </div>
                    <div className="chart-label">
                      <strong>{day.isToday ? '今天' : `周${day.label}`}</strong>
                      <small>{`${day.date.getMonth() + 1}/${day.date.getDate()}`}</small>
                    </div>
                  </div>
                );
              })}
            </div>
            {weekTotals.minutes <= 0 ? <p className="chart-empty">暂无记录</p> : null}
          </>
        ) : null}

        {mode === 'month' ? (
          <div className="month-panel">
            <PeriodBar
              label={`${monthYear}年${monthIndex + 1}月`}
              total={monthTotals.minutes}
              onPrev={() => setMonthCursor(new Date(monthYear, monthIndex - 1, 1))}
              onNext={() => setMonthCursor(new Date(monthYear, monthIndex + 1, 1))}
              prevDisabled={!canGoPrevMonth}
              nextDisabled={!canGoNextMonth}
            />
            <div className="month-calendar">
              <div className="calendar-weekdays">
                {WEEK_LABELS.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              <div className="calendar-grid">
                {Array.from({ length: leadingBlanks }, (_, index) => (
                  <span className="calendar-blank" key={`blank-${index}`} />
                ))}
                {monthDates.map((date) => {
                  const minutes = dayMinutes(stats, date);
                  const level =
                    minutes <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((minutes / monthMax) * 4)));
                  const isToday = sameDay(date, now);
                  return (
                    <button
                      type="button"
                      key={todayKey(date)}
                      className={`calendar-day level-${level} ${
                        isToday ? 'is-today' : ''
                      } ${selectedKey === todayKey(date) ? 'is-selected' : ''}`}
                      onClick={() => setSelectedKey(todayKey(date))}
                      aria-label={`${date.getMonth() + 1}月${date.getDate()}日，阅读 ${formatReadingMinutes(
                        minutes,
                      )}`}
                    >
                      <span>{date.getDate()}</span>
                      {minutes > 0 ? <i /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="calendar-detail">
              {selectedDate
                ? `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日 · ${formatReadingMinutes(
                    selectedMinutes,
                  )} · ${selectedPages} 页`
                : '点选日期查看当天阅读'}
            </div>
            <PeriodSummary
              items={[
                { label: '本月阅读', value: formatReadingMinutes(monthTotals.minutes) },
                { label: '阅读天数', value: `${monthTotals.activeDays} 天` },
                {
                  label: '日均',
                  value: formatReadingMinutes(
                    monthTotals.activeDays ? monthTotals.minutes / monthTotals.activeDays : 0,
                  ),
                },
              ]}
            />
            {monthTotals.minutes <= 0 ? <p className="chart-empty">暂无记录</p> : null}
          </div>
        ) : null}

        {mode === 'year' ? (
          <>
            <div className="year-chips" role="tablist" aria-label="年份">
              {years.map((year) => (
                <button
                  type="button"
                  key={year}
                  role="tab"
                  aria-selected={yearCursor === year}
                  className={yearCursor === year ? 'is-active' : ''}
                  onClick={() => setYearCursor(year)}
                >
                  {year}
                </button>
              ))}
            </div>
            <PeriodBar
              label={`${yearCursor}年`}
              total={yearTotals.minutes}
              onPrev={() => setYearCursor(yearCursor - 1)}
              onNext={() => setYearCursor(yearCursor + 1)}
              prevDisabled={!canGoPrevYear}
              nextDisabled={!canGoNextYear}
            />
            <div className="year-bars">
              {yearMonths.map((month) => (
                <div
                  className={`year-bar ${
                    yearCursor === currentYear && month.month === currentMonth ? 'is-current' : ''
                  }`}
                  key={month.month}
                >
                  <span className="year-bar-value">
                    {month.minutes >= 1 ? Math.round(month.minutes) : ''}
                  </span>
                  <div className="year-bar-track">
                    <span style={{ height: `${barHeight(month.minutes, yearMax)}%` }} />
                  </div>
                  <span className="year-bar-label">{month.month + 1}</span>
                </div>
              ))}
            </div>
            <PeriodSummary
              items={[
                { label: '全年阅读', value: formatReadingMinutes(yearTotals.minutes) },
                { label: '阅读天数', value: `${yearTotals.activeDays} 天` },
                {
                  label: '日均',
                  value: formatReadingMinutes(
                    yearTotals.activeDays ? yearTotals.minutes / yearTotals.activeDays : 0,
                  ),
                },
              ]}
            />
            {yearTotals.minutes <= 0 ? <p className="chart-empty">暂无记录</p> : null}
          </>
        ) : null}
      </section>

      <div className="stats-lower">
        <section className="reading-now-card">
          <div className="chart-head">
            <h2>正在读</h2>
          </div>
          {readingNow.length ? (
            <div className="reading-now-list">
              {readingNow.map((book) => {
                const percent = Math.round((book.progress || 0) * 100);
                return (
                  <button
                    type="button"
                    key={book.id}
                    className="reading-now-row"
                    onClick={() => onOpen(book)}
                  >
                    <img src={coverForBook(book)} alt="" />
                    <span className="reading-now-info">
                      <strong>{book.title}</strong>
                      <small>{book.author}</small>
                      <span className="reading-now-track">
                        <span style={{ width: `${percent}%` }} />
                      </span>
                    </span>
                    <span className="reading-now-percent">{percent}%</span>
                    <ArrowRight size={15} />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mini-empty">还没有正在阅读的书</div>
          )}
        </section>

        <section className="streak-card">
          <div className="streak-orbit">
            <Flame size={24} strokeWidth={1.6} />
          </div>
          <span>连续阅读</span>
          <strong>
            {streak}
            <small>天</small>
          </strong>
          <div className="streak-dots">
            {weekDays.map((day) => (
              <span
                key={day.key}
                className={day.minutes ? 'is-filled' : ''}
                title={`${day.date.getMonth() + 1}/${day.date.getDate()} · ${formatReadingMinutes(
                  day.minutes,
                )}`}
              />
            ))}
          </div>
        </section>
      </div>

      <footer className="library-footer">
        <span>累计翻页 {totalPages} 页</span>
      </footer>
    </main>
  );
}
