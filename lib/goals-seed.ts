import type { Activity, Cost, GoalsDoc, Requirement, Status, Track } from "./goals";

/* The plan the tracker starts with, before anything is saved.
   Dates for 2027 and 2028 are projected from the 2026 cycles and
   marked "expected" — confirm each one when the window opens.
   Researched December 2026. */

let n = 0;
const id = (p: string) => `${p}-${(++n).toString(36)}`;
const a = (title: string, start?: string, end?: string, status: Status = "planned", note?: string): Activity =>
  ({ id: id("a"), title, start, end, status, ...(note ? { note } : {}) });
const r = (text: string, met = false): Requirement => ({ id: id("r"), text, met });
const c = (item: string, amount: string, note?: string): Cost => ({ item, amount, ...(note ? { note } : {}) });
const t = (x: Omit<Track, "id">): Track => ({ id: id("t"), ...x });

export const GOALS_SEED: GoalsDoc = {
  version: 0,
  updatedAt: "2026-12-08T00:00:00.000Z",
  goals: [
    {
      id: "oil-gas",
      title: "Graduate role in Nigerian oil and gas",
      summary: "Graduate trainee or entry IT/data job with an operator. Most 2027 windows are expected between April and September.",
      tracks: [
        t({
          title: "Readiness (every company)",
          subtitle: "Documents, skills and profile that every application needs",
          window: "Do this first, before the April windows",
          requirements: [
            r("Degree certificate or statement of result, plus transcript"),
            r("NYSC discharge certificate (or exemption letter)"),
            r("5 O'Level credits incl. English and Maths (one sitting for Seplat)"),
            r("Verified NIN, valid ID, birth certificate or age declaration"),
            r("Certificate of state of origin; change-of-name proof if any"),
            r("Two-page ATS CV and a cover letter you can tailor"),
            r("Two referees who have agreed (lecturer, supervisor)"),
          ],
          activities: [
            a("Gather and scan every document", "2026-12-09", "2027-01-15"),
            a("Request transcript from your university", "2026-12-14", "2027-02-15"),
            a("Rewrite CV for IT and data roles in energy", "2027-01-05", "2027-01-31"),
            a("Set job alerts on every career portal", "2027-01-10"),
            a("Refresh LinkedIn; join SPE Nigeria", "2027-01-10", "2027-01-31"),
            a("Aptitude practice, 30–45 min a day", "2027-01-05", "2027-04-30"),
            a("One data or cloud certificate (PL-300 or AZ-900)", "2027-01-15", "2027-03-31"),
            a("HSE Level 1–2 certificate", "2027-02-01", "2027-03-15"),
            a("Portfolio: production dashboard on Equinor's Volve data", "2027-02-01", "2027-04-15"),
          ],
          notes: "Never pay anyone to apply. Apply only through official portals.",
        }),
        t({
          title: "Shell",
          subtitle: "Shell Graduate Programme · Lagos · 3 years",
          window: "2026: open 16–25 April (9 days). Expected April 2027.",
          link: "https://www.shell.com/careers.html",
          requirements: [
            r("Bachelor's or Master's completed before the start date"),
            r("NYSC completed — state the certificate or exemption on your CV"),
            r("Less than three years of work experience"),
            r("Strong communication and interpersonal skills"),
            r("Only ONE application — more than one disqualifies all"),
            r("A stream that fits you (2026 had Commercial, Engineering, Geoscience — no CS stream)"),
          ],
          activities: [
            a("Check the 2027 streams for a digital or IT option", "2027-03-15", "2027-04-10"),
            a("Watch the Shell careers page daily", "2027-04-01", "2027-05-10"),
            a("Submit one application (expected)", "2027-04-20"),
            a("Online assessments", "2027-04-25", "2027-05-31"),
            a("Assessment day and interviews", "2027-06-01", "2027-07-31"),
            a("Offer and onboarding", "2027-08-01", "2027-09-30"),
          ],
        }),
        t({
          title: "Seplat",
          subtitle: "Technical Graduate Trainee Programme · Lagos",
          window: "2026: posted about 29 April, closed 13 May. Expected late April–May 2027.",
          link: "https://www.seplatenergy.com/careers/career-opportunities/",
          requirements: [
            r("2:1 or better in a pure science or engineering discipline"),
            r("5 O'Level credits incl. English and Maths in ONE sitting"),
            r("NYSC discharge certificate or exemption letter"),
            r("Good working knowledge of Microsoft Office"),
            r("Digital awareness; safety, quality and teamwork mindset"),
          ],
          activities: [
            a("Ask your Seplat contacts from Tree4Life about the 2027 intake", "2027-02-01", "2027-03-31"),
            a("Watch the Seplat careers page", "2027-04-01", "2027-05-31"),
            a("Submit application (expected)", "2027-05-05"),
            a("Tests and interviews", "2027-05-20", "2027-07-31"),
            a("Offer", "2027-08-01", "2027-09-15"),
          ],
        }),
        t({
          title: "NNPC",
          subtitle: "NNPC Limited Graduate Trainee · IT pool includes Computer Science",
          window: "Irregular. The last graduate window closed 20 August 2024. Check monthly.",
          link: "https://careers.nnpcgroup.com/",
          requirements: [
            r("NYSC discharge certificate"),
            r("Degree — job guides report a 2:2 minimum (confirm on the portal)"),
            r("Age around 30 or under — reported, confirm on the portal"),
            r("5 WAEC/NECO credits incl. English and Maths"),
            r("ID, passport photo, SSCE, degree, transcript, birth certificate, state of origin"),
            r("Professional certificates where applicable; two referees"),
          ],
          activities: [
            a("Register and complete your profile on careers.nnpcgroup.com", "2026-12-10", "2026-12-31"),
            a("Check the portal on the first of each month", "2027-01-01", "2027-12-31"),
            a("Practise verbal, quantitative and technical tests", "2027-01-05", "2027-04-30"),
            a("Apply when the window opens", undefined, undefined, "planned", "Date not announced yet."),
          ],
        }),
        t({
          title: "Heritage (HEOSL)",
          subtitle: "Entry-level IT and data roles · OML 30",
          window: "No public graduate scheme found. Roles come through recruiters such as WTS Energy, and LinkedIn.",
          requirements: [
            r("Relevant degree and NYSC"),
            r("Skills listed in each posting"),
            r("Profile visible to energy recruiters"),
          ],
          activities: [
            a("Follow HEOSL and WTS Energy; turn on alerts", "2026-12-15"),
            a("Register with energy recruiters", "2027-01-05", "2027-01-31"),
            a("Ask your HEOSL project contacts about IT and data openings", "2027-01-15", "2027-03-31"),
            a("Apply to matching roles as they appear", "2027-01-15", "2027-12-31"),
          ],
        }),
        t({
          title: "NLNG",
          subtitle: "Nigeria LNG Graduate Trainee · Bonny Island",
          window: "2025 intake closed 29 September 2025. Watch August–September 2027.",
          link: "https://www.nigerialng.com/",
          requirements: [
            r("2:1 minimum (reported)"),
            r("Discipline on the list (2025 included Computer Engineering and Sciences)"),
            r("NYSC; primary and secondary certificates; change-of-name proof"),
          ],
          activities: [
            a("Watch NLNG careers", "2027-08-01", "2027-09-30"),
            a("Submit application (expected)", "2027-09-15"),
            a("Tests and interviews", "2027-10-01", "2027-12-15"),
          ],
        }),
        t({
          title: "Heirs Holdings / Heirs Energies",
          subtitle: "Graduate Trainee Programme · 6 months",
          window: "2026 closed 4 September. Expected August–September 2027.",
          link: "https://graduate-trainee.heirsholdings.com/",
          requirements: [
            r("Minimum 2:2"),
            r("NYSC completed"),
            r("27 years old or younger when you apply"),
            r("No more than two years of post-NYSC experience"),
            r("Pick the company that fits: Heirs Energies took engineering and geoscience; CS was listed under Heirs Insurance"),
          ],
          activities: [
            a("Ask your Heirs Energies contacts from OML 17 work about the intake", "2027-06-01", "2027-07-31"),
            a("Watch the programme site", "2027-08-01", "2027-09-05"),
            a("Submit application (expected)", "2027-08-30"),
            a("Assessments", "2027-09-15", "2027-10-31"),
          ],
        }),
        t({
          title: "Other energy employers",
          subtitle: "Dangote Refinery, Aradel, Energia, Oilserv, Greenville LNG, service firms",
          window: "Dangote's 2026 programme was announced in May (18 months, age cap 28).",
          requirements: [r("Varies — read each posting"), r("Never pay to apply")],
          activities: [
            a("Shortlist 10 employers and set alerts", "2027-01-05", "2027-01-20"),
            a("Apply as windows open", "2027-02-01", "2027-12-31"),
          ],
        }),
      ],
    },
    {
      id: "masters",
      title: "Fully funded master's in the UK or Canada (IT / AI)",
      summary: "Realistic target: start September 2028 through the 2027 scholarship cycle. PTDF and some Canadian deadlines could still work for 2027.",
      tracks: [
        t({
          title: "Readiness (every application)",
          subtitle: "Shortlist, documents, English, essays and referees",
          window: "December 2026 to July 2027",
          requirements: [
            r("Degree class: 2:1 opens most doors; PTDF accepts 2:2"),
            r("Post-degree work experience: 2,800 hours for Chevening"),
            r("International passport valid for the whole course"),
            r("English: IELTS Academic 6.5–7.0, or WAEC English C6 / Nigerian degree where the university accepts it"),
            r("Official transcript and degree certificate"),
            r("Two or three referees (academic and professional)"),
            r("Statement of purpose and an academic CV"),
            r("Verified NIN (PTDF requires it)"),
          ],
          activities: [
            a("Count your post-degree work hours", "2026-12-20"),
            a("Shortlist 6 UK and 6 Canada AI / data / CS programmes", "2026-12-10", "2027-01-31"),
            a("Two AI projects on GitHub with write-ups", "2027-01-15", "2027-06-30"),
            a("IELTS — only if a target school needs it", "2027-02-01", "2027-04-30"),
            a("Brief your referees", "2027-05-01", "2027-06-30"),
            a("Draft statement of purpose and essays", "2027-05-01", "2027-07-31"),
          ],
          costs: [
            c("IELTS Academic (computer)", "₦266,000 (IDP) – ₦299,000 (British Council)", "Skip it where WAEC English or your degree is accepted"),
            c("Transcripts and courier", "Varies by university"),
          ],
        }),
        t({
          title: "PTDF and NNPC-SNEPCo (Nigeria-funded)",
          subtitle: "Overseas MSc at partner universities in the UK, Germany, France, Malaysia",
          window: "PTDF 2026 window: 19 January – 27 February 2026. Expected January–February 2027.",
          link: "https://scholarship.ptdf.gov.ng/",
          requirements: [
            r("Minimum 2:2 first degree"),
            r("Verified NIN before applying"),
            r("Computer literate; 5 O'Level credits incl. English and Maths"),
            r("Course on PTDF's approved list at a partner university"),
          ],
          activities: [
            a("Verify NIN", "2026-12-15", "2027-01-10"),
            a("Watch the PTDF portal and pick approved courses", "2027-01-05", "2027-02-28"),
            a("Submit PTDF application (expected)", "2027-02-20"),
            a("Test or interview if shortlisted", "2027-04-01", "2027-06-30"),
            a("Check NNPC-SNEPCo MSc scholarships (Data Science and AI at Newcastle were offered)", "2027-01-05", "2027-03-31"),
          ],
          costs: [c("Covers", "Tuition, flights, health insurance, living allowance")],
        }),
        t({
          title: "Chevening (UK)",
          subtitle: "UK government · one-year master's · fully funded",
          window: "2027–28 cycle ran 4 August – 6 October 2026. Expected August – early October 2027.",
          link: "https://www.chevening.org/",
          requirements: [
            r("2,800 hours of work experience after your first degree"),
            r("Degree good enough for UK master's entry"),
            r("Three eligible UK courses chosen"),
            r("Unconditional offer by early July of the study year"),
            r("Return to Nigeria for two years afterwards"),
            r("No English test for Chevening itself; universities may need one"),
          ],
          activities: [
            a("Pick three courses", "2027-05-01", "2027-07-31"),
            a("Write the four essays", "2027-06-01", "2027-09-15"),
            a("Submit Chevening application (expected)", "2027-09-30"),
            a("Apply to the three universities", "2027-10-01", "2028-01-31"),
            a("Shortlist notice (expected mid-February)", "2028-02-15"),
            a("Interview", "2028-03-01", "2028-04-30"),
            a("Result (from mid-June)", "2028-06-15"),
            a("Unconditional offer deadline (expected)", "2028-07-08"),
          ],
          costs: [
            c("Covers", "Tuition, monthly stipend, return economy flights, arrival and departure allowances"),
            c("Visa", "No fee for Chevening scholars"),
            c("TB test", "Contribution of up to £75"),
          ],
        }),
        t({
          title: "Commonwealth (UK)",
          subtitle: "Commonwealth Master's (via the Federal Ministry of Education) and Commonwealth Shared",
          window: "2027/28: Master's closed 20 October 2026; Shared closes 8 December 2026. Expected September–December 2027.",
          link: "https://cscuk.fcdo.gov.uk/",
          requirements: [
            r("Nigerian citizen"),
            r("Master's: nominated by the Federal Ministry of Education"),
            r("Shared: admission to a participating UK course"),
            r("A clear development impact case for Nigeria"),
            r("Able to start in September/October"),
          ],
          activities: [
            a("Commonwealth Master's: FME and CSC applications", "2027-09-08", "2027-10-20"),
            a("Commonwealth Shared: university, then CSC", "2027-10-01", "2027-12-08"),
            a("Results", "2028-03-01", "2028-06-30"),
          ],
          costs: [c("Covers", "Tuition, return airfare, living allowance"), c("Application fee", "Free")],
        }),
        t({
          title: "AI-specific awards",
          subtitle: "Google DeepMind AI Master's (UK via Martingale; others via IIE); AIMS AI for Science",
          window: "Martingale's UK round for 2026 closed 19 October 2025. AIMS 2026 deadline was 6 March.",
          link: "https://iie.org/programs/google-deepmind-ai-masters-scholarships",
          requirements: [
            r("Admission to a partner university's programme"),
            r("Each university's criteria (often under-represented or low-income students)"),
          ],
          activities: [
            a("Check the Martingale round for 2028 entry", "2027-08-01", "2027-10-15"),
            a("Optional fallback: AIMS AI for Science (South Africa)", "2027-01-15", "2027-03-06"),
          ],
        }),
        t({
          title: "Canada: funded thesis MSc",
          subtitle: "Research MSc in CS / AI with guaranteed TA and RA funding",
          window: "Fall 2028 deadlines mostly December 2027 – January 2028. Some Fall 2027 deadlines may still be open.",
          requirements: [
            r("Strong grades (usually 2:1 equivalent or better)"),
            r("A supervisor willing to take you — email first"),
            r("IELTS, often 6.5–7.0"),
            r("Research interest statement"),
            r("Funding letter (counts toward proof of funds)"),
          ],
          activities: [
            a("Shortlist 10 labs and supervisors", "2027-05-01", "2027-08-31"),
            a("Email supervisors with a short research pitch", "2027-09-01", "2027-11-30"),
            a("Submit applications", "2027-11-01", "2028-01-15"),
            a("Offers", "2028-02-01", "2028-04-30"),
          ],
          notes: "Examples: UBC thesis MSc in CS guarantees $32,171 a year for 2 years; Calgary thesis MSc pays international students at least $25,455 a year. U of T's MSc in CS does not consider international applicants. Packages usually pay tuition out of the total.",
          costs: [c("Application fees", "About CAD 100–175 per school", "Typical range; check each school")],
        }),
        t({
          title: "Canada: Mastercard Foundation at UBC",
          subtitle: "Master of Data Science · fully funded · African citizens",
          window: "2027/28 expressions of interest closed about 6 September 2026. Expected August–September 2027.",
          link: "https://mastercardfdn.scholars.ubc.ca/",
          requirements: [
            r("Bachelor's completed; no master's yet"),
            r("35 or younger when you apply"),
            r("Citizen of an African country"),
            r("Limited financial means"),
            r("Meets UBC's admission requirements"),
          ],
          activities: [
            a("Expression of interest", "2027-08-01", "2027-09-06"),
            a("UBC application if invited", "2027-09-15", "2027-12-15"),
          ],
        }),
        t({
          title: "UK visa and travel",
          subtitle: "Student visa, applied for up to six months before the course",
          requirements: [
            r("CAS from the university"),
            r("TB certificate from an approved clinic (IOM Lagos, Abuja or Benin)"),
            r("Sponsor letter or proof of funds"),
            r("Valid passport"),
          ],
          activities: [
            a("TB test", "2028-06-15", "2028-07-15"),
            a("Visa application", "2028-07-01", "2028-08-15"),
            a("Travel", "2028-09-10"),
          ],
          costs: [
            c("Student visa", "£558", "No fee for Chevening and Commonwealth scholars"),
            c("Immigration Health Surcharge", "£776 a year", "Chevening's visa guide says scholars bypass it"),
            c("TB test (IOM)", "₦79,800"),
            c("Proof of funds if not fully sponsored", "£1,570/month London, £1,203/month elsewhere, up to 9 months", "Rates from 30 November 2026"),
          ],
        }),
        t({
          title: "Canada study permit and travel",
          subtitle: "Study permit for a master's at a public university",
          requirements: [
            r("Letter of acceptance from a public DLI"),
            r("No PAL needed for master's at public DLIs (2026 rule)"),
            r("Proof of funds: first-year tuition + CAD 23,448 + travel"),
            r("Medical exam with a panel physician; biometrics; police clearance"),
          ],
          activities: [
            a("Upfront medical exam", "2028-04-15", "2028-05-15"),
            a("Study permit application", "2028-05-01", "2028-06-15"),
            a("Biometrics at VFS Lagos or Abuja", "2028-05-15", "2028-06-30"),
            a("Travel", "2028-08-25"),
          ],
          costs: [
            c("Study permit", "CAD 150"),
            c("Biometrics", "CAD 85"),
            c("Medical exam", "About CAD 150–350", "Varies by panel physician"),
            c("Proof of funds", "Tuition + CAD 23,448", "From 1 September 2026; a funding letter counts"),
          ],
        }),
      ],
    },
  ],
};
