/**
 * APPENDIX A — Idaho region / county / city lookup.
 *
 * Source of truth for county assignment during normalization and for the
 * region → county → city hub hierarchy. Counties, county seats and judicial
 * districts follow the Idaho Supreme Court's district map (isc.idaho.gov).
 * The six directory "regions" group whole judicial districts so every county
 * belongs to exactly one region; districts 3 and 4 share "Southwestern Idaho".
 *
 * Coordinates and population are intentionally left out: they will be filled
 * from U.S. Census Gazetteer files rather than typed by hand.
 * TODO(POST-LAUNCH): import lat/lng + population from the Census Gazetteer.
 */

export type RegionDef = { slug: string; name: string; districts: number[]; blurb: string };

export const REGIONS: RegionDef[] = [
  { slug: "northern-idaho", name: "Northern Idaho", districts: [1], blurb: "the Panhandle, from Bonners Ferry and Sandpoint to Coeur d'Alene and the Silver Valley" },
  { slug: "north-central-idaho", name: "North Central Idaho", districts: [2], blurb: "the Palouse and Clearwater country, including Moscow, Lewiston and Grangeville" },
  { slug: "southwestern-idaho", name: "Southwestern Idaho", districts: [3, 4], blurb: "the Treasure Valley and surrounding counties, including Boise, Meridian, Nampa and Caldwell" },
  { slug: "south-central-idaho", name: "South Central Idaho", districts: [5], blurb: "the Magic Valley and Wood River Valley, including Twin Falls, Burley and Hailey" },
  { slug: "southeastern-idaho", name: "Southeastern Idaho", districts: [6], blurb: "the Portneuf and Bear River country, including Pocatello, Preston and Soda Springs" },
  { slug: "eastern-idaho", name: "Eastern Idaho", districts: [7], blurb: "the Upper Snake River Plain, including Idaho Falls, Rexburg, Blackfoot and Salmon" },
];

export type CountyDef = { name: string; seat: string; district: number; cities: string[] };

