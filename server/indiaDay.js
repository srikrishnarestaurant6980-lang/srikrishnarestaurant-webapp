export function indiaDayKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(value);
  const part = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${part.year}-${part.month}-${part.day}`;
}

export function indiaDayStart(dayKey) {
  return new Date(`${dayKey}T00:00:00+05:30`);
}

export function isIndiaDayKey(dayKey) {
  if (typeof dayKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return false;
  const date = new Date(`${dayKey}T12:00:00+05:30`);
  return !Number.isNaN(date.getTime()) && indiaDayKey(date) === dayKey;
}

export function addIndiaDays(dayKey, amount) {
  if (!isIndiaDayKey(dayKey) || !Number.isInteger(amount)) throw new Error('Invalid India calendar date');
  const date = new Date(`${dayKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function indiaDayRange(startDay, endDay) {
  if (!isIndiaDayKey(startDay) || !isIndiaDayKey(endDay)) {
    throw Object.assign(new Error('Enter valid start and end dates'), { status: 400 });
  }
  if (startDay > endDay) throw Object.assign(new Error('The start date must be on or before the end date'), { status: 400 });
  return { start: indiaDayStart(startDay), end: indiaDayStart(addIndiaDays(endDay, 1)) };
}

export function indiaReportPeriods(value = new Date()) {
  const today = indiaDayKey(value);
  const [year, month, day] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const weekStart = addIndiaDays(today, -((weekday + 6) % 7));
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return {
    today: { startDay: today, endDay: today },
    week: { startDay: weekStart, endDay: addIndiaDays(weekStart, 6) },
    month: { startDay: monthStart, endDay: addIndiaDays(nextMonth, -1) }
  };
}

export function orderCode(dayKey, dailyNumber) {
  if (!isIndiaDayKey(dayKey) || !Number.isSafeInteger(dailyNumber) || dailyNumber < 1) throw new Error('Invalid daily order number');
  return `SK-${dayKey.replaceAll('-', '')}-${String(dailyNumber).padStart(3, '0')}`;
}
