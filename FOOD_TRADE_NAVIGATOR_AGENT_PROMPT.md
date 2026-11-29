# Food-Trade-Navigator — implementation brief for a coding agent

**Repository:** https://github.com/bakodramane/Food-Trade-Navigator  
**Target:** production-quality open-source public web application, delivered incrementally  
**Language:** British English; internationalisation-ready  
**Reference concept:** https://karpathy.ai/usaciv/ (interaction inspiration, not a requirement to copy code or assets)

## 1. Mission and operating instructions

Act as a senior full-stack engineer, geospatial visualisation specialist, data engineer and agricultural trade statistician. Build, test, document and prepare for deployment an interactive global food and agricultural trade explorer. Do not merely return a plan or mock-up: implement a working end-to-end application using verified public statistics. Prioritise statistical correctness, reproducibility, accessibility and low-cost maintenance over visual novelty.

The repository was inspected on 29 November 2026: public, default branch `main`, with README.md and LICENSE only. Reinspect the actual checkout, read any AGENTS.md instructions, preserve the existing licence and user changes, and record the starting commit. If the repository has evolved, adapt rather than overwrite. Work on `feat/food-trade-navigator-mvp` or the assigned branch. Do not force-push, merge to main, purchase services or change repository settings without authorisation. Make small coherent commits, verify they exist, and push/open a draft PR if the environment permits. If not, provide the commit SHA and exact recovery/push commands. Never claim an artefact or deployment exists without verification.

## 2. Product objectives and users

Help analysts answer: Who supplies a country's wheat or rice? Where does a country's cocoa go? How has supplier concentration changed? Which countries rely heavily on imports? How much of a selected country's imports is sourced from a particular exporter? How do trade patterns differ across regions and time?

Primary users: FAO and other international organisations, national statistical offices (NSOs), ministries of agriculture and trade, food security analysts, researchers, journalists, students and the public. Position the project as an independent prototype using official sources, not an official FAO product or an endorsed early-warning system.

## 3. Scope and priorities

### P0 — release MVP

- World map, country search and selection, commodity search, reference year, imports/exports toggle and value/quantity toggle.
- Directed bilateral flows for the selected reporting country; selectable trading partners; ranked partner list; choropleth mode for national trade totals.
- Country and commodity profiles: national totals, partner shares, balance, annual trend, top suppliers/destinations and concentration indicators where coverage permits.
- Data source, year, reporting perspective, units, flags, coverage and methodology visible in every view; downloadable filtered data and shareable URL.
- Real public FAOSTAT data, reproducible ETL, static hosting, automated tests and user documentation.

### P1 — analytical expansion

- Import dependency and self-sufficiency from compatible food balance data; regional trade and intra/inter-regional shares; comparison of two to four countries; year animation and change maps.
- Supplier exposure scenario, partner diversification trend, unit values, mirror-reporting discrepancy diagnostic, commodity portfolios and downloadable country brief.
- French translation and configuration for national deployments. Implement after P0 passes, unless dependency or data availability blocks a module; document limitations rather than substitute invented observations.

### P2 — optional roadmap

- UN Comtrade HS detail and monthly trade; more languages; reproducible national customs-data adapter; additional supply-chain indicators and advanced network analysis. Keep outside the critical path. Do not assume fisheries, forestry, services, informal trade or transit are covered by the agricultural dataset.

## 4. Authoritative data acquisition

Start with these sources; verify current documentation, endpoints, fields, licence and redistribution terms before use. Do not assume an endpoint, domain code, credential format or latest year is stable.

