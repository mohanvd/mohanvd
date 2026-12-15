import test from "node:test";
import assert from "node:assert/strict";
import { sky, weather } from "./sky.mjs";
import { render } from "./window.mjs";

const now = new Date("2026-12-15T09:29:00Z");
const time = Date.parse("2026-12-15T09:15:00Z") / 1000;
function forecast(data = {}, units = {}) {
  return async () => Response.json({
    current_units: { time: "unixtime", temperature_2m: "°C", weather_code: "wmo code", ...units },
    current: { time, temperature_2m: 16.4, weather_code: 2, ...data },
  });
}

test("Cairo skips midnight in April and repeats 23:00 in October", () => {
  for (const [instant, date, time, offset] of [
    ["2026-04-23T21:59Z", "23 Apr 2026", "23:59", "GMT+02:00"],
    ["2026-04-23T22:00Z", "24 Apr 2026", "01:00", "GMT+03:00"],
    ["2026-10-29T20:00Z", "29 Oct 2026", "23:00", "GMT+03:00"],
    ["2026-10-29T21:00Z", "29 Oct 2026", "23:00", "GMT+02:00"],
    ["2026-12-31T22:00Z", "1 Jan 2027", "00:00", "GMT+02:00"],
  ]) {
    const s = sky(new Date(instant));
    assert.deepEqual([s.date, s.time, s.offset], [date, time, offset]);
  }
});

test("solar events stay on the correct day across the repeated hour", () => {
  const before = sky(new Date("2026-10-29T20:20Z"));
  const after = sky(new Date("2026-10-29T21:20Z"));
  assert.deepEqual([before.rise, before.set], [after.rise, after.set]);
  assert.ok(after.progress > before.progress);
  assert.notEqual(after.moonAltitude, before.moonAltitude);
});

test("day length, apparent altitude and lunar illumination", () => {
  const summer = sky(new Date("2026-06-21T10:00Z"));
  const winter = sky(new Date("2026-12-21T10:00Z"));
  assert.match(summer.daylight, /^14h/);
  assert.match(winter.daylight, /^10h/);
  assert.ok(Math.abs(summer.sunAltitude - 82) < 1);
  assert.ok(Math.abs(winter.sunAltitude - 35) < 1);
  assert.ok(summer.arc.every(Number.isFinite));
  assert.ok(summer.arc[0] < 1 && summer.arc.at(-1) < 1);
  assert.equal(sky(new Date("2026-08-12T17:36Z")).illumination, 0);
});

test("the model step dates the harbour, solar curve and almanac together", async () => {
  const files = await render(now, forecast());
  const text = files["reading.md"];
  assert.match(text, /15 Dec 2026 at 11:15/);
  assert.match(text, /16°C, partly cloudy/);
  assert.match(text, /Open-Meteo/);
  for (const content of Object.values(files)) {
    assert.match(content, /15 Dec 2026/);
    assert.doesNotMatch(content, /NaN|undefined|Infinity/);
  }
  for (const theme of ["light", "dark"]) {
    const chart = files[`window-${theme}.svg`];
    assert.match(chart, /<circle/);
    assert.match(chart, /11:15/);
    assert.ok(text.includes(`./window-${theme}.svg`));
    const scene = files[`alexandria-${theme}.svg`];
    assert.match(scene, /clip-path="url\(#coast\)"/);
    for (const picture of [scene, chart]) {
      assert.doesNotMatch(picture, /<!-- sky -->|<rect|<script|<image|<foreignObject/);
      for (const [, id] of picture.matchAll(/(?:xlink:href="#|url\(#)([\w-]+)/g)) {
        assert.ok(picture.includes(`id="${id}"`), `missing ${id}`);
      }
    }
  }
  assert.match(files["alexandria-light.svg"], /Sunrise \d\d:\d\d +Sunset \d\d:\d\d/);
  assert.match(files["alexandria-dark.svg"], /Waxing crescent, \d+% lit/);
  assert.deepEqual(await render(now, forecast()), files);
});

test("the illuminated side of the moon changes and the extremes have no slivers", async () => {
  const moon = async date => (await render(new Date(date), async () => new Response("", { status: 503 })))["alexandria-dark.svg"];
  assert.match(await moon("2026-12-15T09:00Z"), /transform="scale\(1 1\)"/);
  assert.match(await moon("2026-12-02T09:00Z"), /transform="scale\(-1 1\)"/);
  for (const date of ["2026-08-12T17:36Z", "2026-08-28T04:18Z"]) {
    const scene = await moon(date);
    assert.match(scene, /(?:New moon, 0|Full moon, 100)% lit/);
    assert.doesNotMatch(scene, /id="limb"/);
  }
});

test("bad, stale, future and previous-day weather is omitted", async () => {
  for (const request of [
    async () => { throw new Error("offline"); },
    async () => new Response("", { status: 429 }),
    async () => new Response("invalid"),
    forecast({ temperature_2m: null }), forecast({ weather_code: 4 }),
    forecast({ time: time - 3600 }), forecast({ time: time + 900 }),
    forecast({}, { temperature_2m: "°F" }),
  ]) {
    assert.equal(await weather(now, request), null);
  }
  const midnight = new Date("2026-12-15T22:00Z");
  assert.equal(await weather(midnight, forecast({ time: +midnight / 1000 - 900 })), null);
  const files = await render(midnight, async () => new Response("", { status: 503 }));
  assert.match(files["reading.md"], /16 Dec 2026 at 00:00.*unavailable/s);
  assert.match(files["alexandria-dark.svg"], /16 Dec 2026/);
  assert.doesNotMatch(files["reading.md"], /°C|Open-Meteo/);
  assert.doesNotMatch(files["window-dark.svg"], /<circle|°C|NaN/);
});
