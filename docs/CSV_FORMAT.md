# Listing CSV format

Used by `npm run db:seed` (reads `data/seed/listings.csv`, or the path in `SEED_CSV`) and by
**Admin → Imports**. Header names are case-insensitive; spaces become underscores. The header row
is in `data/seed/listings.example.csv`. Real CSVs are git-ignored so client data never lands in the repo.

| Column | Required | Notes |
|---|---|---|
| `name` | yes | Title-cased on import; firm suffixes kept (`LLP`, `PLLC`, `PA`, `PC`, `Chtd.`). |
| `source_url` | **yes** | Where the facts came from. Rows without it are skipped; nothing is published without a source. |
| `source_name` | recommended | e.g. `Idaho State Bar roster`, `Firm website`. Defaults to `Manual import`. |
| `retrieved_at` | recommended | ISO date. Defaults to the import time. |
| `city` | yes | Matched against Appendix A (aliases like `Coeur D Alene`, `CDA`, `St Maries` handled). Unknown cities import as **DRAFT** for review. The county is derived from the city. |
| `county` | no | Used only if the city is unknown. |
| `entity_type` | no | `FIRM`, `SOLO`, `SERVICE`, `NONPROFIT`, `GOV`, `COURT`. Inferred if blank. |
| `practice_areas` | yes, for publishing | `;`, `,` or `\|` separated free text, mapped to Appendix B via synonyms (`DUI` → DUI & DWI Defense). |
| `is_legal` | no | `false`/`no`/`0` marks a non-legal row. It's imported but held **UNPUBLISHED**. Rows with no matched legal category are held the same way. |
| `phone` | no | Any US format; stored as E.164. Also used for de-duplication. |
| `website` | no | Tracking parameters (`utm_*`, `gclid`, …) are stripped. |
| `email`, `address_line1`, `address_line2`, `postal_code`, `legal_name`, `description` | no | |
| `languages` | no | `;` or `,` separated. |
| `hours` | no | JSON such as `{"monday":"8–5"}`, or free text. |
| `attorneys` | no | `Full Name\|BarNumber; Full Name` — bar numbers stay **unverified** until the Idaho State Bar adapter (Phase 3) confirms them. |

**Ignored on purpose:** any rating, review-count or review column. Third-party ratings are only
loaded by the official Google Places / Yelp adapters (Phase 3) and stay hidden until
`SHOW_THIRD_PARTY_RATINGS=true`.

**Matching existing listings:** a row whose E.164 phone, or normalized name + city, matches an
existing listing updates it and adds a new source record. Status is never changed by a re-import,
so an admin's unpublish decision sticks. Rows on the suppression list (removal requests) are skipped.
