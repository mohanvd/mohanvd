// Manual export only. Read the same seeded marks and colours as the website,
// then arrange the three planes for the shallower space above a README.
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const site = process.argv[2] ?? join(root, "../mohanadtarek.com");
const design = resolve(site, "src/design");
const base = pathToFileURL(design).href + "/";

// The TypeScript imports inside design/ omit their extensions for Next.
registerHooks({
  resolve(name, context, next) {
    if (name.startsWith("@/design/")) return next(name.replace("@/design/", base) + ".ts", context);
    if (context.parentURL?.startsWith(base) && /^\.\.?\//.test(name) && !name.endsWith(".ts")) {
      return next(name + ".ts", context);
    }
    return next(name, context);
  },
});
const { palette, text, illustration } = await import(base + "tokens.ts");
const { harbour } = await import(base + "illustration/harbour.ts");
const { markPaths } = await import(base + "illustration/paths.ts");
const type = JSON.parse(execFileSync(process.env.PYTHON || "python", [
  join(root, "scripts/type.py"), design, String(text.small.opsz),
], { encoding: "utf8" }));

const { sketch, defaultPen, star } = await import(base + "illustration/pen.ts");
const { drawings } = await import(base + "illustration/drawings.ts");
const marks = harbour();

// The last stroke of the sea breaks into shorter, detached slivers of colour.
// Let the README itself show through between them and around the skyline.
const coast = [
  "M0 0H1363L1345 319 1341 402 1355 466 1358 499 1389 506 1391 537 1422 559 1406 581 1440 592 1415 603 1440 612 1341 625 1412 630 1276 662 1365 672 1150 682 1290 685 1021 711 1092 715 846 718 895 722 730 743 591 741 407 726 499 720 225 711 310 700 125 693 198 689 24 673 155 669 0 657 60 652 19 642 81 635 0 627 49 616 5 604 16 570 0 540Z",
  "M0 682l148 0 -87 6Z M67 698l90 -3 13 6Z M151 716l98 -8 91 10Z",
  "M302 734l71 -8 154 8 -74 5Z M391 749l155 -6 145 11 -89 6Z M573 771l133 -10 70 5Z",
  "M760 752l124 -19 117 -1 -81 14Z M950 725l167 -5 -56 10Z M1175 711l174 -18 -83 19Z",
  "M1271 686l152 -19 -35 10Z M536 783l98 -8 41 4Z M697 785l128 -21 45 4Z",
].join("");

for (const scheme of ["light", "dark"]) {
  const { fg } = palette[scheme];
  // Keep only the birds from the sky. The reading supplies its own disc.
  const birds = marks.filter(m => m.layer === "far" && m.ink === "page");
  const shore = marks.filter(m => !m.layer);
  const boat = marks.filter(m => m.layer === "near");
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1440" height="662" viewBox="0 126 1440 662">',
    "<title>Mohanad Tarek, Alexandria harbour</title>",
    `<defs><clipPath id="coast"><path d="${coast}"/></clipPath></defs>`,
    '<!-- sky -->',
    `<g transform="translate(-25 -9)">${markPaths(birds, scheme)}</g>`,
    `<g clip-path="url(#coast)">${markPaths(shore, scheme)}</g>`,
    `<g transform="translate(124 68) scale(.91)">${markPaths(boat, scheme)}</g>`,
    `<g transform="translate(26 279)" fill="${fg}">${type.name.svg}</g>`,
    `<g transform="translate(31 356)" fill="${palette[scheme].accent}">${type.place.svg}</g>`,
    '</svg>\n',
  ].join("\n");
  await writeFile(join(root, `art/plate-${scheme}.svg`), svg);
}
const disc = sketch(31, defaultPen, 0).cutCircle(0, 0, 147, 82).d;
await writeFile(join(root, "type/atlas.json"), JSON.stringify({
  palette, note: type.note, disc, sun: illustration.sun,
}) + "\n");

// The four linked objects use the website's 400-unit drawing grid. The two
// sheets come from the workbench. A second cut of paper gives them a visible
// edge on white. The little print and almanac use the same inks and pen.
function keepsakes() {
  const s = sketch(72, { ...defaultPen, weight: 11 });
  const shape = (corners, ink) => s.sheet(corners, ink);
  const page = [
    shape([[27, 88], [361, 56], [383, 296], [49, 330]], "shade"),
    shape([[24, 77], [354, 47], [376, 289], [46, 320]]),
    shape([[44, 101], [337, 73], [350, 226], [56, 255]], "tone-sand"),
    s.cutCircle(241, 143, 49, 21, "red"),
    shape([[53, 206], [157, 185], [346, 174], [351, 229], [58, 256]], "sea"),
    shape([[55, 227], [241, 204], [164, 228], [351, 208], [351, 233], [58, 256]], "deep"),
    shape([[111, 185], [174, 96], [184, 179]], "paper"),
    shape([[182, 121], [218, 175], [189, 178]], "paper"),
    shape([[100, 195], [224, 182], [199, 207], [128, 215]], "ink"),
    s.stroke([[177, 96], [188, 191]], { w: 0.55 }),
    s.stroke([[96, 233], [154, 229], [177, 232]], { ink: "foam", w: 0.56 }),
    s.stroke([[81, 280], [163, 271], [230, 268]], { ink: "clay", w: 0.66 }),
  ];
  function paperDrawing(drawing) {
    const pieces = drawing.draw(sketch(drawing.seed, { ...defaultPen, weight: 11 }));
    const edge = { ...pieces[0], ink: "shade" };
    return { edge, pieces };
  }
  const book = [
    shape([[74, 60], [319, 58], [329, 352], [86, 352]], "shade"),
    shape([[59, 62], [310, 56], [329, 341], [69, 345]]),
    shape([[69, 40], [325, 38], [308, 323], [69, 330]], "sea"),
    shape([[69, 40], [99, 40], [94, 329], [69, 330]], "deep"),
    s.cutCircle(202, 190, 72, 32, "paper"),
    s.cutCircle(235, 162, 66, 30, "sea"),
    shape(star(230, 162, 34), "limestone"),
    s.dot(276, 102, 7, "paper"),
    shape([[134, 325], [161, 323], [160, 375], [145, 358], [132, 375]], "red"),
  ];
  const cv = paperDrawing(drawings.qalam);
  const mail = paperDrawing(drawings.letter);
  return {
    Website: { pieces: page, turn: -2 },
    CV: { ...cv, turn: 9 },
    Email: { ...mail, turn: -5 },
    Almanac: { pieces: book, turn: 7 },
  };
}

for (const [label, { pieces, edge, turn }] of Object.entries(keepsakes())) {
  const title = type.links[label];
  for (const scheme of ["light", "dark"]) {
    const paths = marks => markPaths(marks, scheme);
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="154" height="132" viewBox="0 0 154 132">',
      `<title>${label}</title>`,
      `<g transform="translate(34 1) scale(.215) rotate(${turn} 200 200)">`,
      edge ? `<g transform="translate(-6 6) scale(1.035)">${paths([edge])}</g>` : "",
      paths(pieces), '</g>',
      `<g transform="translate(${(77 - title.width / 2).toFixed(1)} 117)" fill="${palette[scheme].fg}">${title.svg}</g>`,
      '</svg>\n',
    ].join("\n");
    await writeFile(join(root, `art/${label.toLowerCase()}-${scheme}.svg`), svg);
  }
}
