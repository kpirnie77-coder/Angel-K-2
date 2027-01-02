/**
 * Idaho Code § 15-12-301, statutory form power of attorney. The wording below is the statute's, copied from
 * https://legislature.idaho.gov/statutesrules/idstat/Title15/T15CH12/SECT15-12-301/ (read January 2, 2027;
 * history: added 2008, ch. 186, sec. 2). The builder only fills in the blanks; it adds no legal language.
 * Keep it word for word: the statute says a document "substantially in the following form" has the meaning
 * and effect the chapter gives it.
 */

export const STATUTE = "Idaho Code § 15-12-301";
export const STATUTE_URL = "https://legislature.idaho.gov/statutesrules/idstat/Title15/T15CH12/SECT15-12-301/";
export const LAST_CHECKED = "January 2, 2027";

export const TITLE = "IDAHO STATUTORY FORM POWER OF ATTORNEY";

export const IMPORTANT_INFORMATION = [
  "This power of attorney authorizes another person (your agent) to make decisions concerning your property for you (the principal). Your agent can make decisions and act with respect to your property (including your money) whether or not you are able to act for yourself. The meaning of authority over subjects listed on this form is explained in the uniform power of attorney act, chapter 12, title 15, Idaho Code.",
  "This power of attorney does not authorize the agent to make health care decisions for you.",
  "You should select someone you trust to serve as your agent. The agent’s authority will continue until your death unless you revoke the power of attorney or the agent resigns.",
  "Your agent is entitled to reasonable compensation unless you state otherwise in the Special Instructions.",
  "This form provides for designation of one (1) agent. If you wish to name more than one (1) agent, you may name a coagent in the Special Instructions. Coagents are not required to act together unless you include that requirement in the Special Instructions.",
  "If your agent is unable or unwilling to act for you, your power of attorney will end unless you have named a successor agent. You may also name a second successor agent.",
  "This power of attorney becomes effective immediately unless you state otherwise in the Special Instructions.",
  "If you have questions about the power of attorney or the authority you are granting to your agent, you should seek legal advice before signing this form.",
];

export const GENERAL_INTRO =
  "I grant my agent and any successor agent general authority to act for me with respect to the following subjects as defined in the uniform power of attorney act, chapter 12, title 15, Idaho Code:";
export const GENERAL_INSTRUCTION =
  '(INITIAL each subject you want to include in the agent’s general authority. If you wish to grant general authority over all of the subjects you may initial "All Preceding Subjects" instead of initialing each subject.)';

/** The 13 subjects plus "All Preceding Subjects", with a plain-language note for the builder (not printed in the form). */
export const SUBJECTS: { id: string; label: string; plain: string }[] = [
  { id: "real-property", label: "Real Property", plain: "Buy, sell, lease, mortgage or manage land and buildings, including your home." },
  { id: "tangible", label: "Tangible Personal Property", plain: "Handle physical belongings such as vehicles, furniture, jewelry and equipment." },
  { id: "stocks", label: "Stocks and Bonds", plain: "Buy, sell and manage stocks, bonds, mutual funds and similar investments." },
  { id: "commodities", label: "Commodities and Options", plain: "Trade commodity futures and options contracts." },
  { id: "banks", label: "Banks and Other Financial Institutions", plain: "Open, close and use bank and credit union accounts, write checks and make deposits." },
  { id: "business", label: "Operation of an Entity or Business", plain: "Run or make decisions for a business or ownership interest you hold." },
  { id: "insurance", label: "Insurance and Annuities", plain: "Buy, change, cancel or borrow against insurance policies and annuities." },
  { id: "estates", label: "Estates, Trusts, and Other Beneficial Interests", plain: "Act on your behalf for an estate or trust you benefit from, such as an inheritance." },
  { id: "claims", label: "Claims and Litigation", plain: "Bring, settle or defend lawsuits and other claims for you." },
  { id: "maintenance", label: "Personal and Family Maintenance", plain: "Pay for your living expenses and support people you normally support." },
  { id: "benefits", label: "Benefits from Governmental Programs or Civil or Military Service", plain: "Apply for and manage Social Security, Medicare, Medicaid, veterans and similar benefits." },
  { id: "retirement", label: "Retirement Plans", plain: "Manage IRAs, 401(k)s, pensions and other retirement accounts." },
  { id: "taxes", label: "Taxes", plain: "Prepare, sign and file tax returns and deal with tax agencies for you." },
  { id: "all", label: "All Preceding Subjects", plain: "Initial this one line instead of each subject above to grant all of them." },
];

