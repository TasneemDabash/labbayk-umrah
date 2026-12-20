# Publishing

The public site is [Labbayk on GitHub Pages](https://tasneemdabash.github.io/labbayk-umrah/). The generic source is in [labbayk-umrah](https://github.com/TasneemDabash/labbayk-umrah). The static site needs HTTPS and serves its own complete resources. Hosting uses a public GitHub Free repository and standard public GitHub Actions runners. GitHub lists a 1 GB limit on a published Pages site and a soft 100 GB monthly bandwidth limit. [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [GitHub Actions billing](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions)

In repository Settings → Pages select **GitHub Actions** as the publishing source. The checked-in [workflow](.github/workflows/pages.yml) runs unit tests, type checking, the production build, integrity verification, and Chromium and WebKit production tests before deploying the static asset directory. The Pages job alone receives Pages write and an OIDC token. [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Smoke testing the release

```sh
npm run build
npm run verify:assets
PLAYWRIGHT_BASE_URL=https://tasneemdabash.github.io/labbayk-umrah/ npm run test:e2e
```

Check the production manifest, icons, HTTPS responses, every content hash from `precache.json`, worker scope, deep routes, and cold offline startup. The fault-injection tests use a local controlled release and are skipped against the live URL. The screenshot and measurement script can be called with that same `PLAYWRIGHT_BASE_URL`.

For a failed update, keep the previous complete cache while repairing deployment. Publish the last tested static artifact or rerun the last good commit with its lockfile. Compare database schema compatibility first. A release which can no longer read the current database must leave it intact so a compatible application can recover it. Restart the release checks after rollback.
