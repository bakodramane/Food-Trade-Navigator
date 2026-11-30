# Validation of the reviewed snapshot

The official FAOSTAT bulk catalogue and the FAO dataset and licence pages were retrieved on 29 November 2026. TM is dated 23 December 2025, TCL 24 July 2026 and FBS 23 November 2026. The exact URLs and archive digests are recorded in [the release lock](../config/approved-sources.json).

The snapshot covers 2010–2024 for 11 trade items. It contains 1,157,284 matrix rows and 148,764 national rows. In the pilot, TM has records for 181 identifiable current-country and territory reporters and TCL for 198. The remaining records and metadata include aggregates and other areas. All observed current-country TCL reporters have map geometry in the reviewed cut. The Food Balances panel covers nine published product groups and 107,521 selected observations.

## Direct archive checks

An independent extraction used ZIP members and named CSV columns, then checked decimal values, units and flags against the published JSON. All 13 selected rows passed. The examples include a small island, landlocked reporter, high-volume trader, imputed quantity and reported zero. This sample checks transformation fidelity within the downloaded FAOSTAT releases. It does not independently validate the original customs declarations. Reproduce with `python -m pipeline.spotcheck --raw raw`.

| Source | Reporter | Partner | Year | Item | Reported measure | Value | Flag |
| --- | --- | --- | ---: | --- | --- | ---: | --- |
| TM | Egypt | Russian Federation | 2024 | Wheat | Import, 1,000 USD | 3,057,344 | A |
| TM | Egypt | Russian Federation | 2024 | Wheat | Import, t | 9,012,082.58 | I |
| TM | United States | Mexico | 2024 | Wheat | Export, 1,000 USD | 1,050,378 | A |
| TM | United States | Mexico | 2024 | Wheat | Export, t | 3,796,895.20 | A |
| TM | Seychelles | Singapore | 2024 | Wheat | Import, 1,000 USD | 56 | A |
| TM | Seychelles | Singapore | 2024 | Wheat | Import, t | 75.09 | A |
| TM | Zimbabwe | South Africa | 2024 | Wheat | Import, 1,000 USD | 52,977 | A |
| TM | Zimbabwe | Mozambique | 2024 | Wheat | Export, t | 30 | A |
| TM | Cambodia | Republic of Korea | 2024 | Wheat | Export, 1,000 USD | 0 | A |
| TM | France | Belgium | 2024 | Wheat | Export, t | 2,544,408.95 | A |
| TCL | Egypt | National | 2024 | Wheat | Import, 1,000 USD | 4,442,761 | A |
| TCL | Seychelles | National | 2024 | Wheat | Import, 1,000 USD | 86 | A |
| TCL | United States | National | 2024 | Wheat | Import, 1,000 USD | 784,096 | A |

## Reconciliation

National positives matched identified TM observations in 78,439 country, product, period and measure combinations. Median coverage was 100%. The counts were 61,423 at 90–100%, 2,962 below 90% and 14,054 above 100%. Another 18,687 positive national figures had no identified TM partner observation. Egypt's 2024 wheat import value is equal in both series, while Seychelles' identified sum also matches for wheat in 2024. Countries and quantities with mismatches remain visible, with concentration withheld where the coverage rules fail. Separate source revisions, rounding and unidentified partners can contribute to differences. A row-by-row determination of causes was outside this review.

The [reconciliation evidence](reconciliation.json) includes a sample spanning 2010, 2017 and 2024, three trade commodities and six reporting countries. Reproduce with `python -m pipeline.reconcile`. For FBS, Egypt's 2024 Wheat and products record has 9,437 production, 13,430 imports, 1,749 exports and 18,571 official domestic supply in thousands of tonnes. Apparent supply is 21,118, yielding 63.60% import dependency and 44.69% self-sufficiency. Stock variation is a separate published 2,547. For Africa’s 2024 wheat imports, 187,713 of 7,601,492 thousand USD in mapped bilateral values were intra-regional (2.47%). The bilateral sum covers 51.98% of the available national aggregate of 14,625,160 thousand USD, so the share describes a partial picture.

## Browser and performance evidence

CI runs offline Chromium smoke tests on every pull request against a synthetic snapshot (`npm run build:fixture` then `npm run test:fixture`). The fixture covers six countries, two items and 2021–2024, with an unavailable declaration, a reported zero, a missing national row and a reporter at 83% known-partner coverage. The tests check flows and arrow direction, mirror declarations, missing-data hatching, change maps, compound growth with a gap, CSV and SVG downloads, withheld concentration, mobile width, axe WCAG 2.2 AA tags and the absence of CSP violations under the production policy. The fixture suite also covers the French interface and language switching, and drag, Ctrl + wheel and reset map navigation. These figures are synthetic and test behaviour only; the release-specific suite below still requires the official snapshot.

Chromium checks cover search, adding a map selection, reversing direction, totals, quantity, annual values, shareable URL and browser history, CSV, an empty bilateral selection, retry, stale responses, mobile width, keyboard zoom, scenario input, regional shares, change maps, year playback, mirror and comparison panels, and non-WebGL rendering. The mobile page was scanned with axe WCAG 2.0 A/AA, 2.1 AA and 2.2 AA tags. On 30 November 2026 the locked archives were downloaded again on Windows 11, matched the release-lock digests, and all 10 official-data Chromium tests passed (Playwright 1.58.2, Chromium headless shell 1255). Wider assistive-technology, Safari and Firefox review remains open.

The Vite production JavaScript is about 37 kB gzip, including both interface languages (26 kB before the French interface and lint-driven changes). The default official manifest, selected-year totals, reporter bilateral history, annual totals, Food Balances and map geometry sum to about 97 kB gzip. The largest bilateral partition is about 145 kB uncompressed. The complete static data directory contains about 44 MB of file payload across 5,393 JSON files. The default browser path requests only the selected partitions.

On Linux headless Chromium 156 using the local production preview, three cold mobile runs rendered the first route in 1.75–1.84 seconds at 390 × 844, with 4× CPU slowdown, 150 ms latency and 1.6 Mb/s download. Four cached flow toggles took 88–137 ms without throttling. These are local preview measurements.

The reviewed lockfile passed `npm audit` with zero findings. The tracked-text scan checks common key patterns and does not replace a repository-history or infrastructure audit. The build, unit, pipeline and browser suites have run on Windows 11; a live GitHub Pages check remains unverified.
