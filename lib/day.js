// Weather and calendar: fetched by the desktop side of the app, straight from the source.
import ICAL from 'ical.js';

const getJson = async (fetchFn, url) => {
  const r = await fetchFn(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`The weather service answered with an error (${r.status}).`);
  return r.json();
};

export async function findCity(fetchFn, name) {
  const { results = [] } = await getJson(fetchFn, `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(name)}`);
  return results.map(r => ({ name: [r.name, r.admin1, r.country_code].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

export async function forecast(fetchFn, { lat, lon }) {
  return parseForecast(await getJson(fetchFn, `https://api.open-meteo.com/v1/forecast?latitude=${+lat}&longitude=${+lon}` +
    '&hourly=apparent_temperature,temperature_2m,precipitation_probability,weather_code&temperature_unit=fahrenheit&timezone=auto&forecast_days=16'));
}

/** Returns { 'YYYY-MM-DD': [{ hour, feels, temp, rain, code }] } in the city's own time. */
export function parseForecast({ hourly }) {
  const days = {};
  hourly.time.forEach((t, i) => {
    if (hourly.apparent_temperature[i] == null) return;
    (days[t.slice(0, 10)] ??= []).push({ hour: +t.slice(11, 13), feels: hourly.apparent_temperature[i], temp: hourly.temperature_2m[i], rain: hourly.precipitation_probability[i] ?? 0, code: hourly.weather_code[i] });
  });
  return days;
}

/** Events between two dates from an iCalendar feed, with repeating events expanded. */
export function parseCalendar(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const all = root.getAllSubcomponents('vevent').map(c => new ICAL.Event(c));
  const masters = all.filter(e => !e.isRecurrenceException());
  const uids = new Set(masters.map(e => e.uid));
  for (const e of all) if (e.isRecurrenceException()) {
    if (uids.has(e.uid)) masters.find(m => m.uid === e.uid).relateException(e); else masters.push(e);
  }
  const out = [];
  const push = (e, start, end) => {
    if (e.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    const s = start.toJSDate(), f = (end ?? start).toJSDate();
    // An all-day event ends at the midnight after it, so it must not leak into the next day.
    if (s < to && (f > from || +s >= +from)) out.push({ title: e.summary || 'Untitled event', place: e.location || '', start: s.toISOString(), end: f.toISOString(), allDay: start.isDate });
  };
  for (const e of masters) {
    if (!e.startDate) continue;
    if (!e.isRecurring()) { push(e, e.startDate, e.endDate); continue; }
    const it = e.iterator();
    for (let next, n = 0; n < 20000 && (next = it.next()); n++) {
      const d = e.getOccurrenceDetails(next);
      if (next.toJSDate() >= to) break;
      if (d.endDate.toJSDate() > from) push(d.item, d.startDate, d.endDate);
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