export const SPECIFIC_INTRO = "My agent MAY NOT do any of the following specific acts for me UNLESS I have INITIALED the specific authority listed below:";
export const SPECIFIC_CAUTION =
  "(CAUTION: Granting any of the following will give your agent the authority to take actions that could significantly reduce your property or change how your property is distributed at your death. INITIAL ONLY the specific authority you WANT to give your agent.)";

export const SPECIFIC: { id: string; label: string; plain: string }[] = [
  { id: "trust", label: "Create, amend, revoke, or terminate an inter vivos trust", plain: "Set up, change or end a living trust for you." },
  { id: "gift-limited", label: "Make a gift, subject to the limitations of the uniform power of attorney act, chapter 12, title 15, Idaho Code, and any special instructions in this power of attorney", plain: "Give away your money or property, within the limits Idaho law sets." },
  { id: "gift-unlimited", label: "Make a gift without limitations except any special instructions in this power of attorney", plain: "Give away your money or property with no limit other than your special instructions." },
  { id: "survivorship", label: "Create or change rights of survivorship", plain: "Change who automatically owns joint property or accounts when you die." },
  { id: "beneficiary", label: "Create or change a beneficiary designation", plain: "Change who receives life insurance, retirement accounts or payable-on-death accounts." },
  { id: "delegate", label: "Authorize another person to exercise the authority granted under this power of attorney", plain: "Hand your agent's powers to someone else." },
  { id: "annuity-waiver", label: "Waive the principal’s right to be a beneficiary of a joint and survivor annuity, including a survivor benefit under a retirement plan", plain: "Give up your right to survivor payments from an annuity or pension." },
  { id: "fiduciary", label: "Exercise fiduciary powers that the principal has authority to delegate", plain: "Act in roles where you manage money for others, such as a trustee role you can delegate." },
];

export const LIMITATION =
  "An agent that is not my ancestor, spouse, or descendant MAY NOT use my property to benefit the agent or a person to whom the agent owes an obligation of support unless I have included that authority in the Special Instructions.";

export const EFFECTIVE_DATE = "This power of attorney is effective immediately unless I have stated otherwise in the Special Instructions.";
export const CONSERVATOR_INTRO = "If it becomes necessary for a court to appoint a conservator of my estate, I nominate the following person(s) for appointment:";
export const RELIANCE = "Any person, including my agent, may rely upon the validity of this power of attorney or a copy of it unless that person knows it is terminated or invalid.";

export const NOTARY_ONE_HEADING = "NOTARY – REQUIRED FOR RECORDING AND FOR REAL PROPERTY";
export const NOTARY_ONE = [
  "State of Idaho, county of …., ss.",
  "On this …. day of …., in the year of …., before me (here insert the name and quality of the officer), personally appeared …., known or identified to me (or proved to me on the oath of ….), to be the person whose name is subscribed to the within instrument, and acknowledged to me that he (or they) executed the same.",
];
export const NOTARY_TWO_HEADING = "(OPTION TWO – IF YOU ARE UNABLE TO SIGN ON YOUR OWN AND DIRECT THE NOTARY TO SIGN FOR YOU)";
export const NOTARY_TWO = [
  "Signature of person by notary: ………………..",
  "Signature affixed by notary in the presence of (names of person and witness).",
  "State of Idaho )",
  ")ss.",
  "County of ….. )",
  "On this ….. day of ………., in the year ….., before me (here insert the name and quality of the officer), personally appeared …………., known or identified to me (or proved to me on the oath of …………………..) to be the person whose name is subscribed to the within instrument, and acknowledged to me that he executed the same by directing the undersigned notary to affix his signature thereto.",
];

