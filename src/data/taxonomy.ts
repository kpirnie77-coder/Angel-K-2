/**
 * APPENDIX B — Controlled taxonomy of practice areas and service types.
 *
 * `synonyms` drive normalization of free-text practice areas from imports
 * ("DUI" → "DUI & DWI Defense", "water rights" → "Water Law"). Matching is
 * case-insensitive on whole phrases; see `mapPracticeAreas()` in
 * src/lib/normalize.ts. Slugs double as root URLs (/personal-injury), so they
 * must never collide with a static route (see RESERVED_SLUGS).
 *
 * Naming follows IRPC 7.4: names describe the kind of matters handled and
 * never say "specialist" or "expert".
 */

export type TaxonomyEntry = {
  slug: string;
  name: string;
  kind: "PRACTICE_AREA" | "SERVICE_TYPE";
  parent?: string;
  synonyms: string[];
  description: string;
};

export const PRACTICE_AREAS: TaxonomyEntry[] = [
  { slug: "personal-injury", name: "Personal Injury", kind: "PRACTICE_AREA", synonyms: ["personal injury", "pi", "injury", "accident", "accidents", "plaintiff", "premises liability", "slip and fall", "dog bite", "asbestos & mesothelioma", "asbestos", "mesothelioma"], description: "Claims for injuries caused by another person's negligence, such as vehicle crashes, falls and dog bites." },
  { slug: "car-accidents", name: "Car Accidents", kind: "PRACTICE_AREA", parent: "personal-injury", synonyms: ["car accident", "auto accident", "motor vehicle accident", "truck accident", "motorcycle accident", "trucking"], description: "Injury claims arising from car, truck and motorcycle crashes on Idaho roads." },
  { slug: "wrongful-death", name: "Wrongful Death", kind: "PRACTICE_AREA", parent: "personal-injury", synonyms: ["wrongful death"], description: "Claims brought by surviving family members under Idaho's wrongful-death statute." },
  { slug: "medical-malpractice", name: "Medical Malpractice", kind: "PRACTICE_AREA", parent: "personal-injury", synonyms: ["medical malpractice", "med mal", "medical negligence"], description: "Claims against health-care providers for care that fell below the community standard." },
  { slug: "workers-compensation", name: "Workers' Compensation", kind: "PRACTICE_AREA", synonyms: ["workers compensation", "workers comp", "worker's comp", "work injury", "industrial commission", "workers injury"], description: "Benefits for on-the-job injuries, handled before the Idaho Industrial Commission." },
  { slug: "criminal-defense", name: "Criminal Defense", kind: "PRACTICE_AREA", synonyms: ["criminal", "criminal defense", "criminal law", "felony", "misdemeanor", "drug crimes", "theft", "assault", "domestic violence defense", "public defense", "public defender", "expungement"], description: "Defense of people charged with misdemeanors and felonies in Idaho magistrate and district courts." },
  { slug: "dui-defense", name: "DUI & DWI Defense", kind: "PRACTICE_AREA", parent: "criminal-defense", synonyms: ["dui", "dwi", "owi", "drunk driving", "impaired driving", "dui defense", "dui/dwi"], description: "Defense of driving-under-the-influence charges and related license suspension hearings." },
  { slug: "juvenile-law", name: "Juvenile Law", kind: "PRACTICE_AREA", synonyms: ["juvenile", "juvenile corrections act", "juvenile defense"], description: "Matters under the Idaho Juvenile Corrections Act and child-protection proceedings." },
  { slug: "traffic-violations", name: "Traffic Violations", kind: "PRACTICE_AREA", synonyms: ["traffic", "traffic tickets", "speeding", "driving without privileges"], description: "Infractions and misdemeanor traffic offenses, including driving without privileges." },
  { slug: "family-law", name: "Family Law", kind: "PRACTICE_AREA", synonyms: ["family", "family law", "domestic relations", "paternity", "protection order", "divorce and family"], description: "Divorce, custody, support, paternity and protection orders." },
  { slug: "divorce", name: "Divorce", kind: "PRACTICE_AREA", parent: "family-law", synonyms: ["divorce", "dissolution", "legal separation", "community property"], description: "Ending a marriage and dividing community property under Idaho law." },
  { slug: "child-custody", name: "Child Custody & Support", kind: "PRACTICE_AREA", parent: "family-law", synonyms: ["child custody", "custody", "child support", "visitation", "parenting plan"], description: "Custody, parenting time and child support, including modifications." },
  { slug: "adoption", name: "Adoption", kind: "PRACTICE_AREA", parent: "family-law", synonyms: ["adoption", "stepparent adoption", "guardianship of minor"], description: "Agency, private and stepparent adoptions and guardianships of minors." },
  { slug: "estate-planning", name: "Estate Planning", kind: "PRACTICE_AREA", synonyms: ["estate planning", "wills", "will", "trusts", "trust", "power of attorney", "living trust"], description: "Wills, trusts, powers of attorney and health-care directives." },
  { slug: "probate", name: "Probate & Trust Administration", kind: "PRACTICE_AREA", synonyms: ["probate", "estate administration", "trust administration", "estates", "probate litigation"], description: "Administering estates and trusts through Idaho's Uniform Probate Code." },
  { slug: "elder-law", name: "Elder Law", kind: "PRACTICE_AREA", synonyms: ["elder law", "medicaid planning", "guardianship", "conservatorship", "long-term care", "elder"], description: "Medicaid planning, guardianships and conservatorships for older adults." },
  { slug: "bankruptcy", name: "Bankruptcy", kind: "PRACTICE_AREA", synonyms: ["bankruptcy", "chapter 7", "chapter 13", "chapter 11", "debt relief", "creditor rights"], description: "Chapter 7, 11 and 13 cases in the U.S. Bankruptcy Court for the District of Idaho." },
  { slug: "business-law", name: "Business Law", kind: "PRACTICE_AREA", synonyms: ["business", "business law", "corporate", "corporate law", "contracts", "llc formation", "mergers and acquisitions", "commercial", "securities", "securities law", "in-house", "in house counsel"], description: "Entity formation, contracts, acquisitions and day-to-day counsel for businesses." },
  { slug: "employment-law", name: "Employment Law", kind: "PRACTICE_AREA", synonyms: ["employment", "employment law", "labor", "labor law", "wrongful termination", "discrimination", "wage claims", "human rights act"], description: "Workplace disputes and compliance for employees and employers." },
  { slug: "real-estate-law", name: "Real Estate Law", kind: "PRACTICE_AREA", synonyms: ["real estate", "real property", "property law", "title", "boundary dispute", "easements", "quiet title", "land use", "zoning"], description: "Purchases, title, boundary and easement disputes, land use and zoning." },
  { slug: "landlord-tenant", name: "Landlord & Tenant", kind: "PRACTICE_AREA", parent: "real-estate-law", synonyms: ["landlord tenant", "landlord-tenant", "eviction", "evictions", "unlawful detainer", "lease"], description: "Leases, evictions and security-deposit disputes." },
  { slug: "construction-law", name: "Construction Law", kind: "PRACTICE_AREA", synonyms: ["construction", "construction law", "mechanics lien", "contractor disputes"], description: "Contracts, defects and mechanic's liens in construction projects." },
  { slug: "water-law", name: "Water Law", kind: "PRACTICE_AREA", synonyms: ["water", "water law", "water rights", "water adjudication", "snake river basin adjudication", "srba", "irrigation"], description: "Water-rights appropriation, transfers and adjudication before IDWR and the courts." },
  { slug: "agricultural-law", name: "Agricultural Law", kind: "PRACTICE_AREA", synonyms: ["agricultural", "agriculture", "ag law", "farm", "ranch", "farm and ranch", "grazing"], description: "Farm and ranch operations, leases, grazing and succession planning." },
  { slug: "environmental-law", name: "Environmental & Natural Resources", kind: "PRACTICE_AREA", synonyms: ["environmental", "environmental law", "natural resources", "mining", "public lands", "energy", "timber"], description: "Environmental compliance, mining, timber, energy and public-lands matters." },
  { slug: "immigration-law", name: "Immigration", kind: "PRACTICE_AREA", synonyms: ["immigration", "visas", "green card", "citizenship", "naturalization", "deportation", "removal defense", "asylum"], description: "Visas, permanent residence, naturalization and removal defense." },
  { slug: "tax-law", name: "Tax Law", kind: "PRACTICE_AREA", synonyms: ["tax", "tax law", "irs", "tax controversy", "state tax commission"], description: "Federal and Idaho tax planning and disputes with the IRS or Idaho State Tax Commission." },
  { slug: "intellectual-property", name: "Intellectual Property", kind: "PRACTICE_AREA", synonyms: ["intellectual property", "ip", "patent", "patents", "trademark", "trademarks", "copyright", "trade secrets", "ip and patents"], description: "Patents, trademarks, copyrights and trade secrets." },
  { slug: "civil-litigation", name: "Civil Litigation", kind: "PRACTICE_AREA", synonyms: ["litigation", "civil litigation", "trial", "commercial litigation", "business litigation", "insurance defense"], description: "Lawsuits and trials in Idaho state and federal courts." },
  { slug: "appeals", name: "Appeals", kind: "PRACTICE_AREA", synonyms: ["appeals", "appellate", "appellate practice", "post-conviction"], description: "Appeals to the Idaho Court of Appeals, Idaho Supreme Court and Ninth Circuit." },
  { slug: "civil-rights", name: "Civil Rights", kind: "PRACTICE_AREA", synonyms: ["civil rights", "section 1983", "police misconduct", "constitutional law", "first amendment"], description: "Claims involving constitutional rights, police misconduct and discrimination." },
  { slug: "social-security-disability", name: "Social Security Disability", kind: "PRACTICE_AREA", synonyms: ["social security", "ssdi", "ssi", "disability", "social security disability"], description: "SSDI and SSI applications and appeals." },
  { slug: "consumer-protection", name: "Consumer Protection", kind: "PRACTICE_AREA", synonyms: ["consumer", "consumer protection", "debt collection defense", "lemon law", "fair credit reporting", "debt collection"], description: "Debt-collection defense, lemon-law and consumer-fraud claims." },
  { slug: "insurance-law", name: "Insurance Claims & Disputes", kind: "PRACTICE_AREA", synonyms: ["insurance", "insurance law", "bad faith", "insurance coverage"], description: "Coverage disputes and bad-faith claims against insurers." },
  { slug: "health-care-law", name: "Health Care Law", kind: "PRACTICE_AREA", synonyms: ["health care", "health care law", "healthcare", "health law", "hipaa", "medical licensing"], description: "Counsel to doctors, clinics and hospitals on licensing, billing, privacy and regulatory matters." },
  { slug: "government-municipal-law", name: "Government & Municipal Law", kind: "PRACTICE_AREA", synonyms: ["municipal", "government", "public entity", "administrative law", "public records", "administrative"], description: "Counsel to cities, counties and districts; administrative and public-records matters." },
  { slug: "tribal-law", name: "Tribal & Indian Law", kind: "PRACTICE_AREA", synonyms: ["tribal", "tribal law", "indian law", "native american law", "federal indian law", "native american"], description: "Matters involving tribal courts, tribal governments and federal Indian law." },
  { slug: "general-practice", name: "General Practice", kind: "PRACTICE_AREA", synonyms: ["general practice", "general law", "general practice law"], description: "Attorneys who handle a broad mix of everyday matters, common in smaller Idaho towns." },
  { slug: "public-benefits", name: "Public Benefits", kind: "PRACTICE_AREA", synonyms: ["public benefits", "medicaid", "snap", "food stamps", "government benefits"], description: "Applications and appeals for Medicaid, food assistance and other government benefits." },
  { slug: "mediation-arbitration", name: "Mediation & Arbitration", kind: "PRACTICE_AREA", synonyms: ["mediation", "mediator", "arbitration", "arbitrator", "adr", "alternative dispute resolution", "arbitration & mediation", "arbitration and mediation"], description: "Attorney mediators and arbitrators who help parties resolve disputes outside court." },
];

