# Implementation plan

Starting checkout: `9a746945360354269ec8c44806dedb7136b46d3e`. Branch: `feat/food-trade-navigator-mvp`. Apache 2.0 applies to code.

1. Verify FAO bulk catalogue, releases, terms, schemas and units; use UN M49 for geographic classification and Natural Earth for boundaries.
2. Stream immutable FAOSTAT archives, select explicitly coded pilot items, preserve status and geography codes, and reconcile TM with TCL. Publish a versioned static snapshot after validation.
3. Build a map-first vertical slice with an independent table, trends and CSV. Expand to all available years and areas within the pilot.
4. Validate the real snapshot, test interactions and browser fallback, measure size and prepare Pages and refresh workflows.
5. Gate food-balance and other extensions on compatible data and P0 validation. Keep Comtrade outside the MVP.

The static application uses TypeScript, Vite and SVG. It loads a manifest, one commodity/year group of national totals and one reporter/commodity history on demand. Python builds the snapshot with no runtime credentials.

The official bulk catalogue returned TM (23 December 2025), TCL (24 July 2026) and FBS (23 November 2026). Separate TM and TCL releases can produce real reconciliation differences. FAO labels the disseminated matrix CC BY 4.0; its database terms include third-party exceptions and the catalogue points to UNSD and Eurostat terms for underlying tariff-line inputs. This project uses the disseminated FAOSTAT product and attributes the transformation. Any applicable upstream restrictions must be confirmed before public publication.