export const AGENT_DUTIES_INTRO =
  "When you accept the authority granted under this power of attorney, a special legal relationship is created between you and the principal. This relationship imposes upon you legal duties that continue until you resign or the power of attorney is terminated or revoked. You must:";
export const AGENT_DUTIES = [
  "(1) Do what you know the principal reasonably expects you to do with the principal’s property or, if you do not know the principal’s expectations, act in the principal’s best interest;",
  "(2) Act in good faith;",
  "(3) Do nothing beyond the authority granted in this power of attorney; and",
  '(4) Disclose your identity as an agent whenever you act for the principal by signing the name of the principal and signing your own name as "agent" in the following manner:',
];
export const AGENT_SIGN_EXAMPLE = "…….(Principal’s Name)……by…….(Your Signature)…..as agent";
export const AGENT_DUTIES_MORE_INTRO = "Unless the Special Instructions in this power of attorney state otherwise, you must also:";
export const AGENT_DUTIES_MORE = [
  "(1) Act loyally for the principal’s benefit;",
  "(2) Avoid conflicts that would impair your ability to act in the principal’s best interest;",
  "(3) Act with care, competence and diligence;",
  "(4) Keep a record of all receipts, disbursements, and transactions conducted for the principal;",
  "(5) Cooperate with any person that has authority to make health care decisions for the principal to do what you know the principal reasonably expects or, if you do not know the principal’s expectations, to act in the principal’s best interest; and",
  "(6) Attempt to preserve the principal’s estate plan if you know the plan and preserving the plan is consistent with the principal’s best interest.",
];
export const TERMINATION_INTRO =
  "You must stop acting on behalf of the principal if you learn of any event that terminates this power of attorney or your authority under this power of attorney. Events that terminate a power of attorney or your authority to act under a power of attorney include:";
export const TERMINATION = [
  "(1) Death of the principal;",
  "(2) The principal’s revocation of the power of attorney or your authority;",
  "(3) The occurrence of a termination event stated in the power of attorney;",
  "(4) The purpose of the power of attorney is fully accomplished; or",
  "(5) A legal action is filed with a court to end your marriage to the principal, or for your legal separation, unless the Special Instructions in this power of attorney state that such an action will not terminate your authority.",
];
export const LIABILITY = "The meaning of the authority granted to you is defined in the act. If you violate the act or act outside the authority granted, you may be liable for any damages caused by your violation.";
export const SEEK_ADVICE = "IF THERE IS ANYTHING ABOUT THIS DOCUMENT OR YOUR DUTIES THAT YOU DO NOT UNDERSTAND, YOU SHOULD SEEK LEGAL ADVICE.";

export type Person = { name: string; address: string; phone: string };
export type PoaAnswers = {
  principal: Person;
  agent: Person;
  successor: Person;
  secondSuccessor: Person;
  conservator: Person;
  specialInstructions: string;
  /** Subjects and specific acts the person plans to initial. Used only for the checklist page, never printed as initials. */
  planSubjects: string[];
  planSpecific: string[];
};

export const emptyPerson = (): Person => ({ name: "", address: "", phone: "" });
export const emptyAnswers = (): PoaAnswers => ({
  principal: emptyPerson(),
  agent: emptyPerson(),
  successor: emptyPerson(),
  secondSuccessor: emptyPerson(),
  conservator: emptyPerson(),
  specialInstructions: "",
  planSubjects: [],
  planSpecific: [],
});

/** Problems that stop the form from being printed, as plain sentences keyed by field id. */
export function validate(a: PoaAnswers): Record<string, string> {
  const e: Record<string, string> = {};
  if (!a.principal.name.trim()) e["principal-name"] = "Enter your full legal name.";
  if (!a.agent.name.trim()) e["agent-name"] = "Enter your agent's full name.";
  if (a.agent.name.trim() && a.principal.name.trim() && a.agent.name.trim().toLowerCase() === a.principal.name.trim().toLowerCase()) e["agent-name"] = "Your agent must be someone other than you.";
  if (a.secondSuccessor.name.trim() && !a.successor.name.trim()) e["successor-name"] = "Name a successor agent before a second successor agent.";
  return e;
}
