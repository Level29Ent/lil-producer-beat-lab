# Lil' Producer: Beat Lab

An offline, kid-friendly beat-making, vocal, and music video studio by Level 29 Entertainment, Houston, TX.

## Run locally

```bash
npm install
npm run dev
npm test
npm run build
```

Production files are written to `dist/`. The optional browser check is `node scripts/browser-check.mjs` and requires Playwright and Chrome; set `PLAYWRIGHT_PATH` to the installed Playwright module if needed. Regenerate icons with `node scripts/generate-assets.mjs`.

## Features

- Beat Town: explore a colorful town, meet the Little Jester Crew, and collect hidden sound crates.
- Beat School: seven interactive music production lessons.
- Beat Studio: eight-track, 16-step sequencer, four starter sound packs, bonus packs, song sections, mixer, and six local save slots.
- Vocal Booth and Music Video Studio: local recording, voice effects, WAV export, and video saving.
- Rise to Platinum: five story chapters, Rhythm Drop, Beat Battles, and an unlockable Studio Room.
- Jester Locker: five free playable Jesters, appearance customization, and gameplay-earned outfits.
- Friend Jam: private co-op jams and rhythm duels across tabs on the same device, or Pass & Jam.

## Capacitor

```bash
npx cap add ios
npx cap add android
npm run cap:sync
```

Merge the permission entries from `native-config/` into the generated native projects. Replace the generated native launcher icons with `assets/app-icon-1024.png`.

Native WebViews may not support browser-style Blob downloads. Before a store release, verify saving exported WAV and video files on physical iOS and Android devices and add a native file-saving bridge if required.

## Privacy

The app makes no external network requests. Microphone and camera recordings stay on the device. External links are available only in the Parent Zone.