| Source | Purpose | Priority |
|---|---|---|
| [FAOSTAT](https://www.fao.org/faostat/en/) / [Detailed trade matrix catalogue](https://data.fao.org/catalog/dataset/955a7b61-ce56-4a04-adf5-61a3012eec84) | Bilateral annual agricultural trade by reporter, partner, item, element, year | P0 |
| FAOSTAT Crops and livestock products (Trade) | National imports/exports and reconciliation benchmarks | P0 |
| [FAOSTAT Food Balances](https://data.fao.org/catalog/iso/2f264bb6-1238-459a-bf8b-0e2d0a16804a) | Production, imports, exports and domestic supply, compatible items only | P1 |
| FAOSTAT production and population datasets | Additional context and validated per-capita metrics | P1 |
| [UN Comtrade API](https://comtrade.un.org/en/api-docs) / [access conditions](https://comtrade.un.org/en/subscriptions) | Optional HS-level detail and monthly series; separate source/perspective | P2 |
| [UN M49](https://unstats.un.org/unsd/methodology/m49/) | Geographic codes and regional classification | P0 |
| [Natural Earth](https://www.naturalearthdata.com/) or approved alternative | Map geometries; explicitly review boundary treatment | P0 |

Use FAOSTAT bulk download as the default for full historical extraction; implement an API adapter if documented access is available. Prefer official bulk catalogue links over hard-coded guessed URLs. Support environment variables `FAOSTAT_API_KEY` (if applicable), `FAOSTAT_API_BASE_URL`, `COMTRADE_API_KEY`, and a local input directory. These are proposed internal names, not assertions about provider authentication. Discover and document actual authentication requirements. Never request secrets in source files, prompts, browser bundles, logs, URLs or screenshots. Use an untracked `.env`, `.env.example` with empty placeholders, and GitHub Actions secrets when needed. No credentials are required for visitors. If network or credentials are unavailable, provide deterministic synthetic test fixtures clearly marked as such and a local bulk import command; do not publish synthetic data as official.

UN Comtrade full bulk access may require premium subscription; never make this a requirement for the free MVP. Respect rate limits, provider terms, retry-after, timeouts and caching. No unauthorised scraping or circumvention. Confirm rights for derived and redistributed data separately from code licensing; if redistribution is not permitted, offer a build-from-source procedure and only publish allowed outputs.

## 5. Coverage and release strategy

Discover available years from source metadata and actual observations. Start with 2010 onward through the latest sufficiently covered year, subject to the source's actual coverage. Provide at least five comparable years where available. Default to latest sufficiently complete common year for the selected view, not the system year. Display incomplete recent years explicitly; never silently fill gaps. Include all available reporting countries and territories with valid mappings, and begin with wheat, maize, rice (clearly specified forms), soybeans, sugar, palm oil, cocoa beans, coffee and selected meat/dairy products. Expand to all eligible leaf commodities via the same pipeline. Build a documented catalogue distinguishing primary, processed, food and non-food items; do not combine paddy and milled rice or other processing stages without a justified conversion. Never label a pilot commodity subset as all agricultural trade.

## 6. Data engineering and contracts

Recommended pipeline: Python with DuckDB/Polars or equivalent, typed validation, Parquet intermediate storage, versioned compact JSON or Parquet partitions for the frontend. Stream large zipped CSV files; restrict archive extraction paths, sizes and types; retain raw immutable snapshots locally or in permitted storage. Avoid committing giant raw archives to Git. Record retrieval date UTC, source publication/release, checksum, source URL, licence, schema version, coverage and transformation commit. Build idempotent stages: discover → fetch → validate raw → normalise → harmonise → aggregate → reconcile → publish. Atomic publication only after validation; retain the last valid dataset on failure.

Canonical bilateral fact grain: source + release + frequency + period + reporter_id + partner_id + flow + item_id + classification_version + measure + unit (plus any source dimensions needed to preserve uniqueness). Fields include original codes/labels, normalised value (nullable), original value/unit, flag, reporting status, provenance and mapping status. Model national totals separately. Preserve source records and code crosswalks; do not parse labels as IDs. Use explicit code types as strings, preserving leading zeros. Map FAOSTAT area and item codes to stable internal IDs; map countries to ISO/M49 where valid, keep non-standard and historical entities explicit. Avoid a current-border mapping for historical entities without documentation. Maintain unmatched-code report and distinguish unmappable geography from absent data. Store aggregates separately from leaf countries and items; never add a parent and its children together.

Data partitions should support fast lookups by year, commodity, reporter and flow; a national totals index and metadata manifest should load before detailed partitions. Choose partition granularity based on measured transfer sizes and hosting constraints. Avoid publishing every possible cube combination. Verify partition joins, uniqueness and totals. Document schema migration and backwards compatibility. Include example JSON schema and data dictionary.

### Trade perspective rules (non-negotiable)

For imports, selected reporter is destination and partner is origin; for exports, reporter is origin and partner is destination. The same economic movement may be recorded on both sides: never sum importer and exporter declarations. Select one reporting perspective for each global flow view, label it and use a consistent denominator. Mirror data may fill gaps only in an explicit optional series with provenance and a documented policy; no silent replacement. Differences can arise from CIF/FOB valuation, timing, partner attribution, re-exports and reporting practices. Trade flows are merchandise movements, not necessarily domestic production or final consumption.

Preserve missing, suppressed, estimated, provisional, official and zero distinctions as defined by the provider. Do not assume every absent bilateral record is zero. Negative or unusual source values must be flagged and investigated, not automatically discarded. Normalise value units (e.g. thousands of USD to USD only after checking source metadata); distinguish nominal values from real values. Standardise mass units only when convertible. Do not sum incompatible units or calculate unit values from unmatched records. Keep 'World', unspecified partner and special areas explicit; never map them as countries. Expose unallocated trade in totals/coverage.

## 7. Statistical indicators and interpretation

Implement calculations as testable pure functions with documented inputs, denominators, units and missing-data rules. Use same period, item definition, source, perspective and valuation basis where applicable. Prefer official national totals for national metrics; reconcile with bilateral sums and report differences instead of forcing them equal.

| Indicator | Definition and rules |
|---|---|
| Imports M / exports X | National totals by selected item, year, measure; source-reported totals preferred |
| Trade balance | X − M, in same units; do not interpret as profit |
| Partner share | bilateral flow / corresponding national total × 100; label if instead using known-partner sum |
| Top-k concentration | Sum of k largest partner shares; report k and known-partner coverage |
| HHI | Sum of squared partner fractions among known partners; range 0–1; distinguish conditional HHI from full distribution; show coverage; no HHI if denominator unavailable |
| Year-on-year change | 100 × (current − prior) / prior; undefined for zero or missing baseline |
| CAGR | 100 × ((end/start)^(1/n) − 1); positive start/end, actual elapsed years; flag missing intermediate years |
| Import dependency ratio (IDR) | 100 × M/(P+M−X) using compatible physical quantities and documented FAO definition; denominator > 0; no arbitrary cap at 100 |
| Self-sufficiency ratio | 100 × P/(P+M−X), same consistency rules; distinct from IDR and not its complement |
| Unit value | matched trade USD / matched tonnes; not a retail or market price; exclude zero denominator and flag composition changes |
| Bilateral discrepancy | exporter-reported X versus importer-reported M for same direction, product and year; show absolute and symmetric relative difference if both available |
| Intra-regional share | within-region flows divided by corresponding region's total flows, consistent perspective and membership; avoid aggregate double counting |

For dependency indicators use the same Food Balances series for P/M/X where possible, not incompatible detailed-trade and production classifications. Follow the [FAO Food Balance Sheets handbook](https://www.fao.org/4/X9892E/X9892e01.htm) and current metadata; explain stock variations and why simplified apparent supply differs from official domestic supply. Do not conflate import dependence with food insecurity or nutritional adequacy. Display values above 100 with explanatory flags; undefined values remain null. Do not impute country-level ratios merely to colour a map. For regional ratios aggregate numerator and denominator before division, not arithmetic means of country ratios.

Coverage = sum of identified partner flows / matching national total, when meaningful; if coverage exceeds 100%, flag mismatch, do not clamp. Set a configurable conservative threshold (initial proposal 90%) below which concentration is marked partial or withheld; justify threshold in methodology. Rankings must expose eligible population, ties and missing records. Use deterministic sorting. For multi-commodity totals, use non-overlapping item sets; quantity aggregates are not nutritional equivalents. No arbitrary composite vulnerability index in MVP.

## 8. Interactive UX and map design

Build a distinctive editorial-style map-first interface, borrowing the exploration philosophy of USACiv, not copying its branding. Desktop: compact filter bar, map occupying central canvas, contextual country panel and ranked partner list. Mobile: map plus collapsible controls and bottom/detail panel. Design for both exploration and direct lookup. Provide keyboard-accessible table alternative for every map.

- Landing: concise explanation, data vintage, default example (wheat imports of a well-covered country, chosen based on actual data), searchable country/commodity selectors and reset.
- Country selection: click/keyboard/search; hover or focus shows exact value, unit, year, flag and source. Preserve selection on switching layers where valid.
- Flow map: arrows or animation clearly indicate direction; width proportional to an explicitly documented transform (e.g. square root); top-N configurable for rendering, with omitted flow share shown. Lines are schematic links between representative points, NOT actual shipping routes. Handle antimeridian, overlapping arcs and small island states; zoom, pan and reset. Use neutral treatment for disputed boundaries, explicit attribution and review before institutional deployment.
- Choropleth: sequential palette for nonnegative magnitude, diverging around zero for balance/change, grey/hatching for missing; visible units and legend. Allow linear/log scale where meaningful (zero handling explicit); use fixed breaks across comparisons or visibly disclose changing breaks.
- Country profile: imports/exports, net balance, top commodities, partner ranking with shares, trend chart, source quality notes; avoid mixing years without labels.
- Commodity profile: top importers/exporters, map, selected-country trend, global totals with reporting perspective and coverage caveat.
- Comparison: synchronised years/units and scales; no comparison across incompatible commodity definitions.
- URL query or hash stores selected country, partner, year, commodity, flow, measure and view; validate parameters; support browser back/forward and stable GitHub Pages paths.
- Downloads: CSV of the full filtered table (not just displayed top N), metadata JSON, and optionally PNG/SVG map with title, source and vintage. Guard spreadsheet formula injection in exported text; preserve numeric types and UTF-8. Include share/copy link.
- Accessibility: target WCAG 2.2 AA, keyboard controls, visible focus, semantic headings, screen-reader labels, colourblind-safe palette, reduced motion, non-hover-only interactions, readable responsive layout and non-WebGL fallback. Avoid map-only information.

### P1 supplier exposure scenario

Let a user select an importer, commodity, supplier and hypothetical reduction r between 0 and 100%. Baseline exposed imports = bilateral imports × r/100; share of national imports = exposed imports / M × 100. If compatible domestic supply exists, show exposure relative to apparent supply separately. Clearly label as static arithmetic scenario, not forecast: no substitution, behavioural response, price effects, stocks, rerouting or causal effects modelled. Unknown data yields unavailable output. Offer comparison of alternative suppliers by observed export volume, not claims about available capacity or feasibility.

## 9. Technical architecture

Default recommendation: React + TypeScript + Vite, MapLibre GL JS or deck.gl for flows with lightweight self-hosted geometries, accessible chart library (e.g. ECharts), Python ETL, static GitHub Pages deployment. Evaluate bundle size and WebGL support; choose simpler SVG/Canvas rendering if adequate. Pin supported versions and lock dependencies; document architecture decisions. Avoid paid basemap services, mandatory database/API servers, authentication or external AI APIs in MVP. Prefer self-hosted assets and avoid leaking user data via third-party telemetry. No production API secrets in `VITE_*` variables. Use runtime schema checks on data manifests and partitions. Load data lazily, cancel stale requests and memoise expensive transformations. Use a worker for heavy client-side processing if measured necessary.

Suggested structure (adapt to existing repository conventions):

```text
src/{components,features,maps,charts,data,metrics,i18n,types,utils}/
public/{geo,data/manifest.json}
pipeline/{adapters,transforms,validation,publish}/
config/{commodities,geographies,sources}/
tests/{fixtures,unit,integration,e2e}/
docs/{architecture,data-dictionary,methodology,validation,deployment,country-adaptation}/
.github/workflows/{ci,deploy,data-refresh}.yml
README.md  LICENSE  AGENTS.md  .env.example  .gitignore
```

Provide actual runnable commands in README for setup, data fetch/build, local-file import, fixture build, frontend dev, production build, tests and preview. Suggested commands (`npm ci`, `npm run dev`, `npm run build`, `npm run test`, `npm run test:e2e`, `python -m pipeline ...`) are illustrative; implement or update docs to match. Support Windows and Linux, no administrator privileges, reproducible clean checkout. Provide pinned Python environment and clear error messages.

## 10. Quality assurance and performance

- Unit tests for every metric: known examples, missing, zero denominators, negative corrections, >100% IDR, incompatible units, incomplete partners, aggregate exclusions, historical entities and rounding. Example: M=100, X=20, P=120 → IDR=50%, SSR=60%, balance=−80; partner shares 0.6/0.4 → HHI=0.52; 25% loss of a 60-tonne supplier → 15 tonnes exposure. Synthetic examples are tests only.
- ETL tests for duplicate grain, schema drift, source flags, code mapping, unit conversion, malformed input, zip safety, unexpected classifications, revision comparisons and deterministic rebuild from same snapshot.
- Reconcile bilateral partner sums to matching national totals across a stratified sample of countries, years and items; report coverage/mismatch distributions, thresholds, reasons and exceptions. Independently reproduce at least ten real observations against official tables/downloads (include importer, exporter, year, item, measure, units, source link and extraction vintage). Test at least one small island, landlocked country and high-volume trader. Never fabricate validation evidence. Report skipped checks.
- Browser E2E: country search, map selection, toggles, direction, filters, URL restoration, download, missing year, error/retry, mobile, keyboard navigation and non-WebGL fallback. Test stale request races and no-data states. Use Playwright or equivalent; automated accessibility checks plus manual review.
- CI: lint, formatting, type checks, Python tests, frontend tests, production build, fixture smoke tests, secret scan, dependency vulnerability review; pin actions to reviewed versions/SHAs, least privilege. Avoid silently suppressing failures.
- Performance targets (proposed, measure and report environment): initial compressed JS ≤ 500 KB where practicable excluding lazy modules; first useful view ≤ 5 s on simulated mid-range mobile/slow 4G; cached country/filter update ≤ 300 ms typical; no full global matrix download on initial load. Document measured partition sizes and slowest queries; make budgets realistic and report misses. Progressive loading and table fallback for low bandwidth.

## 11. Deployment, maintenance and security

Prepare GitHub Pages build with correct repository subpath (`/Food-Trade-Navigator/`) and base-aware assets. Prefer hash routing or a verified static routing solution. Expected URL after successful enablement: https://bakodramane.github.io/Food-Trade-Navigator/ (not a claim it is live). Use a Pages workflow with narrowly scoped permissions and environment; verify preview/build and deployment status; if Pages settings require owner action, document exact steps. Never claim live deployment without checking.

Separate data-refresh workflow from untrusted PR CI; manual dispatch plus conservative scheduled check (e.g. monthly, since MVP is annual data). Fetch metadata first, rebuild only when source release changes; validate, produce reviewable release manifest and diff, and keep previous snapshot if failure. Do not automatically publish material revisions without review. Consider permitted GitHub release assets/static hosting for large partitions; verify size limits, CORS, availability and integrity before committing to architecture. Record retention/rollback procedure. No secrets on forked PRs, no privileged pull_request_target execution of untrusted code. Escape external labels and inputs, restrict fetch origins and redirects, enforce CSP compatible with hosting, avoid unsafe HTML, document vulnerability reporting and dependency updates. No analytics by default. Preserve existing licence and provide third-party notices and data attribution separately.

## 12. FAO and country-level adaptation

Create `docs/country-adaptation.md`: explain how an NSO or ministry can deploy its own instance with national customs or official trade statistics, configurable country branding, local language, commodity classification, time frequency, geography, publication calendar and disclosure policies. Provide a documented canonical CSV import template, field mapping, sample synthetic dataset, validation command and configuration-driven branding. National data may be more timely than global data; label source differences and do not merge them silently. Subnational origin/destination is optional only where source definitions and disclosure permit; customs ports are not necessarily production/consumption locations. No confidential trader-level data or personal identifiers in public outputs; publish only authorised aggregates and apply national suppression rules, including complementary suppression where needed.

Document FAO use cases: technical assistance in dissemination, regional trade analysis, capacity development workshops, reusable open-source deployment kit, data quality diagnostics and linking food balance/trade analysis. Propose pilot with two or three willing countries, training materials and feedback protocol. Clearly distinguish proposed use from institutional endorsement. No FAO logo without permission. Provide a short user guide for policy analysts and a maintainer guide for NSO IT/statistical staff.

## 13. Execution phases and gates

1. **Audit and design:** inspect repo; verify licence, data documentation and availability; record architecture decisions, data contract, priorities, blockers and plan in `docs/IMPLEMENTATION_PLAN.md`. Continue implementation without waiting for routine decisions.
2. **Data foundation:** real data ingestion for pilot commodities, metadata manifest, validations, fixtures and reconciliation report. Gate: reproducible snapshot or clearly documented source-access blocker; fixture mode isolated.
3. **Vertical slice:** one real commodity/year/country through map, ranking, trend and CSV; confirm data matches source. Gate: tests and screenshot evidence.
4. **MVP breadth:** expand years/countries/commodities, add choropleth, profiles, share links, accessible fallbacks and error handling. Gate: all P0 acceptance criteria pass.
5. **Analytical extensions:** implement P1 in order of data readiness. Keep unvalidated modules hidden or labelled experimental; do not delay a reliable MVP for P2.
6. **Release readiness:** full QA, security review, performance measurements, docs, CI, Pages workflow, data refresh/rollback. Commit and create reviewable PR where possible. Do not merge automatically.

Maintain `docs/IMPLEMENTATION_STATUS.md` with completed items, evidence, known issues, next steps, branch and last verified commit at each phase. If interrupted, leave a working checkpoint, not only an uncommitted patch. If source access fails, implement all feasible parts and explicitly record missing real-data verification as a release blocker.

## 14. Definition of done / acceptance checklist

- [ ] Clean checkout builds and runs using documented commands on supported OS.
- [ ] Real, lawfully redistributable official data powers default production view, with source, vintage and coverage; no misleading mock data.
- [ ] Import/export arrows and partner rankings agree with reporting perspective; no double counting.
- [ ] National totals, bilateral flows and charts reconcile or explain differences; independent real-observation checks recorded.
- [ ] Correct units, flags, missingness and aggregate exclusions; metrics tested and methodologically documented.
- [ ] Country/commodity/year/measure selectors, map, table, profiles, trends, share links and CSV work end-to-end.
- [ ] Responsive UI, keyboard access, text/table fallback and visible legends; error and empty states tested.
- [ ] No committed secrets, critical unresolved security findings or unauthorised data/branding.
- [ ] CI checks actually run; report failures/skips; performance measured against targets.
- [ ] Deployment workflow and owner instructions tested as far as permissions allow; refresh and rollback documented.
- [ ] Country adaptation guide and sample configuration included; existing licence respected.
- [ ] Branch and commits verified; PR created if allowed; no silent merge; outstanding P1/P2 items listed.

## 15. Final agent handover

Return a concise implementation report containing: implemented features by P0/P1/P2; architecture decisions and deviations; source release, actual coverage, data rights and validation results; screenshots or paths to verified artefacts; commands and test results (pass/fail/skipped); performance and security findings; deployment URL only if verified; branch, full commit SHA, remote push/PR status; remaining blockers and prioritised next steps for the owner. List exact manual GitHub configuration actions if necessary. Distinguish proposed functionality from working functionality. If unable to push, provide reproducible recovery steps and preserve local commits. Do not claim success based on a plan alone.

**Start now:** inspect the checkout and source documentation, record the plan, then implement the smallest verified real-data vertical slice and proceed through the gates. Use safe defaults where requirements are unspecified; document decisions and continue. Ask only when a genuinely irreversible action, paid service, restricted data access or institutional approval is required.
