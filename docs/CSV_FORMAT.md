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

## Directory-export format (the seed file)

The importer recognizes this second format automatically when the header has `slug`,
`primary_category`, `secondary_categories` and `data_quality`
(`src/lib/import/directory-csv-adapter.ts`).

| Column | How it is used |
| --- | --- |
| `slug` | Stable source id (`SourceRecord.sourceId`) and the listing's URL slug when free. Re-imports match on it. |
| `name`, `entity_type` | Name (casing fixed only if all lower/upper case); FIRM, SOLO, SERVICE, COURT, GOV or NONPROFIT. |
| `primary_category`, `secondary_categories` | Export slugs (`;`-separated), mapped to Appendix B by `CATEGORY_MAP`. The primary becomes the primary category. Unknown slugs are reported; a row with none left is held unpublished. |
| `description`, address columns, `postal_code`, `phone`, `website`, `email` | Stored as given (phone → E.164, website cleaned). `state` must be ID. |
| `hours` | Stored as free text (`{ text }`). |
| `languages` | `;`-separated. |
| `latitude`, `longitude` | Stored for map and JSON-LD `geo`. |
| `source_name`, `source_url`, `retrieved_at` | The listing's source record. Required. |
| `data_quality`, `practice_notes` | Saved in the source record's notes. When the notes say practice areas were *inferred*, the listing page says so until the listing is claimed. |
| `is_verified` | Kept in the source payload only. It means "from a primary source", not "claimed by the provider", so it never sets the Verified flag. |
| `rating`, `review_count` | **Dropped before storage** (owner decision #5). |
| `status`, `featured_tier`, `phone_display`, `phone_alt`, `judicial_district`, `water_basins` | Kept in the source payload; status and featured are decided by the site, never by the file. |

Rows the owner's review marked as not legal providers (real estate brokerages, a newspaper,
a city hall and so on) are listed by slug in `src/data/seed-review.ts` and import as
`UNPUBLISHED` with the reason in `statusReason`. Brokerage names are also caught by a pattern
for future files.

### Duplicates

Each row is matched in order: same `slug` from an earlier import → same normalized name and
city → duplicate score against listings with the same phone or in the same city
(`src/lib/dedupe.ts`: phone 0.5 + name trigram 0.3 + ZIP 0.1 + website domain 0.1). A score of
0.85 or more merges automatically only when both are in the same city and the names are at least
70% similar, and then the incoming row only fills blank fields. Other pairs scoring 0.65 or more
are created and queued for an admin under **Duplicates**. Offices whose names carry their own
different cities ("… - Boise", "… - Twin Falls") are treated as branches, not duplicates.
