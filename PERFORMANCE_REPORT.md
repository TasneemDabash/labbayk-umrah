# Performance measurements

The production build precaches its entire essential asset inventory. The entry bundle, critical CSS and first view load before optional route code executes. The 3D renderer is lazy, uses a bounded pixel ratio, stops animation when hidden or out of view and disposes resources on exit. The renderer's standalone bundle remains in the offline precache, so the 2D and 3D educational experiences are ready after installation.

Exact release, asset sizes, and five startup samples per engine are written by [scripts/capture.mjs](scripts/capture.mjs) to [reports/measurements.json](reports/measurements.json). Timings measure browser navigation to the interactive introduction on a cold profile and to a visible Tawaf screen after preparation, blocking network and opening a new page. They are measured in a desktop browser with a mobile viewport. Transfer gzip and storage sizes are separate measurements. The app stores no audio by default. Imported audio uses the source file size, up to 32 MiB per surah, plus IndexedDB overhead.

## Production build 1d28a3391bff4dae31eb

| Measurement | Result |
| --- | --- |
| Essential files | 36 |
| Essential bytes stored as responses | 2,923,506 bytes (2.79 MiB) |
| Total asset size with gzip applied independently | 945,567 bytes |
| Initial JavaScript | 392,462 bytes raw, 122.71 kB gzip |
| CSS | 34,695 bytes raw, about 8.84 kB gzip |
| Quran source data | 1,448,112 bytes |
| Lazy 3D module | about 533.55 kB raw and 133.76 kB gzip |
| Default recitation storage | 0 bytes |

Local production preview, five samples per engine, 390×844 viewport, macOS 15.4.1. The offline view was opened in a new page after preparation and blocking network access.

| Browser | Median online introduction | Median offline Tawaf |
| --- | ---: | ---: |
| Chromium 156.0.8078.4 | 660 ms | 1,092 ms |
| Playwright WebKit 27.2 | 622 ms | 613 ms |

Online and offline home screenshots in the stable reduced-motion capture were byte-identical. These timings describe the local preview, with no throttling and no physical phone measurement. A browser can keep two cached releases during upgrades. Photos, personal records and imported recitations use additional device storage.
