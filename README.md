# لَبَّيْك | Labbayk

رفيقة عربية للعمرة تعمل كتطبيق ويب يُثبّت على الشاشة الرئيسية. فيها دليل المناسك، عدّادا الطواف والسعي، القرآن والأذكار، مكتبة الدعاء، أحبّتي، الرسائل، المسبحة، دليل المدينة، والطوارئ. يبدأ الإصدار العام بدون اسم ويقبل اسمكِ وملف إعداداتكِ محليًا.

[نسخة نيمو](https://tasneemdabash.github.io/labbayk-umrah/) · [نسخة سندس](https://tasneemdabash.github.io/labbayk-umrah/sundus/) · [نسخة نداء](https://tasneemdabash.github.io/labbayk-umrah/nidaa/) · [نسخة آلاء](https://tasneemdabash.github.io/labbayk-umrah/alaa/)

[طريقة التثبيت](INSTALL_IPHONE_AR.md) · [اختبار وضع الطيران](DEVICE_TEST_CHECKLIST_AR.md)

## قبل السفر

1. ثبّتي التطبيق من Safari وافتحيه من الأيقونة.
2. من **جاهزية الأوفلاين** جهّزي الملفات، ثم افحصيها.
3. نفّذي اختبار وضع الطيران وإعادة الفتح من الأيقونة. افحصي الطوارئ والقرآن والعدادات وبياناتكِ المحفوظة.
4. احفظي نسخة محلية وكتيّبًا وبطاقة طوارئ في **على الـ iPhone الخاص بي**. فيها بديل إذا احتجتِ المعلومات وما قدر التطبيق يفتح.

## تطوير وفحص

يتطلب البناء Node.js 22.12 أو أحدث. يتولّى GitHub Actions التحقق من البناء والاختبارات قبل نشر الملفات الثابتة. يشغّل الخادم المحلي نسخة الإنتاج في مسار فرعي مماثل لـ GitHub Pages.

```sh
npm ci
npm run build
npm run verify:assets
npm test
npx playwright install chromium webkit
npm run test:e2e
npm run preview
```

| الموضوع | الملف |
| --- | --- |
| تخزين البيانات والأوفلاين | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) |
| الخصوصية والتشفير | [PRIVACY.md](PRIVACY.md) |
| الاستيراد والنسخ والكتيّب | [BACKUP_AND_RESTORE_AR.md](BACKUP_AND_RESTORE_AR.md) |
| مرجع المحتوى | [RELIGIOUS_CONTENT_SOURCES.md](RELIGIOUS_CONTENT_SOURCES.md) |
| القياسات والاختبارات | [QA_REPORT.md](QA_REPORT.md) · [ACCESSIBILITY_REPORT.md](ACCESSIBILITY_REPORT.md) · [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) |
| الاستضافة والإصدارات | [DEPLOYMENT.md](DEPLOYMENT.md) · [FUTURE_PROFILES.md](FUTURE_PROFILES.md) · [CHANGELOG.md](CHANGELOG.md) |

بيانات شخصيّة للتجربة فقط في [نموذج الاستيراد](examples/personal-import.example.json). نص القرآن من تنزيل بترخيصه الأصلي مع شرط النقل الحرفي. تراخيص الخطوط والمكتبات المضمّنة تُنسخ إلى ملفات البناء.
