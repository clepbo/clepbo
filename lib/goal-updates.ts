import type { Activity, Cost, Goal, Money, Requirement, Smart, Track } from "./goals";

/* ============================================================
   Dated changes to the goals tracker, newest at the bottom.

   Each entry is applied ONCE on top of the saved tracker, then
   remembered, so later hand edits win. Entries only add or
   correct facts (dates, prices, document lists, links). They
   never change a status or a tick.

   Rules for adding an entry (a person or the weekly check):
   - `id` is new and never reused. Use `YYYY-MM-DD-short-name`.
   - `source` is the official page the fact came from. If the
     fact is only on a news site, say so in `summary`.
   - Point at tracks, activities and requirements by their ids.
     Seed ids are listed in lib/goals-seed.ts order; ids added
     here start with `u-`.
   - Never edit or delete an entry that has shipped. Correct it
     with a new one.
   ============================================================ */

export type Op =
  | { op: "add-goal"; goal: Goal }
  | { op: "goal"; goal: string; set: Partial<Pick<Goal, "title" | "summary">> & { smart?: Smart } }
  | { op: "add-track"; goal: string; track: Track }
  | { op: "track"; track: string; set: Partial<Pick<Track, "title" | "subtitle" | "window" | "link" | "notes">> }
  | { op: "activity"; track: string; activity: string; set: Partial<Pick<Activity, "title" | "start" | "end" | "note">> }
  | { op: "add-activity"; track: string; activity: Activity }
  | { op: "requirement"; track: string; requirement: string; text: string }
  | { op: "add-requirement"; track: string; requirement: Requirement }
  | { op: "cost"; track: string; item: string; set: Partial<Cost> }
  | { op: "money"; track: string; set: Partial<Money> };

export type GoalUpdate = { id: string; date: string; summary: string; source?: string; ops: Op[] };

const req = (id: string, text: string): Requirement => ({ id, text, met: false });
const act = (id: string, title: string, start?: string, end?: string, note?: string): Activity =>
  ({ id, title, start, end, status: "planned", ...(note ? { note } : {}) });

/* Track ids from the seed, for readability below. */
const T = {
  ready: "t-h", shell: "t-u", seplat: "t-15", nnpc: "t-1g", heosl: "t-1o", nlng: "t-1v", heirs: "t-25", others: "t-2a",
  mReady: "t-2p", ptdf: "t-2z", chevening: "t-3e", csc: "t-3n", ai: "t-3s", caMsc: "t-42", mcf: "t-4a", ukVisa: "t-4i", caVisa: "t-4r",
};

const NOT_YET = "Official 2027 document list not published yet — the weekly check adds it when the advert is out";