export const SERVICE_TYPES: TaxonomyEntry[] = [
  { slug: "process-servers", name: "Process Servers", kind: "SERVICE_TYPE", synonyms: ["process server", "process serving", "service of process"], description: "Delivery of summonses, subpoenas and other legal papers." },
  { slug: "court-reporters", name: "Court Reporters", kind: "SERVICE_TYPE", synonyms: ["court reporter", "court reporting", "stenographer", "deposition reporting", "transcription"], description: "Certified shorthand reporters for depositions and hearings." },
  { slug: "court-interpreters", name: "Court Interpreters & Translators", kind: "SERVICE_TYPE", synonyms: ["interpreter", "court interpreter", "translator", "translation services"], description: "Spoken-language and ASL interpreters and document translators." },
  { slug: "private-investigators", name: "Private Investigators", kind: "SERVICE_TYPE", synonyms: ["private investigator", "investigator", "investigations", "skip tracing"], description: "Licensed investigators for litigation support and skip tracing." },
  { slug: "bail-bonds", name: "Bail Bonds", kind: "SERVICE_TYPE", synonyms: ["bail", "bail bonds", "bail bondsman", "bondsman"], description: "Bail bond agents licensed by the Idaho Department of Insurance." },
  { slug: "legal-aid", name: "Legal Aid & Pro Bono", kind: "SERVICE_TYPE", synonyms: ["legal aid", "pro bono", "free legal help", "low income legal services", "legal clinic"], description: "Nonprofit and volunteer programs offering free or reduced-cost legal help." },
  { slug: "mediators", name: "Non-Attorney Mediators", kind: "SERVICE_TYPE", synonyms: ["family mediator", "community mediation", "non-attorney mediator"], description: "Mediators who are not practicing attorneys, such as family and community mediation centers." },
  { slug: "paralegal-services", name: "Paralegal & Document Services", kind: "SERVICE_TYPE", synonyms: ["paralegal", "paralegal services", "document preparation", "legal document preparation", "legal forms"], description: "Document preparation services. They cannot give legal advice or represent you in court." },
  { slug: "notary-services", name: "Notary Services", kind: "SERVICE_TYPE", synonyms: ["notary", "notary public", "mobile notary", "apostille"], description: "Notaries public, mobile notaries and apostille services." },
  { slug: "courts", name: "Courts & Court Services", kind: "SERVICE_TYPE", synonyms: ["court", "courts", "courthouse", "court services", "court filing", "clerk of court", "court assistance office"], description: "Idaho courthouses, clerk offices and court assistance offices. Court staff cannot give legal advice." },
  { slug: "law-school-clinics", name: "Law School Clinics", kind: "SERVICE_TYPE", synonyms: ["law school clinic", "law school clinics", "legal clinic at law school"], description: "Supervised law-student clinics that help qualifying clients at no cost." },
  { slug: "bar-associations", name: "Bar Associations & Attorney Resources", kind: "SERVICE_TYPE", synonyms: ["bar association", "state bar", "attorney discipline", "attorney licensing", "lawyer referral service"], description: "The Idaho State Bar and related organizations: licensing, discipline and lawyer referral." },
  { slug: "expert-witnesses", name: "Expert Witnesses & Consultants", kind: "SERVICE_TYPE", synonyms: ["expert witness", "forensic", "accident reconstruction", "litigation consultant"], description: "Forensic, medical and technical experts who support litigation." },
];

export const TAXONOMY: TaxonomyEntry[] = [...PRACTICE_AREAS, ...SERVICE_TYPES];

/** Blog categories (Category.kind = LEGAL_TOPIC). Not used as root URLs. */
export const BLOG_CATEGORIES = [
  { slug: "in-the-news", name: "In the News" },
  { slug: "legislation-rule-changes", name: "Legislation & Rule Changes" },
  { slug: "idaho-case-law", name: "Idaho Case Law" },
  { slug: "best-practices", name: "Best Practices" },
  { slug: "know-your-rights", name: "Know Your Rights" },
  { slug: "county-local-guides", name: "County & Local Guides" },
  { slug: "firm-operations-marketing", name: "Firm Operations & Marketing" },
];

/** Top-level paths a category slug must never use. */
export const RESERVED_SLUGS = new Set([
  "search", "lawyers", "law-firms", "legal-services", "listing", "claim", "advertise", "dashboard", "admin",
  "blog", "about", "contact", "privacy", "terms", "accessibility", "disclaimer", "editorial-policy",
  "advertising-disclosure", "dmca", "affiliate-disclaimer", "sitemap", "api", "auth", "media", "signin", "llms.txt", "robots.txt", "ads.txt",
]);