/** All 44 Idaho counties. `cities` always includes the county seat first. */
export const COUNTIES: CountyDef[] = [
  { name: "Ada", seat: "Boise", district: 4, cities: ["Boise", "Meridian", "Eagle", "Kuna", "Star", "Garden City"] },
  { name: "Adams", seat: "Council", district: 3, cities: ["Council", "New Meadows"] },
  { name: "Bannock", seat: "Pocatello", district: 6, cities: ["Pocatello", "Chubbuck", "McCammon", "Lava Hot Springs"] },
  { name: "Bear Lake", seat: "Paris", district: 6, cities: ["Paris", "Montpelier"] },
  { name: "Benewah", seat: "St. Maries", district: 1, cities: ["St. Maries"] },
  { name: "Bingham", seat: "Blackfoot", district: 7, cities: ["Blackfoot", "Shelley", "Firth", "Aberdeen"] },
  { name: "Blaine", seat: "Hailey", district: 5, cities: ["Hailey", "Ketchum", "Sun Valley", "Bellevue"] },
  { name: "Boise", seat: "Idaho City", district: 4, cities: ["Idaho City", "Horseshoe Bend"] },
  { name: "Bonner", seat: "Sandpoint", district: 1, cities: ["Sandpoint", "Priest River", "Ponderay"] },
  { name: "Bonneville", seat: "Idaho Falls", district: 7, cities: ["Idaho Falls", "Ammon", "Iona", "Ucon"] },
  { name: "Boundary", seat: "Bonners Ferry", district: 1, cities: ["Bonners Ferry"] },
  { name: "Butte", seat: "Arco", district: 7, cities: ["Arco"] },
  { name: "Camas", seat: "Fairfield", district: 5, cities: ["Fairfield"] },
  { name: "Canyon", seat: "Caldwell", district: 3, cities: ["Caldwell", "Nampa", "Middleton", "Parma", "Notus", "Greenleaf", "Wilder"] },
  { name: "Caribou", seat: "Soda Springs", district: 6, cities: ["Soda Springs", "Grace"] },
  { name: "Cassia", seat: "Burley", district: 5, cities: ["Burley", "Oakley", "Declo"] },
  { name: "Clark", seat: "Dubois", district: 7, cities: ["Dubois"] },
  { name: "Clearwater", seat: "Orofino", district: 2, cities: ["Orofino"] },
  { name: "Custer", seat: "Challis", district: 7, cities: ["Challis"] },
  { name: "Elmore", seat: "Mountain Home", district: 4, cities: ["Mountain Home", "Glenns Ferry"] },
  { name: "Franklin", seat: "Preston", district: 6, cities: ["Preston"] },
  { name: "Fremont", seat: "St. Anthony", district: 7, cities: ["St. Anthony", "Ashton"] },
  { name: "Gem", seat: "Emmett", district: 3, cities: ["Emmett"] },
  { name: "Gooding", seat: "Gooding", district: 5, cities: ["Gooding", "Wendell", "Hagerman"] },
  { name: "Idaho", seat: "Grangeville", district: 2, cities: ["Grangeville", "Cottonwood", "Kooskia"] },
  { name: "Jefferson", seat: "Rigby", district: 7, cities: ["Rigby", "Menan"] },
  { name: "Jerome", seat: "Jerome", district: 5, cities: ["Jerome"] },
  { name: "Kootenai", seat: "Coeur d'Alene", district: 1, cities: ["Coeur d'Alene", "Post Falls", "Hayden", "Rathdrum", "Spirit Lake"] },
  { name: "Latah", seat: "Moscow", district: 2, cities: ["Moscow", "Troy", "Potlatch"] },
  { name: "Lemhi", seat: "Salmon", district: 7, cities: ["Salmon"] },
  { name: "Lewis", seat: "Nezperce", district: 2, cities: ["Nezperce", "Kamiah"] },
  { name: "Lincoln", seat: "Shoshone", district: 5, cities: ["Shoshone"] },
  { name: "Madison", seat: "Rexburg", district: 7, cities: ["Rexburg", "Sugar City"] },
  { name: "Minidoka", seat: "Rupert", district: 5, cities: ["Rupert", "Paul", "Heyburn"] },
  { name: "Nez Perce", seat: "Lewiston", district: 2, cities: ["Lewiston"] },
  { name: "Oneida", seat: "Malad City", district: 6, cities: ["Malad City"] },
  { name: "Owyhee", seat: "Murphy", district: 3, cities: ["Murphy", "Homedale", "Marsing"] },
  { name: "Payette", seat: "Payette", district: 3, cities: ["Payette", "Fruitland", "New Plymouth"] },
  { name: "Power", seat: "American Falls", district: 6, cities: ["American Falls"] },
  { name: "Shoshone", seat: "Wallace", district: 1, cities: ["Wallace", "Kellogg", "Pinehurst"] },
  { name: "Teton", seat: "Driggs", district: 7, cities: ["Driggs", "Victor"] },
  { name: "Twin Falls", seat: "Twin Falls", district: 5, cities: ["Twin Falls", "Buhl", "Kimberly", "Filer"] },
  { name: "Valley", seat: "Cascade", district: 4, cities: ["Cascade", "McCall", "Donnelly"] },
  { name: "Washington", seat: "Weiser", district: 3, cities: ["Weiser", "Midvale", "Cambridge"] },
];

/** Cities whose names are commonly written differently in source data. */
export const CITY_ALIASES: Record<string, string> = {
  "coeur d alene": "Coeur d'Alene",
  "coeur dalene": "Coeur d'Alene",
  cda: "Coeur d'Alene",
  "nez perce": "Nezperce",
  "saint maries": "St. Maries",
  "st maries": "St. Maries",
  "saint anthony": "St. Anthony",
  "st anthony": "St. Anthony",
  malad: "Malad City",
  "mountain home afb": "Mountain Home",
};

export function regionForDistrict(district: number): RegionDef {
  const r = REGIONS.find((x) => x.districts.includes(district));
  if (!r) throw new Error(`No region for district ${district}`);
  return r;
}

const cityIndex = new Map<string, { city: string; county: CountyDef }>();
for (const county of COUNTIES) {
  for (const city of county.cities) cityIndex.set(normalizeKey(city), { city, county });
}

function normalizeKey(s: string) {
  return s.toLowerCase().replace(/[.'’]/g, "").replace(/\s+/g, " ").trim();
}

/** Resolve a free-text city to its canonical name and county. Returns null for unknown cities. */
export function lookupCity(raw: string): { city: string; county: CountyDef } | null {
  const key = normalizeKey(raw);
  const alias = CITY_ALIASES[key];
  return cityIndex.get(alias ? normalizeKey(alias) : key) ?? null;
}

export function lookupCounty(raw: string): CountyDef | null {
  const key = normalizeKey(raw.replace(/\bcounty\b/i, ""));
  return COUNTIES.find((c) => normalizeKey(c.name) === key) ?? null;
}
