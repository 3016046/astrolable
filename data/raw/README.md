# Raw data (do not edit)

Copied unchanged from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn,
commit `7e720a3` (2022-07-05), folder `data/`. Licensed BSD-3-Clause: see `LICENSE-d3-celestial`.

| File | Used for |
|---|---|
| `constellations.bounds.json` | IAU boundaries (from Davenhall & Leggett 1989, CDS VI/49), J2000 |
| `constellations.json` | Names, English names, genitives, label positions |
| `constellations.lines.json` | Stick figures |
| `stars.6.json` | Star positions and magnitudes (XHIP) |
| `starnames.json` | Star names and the constellation each star is in |
| `asterisms.json` | Asterisms, so we can reject "Big Dipper" with a hint |

`scripts/build-data.ts` reads these and writes `public/game-data.json`.
Known problems it fixes: inconsistent ring winding, undensified edges,
3 off-grid vertices on the UMi/Cep border, Serpens split in two,
"Big Dipper"/"Little Dipper" as English names of UMa/UMi, and Crux's genitive.
