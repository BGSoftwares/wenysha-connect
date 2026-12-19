import { schoolContact } from "@/lib/schoolContact";

/**
 * Able God Group of Schools Data Privacy Policy. One source of truth for the Privacy page and the
 * downloadable PDF, structured like a formal institutional policy document.
 */

export interface PolicyItem {
  /** Optional bold lead-in, e.g. "Consent". */
  term?: string;
  text: string;
  /** Indented sub-point of the item above (numbered 4.2.1 style). */
  sub?: boolean;
}

export interface PolicySection {
  title: string;
  intro?: string;
  items?: PolicyItem[];
  outro?: string;
}

export const dataPrivacyPolicy = {
  reference: "AGC/DPP/01/2026",
  title: "Data Privacy Policy",
  subtitle: "Protecting the personal information of our learners, parents, staff and visitors",
  details: [
    ["Policy Number", "AGC/DPP/01/2026"],
    ["Version", "1.0"],
    ["Category", "Data Protection Policies"],
    ["Type", "Data Privacy Policy"],
    ["Responsible Executive", "School Head"],
    ["Responsible Division", "School Administration and ICT"],
    ["Recommended By", "Senior Management Team"],
    ["Approved By", "School Board"],
    ["Effective Date", "1 December 2026"],
    ["Previous Review Date(s)", "None (first issue)"],
    ["Review Period", "Every three years, or as and when necessary to reflect regulatory changes."],
    [
      "Stakeholders Affected",
      "Learners, parents and guardians, staff, alumni, applicants, suppliers, visitors and other external service providers",
    ],
  ] as [string, string][],
  contacts: {
    officer: "The Data Protection Officer, Able God Group of Schools",
    email: "admissions@ablegodcollege.edu",
    website: "www.ablegodcollege.edu",
    phones: schoolContact.phones.map((phone) => phone.label),
    address: schoolContact.address,
  },
  signatories: ["Chairperson of the School Board", "School Head"],
  sections: [
    {
      title: "Introduction",
      intro:
        "The Able God Group of Schools Data Privacy Policy explains how the College lawfully collects, uses and protects personal information in line with the Zimbabwe Cyber and Data Protection Act [Chapter 12:07]. It applies to every stakeholder and every College service, including the school portal, and sets out the College's commitment to responsible data processing, transparency, legal compliance and the protection of privacy across all school operations.",
    },
    {
      title: "Definitions",
      intro:
        "For the purpose of this policy, as guided by the Cyber and Data Protection Act [Chapter 12:07], the following terms carry the meanings below:",
      items: [
        { term: "“The College”", text: "refers to Able God Group of Schools and all its campuses, departments and sections." },
        {
          term: "“Stakeholders”",
          text: "refers to any individual who uses or accesses College services, including learners, parents and guardians, staff, alumni, applicants, suppliers, visitors, and anyone interacting with the College website or the school portal.",
        },
        {
          term: "“Services”",
          text: "means all programmes, offerings and activities provided by the College. This includes, but is not limited to, teaching and learning, examinations and reporting, admissions, fee collection, boarding and welfare, library and e-learning, school transport, and website and portal functionality.",
        },
        {
          term: "“Data Protection Laws”",
          text: "refers to any applicable legislation governing the collection, use, privacy and processing of personal data in connection with the Services. This includes the Zimbabwe Cyber and Data Protection Act [Chapter 12:07], any national laws or regulations that implement, amend, consolidate, re-enact or replace it, and any related guidance, code of practice or regulatory provisions issued by the Data Protection Authority (POTRAZ).",
        },
        { term: "“Data Subject”", text: "refers to an identifiable living person who is the subject of personal data." },
        {
          term: "“Parent”",
          text: "includes a parent, legal guardian or any adult who is responsible for a learner and who has been registered as such with the College.",
        },
      ],
    },
    {
      title: "Purpose / Rationale",
      intro:
        "This policy ensures that the College fulfils its obligations under the Cyber and Data Protection Act [Chapter 12:07], fosters the trust of learners and parents, and promotes accountability and transparency in all personal data processing activities. It is necessary to:",
      items: [
        { text: "Safeguard the rights and freedoms of data subjects, with particular care for children." },
        { text: "Ensure lawful, fair and transparent processing of personal information." },
        { text: "Provide a framework for responsible data governance in the school environment." },
      ],
    },
    {
      title: "Scope / Application",
      intro: "This policy applies to:",
      items: [
        { text: "All College sections, departments, campuses and administrative units." },
        {
          text: "All categories of stakeholders, including:",
        },
        { sub: true, text: "Learners – current and former learners whose records are kept by the College." },
        { sub: true, text: "Parents and guardians – registered contacts and fee payers for learners." },
        { sub: true, text: "Staff – teachers, administrators, support staff, interns and attachés." },
        { sub: true, text: "Applicants – learners applying for admission who may or may not be enrolled, and job applicants whether successful or not." },
        { sub: true, text: "Portal and website users – anyone who signs in to the school portal or browses the College website." },
        { sub: true, text: "Visitors, suppliers and service providers who deal with the College." },
        { sub: true, text: "Event attendees – people who take part in College events such as prize-giving, sports days and meetings." },
        { text: "All forms of personal data processed by the College, whether digital, physical, archival or cloud-based." },
        {
          text: "All College information systems, applications, networks, websites, platforms and third-party services where personal information is created, collected, stored, transmitted or destroyed.",
        },
      ],
    },
    {
      title: "What is Personal Information?",
      intro:
        "Under the Cyber and Data Protection Act [Chapter 12:07], “personal information” means any data that relates to a living person who is identified or can reasonably be identified, including but not limited to:",
      items: [
        { text: "Name, address and contact details (telephone number, email address)." },
        { text: "Race, national or ethnic origin, colour, religious or political beliefs or associations." },
        { text: "Age, sex, marital status or family status." },
        { text: "Identification numbers, symbols or other particulars assigned to a person, such as a student number or login name." },
        { text: "Fingerprints, blood type or inheritable characteristics." },
        { text: "Information about a person’s healthcare history, including physical or mental disabilities." },
        { text: "Information about a person’s educational, financial, criminal or employment history." },
        { text: "Opinions expressed about an individual, and an individual’s own personal views or opinions (unless about someone else)." },
        { text: "Personal correspondence relating to an individual’s home and family life." },
        { text: "Online identifiers, IP addresses, location data and device information." },
      ],
    },
    {
      title: "Personal Information the College Processes",
      intro:
        "The College collects various types of personal data from learners, parents, staff, alumni, applicants, suppliers, visitors and website and portal users. The personal data collected may include:",
      items: [
        { text: "Names, addresses, national registration or birth certificate numbers, gender, date of birth, phone numbers and email addresses." },
        { text: "Admission details, previous schools, class and enrolment records, attendance and discipline records." },
        { text: "Academic records: marks, grades, examination results, report card comments, and class teacher and Head’s remarks." },
        { text: "Passport-sized photographs, and photographs and videos taken at College activities and events." },
        { text: "Fee, billing and payment records, including mobile money or card transaction references (card numbers are handled by the payment provider and are not stored by the College)." },
        { text: "Health information given to the College, such as allergies, medical conditions, disability status and emergency contacts." },
        { text: "Parent and guardian details, family beneficiary names and contact details." },
        { text: "Staff records: contracts, payroll details, tax and pension numbers, qualifications and references." },
        { text: "Portal account data: usernames, hashed passwords, sign-in history, security verification details and activity logs." },
        { text: "IP addresses, cookies, device information and browsing behaviour on the website and portal." },
        { text: "Visitor details, purposes of visit and CCTV images where cameras are installed." },
      ],
    },
    {
      title: "How the College Uses Personal Information (Purposes of Processing)",
      intro:
        "The College processes personal information for the purposes outlined below, ensuring compliance with the lawful grounds set out in this policy. These include:",
      items: [
        { text: "Providing education and managing administrative functions such as admissions, enrolment, timetabling, attendance and academic administration." },
        { text: "Recording marks, producing report cards and sharing them with the learner and parent through the portal and in print." },
        { text: "Managing fees, issuing receipts and statements, processing payments, and managing supplier relationships and procurement." },
        { text: "Communicating with parents and learners about school notices, events, results and emergencies." },
        { text: "Looking after the health, safety, welfare and discipline of learners and staff, including first aid and emergency response." },
        { text: "Ensuring the safety and controlled access of visitors and protecting College property, including the use of CCTV cameras at key locations." },
        { text: "Operating, securing and improving the website and the school portal, including sign-in security, fraud prevention and analytics." },
        { text: "Supporting alumni relations, school events and fundraising for those who have agreed to receive such communication." },
        { text: "Recruiting, employing, paying and supporting staff." },
        { text: "Meeting reporting duties to the Ministry of Primary and Secondary Education, examination bodies such as ZIMSEC, and other authorities." },
        { text: "Sharing photographs and stories of school life on the College website, gallery, notice boards and social media, where permission has been given." },
      ],
    },
    {
      title: "Lawful Basis for Processing",
      intro:
        "Under the Cyber and Data Protection Act [Chapter 12:07], the College relies on valid legal grounds for processing personal information, depending on the context. These lawful bases include:",
      items: [
        {
          term: "Consent",
          text: "– when a data subject, or the parent of a learner under 18, has given explicit permission for a clearly defined purpose, for example publishing a learner’s photograph. Consent can be withdrawn at any time.",
        },
        {
          term: "Contractual Obligation",
          text: "– when processing is required to fulfil the College’s agreements with a data subject, such as enrolment of a learner, payment of fees or employment contracts.",
        },
        {
          term: "Legal Obligation",
          text: "– when the College is required to process personal data to comply with a statutory duty, such as reporting to the Ministry of Primary and Secondary Education or examination bodies.",
        },
        {
          term: "Legitimate Interests",
          text: "– when processing is necessary for the College’s legitimate objectives, as long as the rights and fundamental freedoms of data subjects are not overridden. Examples include fraud prevention, school security and keeping the portal safe.",
        },
        {
          term: "Public Interest",
          text: "– when processing is necessary to carry out tasks that serve the wider community, such as child safeguarding and public health measures.",
        },
        {
          term: "Vital Interests",
          text: "– when processing is essential to protect someone’s life or physical safety, for example in emergency health care situations.",
        },
      ],
      outro:
        "Because most learners are children, the College asks a parent or guardian to give consent on a learner’s behalf wherever consent is the basis for processing.",
    },
    {
      title: "Parties with Whom the College May Share Personal Information",
      intro:
        "The College may disclose personal information to the following groups of recipients, always for lawful and appropriate reasons:",
      items: [
        {
          term: "Internal Staff and Authorised Personnel",
          text: "– College employees and designated representatives who need personal data to perform official duties. Access in the school portal is limited by role (for example teacher, accounts, parent, learner or administrator).",
        },
        {
          term: "External Service Providers",
          text: "– third-party organisations that help deliver College services, such as payment processors (for example Paynow and mobile money providers), web hosting and backup providers, and messaging services.",
        },
        {
          term: "Business Collaborators",
          text: "– entities the College works with for institutional purposes, such as partner schools, examination bodies, transport providers or auditing firms.",
        },
        {
          term: "Legal and Regulatory Authorities",
          text: "– government bodies or regulatory agencies (for example the Ministry of Primary and Secondary Education, ZIMSEC and law enforcement agencies) when required by law or to comply with official mandates.",
        },
      ],
      outro: "The College does not sell personal information to anyone.",
    },
    {
      title: "Cross Border Transfer of Personal Information",
      intro:
        "The College may transfer personal information beyond Zimbabwe’s borders for purposes such as cloud hosting, backups or communication services. When such transfers occur, the College ensures that the personal information is given the same high level of protection in line with applicable Data Protection Laws. Where required, the College ensures that separate authorisation for such transfers is in place.",
    },
    {
      title: "Measures for Protection of Personal Data",
      intro:
        "The College is committed to protecting the confidentiality, integrity and availability of personal data through a comprehensive set of security measures and retention practices.",
      items: [
        {
          text: "The College uses technical and organisational safeguards, including role-based access control, hashed passwords, multi-factor sign-in for sensitive roles, encrypted connections, regular backups that are tested by restoring them, regular audits and staff training. These address risks such as unauthorised access, data breaches, unauthorised disclosure, phishing, device loss, third-party processing issues, malware, physical security breaches, delays in responding to data subject requests, and misuse of data.",
        },
        {
          text: "Personal data is kept only for as long as necessary to fulfil its intended purpose or as required by law, with secure disposal methods applied when retention periods expire. Learner academic records may be kept longer so that the College can confirm results and issue transcripts.",
        },
        {
          text: "If a data breach occurs that is likely to put people at risk, the College will act quickly to contain it, notify the Data Protection Authority (POTRAZ) and tell the affected people as the law requires.",
        },
        { text: "The specific details of these measures are kept confidential to maintain their effectiveness." },
      ],
    },
    {
      title: "Stakeholders’ Data Protection Rights",
      intro: "Subject to legal and contractual exceptions, stakeholders have the following rights under the Act:",
      items: [
        { term: "Right to Access:", text: "request confirmation that the College processes your data and obtain a copy of your personal information." },
        { term: "Right to Rectification:", text: "request correction of inaccurate data or completion of incomplete data." },
        { term: "Right to Erasure:", text: "request deletion of your personal information under certain conditions (note: active obligations, such as keeping examination or fee records, may prevent deletion)." },
        { term: "Right to Object:", text: "refuse specific data processing activities." },
        { term: "Right to Restrict Processing:", text: "temporarily limit how the College uses your personal information (exceptions apply for legal or compliance purposes)." },
        { term: "Right to Data Portability:", text: "receive the data you provided in a transferable digital format." },
        { term: "Right to Complain:", text: "contact the College Data Protection Officer or lodge a complaint with the relevant supervisory authority (POTRAZ)." },
      ],
      outro:
        "A parent or guardian may exercise these rights for a learner under 18. In resolving data subject requests, identity verification may be required, and requests may be declined if necessary to comply with legal obligations or prevent fraud. Data subjects can expect a response to their requests or inquiries within 30 days.",
    },
    {
      title: "Related Documents / References",
      intro: "This Privacy Policy is informed by, and must be read together with, legislation, standards and other College policy documents:",
      items: [
        { text: "Cyber and Data Protection Act [Chapter 12:07] (Zimbabwe)." },
        { text: "Constitution of Zimbabwe (Right to Privacy)." },
        { text: "POTRAZ Data Protection Guidelines and Codes of Practice." },
        { text: "Able God Group of Schools Terms of Service and school rules." },
        { text: "Any other applicable national regulations governing information governance, ICT use and records management." },
      ],
    },
    {
      title: "Updates to This Data Privacy Policy",
      intro:
        "The College may update this Data Privacy Policy every three years, or as and when necessary to reflect regulatory changes, service enhancements or operational requirements. Significant changes will be notified through the College website (www.ablegodcollege.edu) and the school portal.",
    },
  ] as PolicySection[],
};

export const PRIVACY_PDF_FILENAME = "Able-God-College-Data-Privacy-Policy.pdf";

/** Returns "4.2" / "4.2.1" style labels for a section's items. */
export const itemLabels = (sectionNumber: number, items: PolicyItem[]): string[] => {
  let major = 0;
  let minor = 0;
  return items.map((item) => {
    if (item.sub) {
      minor += 1;
      return `${sectionNumber}.${major}.${minor}`;
    }
    major += 1;
    minor = 0;
    return `${sectionNumber}.${major}`;
  });
};
