/**
 * Idaho record-clearing screener: which path in Idaho Code § 67-3004 a person may be able to use.
 * Pure function; the checker page runs it in the browser and never sends or stores answers.
 *
 * Source: https://legislature.idaho.gov/statutesrules/idstat/Title67/T67CH30/SECT67-3004/ (read January 2, 2027).
 * - (10) expungement of the fingerprint and criminal history record by written request to the Idaho State
 *   Police: no charge by indictment or information within one year of the arrest or summons, acquittal of
 *   all offenses, or dismissal of all charges, except a dismissal under § 19-2604(1).
 * - (11) "Clean Slate" shielding by court petition: misdemeanors other than the 13 assaultive or violent ones
 *   in (11)(b), and felony possession under § 37-2732(a), (c) or (e); at least five years after the whole
 *   sentence ends; no later convictions, no probation or parole for a later conviction, no pending cases,
 *   no restraining orders; one granted petition per lifetime; the judge still decides.
 *
 * Results always say "may qualify", never "qualifies": a judge decides shielding after a hearing.
 */

export const LAST_CHECKED = "January 2, 2027";

export const LINKS = {
  statute: "https://legislature.idaho.gov/statutesrules/idstat/Title67/T67CH30/SECT67-3004/",
  cleanSlate: "https://isc.idaho.gov/Clean-Slate-Act",
  ispApplication: "https://isp.idaho.gov/wp-content/uploads/BCI/CrimHistory/ExpungmentApplication.pdf",
  ispHistory: "https://isp.idaho.gov/bci/criminal-history/",
  icourt: "https://icourt.idaho.gov/",
};
export const WAIT_YEARS = 5;

/** Idaho Code § 67-3004(11)(b): misdemeanors that can't be shielded. */
export const EXCLUDED_MISDEMEANORS = [
  "Assault (§ 18-901)",
  "Battery (§ 18-903)",
  "Domestic battery (§ 18-918)",
  "Stalking in the second degree (§ 18-7906)",
  "Violation of a protection order or no contact order (§§ 18-7907 and 18-920)",
  "Telephone harassment (§ 18-6710)",
  "Vehicular manslaughter (§ 18-4006(3)(c))",
  "Excessive driving under the influence (§ 18-8004C)",
  "Domestic assault (§ 18-918(3)(a))",
  "Battery upon law enforcement (§ 18-915(1)(b))",
  "Injury to children (§ 18-1501)",
  "Sexual battery (§ 18-924)",
  "Indecent exposure (§ 18-4116)",
] as const;

export type Outcome = "not-charged" | "acquitted" | "dismissed" | "convicted" | "unsure";
export type Offense = "misdemeanor" | "excluded-misdemeanor" | "felony-possession" | "other-felony" | "unsure";
export type YesNoUnsure = "yes" | "no" | "unsure";

export type Answers = {
  outcome?: Outcome;
  /** For a dismissal: was it after a withheld judgment, under § 19-2604(1)? */
  withheldJudgmentDismissal?: YesNoUnsure;
  offense?: Offense;
  /** Has every part of the sentence ended: jail, probation, parole, fines and restitution? */
  sentenceComplete?: YesNoUnsure;
  /** Month the last part of the sentence ended, "YYYY-MM". */
  completedMonth?: string;
  /** Any conviction, pending case, probation or parole for a later case, or restraining order in effect. */
  laterTrouble?: YesNoUnsure;
  /** Ever had a Clean Slate shielding petition granted before? */
  priorGrant?: YesNoUnsure;
};

export type Path = "expungement" | "shielding";

