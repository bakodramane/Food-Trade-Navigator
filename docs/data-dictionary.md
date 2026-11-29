# Data contract, schema 1

The ETL streams official CSV archives, verifies exact headers and units, validates flag codes, rejects duplicate selected grain, preserves nullable observations, and checks emitted partitions before moving them into place. Raw files stay outside Git and constitute the canonical immutable snapshot. The manifest records archive SHA-256, original URL, FAO release date, retrieval date when known and transformation revision.

| Path | Shape and grain |
| --- | --- |
| `manifest.json` | Schema, sources, area and item dictionaries, years, flags, reporter availability and optional FBS metadata |
| `totals/{item}/{year}.json` | `[area, key, value, flag, note]`, unique area × key |
| `partners/{item}/{reporter}.json` | `[year, key, partner, value, flag]`, unique year × key × partner |
| `history/{item}/{reporter}.json` | `[year, key, reporter, value, flag]`, verified index for TCL trends |
| `food-balances/{item}/{year}.json` | Object indexed by area, then by P (production), M (imports), X (exports), S (domestic supply), V (stock variation). Each cell has shape `[value, flag]` |
| `regions/{item}/{year}.json` | `flows`: `[key, reporterRegion, partnerRegion, summedTM]`. `summaries`: `[key, reporterRegion, summedTCL, reporterCountTM]`. |
| `world.json` | Trimmed Natural Earth GeoJSON, with map feature identifier and representative point |

The trade keys are `iv`, `iq`, `ev` and `eq`, for import value, import quantity, export value and export quantity. The corresponding source element codes are 5622, 5610, 5922 and 5910. IDs are strings and leading zeros are preserved. Values are JSON numbers or null. Values use nominal 1,000 USD or tonnes. FBS uses 1,000 tonnes. Original FAOSTAT codes and notes are preserved where the trade source supplies notes. Retrieved raw archives preserve all original fields.

Manifest area entries carry the original FAOSTAT label and M49 code, an ISO-style map identifier where applicable, and a type. World, regional and product-independent special aggregates are retained separately from current countries and territories. Historical geographies receive no corresponding modern overlay. A country with no Natural Earth feature can still be reached via search and appears in eligible tables. Source catalogue labels are used except for a disambiguating paddy rice display label.

Example TM partition JSON Schema fragment (Draft 2020-12)

```json
{
  "type": "array",
  "items": {
    "type": "array",
    "prefixItems": [
      {"type": "integer", "minimum": 2010},
      {"enum": ["iv", "iq", "ev", "eq"]},
      {"type": "string", "pattern": "^[0-9]+$"},
      {"type": ["number", "null"]},
      {"type": "string"}
    ],
    "minItems": 5,
    "maxItems": 5
  }
}
```

A change to tuple meaning or file paths requires a new schema number and matching frontend validation in the same reviewed build. Optional additive fields can use schema 1 when older clients can safely ignore the field. Never publish mismatched application and data snapshots. Keep the previous reviewed artifact available for rollback.
