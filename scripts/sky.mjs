import {
  Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchHourAngle, SearchRiseSet,
} from "astronomy-engine";

const city = new Observer(31.2001, 29.9187, 0);
const zone = "Africa/Cairo";
const format = options => new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...options });
const calendar = format({ day: "numeric", month: "short", year: "numeric" });
const time = format({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const offset = format({ timeZoneName: "longOffset" });
const minute = 60_000;
const clock = when => time.format(Math.round(+when / minute) * minute);

// Keep instants in UTC. Only the calendar day and the displayed times are
// Egyptian. Midnight UTC precedes sunrise in Alexandria in every season.
function startOfDay(date) {
  const d = Object.fromEntries(format({ year: "numeric", month: "numeric", day: "numeric" })
    .formatToParts(date).map(p => [p.type, p.value]));
  return Date.UTC(d.year, d.month - 1, d.day);
}

function altitude(body, date) {
  const eq = Equator(body, date, city, true, true);
  return Horizon(date, city, eq.ra, eq.dec, "normal").altitude;
}

export function sky(date) {
  const start = new Date(startOfDay(date));
  const rise = SearchRiseSet(Body.Sun, city, 1, start, 1).date;
  const set = SearchRiseSet(Body.Sun, city, -1, start, 1).date;
  const noon = SearchHourAngle(Body.Sun, city, 0, start).time.date;
  const span = set - rise;
  const minutes = Math.round(span / minute);
  const fraction = Illumination(Body.Moon, date).phase_fraction;
  const illumination = Math.round(100 * fraction);
  const waxing = MoonPhase(date) < 180;
  const moon = illumination === 0 ? "New moon"
    : illumination === 100 ? "Full moon"
    : illumination === 50 ? (waxing ? "First quarter" : "Last quarter")
    : `${waxing ? "Waxing" : "Waning"} ${fraction < 0.5 ? "crescent" : "gibbous"}`;

  return {
    date: calendar.format(date),
    time: time.format(date),
    offset: offset.formatToParts(date).find(p => p.type === "timeZoneName").value,
    rise: clock(rise), noon: clock(noon), set: clock(set),
    daylight: `${Math.floor(minutes / 60)}h ${minutes % 60}m`,
    sunAltitude: altitude(Body.Sun, date),
    moonAltitude: altitude(Body.Moon, date),
    moon, illumination, fraction, waxing,
    // The curve samples equal intervals of elapsed time between rise and set.
    progress: (date - rise) / span,
    arc: Array.from({ length: 61 }, (_, i) => altitude(Body.Sun, new Date(+rise + i * span / 60))),
  };
}

// WMO codes reported by Open-Meteo. Never infer clear skies from a missing code.
const conditions = {
  0: "clear", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "rime fog",
  51: "light drizzle", 53: "drizzle", 55: "dense drizzle",
  56: "freezing drizzle", 57: "freezing drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
  80: "light showers", 81: "showers", 82: "heavy showers",
  85: "snow showers", 86: "heavy snow showers",
  95: "thunderstorms", 96: "storms with hail", 99: "storms with hail",
};

export async function weather(now, request = fetch) {
  const params = new URLSearchParams({
    latitude: city.latitude, longitude: city.longitude,
    current: "temperature_2m,weather_code", timeformat: "unixtime", timezone: "UTC",
  });
  try {
    const response = await request(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const { current: c, current_units: u } = await response.json();
    if (u?.time !== "unixtime" || u.temperature_2m !== "°C" || u.weather_code !== "wmo code"
      || !Number.isInteger(c?.time) || !Number.isFinite(c.temperature_2m)
      || !Number.isInteger(c.weather_code) || !(c.weather_code in conditions)) return null;
    const date = new Date(c.time * 1000);
    const age = now - date;
    if (!(age >= 0 && age <= 30 * minute) || startOfDay(date) !== startOfDay(now)) return null;
    return { date, text: `${Math.round(c.temperature_2m)}°C, ${conditions[c.weather_code]}` };
  } catch {
    return null;
  }
}