export type Verdict =
  | { kind: "incomplete" }
  | { kind: "may-qualify"; path: Path; reasons: string[]; caveats: string[] }
  | { kind: "may-qualify-later"; path: "shielding"; earliest: string; reasons: string[]; caveats: string[] }
  | { kind: "unlikely"; reasons: string[]; alternatives: string[] }
  | { kind: "need-info"; reasons: string[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2021-08" → { y: 2021, m: 8 } */
export function parseMonth(s: string | undefined): { y: number; m: number } | null {
  const mt = /^(\d{4})-(\d{2})$/.exec(s ?? "");
  if (!mt) return null;
  const y = Number(mt[1]);
  const m = Number(mt[2]);
  return m >= 1 && m <= 12 && y >= 1900 ? { y, m } : null;
}

export function monthLabel(y: number, m: number) {
  return `${MONTHS[m - 1]} ${y}`;
}

const SHIELD_CAVEATS = [
  "A judge decides after a hearing. The judge must find that you have been held accountable and that shielding your record would not put the public or any victim at risk.",
  "The prosecutor is notified and any victim can be told about the hearing.",
  "Shielding hides the record from the public. Police, prosecutors and courts can still see it, and a later conviction can undo it.",
];

const EXPUNGE_CAVEATS = [
  "You ask the Idaho State Police in writing and attach the charging document and a certified copy of the court's order of acquittal or dismissal. The State Police says to allow 30 days.",
  "You can also ask the court to seal its file in the case.",
];

export function assess(a: Answers, now: Date = new Date()): Verdict {
  if (!a.outcome) return { kind: "incomplete" };

  if (a.outcome === "unsure") {
    return { kind: "need-info", reasons: ["The path depends on how your case ended. You can look it up by name on the Idaho courts' iCourt portal, or ask the clerk of the court in the county where the case was filed."] };
  }

  if (a.outcome === "not-charged" || a.outcome === "acquitted") {
    return {
      kind: "may-qualify",
      path: "expungement",
      reasons: [
        a.outcome === "not-charged"
          ? "Idaho Code § 67-3004(10) lets a person who was arrested or cited, and not charged within one year, ask to have the fingerprint and criminal history record expunged."
          : "Idaho Code § 67-3004(10) lets a person who was found not guilty of all charges ask to have the fingerprint and criminal history record expunged.",
      ],
      caveats: EXPUNGE_CAVEATS,
    };
  }

  if (a.outcome === "dismissed") {
    if (!a.withheldJudgmentDismissal) return { kind: "incomplete" };
    if (a.withheldJudgmentDismissal === "no") {
      return {
        kind: "may-qualify",
        path: "expungement",
        reasons: ["Idaho Code § 67-3004(10) lets a person whose charges were all dismissed ask to have the fingerprint and criminal history record expunged."],
        caveats: [...EXPUNGE_CAVEATS, "This applies only if every charge from the arrest or citation was dismissed."],
      };
    }
    if (a.withheldJudgmentDismissal === "unsure") {
      return { kind: "need-info", reasons: ["Expungement isn't available when the case was dismissed after a withheld judgment under Idaho Code § 19-2604(1). Your court papers or the clerk can tell you which kind of dismissal you had."] };
    }
    // A § 19-2604(1) dismissal rules out expungement, but the case may still be shielded like a conviction.
  }

  // Shielding (Clean Slate), § 67-3004(11).
  if (!a.offense) return { kind: "incomplete" };
  const fromWithheld = a.outcome === "dismissed";
  const lead = fromWithheld ? ["A dismissal after a withheld judgment can't be expunged under § 67-3004(10), but the case may still be shielded."] : [];

  if (a.offense === "unsure") return { kind: "need-info", reasons: [...lead, "Eligibility depends on the exact offense. Your judgment or the iCourt portal lists the Idaho Code section."] };
  if (a.offense === "excluded-misdemeanor") {
    return {
      kind: "unlikely",
      reasons: [...lead, "Idaho Code § 67-3004(11)(b) leaves out 13 assaultive or violent misdemeanors, and the offense you chose is one of them."],
      alternatives: ["An Idaho criminal defense attorney can check whether another option, such as a pardon, fits your situation."],
    };
  }
  if (a.offense === "other-felony") {
    return {
      kind: "unlikely",
      reasons: [...lead, "Clean Slate shielding covers misdemeanors and felony drug possession only."],
      alternatives: [
        "If you received a withheld judgment, Idaho Code § 19-2604 may let a court dismiss the case or reduce a felony to a misdemeanor. An attorney can tell you whether that applies.",
        "The Idaho Commission of Pardons and Parole handles pardons.",
      ],
    };
  }

  if (!a.sentenceComplete) return { kind: "incomplete" };
  if (a.sentenceComplete === "no") {
    return {
      kind: "unlikely",
      reasons: [...lead, `The ${WAIT_YEARS}-year wait starts only after the whole sentence ends, including probation, parole, fines and restitution.`],
      alternatives: ["Come back once every part of the sentence is done. The checker will show the first month you could file."],
    };
  }
  if (a.sentenceComplete === "unsure") return { kind: "need-info", reasons: [...lead, "The court clerk or your probation officer can confirm that probation, fines and restitution are finished."] };

  const done = parseMonth(a.completedMonth);
  if (!done) return { kind: "incomplete" };
  if (!a.laterTrouble || !a.priorGrant) return { kind: "incomplete" };

  const blockers: string[] = [];
  if (a.laterTrouble === "yes") blockers.push("A later conviction, a pending case, probation or parole for a later case, or a restraining order in effect blocks a shielding petition under § 67-3004(11)(c).");
  if (a.priorGrant === "yes") blockers.push("Idaho allows only one granted shielding petition in a person's lifetime (§ 67-3004(11)(k)).");
  if (blockers.length) return { kind: "unlikely", reasons: [...lead, ...blockers], alternatives: ["An Idaho criminal defense attorney can review your full record and other options."] };
  if (a.laterTrouble === "unsure" || a.priorGrant === "unsure") {
    return { kind: "need-info", reasons: [...lead, "A later conviction, a pending case, a restraining order or an earlier granted petition would block shielding. The iCourt portal shows court cases under your name."] };
  }

  const earliest = { y: done.y + WAIT_YEARS, m: done.m };
  const reasons = [
    ...lead,
    a.offense === "felony-possession"
      ? "Felony possession of a controlled substance under § 37-2732(a), (c) or (e) can be shielded."
      : "Misdemeanors other than the 13 listed in § 67-3004(11)(b) can be shielded.",
    `Your sentence ended in ${monthLabel(done.y, done.m)}, so the ${WAIT_YEARS}-year wait ends in ${monthLabel(earliest.y, earliest.m)}.`,
  ];
  const caveats = [
    ...SHIELD_CAVEATS,
    "Only one offense, or several offenses from a single incident, can be shielded.",
    "The wait counts from the exact day your sentence ended, so check the date on your court papers before you file.",
  ];
  const nowMonth = now.getUTCFullYear() * 12 + now.getUTCMonth() + 1;
  const earliestMonth = earliest.y * 12 + earliest.m;
  // The month the wait ends is "later": the exact day may not have passed yet.
  if (earliestMonth >= nowMonth) return { kind: "may-qualify-later", path: "shielding", earliest: monthLabel(earliest.y, earliest.m), reasons, caveats };
  return { kind: "may-qualify", path: "shielding", reasons, caveats };
}
