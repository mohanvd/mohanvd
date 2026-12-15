# Drawing the profile

Use Node 24 LTS. Run `npm ci --ignore-scripts`, `npm test` and `npm run draw`.
The last command writes the two pictures and their text equivalent to
`window/` (or `WINDOW_OUT`). Tests use fixed instants and offline responses.

## Harbour

The profile serves the checked-in SVGs in `art/`. Only refreshing those files
needs a checkout of the website. With Python, fonttools, brotli and uharfbuzz
installed, run `npm run harbour`. It looks for a sibling `mohanadtarek.com`
directory. To use another location run `npm run harbour -- path/to/checkout`.
Set `PYTHON` if the executable has another name.

The exporter imports the site's Qalam paths, scene and colour tokens. This
repository controls the crop, the position of each plane and the single line
of display type. It also writes the Newsreader glyphs and palettes for the
almanac to `type/atlas.json`. See [the font licence](../type/OFL-Newsreader.txt).
Review both SVGs and regenerate a reading before committing artwork changes.

## Alexandria readings

Look outside is scheduled four times daily in UTC. It also accepts a manual
run on main. Each successful run updates only the three files on the
`window` branch. If the remote changes mid-run the push fails safely.
The timestamp on the picture matters because both Actions and GitHub's
image cache can delay a refresh.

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
