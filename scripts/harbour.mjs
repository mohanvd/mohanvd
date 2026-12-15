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
    if (context.parentURL?.startsWith(base) && /^\.\.?\//.test(name) && !name.endsWith(".ts")) {
      return next(name + ".ts", context);
    }
    return next(name, context);
  },
});
const { palette, text } = await import(base + "tokens.ts");
const { harbour } = await import(base + "illustration/harbour.ts");
const { markPaths } = await import(base + "illustration/paths.ts");
const type = JSON.parse(execFileSync(process.env.PYTHON || "python", [
  join(root, "scripts/type.py"), design, String(text.small.opsz),
], { encoding: "utf8" }));

const marks = harbour();
for (const scheme of ["light", "dark"]) {
  const { bg, fg } = palette[scheme];
  const plane = layer => markPaths(marks.filter(m => m.layer === layer), scheme);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="624" viewBox="0 134 1440 624">',
    '<title>Mohanad Tarek, Alexandria harbour</title>',
    `<rect y="134" width="1440" height="624" fill="${bg}"/>`,
    `<g transform="translate(0 31)">${plane("far")}</g>`,
    plane(undefined),
    `<g transform="translate(117 89) scale(.87)">${plane("near")}</g>`,
    `<g transform="translate(52 363)" fill="${fg}">${type.name}</g>`,
    '</svg>\n',
  ].join("\n");
  await writeFile(join(root, `art/harbour-${scheme}.svg`), svg);
}
await writeFile(join(root, "type/atlas.json"), JSON.stringify({ palette, note: type.note }) + "\n");
