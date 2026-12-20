# Offline test report

The automated checks use two independent techniques. Playwright network emulation disables transport after preparation for ordinary app interactions. An isolated static fixture also destroys incoming sockets after caching, then Chromium and WebKit open a persistent profile in a new browser process and load a deep link. An uncached request fails while the script, fonts, Quran and saved counter remain available. Fault tests change a response body, simulate missing downloads, verify a repair, and exercise inactive and waiting worker versions.

Device installation and Safari Airplane Mode have a separate in-app, user-confirmed challenge. **Physical iPhone Airplane Mode status: NOT EXECUTED.** Chromium and desktop WebKit runs do not establish the phone's storage retention behavior. [Device checklist](DEVICE_TEST_CHECKLIST_AR.md)

The main results, deployment run and remaining physical checks are summarized in [QA_REPORT.md](QA_REPORT.md).
