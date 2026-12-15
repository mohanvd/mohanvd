import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { sky, weather } from "./sky.mjs";

const { palette, note, disc, sun } = JSON.parse(await readFile(new URL("../type/atlas.json", import.meta.url)));
const frames = {};
for (const scheme of ["light", "dark"]) {
  frames[scheme] = await readFile(new URL(`../art/plate-${scheme}.svg`, import.meta.url), "utf8");
  if (!frames[scheme].includes("<!-- sky -->")) throw new Error(`Missing sky in ${scheme} plate`);
}
const round = value => Math.round(value * 10) / 10;

// The phase is shown north up. At quarter the terminator is straight.
// At other phases its elliptical radius changes with the illuminated fraction.
function skyDisc(s, scheme) {
  if (scheme === "light") return `<path d="${disc}" transform="translate(964 337)" fill="${sun.light}"/>`;
  const radius = 147;
  const rx = round(Math.abs(1 - 2 * s.fraction) * radius);
  const phase = `M0 -147A${rx} 147 0 0 ${s.fraction < 0.5 ? 1 : 0} 0 147H160V-147Z`;
  const shadow = "#263748";
  // At the extremes a straight cut through a rough limb would leave tiny
  // coloured flecks. Fill the whole disc to match the rounded reading.
  if (s.illumination === 0 || s.illumination === 100) {
    return `<path d="${disc}" transform="translate(955 326)" fill="${s.illumination ? sun.dark : shadow}"/>`;
  }
  return [
    '<g transform="translate(955 326)">',
    `<clipPath id="limb"><path d="${disc}"/></clipPath>`,
    `<path d="${disc}" fill="${shadow}"/>`,
    `<g clip-path="url(#limb)"><path transform="scale(${s.waxing ? 1 : -1} 1)" fill="${sun.dark}" d="${phase}"/></g>`,
    '</g>',
  ].join("");
}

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

// The sky is an illustration. The terminator represents the phase, while the
// almanac gives the actual altitudes and the model timestamp in plain text.
function signature(s, scheme) {
  const { defs, line } = typesetter();
  const { fg, muted } = palette[scheme];
  const day = `Sunrise ${s.rise}   Sunset ${s.set}`;
  const night = `${s.moon}, ${s.illumination}% lit`;
  const caption = scheme === "light" ? day : night;
  const date = line(s.date, 265, 356, 53, fg, 394);
  const detail = line(caption, 32, 424, 53, muted, 624);
  return frames[scheme].replace("<!-- sky -->", [
    `<desc>Alexandria, ${s.date}. ${caption}.</desc>`,
    `<defs>${[...defs.values()].join("")}</defs>`,
    skyDisc(s, scheme), date, detail,
  ].join("\n"));
}

function daylight(s, { fg, muted, accent }) {
  const { defs, line } = typesetter();
  const x = t => round(70 + 460 * t);
  const y = altitude => round(120 - Math.max(0, altitude) * 1.22);
  const arc = s.arc.map((a, i) => `${x(i / (s.arc.length - 1))} ${y(a)}`).join(" ");
  const daytime = s.progress >= 0 && s.progress <= 1;
  const body = [
    `<path d="M70 120H530" stroke="${muted}" stroke-width="1.5"/>`,
    `<polyline points="${arc}" fill="none" stroke="${accent}" stroke-width="3"/>`,
    daytime ? `<circle cx="${x(s.progress)}" cy="${y(s.sunAltitude)}" r="9" fill="${accent}"/>` : "",
    line(`Sunrise ${s.rise}`, 70, 155, 24, fg, 137, 0.5),
    line(`Sunset ${s.set}`, 530, 155, 24, fg, 137, 0.5),
  ].join("");
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="600" height="178" viewBox="0 0 600 178">',
    `<title>Sun over Alexandria, ${s.date} at ${s.time}. Sunrise ${s.rise}, sunset ${s.set}.</title>`,
    `<defs>${[...defs.values()].join("")}</defs>`, body, "</svg>\n",
  ].join("\n");
}

function almanac(s, conditions) {
  const forecast = conditions
    ? `${conditions}. [Open-Meteo](https://open-meteo.com/) model estimate, rounded to the nearest degree ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).`
    : "Weather data unavailable for this reading.";
  return `# Alexandria, Egypt

${s.date} at ${s.time} local time (${s.offset}).

${forecast}

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./window-dark.svg">
  <img src="./window-light.svg" width="600" alt="The Sun’s path from sunrise to sunset${s.progress >= 0 && s.progress <= 1 ? `, with its position marked at ${s.time}` : ""}.">
</picture>

Sunrise ${s.rise}, solar noon ${s.noon}, sunset ${s.set}. Daylight lasts ${s.daylight}.

${s.moon}, ${s.illumination}% lit. At ${s.time} the Moon’s apparent altitude was ${round(s.moonAltitude)}° and the Sun’s was ${round(s.sunAltitude)}°. Negative angles are below the horizon.

Calculated with [Astronomy Engine](https://github.com/cosinekitty/astronomy). This is a periodic reading. GitHub may cache an earlier image.
`;
}

export async function render(now, request) {
  const estimate = await weather(now, request);
  // Use one instant for the entire drawing, even if the weather model's
  // latest step predates the workflow by a few minutes.
  const s = sky(estimate?.date ?? now);
  return {
    "reading.md": almanac(s, estimate?.text),
    "alexandria-light.svg": signature(s, "light"),
    "alexandria-dark.svg": signature(s, "dark"),
    "window-light.svg": daylight(s, palette.light),
    "window-dark.svg": daylight(s, palette.dark),
  };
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