export const GOAL_UPDATES: GoalUpdate[] = [
  {
    id: "2026-12-08-nnpc-documents",
    date: "2026-12-08",
    summary: "NNPC: exact upload list from the official careers portal",
    source: "https://careers.nnpcgroup.com/how-to",
    ops: [
      { op: "requirement", track: T.nnpc, requirement: "r-1a", text: "Upload: birth certificate, indigene (state of origin) certificate, passport photograph, secondary school and tertiary certificates only, NIN" },
      { op: "requirement", track: T.nnpc, requirement: "r-1b", text: "Upload where applicable: professional membership certificates (body name, membership ID, date joined)" },
      { op: "add-requirement", track: T.nnpc, requirement: req("u-nnpc-1", "Enter on the form: SSCE results (at most 2 sittings), class of degree, course, NYSC certificate number and year") },
      { op: "add-requirement", track: T.nnpc, requirement: req("u-nnpc-2", "Have a working email address and phone number before you register") },
    ],
  },
  {
    id: "2026-12-08-ptdf-documents",
    date: "2026-12-08",
    summary: "PTDF overseas MSc: documents from the 2026 call (upload) and the 2026 interview letters (originals)",
    source: "https://ptdf.gov.ng/news/article-6/jbum101ffc9ospzknkzpc940",
    ops: [
      { op: "add-requirement", track: T.ptdf, requirement: req("u-ptdf-1", "Upload (scanned, clear): first degree certificate or statement of result") },
      { op: "add-requirement", track: T.ptdf, requirement: req("u-ptdf-2", "Upload: NYSC discharge certificate") },
      { op: "add-requirement", track: T.ptdf, requirement: req("u-ptdf-3", "Upload: WAEC / GCE / SSCE / NECO results with PINs") },
      { op: "add-requirement", track: T.ptdf, requirement: req("u-ptdf-4", "Upload: recent passport photograph and Local Government identification letter") },
      { op: "add-requirement", track: T.ptdf, requirement: req("u-ptdf-5", "If shortlisted, bring originals: O'Level results, BSc certificate, NYSC discharge or exemption letter, LG identification, professional membership evidence (where applicable)") },
      { op: "cost", track: T.ptdf, item: "Covers", set: { amount: "Return flight tickets, health insurance, tuition and bench fees" } },
    ],
  },
  {
    id: "2026-12-08-chevening-documents",
    date: "2026-12-08",
    summary: "Chevening: what you upload and when, from Chevening's own guidance",
    source: "https://www.chevening.org/resource-hub/guidance/prepare-your-application/",
    ops: [
      { op: "add-requirement", track: T.chevening, requirement: req("u-chev-1", "To submit: no documents — only the names and contact details of two referees") },
      { op: "add-requirement", track: T.chevening, requirement: req("u-chev-2", "If invited to interview: two reference letters in English from your nominated referees") },
      { op: "add-requirement", track: T.chevening, requirement: req("u-chev-3", "If invited to interview: your official undergraduate degree certificate (original; no translation needed)") },
      { op: "add-requirement", track: T.chevening, requirement: req("u-chev-4", "For the visa: original passport, CAS, TB certificate, Final Award Letter, and ATAS only if your CAS says so") },
    ],
  },
  {
    id: "2026-12-08-commonwealth-documents",
    date: "2026-12-08",
    summary: "Commonwealth Master's: required uploads to CSC Central, and the 2027/28 dates",
    source: "https://cscuk.fcdo.gov.uk/masters",
    ops: [
      { op: "add-requirement", track: T.csc, requirement: req("u-csc-1", "Upload: proof of citizenship (passport or national ID)") },
      { op: "add-requirement", track: T.csc, requirement: req("u-csc-2", "Upload: full transcripts for every university qualification, with certified English translations where needed") },
      { op: "add-requirement", track: T.csc, requirement: req("u-csc-3", "Upload: at least two references — signed PDFs on letterhead, or an email showing the sender — before the deadline") },
      { op: "add-requirement", track: T.csc, requirement: req("u-csc-4", "No university offer needed to apply for the Commonwealth Master's; you still apply to the university separately") },
      { op: "track", track: T.csc, set: { window: "2027/28: Master's ran 8 September – 20 October 2026; Shared opened 10 November and closes 8 December 2026. Expected the same months in 2027." } },
    ],
  },
  {
    id: "2026-12-08-uk-visa-documents",
    date: "2026-12-08",
    summary: "UK Student visa: exact documents from GOV.UK; ATAS isn't needed for a taught CS, IT or AI master's",
    source: "https://www.gov.uk/student-visa/documents-you-must-provide",
    ops: [
      { op: "requirement", track: T.ukVisa, requirement: "r-4e", text: "Always: a current passport or other valid travel document" },
      { op: "requirement", track: T.ukVisa, requirement: "r-4b", text: "Always: a Confirmation of Acceptance for Studies (CAS) from your university" },
      { op: "requirement", track: T.ukVisa, requirement: "r-4d", text: "Proof you can pay fees and living costs — unless your scholarship covers them (Chevening: your Final Award Letter)" },
      { op: "requirement", track: T.ukVisa, requirement: "r-4c", text: "Tuberculosis test results from an approved clinic (IOM in Nigeria)" },
      { op: "add-requirement", track: T.ukVisa, requirement: req("u-ukv-1", "ATAS: not needed for a TAUGHT master's in Computer Science, IT or AI; needed for research master's (MRes, MPhil) in those subjects") },
      { op: "add-requirement", track: T.ukVisa, requirement: req("u-ukv-2", "Written consent from your financial sponsor if they paid your fees or living costs in the last 12 months") },
    ],
  },
  {
    id: "2026-12-08-canada-permit-documents",
    date: "2026-12-08",
    summary: "Canada study permit: PAL exemption for master's at public universities confirmed by IRCC; documents from IRCC",
    source: "https://www.canada.ca/en/immigration-refugees-citizenship/corporate/publications-manuals/operational-bulletins-manuals/temporary-residents/study-permits/attestation-letters.html",
    ops: [
      { op: "requirement", track: T.caVisa, requirement: "r-4k", text: "No PAL needed: master's and doctoral students at public DLIs are exempt from 1 January 2026" },
      { op: "requirement", track: T.caVisa, requirement: "r-4m", text: "Medical exam with an IRCC panel physician, and biometrics at VFS" },
      { op: "add-requirement", track: T.caVisa, requirement: req("u-cav-1", "Passport information page and two recent passport-size photos") },
      { op: "add-requirement", track: T.caVisa, requirement: req("u-cav-2", "Proof of funds with the source documented — IRCC questions unexplained lump-sum deposits") },
      { op: "add-requirement", track: T.caVisa, requirement: req("u-cav-3", "Letter of explanation (recommended by IRCC)") },
      { op: "add-requirement", track: T.caVisa, requirement: req("u-cav-4", "Certified translation for any document not in English or French") },
      { op: "add-requirement", track: T.caVisa, requirement: req("u-cav-5", "Use the personalised checklist IRCC gives you when you apply — it can add items") },
      { op: "cost", track: T.caVisa, item: "Medical exam", set: { amount: "₦95,000", note: "Q-Life Family Clinic, Lagos (2026 price)" } },
      { op: "cost", track: T.caVisa, item: "One-way flight Lagos–Toronto", set: { amount: "From about CAD 1,042", note: "Lowest fare seen in December 2026; rises near September" } },
    ],
  },
  {
    id: "2026-12-08-company-documents",
    date: "2026-12-08",
    summary: "Company document lists: what's confirmed from the 2026 adverts, and what isn't published yet",
    source: "https://www.opportunitiesforafricans.com/the-seplat-energy-technical-graduate-trainee-programme-2026/",
    ops: [
      { op: "add-requirement", track: T.seplat, requirement: req("u-sep-1", "Apply on Seplat's SuccessFactors careers portal; upload your CV and certificates") },
      { op: "add-requirement", track: T.seplat, requirement: req("u-sep-2", NOT_YET) },
      { op: "add-requirement", track: T.shell, requirement: req("u-shell-1", NOT_YET) },
      { op: "add-requirement", track: T.nlng, requirement: req("u-nlng-1", NOT_YET) },
      { op: "add-requirement", track: T.heirs, requirement: req("u-heirs-1", NOT_YET) },
    ],
  },
  {
    id: "2026-12-08-readiness-prices",
    date: "2026-12-08",
    summary: "Prices for the certificates on the readiness track, at the 4 December 2026 official rate (₦1,385.57/$)",
    source: "https://mscertquiz.com/blog/microsoft-certification-exam-cost-2026",
    ops: [
      { op: "cost", track: T.ready, item: "PL-300 (Power BI Data Analyst)", set: { amount: "US$165 ≈ ₦228,620", note: "Card charges often use a higher rate; budget ₦251,481 with a 10% buffer" } },
      { op: "cost", track: T.ready, item: "AZ-900 (Azure Fundamentals)", set: { amount: "US$99 ≈ ₦137,171" } },
      { op: "cost", track: T.ready, item: "HSE Level 1–3", set: { amount: "₦60,000 – ₦100,000", note: "Provider prices quoted in 2026; pick an ISPON-accredited provider" } },
      { op: "cost", track: T.ready, item: "Free exam vouchers", set: { amount: "₦0", note: "Microsoft runs free-voucher events (e.g. AI Skills Fest, June 2026). Check before paying." } },
    ],
  },
  {
    id: "2026-12-08-smart-goals",
    date: "2026-12-08",
    summary: "SMART statements for the two main goals",
    ops: [
      {
        op: "goal", goal: "oil-gas", set: {
          smart: {
            specific: "Get a graduate trainee or entry IT/data role with a Nigerian oil and gas operator: Shell, Seplat, NNPC, Heritage, NLNG, Heirs Energies or similar.",
            measurable: "Complete applications to every window that opens in 2027 (at least 6), reach the assessment stage in at least 2, and receive at least 1 offer.",
            achievable: "Finish the readiness work — documents, one certificate, HSE, one portfolio project — by 30 April 2027, before the first windows open.",
            relevant: "Builds on your CS degree and your current energy-sector project work.",
            timeBound: "Offer accepted by 31 December 2027.",
          },
        },
      },
      {
        op: "goal", goal: "masters", set: {
          smart: {
            specific: "Win a fully funded master's in IT, data science or AI in the UK or Canada.",
            measurable: "Submit PTDF (February 2027), Chevening (by October 2027), Commonwealth Master's (October 2027) and at least 3 funded Canadian thesis-MSc applications (by January 2028). Hold one funded offer.",
            achievable: "Post-degree work hours counted by December 2026; essays drafted May–July 2027; IELTS by August 2027 if needed.",
            relevant: "Moves you toward the AI-focused career you're building.",
            timeBound: "Funded offer by 8 July 2028; start September 2028.",
          },
        },
      },
    ],
  },
  {
    id: "2026-12-08-savings-goal",
    date: "2026-12-08",
    summary: "Savings plan on a ₦180,000 salary: the costs scholarships and employers don't pay",
    ops: [
      {
        op: "add-goal",
        goal: {
          id: "savings",
          title: "Savings plan (₦180,000 monthly salary)",
          summary: "Amounts use the 3–4 December 2026 rates (₦1,385.57/$, ₦953/CAD) plus a 10% buffer on foreign-currency items. Savings reminders go out on payday.",
          smart: {
            specific: "Save the out-of-pocket costs of the job hunt and the UK scholarship route: PL-300 exam, HSE Level 1–3, documents, assessment travel, IELTS, transcripts and the UK TB test.",
            measurable: "₦930,281 in total, with checkpoints: ₦401,481 by 31 March 2027, ₦501,481 by 30 June 2027, ₦850,481 by 31 August 2027, ₦930,281 by 15 June 2028.",
            achievable: "₦105,000 every payday (58% of salary) until August 2027, then ₦4,500 a month. A free Microsoft exam voucher cuts the total by ₦251,481.",
            relevant: "These are the costs Chevening, Commonwealth, PTDF and employers don't cover.",
            timeBound: "25 December 2026 to 15 June 2028.",
          },
          tracks: [
            {
              id: "u-save-1",
              title: "Pot 1: job hunt and application costs",
              subtitle: "₦100,500 every payday until 25 August 2027",
              requirements: [],
              money: { target: 850481, saved: 0, monthly: 100500, due: "2027-08-31" },
              activities: [
                act("u-save-1a", "Have ₦401,481 saved: PL-300, HSE 1–3, documents", "2027-03-31"),
                act("u-save-1b", "Have ₦501,481 saved: assessment-day travel", "2027-06-30"),
                act("u-save-1c", "Have ₦850,481 saved: IELTS and transcripts", "2027-08-31"),
              ],
              costs: [
                { item: "PL-300 exam", amount: "₦251,481", note: "US$165 at ₦1,385.57 + 10%" },
                { item: "HSE Level 1–3", amount: "₦100,000", note: "Top of the ₦60k–₦100k quotes" },
                { item: "Documents and admin", amount: "₦50,000", note: "Estimate — replace with real quotes (transcript, state of origin, photos)" },
                { item: "Assessment-day travel", amount: "₦100,000", note: "Estimate — two trips to Lagos or Port Harcourt" },
                { item: "IELTS Academic", amount: "₦299,000", note: "British Council Nigeria" },
                { item: "Transcripts by courier", amount: "₦50,000", note: "Estimate — varies by university" },
              ],
            },
            {
              id: "u-save-2",
              title: "Pot 2: UK departure",
              subtitle: "₦4,500 every payday until June 2028",
              requirements: [],
              money: { target: 79800, saved: 0, monthly: 4500, due: "2028-06-15" },
              activities: [act("u-save-2a", "Have ₦79,800 saved: TB test at IOM", "2028-06-15")],
              costs: [
                { item: "TB test (IOM Nigeria)", amount: "₦79,800", note: "Chevening refunds up to £75 after arrival" },
                { item: "Visa and health surcharge", amount: "₦0", note: "Waived for Chevening and Commonwealth scholars" },
              ],
            },
            {
              id: "u-save-3",
              title: "Pot 3: Canada costs (only if you take the Canada route)",
              subtitle: "₦246,500 every payday — more than your salary. Reminders off until you turn them on.",
              requirements: [],
              money: { target: 4683410, saved: 0, monthly: 246500, due: "2028-06-30", remind: false },
              activities: [
                act("u-save-3a", "Have ₦628,980 saved: four application fees", "2027-11-30"),
                act("u-save-3b", "Have ₦4,683,410 saved: permit, medical, flight, first month", "2028-06-30"),
              ],
              costs: [
                { item: "Application fees", amount: "₦628,980", note: "4 schools × about CAD 150 (typical, check each school; ask for waivers)" },
                { item: "Study permit + biometrics", amount: "₦246,351", note: "CAD 235" },
                { item: "Medical exam", amount: "₦95,000", note: "Q-Life Family Clinic, Lagos" },
                { item: "One-way flight", amount: "₦1,092,329", note: "About CAD 1,042" },
                { item: "First month: rent deposit and living", amount: "₦2,620,750", note: "Estimate — CAD 2,500 before the first stipend arrives" },
              ],
              notes: "₦246,500 a month is more than your ₦180,000 salary, so this pot only works with extra income, application-fee waivers, or a scholarship that pays travel and settling-in (Mastercard Foundation at UBC does). If your funding letter is less than first-year tuition + CAD 23,448, IRCC also expects the difference in your bank account.",
            },
          ],
        },
      },
    ],
  },
];
