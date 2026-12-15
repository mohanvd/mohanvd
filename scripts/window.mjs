import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { sky, weather } from "./sky.mjs";

const { palette, note } = JSON.parse(await readFile(new URL("../type/atlas.json", import.meta.url)));
const round = value => Math.round(value * 10) / 10;

// Use the site's own shaped glyphs, including kerning and ligatures. Only
// include the paths actually used in this reading, once per SVG.
function typesetter() {
  const defs = new Map();
  function line(text, x, y, size, fill, width, anchor = 0) {
    const run = [];
    let advance = 0;
    for (let i = 0; i < text.length;) {
      const key = [3, 2, 1].map(n => text.slice(i, i + n)).find(k => note.glyphs[k]);
      if (!key) throw new Error(`Missing glyph for ${text[i]}`);
      const [step, path] = note.glyphs[key];
      const next = text[i + key.length];
      if (path) {
        const id = "g" + [...key].map(c => c.codePointAt(0)).join("-");
        defs.set(id, `<path id="${id}" d="${path}"/>`);
        run.push(`<use xlink:href="#${id}" x="${advance}"/>`);
      }
      advance += step + (key.length === 1 && next ? note.kerning[key + next] ?? 0 : 0);
      i += key.length;
    }
    const scale = Math.min(size / note.upem, width / advance);
    const left = round(x - anchor * advance * scale);
    return `<g fill="${fill}" transform="translate(${left} ${y}) scale(${scale} ${-scale})">${run.join("")}</g>`;
  }
  return { defs, line };
}

function reading(s, conditions) {
  const when = `${s.date} at ${s.time}`;
  const moon = `${s.moon}, ${s.illumination}% lit`;
  const forecast = conditions ? `${conditions} (Open-Meteo model estimate).` : "Weather data unavailable.";
  const text = `# Alexandria, Egypt

${when} local time (${s.offset}). ${forecast}

Sunrise ${s.rise}, solar noon ${s.noon}, sunset ${s.set}. Daylight lasts ${s.daylight}.

At ${s.time} the Sun's apparent altitude was ${round(s.sunAltitude)}°. ${moon}. The Moon's apparent altitude was ${round(s.moonAltitude)}°. Negative angles are below the horizon.

The curve follows the Sun from sunrise to sunset. The dot marks the Sun during daylight. This is a periodic snapshot. The profile image may be cached.

[Weather data by Open-Meteo](https://open-meteo.com/) and [sky calculations with Astronomy Engine](https://github.com/cosinekitty/astronomy).
`;

  function picture({ bg, fg, muted, accent }) {
    const { defs, line } = typesetter();
    const x = t => round(412 + 250 * t);
    const y = altitude => round(92 - Math.max(0, altitude) * 0.85);
    const arc = s.arc.map((a, i) => `${x(i / (s.arc.length - 1))} ${y(a)}`).join(" ");
    const daytime = s.progress >= 0 && s.progress <= 1;
    const body = [
      line(`Alexandria, ${when}`, 28, 38, 23, fg, 336),
      line(conditions ?? `Daylight: ${s.daylight}`, 28, 76, 29, fg, 335),
      line(moon, 28, 110, 23, muted, 335),
      `<path d="M412 92H662" stroke="${muted}" stroke-width="1"/>`,
      `<polyline points="${arc}" fill="none" stroke="${accent}" stroke-width="2"/>`,
      daytime ? `<circle cx="${x(s.progress)}" cy="${y(s.sunAltitude)}" r="8" fill="${accent}"/>` : "",
      line(`Sunrise ${s.rise}`, 412, 121, 22, fg, 125, 0.5),
      line(`Sunset ${s.set}`, 662, 121, 22, fg, 122, 0.65),
    ].join("");
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="720" height="140" viewBox="0 0 720 140">',
      `<title>Alexandria, ${when}. ${forecast} ${moon}. Sunrise ${s.rise}, sunset ${s.set}.</title>`,
      `<defs>${[...defs.values()].join("")}</defs>`,
      `<rect width="720" height="140" fill="${bg}"/>`,
      body, "</svg>\n",
    ].join("\n");
  }

  return { "reading.md": text, "window-light.svg": picture(palette.light), "window-dark.svg": picture(palette.dark) };
}

export async function render(now, request) {
  const estimate = await weather(now, request);
  // Use one instant for the entire drawing, even if the weather model's
  // latest step predates the workflow by a few minutes.
  return reading(sky(estimate?.date ?? now), estimate?.text);
}

if (import.meta.main) {
  const dir = process.env.WINDOW_OUT || fileURLToPath(new URL("../window/", import.meta.url));
  const files = await render(new Date());
  await mkdir(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(dir, name), content);
  }
  console.log(files["reading.md"].split("\n")[2]);
}
