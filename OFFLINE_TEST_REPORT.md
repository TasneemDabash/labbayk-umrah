# Offline test report

The automated checks use two independent techniques. Playwright network emulation disables transport after preparation for ordinary app interactions. An isolated static fixture also destroys incoming sockets after caching, then Chromium and WebKit open a persistent profile in a new browser process and load a deep link. An uncached request fails while the script, fonts, Quran and saved counter remain available. Fault tests change a response body, simulate missing downloads, verify a repair, and exercise inactive and waiting worker versions.

Device installation and Safari Airplane Mode have a separate in-app, user-confirmed challenge. **Physical iPhone Airplane Mode status: NOT EXECUTED.** Chromium and desktop WebKit runs do not establish the phone's storage retention behavior. [Device checklist](DEVICE_TEST_CHECKLIST_AR.md)

The main results, deployment run and remaining physical checks are summarized in [QA_REPORT.md](QA_REPORT.md).

## Release 1d28a3391bff4dae31eb

GitHub Actions ran 9 unit/integration cases and 30 browser cases across Chromium and WebKit before publishing. Local repeated tests also passed the interrupted-update and missing-entry recovery cases twice in each browser. The live asset check compared the hashes and lengths of all 36 required files after deployment. [Successful Pages run](https://github.com/TasneemDabash/labbayk-umrah/actions/runs/50611981504) · [HTTPS verification data](reports/live-verification.json)

The live origin passed **26** browser cases after verified preparation and programmatically disabled network. Chromium and WebKit passed **13** each. The four controlled server-failure and replacement cases remained in the local/CI run. No failures were reported in the live run. [Browser verification data](reports/browser-verification.json)
