# Accessibility report

The interface uses Arabic with RTL layout and explicit LTR direction for phone numbers and English emergency text. The core routes use scoped headings, landmark navigation, focus management, named icons and touch controls, status feedback, and native modal dialogs. Counter completion and undo require deliberate input. With optional hold enabled, keyboard activation opens a confirmation dialog.

Thin borders, color, text, icons and focus indicators communicate status. Reading size adjusts up to 200% and line spacing is configurable. Browser zoom remains available. Reduced-motion settings and low-power mode replace the 3D canvas with an SVG and maintain a text description of the same route. The persistent navigation and page layout include safe-area insets and dynamic viewport sizing.

Automated layout checks cover 320×568, 375×667, 390×844, 393×852, 414×896, 430×932, 440×956 and 852×393. The suite also checks 200% text, night mode and Haram Mode, and runs axe-core WCAG A/AA checks on the live Sa’i screen. Test outcomes are recorded in [QA_REPORT.md](QA_REPORT.md).

A full manual WCAG conformance or VoiceOver review on installed iOS is outside the completed browser run. Use the [physical device checklist](DEVICE_TEST_CHECKLIST_AR.md) for the remaining VoiceOver, keyboard, landscape, safe-area and Home Screen interaction checks.
