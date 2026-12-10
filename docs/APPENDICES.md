# Appendices (drafted December 10, 2026)

The original spec references Appendices A, B and D, which did not exist. These drafts are the
source of truth and live in code so the site and the docs can't drift.

## Appendix A — Idaho county/city lookup → `src/data/idaho-geography.ts`

- All **44 counties** with county seat and judicial district (1–7), per the Idaho judicial district map.
- **106 cities**: every county seat plus other significant cities, each assigned to one county.
- **Six directory regions**, each made of whole judicial districts so every county is in exactly one:

| Region (URL) | Districts | Counties |
|---|---|---|
| Northern Idaho (`/lawyers/northern-idaho`) | 1 | Benewah, Bonner, Boundary, Kootenai, Shoshone |
| North Central Idaho | 2 | Clearwater, Idaho, Latah, Lewis, Nez Perce |
| Southwestern Idaho | 3, 4 | Adams, Canyon, Gem, Owyhee, Payette, Washington, Ada, Boise, Elmore, Valley |
| South Central Idaho | 5 | Blaine, Camas, Cassia, Gooding, Jerome, Lincoln, Minidoka, Twin Falls |
| Southeastern Idaho | 6 | Bannock, Bear Lake, Caribou, Franklin, Oneida, Power |
| Eastern Idaho | 7 | Bingham, Bonneville, Butte, Clark, Custer, Fremont, Jefferson, Lemhi, Madison, Teton |

- City aliases for messy source data (`CDA`, `Coeur D Alene`, `Saint Maries`, `Malad`).
- **Not included yet:** coordinates and population (to be loaded from the U.S. Census Gazetteer
  rather than typed by hand) and courthouse street addresses (Idaho courts directory adapter, Phase 3).
- Cities in two counties (for example Burley) are assigned to their county-seat county.

**Please review:** add any cities you want to have their own hub page. Unknown cities in imports
land in DRAFT, so gaps show up in **Admin → Listings → Draft**.

## Appendix B — Practice-area taxonomy → `src/data/taxonomy.ts`

- **37 practice areas**, some nested (Personal Injury → Car Accidents, Wrongful Death, Medical
  Malpractice; Criminal Defense → DUI & DWI Defense; Family Law → Divorce, Child Custody & Support,
  Adoption; Real Estate → Landlord & Tenant). Includes Idaho-relevant areas: Water Law, Agricultural
  Law, Environmental & Natural Resources, Tribal & Indian Law.
- **10 service types** for non-attorney providers: process servers, court reporters,
  interpreters/translators, private investigators, bail bonds, legal aid, non-attorney mediators,
  paralegal/document services, notaries, expert witnesses.
- Each entry has a synonym list for import normalization (`DUI`, `OWI`, `drunk driving` → DUI & DWI Defense).
- Names avoid "specialist"/"expert" (IRPC 7.4). Slugs never collide with static routes (unit-tested).
- **7 blog categories** (Category kind `LEGAL_TOPIC`), from spec §9.

## Appendix D — Standing disclaimers → `src/data/disclaimers.ts`

- `SITE_DISCLAIMER` — spec §11 wording, in every footer and on `/disclaimer`.
- `LISTING_DISCLAIMER` — on every listing: "This is a directory listing, not a referral or recommendation…"
- `FEATURED_DISCLOSURE` — on every featured block (FTC).
- `BLOG_DISCLAIMER` — appended to every article: general information only, no attorney-client
  relationship, may be out of date, see an Idaho lawyer, AI-assisted and human-reviewed.
- `LEAD_FORM_CONSENT` — TCPA consent text for lead forms.

**Attorney review:** Appendix D was approved by an Idaho-licensed attorney, as confirmed by the owner on
2026-12-10 (reviewer's name on file with the owner). Change any of this wording only with the attorney's
sign-off, and record the new date here. The `/privacy` and `/terms` pages were not part of that approval
and still need attorney review before launch.
