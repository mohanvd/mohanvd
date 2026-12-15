# Drawing the profile

Use Node 24 LTS. Run `npm ci --ignore-scripts`, `npm test` and `npm run draw`.
The last command writes the harbour, the solar curve (light and dark SVGs of
each) and `reading.md` to `window/` or `WINDOW_OUT`. The tests use fixed
instants and offline responses.

## Harbour

The README links to four illustrated objects in `art/`. The scheduled job
uses the two `plate-*.svg` files in the same folder as templates. It fills
the sky with the local date and the reading for each theme. Only refreshing
the artwork needs the website. With Python, fonttools, brotli and uharfbuzz
installed, run `npm run harbour`. It looks for a sibling `mohanadtarek.com`
directory. To use another location run `npm run harbour -- path/to/checkout`.
Set `PYTHON` if the executable has another name.

The exporter imports the site's Qalam paths, scene and colour tokens. This
repository controls the crop, the position of each plane and the single line
of display type. It also writes the Newsreader glyphs and palettes for the
almanac to `type/atlas.json`. See [the font licence](../type/OFL-Newsreader.txt).
After changing the art, run `npm run draw` and inspect both prints and the
links at phone and desktop widths. The space inside a linked picture can
pick up GitHub's underline, so keep each link on one line in the README.

## Alexandria readings

Look outside is scheduled four times daily in UTC. It also accepts a manual
run on main. Each successful run updates only the five files on the
`window` branch. If the remote changes mid-run the push fails safely.
Both Actions and GitHub's image cache can delay a refresh. The prints show
the Alexandria calendar date. The almanac gives the full local timestamp.

The coordinates are a city reference point in Alexandria at sea level.
[Open-Meteo](https://open-meteo.com/en/docs) supplies the model temperature
and WMO conditions. A valid sample sets the instant for the entire reading.
Missing or invalid data, a different local date, or a sample more than
30 minutes old gives an astronomy-only reading at generation time.

[Astronomy Engine](https://github.com/cosinekitty/astronomy) computes local
rise, transit, set, apparent altitudes and lunar illumination. The curve
samples solar elevation at equal time intervals during daylight. Its baseline
is the horizon. Times use `Africa/Cairo` at each individual instant, including
the two occurrences of a repeated hour. The text version gives the UTC offset
of the reading. Rise and set assume a clear, level horizon.

GitHub's theme chooses the daylight or night print. The disc's position in
the composition is fixed. On the night print the illuminated fraction
sets the width of the lunar terminator, with the lit side on the right
while waxing and on the left while waning. Phase names use the illuminated
fraction rounded to the nearest percent. The almanac gives the actual
solar and lunar altitudes at the reading time in both themes.
