# QA report

The release is checked using the compiled site, not the Vite development server. The tests cover the main phone workflow on Chromium and WebKit. For procedures, see [OFFLINE_TEST_REPORT.md](OFFLINE_TEST_REPORT.md) and [tests](tests/). For images, see [screenshots](reports/screenshots/).

The product review covered first-run setup, selecting and resuming a stage, one-handed live counters, reading from the Quran, preparing offline files, finding the emergency shortcut, and recovering from missing files and browser restart. Larger-font review exposed an overflow in the mobile header; it was corrected by using a bounded layout for the logo and emergency actions. App and browser storage are verified from each instance.

Physical iPhone and VoiceOver testing: **NOT EXECUTED**. An iOS pairing record was present, but the device connection was unavailable for execution. Regional availability and cellular calls require local verification. The phone checklist covers installation, Airplane Mode, Files and Photos exports, text rendering and screen-reader use.

## Local production results

- 9 unit and integration checks passed, including a populated IndexedDB migration, concurrent writes, transactional rollback, Quran source integrity, encrypted backup and validated import.
- A full Chromium and WebKit run passed 28 browser cases. The final shell recovery change was then verified on both engines with 4 focused cases covering fresh and cold launches and loss of the entry script. The GitHub release workflow reruns the entire updated suite before deployment.
- Browser source snapshots cover the allowed phone widths and landscape, 200% text, reduced motion, night mode and Haram Mode. Axe returned zero WCAG A/AA violations in the scanned Sa’i screen in both engines.
- The emergency card, dynamic QR, photo import, downloadable booklet and backup payloads were verified without network. Platform-specific photo and file share sheets need physical-device confirmation.
- npm audit returned zero advisories for the locked dependency set at the time of verification.

- Repeated WebKit restart checks exposed a stale activation status after an update. The final implementation observes both the active registration and the page controller, and confirms the controller through a successful worker reply. The corrected update and missing-entry recovery tests passed twice per browser (8 cases).

## Published release

[Public Pages deployment](https://tasneemdabash.github.io/labbayk-umrah/) · [GitHub Actions release run](https://github.com/TasneemDabash/labbayk-umrah/actions/runs/50611981504)

The production URL served all 36 required files with the expected lengths and SHA-256 digests. The manifest, worker, scripts, stylesheet, icon dimensions and scope passed the HTTPS checks. The release version was 1d28a3391bff4dae31eb. [Production asset verification](reports/live-verification.json)

Synthetic WAV playback and seeking were tested in Chromium and WebKit. Both engines also imported and decoded local MP3 and M4A files with network disabled. The samples are test media and are excluded from distribution.

| Screen | Screenshot |
| --- | --- |
| Welcome | [Opening](reports/screenshots/01-welcome.png) |
| Home | [Mobile](reports/screenshots/02-home.png) · [Desktop](reports/screenshots/10-desktop.png) |
| Rituals | [Journey](reports/screenshots/03-journey.png) · [Tawaf](reports/screenshots/04-tawaf.png) · [Sa’i](reports/screenshots/05-sai.png) |
| Reading | [Supplications](reports/screenshots/06-prayers.png) · [Quran](reports/screenshots/07-quran.png) |
| Travel access | [Emergency](reports/screenshots/08-emergency.png) · [Offline readiness](reports/screenshots/09-offline.png) |
| Learning | [Interactive 3D Kaaba](reports/screenshots/11-kaaba-3d.png) |

The successful release workflow executed 9 unit and integration cases and 30 browser cases before publishing. The earlier runs caught an update navigation race in the test and a stale WebKit readiness indicator in the app. Both corrections were required for the published release to pass.

Directly against the published HTTPS origin, 26 further browser cases passed, 13 in Chromium and 13 in WebKit. Four cases that intentionally interrupt a local test server or replace the worker in a controlled fixture ran in the predeployment suite. The production-origin run verified a cold offline launch, offline refresh, deep routes, writes and retained data, local audio, backup and restoration, and the emergency export. [Browser verification data](reports/browser-verification.json)
