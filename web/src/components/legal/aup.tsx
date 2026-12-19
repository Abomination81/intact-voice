import { brand } from "@/lib/brand";
import type { Clause } from "./LegalDoc";
import { LEGAL_UPDATED } from "./policies";

/**
 * Acceptable Use Policy content. Placeholder legal draft: written to be broad and protective,
 * but it has NOT been reviewed by a lawyer. Have counsel review before launch.
 */
export const AUP_UPDATED = LEGAL_UPDATED;

const B = brand.name;
const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export const aup: Clause[] = [
  {
    id: "scope", title: "Scope and agreement",
    body: (
      <>
        <p>
          This Acceptable Use Policy (&ldquo;Policy&rdquo;) governs all access to and use of the websites, APIs, dashboards,
          documentation and related services provided by {B} (the &ldquo;Services&rdquo;), including all text, scores, reports and other
          material the Services return (&ldquo;Output&rdquo;). It forms part of, and is incorporated into, the {B} Terms of Service and any
          other agreement under which you use the Services (together, the &ldquo;Agreement&rdquo;).
        </p>
        <p>
          &ldquo;You&rdquo; and &ldquo;Customer&rdquo; mean the person or entity that holds the account, and include every user, employee, contractor,
          agent and end user who accesses the Services through that account or through any application built on it (&ldquo;End Users&rdquo;).
          You are responsible for all use of your account and API keys, and for ensuring that every End User complies with this Policy.
        </p>
        <p>
          By creating an account, generating an API key, or using the Services in any way, you agree to this Policy. If you do not agree,
          you must not use the Services.
        </p>
      </>
    ),
  },
  {
    id: "eligibility", title: "Who may use the Services",
    body: (
      <>
        <p>
          The Services are offered only to businesses, and to individuals aged 18 or over acting in a professional or commercial capacity,
          for the purpose of producing and reviewing commercial, marketing, editorial and business content.
        </p>
        <p>The following persons and organisations are <strong>not eligible</strong> to use the Services, directly or through a third party:</p>
        <ol type="a">
          <li>
            <strong>Students.</strong> Any person enrolled at, or applying to, a school, college, university, training provider or other
            educational institution, at any level, in connection with that enrolment or application.
          </li>
          <li>
            <strong>Educational institutions.</strong> Schools, colleges, universities, academies, tutoring and test-preparation providers,
            exam and certification bodies, and their staff when acting for any teaching, assessment or admissions purpose.
          </li>
          <li>
            <strong>Governments.</strong> Any national, federal, state, provincial, regional or local government, government department,
            agency, ministry, regulator, court, legislature, military or security body, state-owned enterprise acting in a public capacity,
            or any person acting on behalf of any of them, unless {B} has agreed otherwise in a separate written contract signed by an
            authorised officer.
          </li>
          <li>
            <strong>Restricted parties.</strong> Any person or entity located in, ordinarily resident in, or organised under the laws of a
            country or region subject to comprehensive sanctions, or identified on any sanctions or export-restriction list applicable to
            {` ${B}`} or to you.
          </li>
          <li><strong>Persons previously suspended</strong> or terminated by {B} for a breach of this Policy or the Agreement.</li>
        </ol>
        <p>
          By using the Services you represent and warrant that you, and every End User, are eligible under this section, and that you will
          stop using the Services immediately if that changes.
        </p>
      </>
    ),
  },
  {
    id: "academic", title: "Prohibited: academic and educational use",
    body: (
      <>
        <p>You must not use the Services, or any Output, in connection with education or assessment of any kind, including to:</p>
        <ol type="a">
          <li>write, rewrite, paraphrase, edit or &ldquo;humanize&rdquo; any coursework, assignment, homework, essay, report, dissertation, thesis,
            project, lab write-up, discussion post or other work submitted, or intended to be submitted, for assessment, credit or grading;</li>
          <li>prepare any application, personal statement, admissions or scholarship essay, or any test or exam answer;</li>
          <li>complete any examination, quiz, certification, licensing, continuing-education or professional-qualification assessment;</li>
          <li>avoid, defeat, test or study the response of any academic-integrity, plagiarism or AI-detection system used by an educational
            institution or examining body; or</li>
          <li>offer, resell, embed or advertise any product or service that enables any of the above.</li>
        </ol>
        <p>This prohibition applies whether or not the relevant institution permits AI assistance, and whether or not the use is detected.</p>
      </>
    ),
  },
  {
    id: "government", title: "Prohibited: circumventing government, regulatory or licensing requirements",
    body: (
      <>
        <p>You must not use the Services, or any Output, to avoid, evade, defeat or misrepresent compliance with any law, regulation, rule,
          order or licensing condition, including to:</p>
        <ol type="a">
          <li>conceal or misrepresent that content was generated or materially modified by artificial intelligence where any law, regulation,
            regulator, court or licensing body requires disclosure or labelling (including, without limitation, obligations under the EU
            Artificial Intelligence Act and similar laws in any jurisdiction);</li>
          <li>prepare or alter any filing, application, declaration, report, testimony, evidence or other submission to a government body,
            regulator, court, tribunal, licensing authority or professional body in a way that misrepresents its authorship or origin;</li>
          <li>obtain, renew or retain any licence, permit, registration, certification, benefit, grant, contract or immigration status by
            misrepresenting authorship or the use of AI;</li>
          <li>avoid any professional-conduct, advertising, consumer-protection, financial-promotion, medical, legal or other sector-specific
            rule that requires human authorship, review, attribution or disclosure; or</li>
          <li>influence any election, referendum, legislative or regulatory process, or public consultation through content that misrepresents
            its source or authorship.</li>
        </ol>
      </>
    ),
  },
  {
    id: "deception", title: "Prohibited: deception, impersonation and harmful content",
    body: (
      <>
        <p>You must not use the Services to:</p>
        <ol type="a">
          <li>impersonate a real person, or present Output as personally written by a person who did not write, review and approve it;</li>
          <li>generate fake reviews, testimonials, endorsements, ratings, comments or other content that misrepresents the experience or identity
            of the author, or operate coordinated inauthentic accounts (&ldquo;astroturfing&rdquo;);</li>
          <li>create spam, phishing, fraud, scams, malware or other deceptive or abusive material;</li>
          <li>mass-produce web pages, articles or posts mainly to manipulate search rankings or platform algorithms rather than to help
            readers, including content that search engines classify as spam or &ldquo;scaled content abuse&rdquo;;</li>
          <li>violate the terms, community rules or content policies of any platform where Output is published, including rules on automated,
            synthetic or AI-generated content;</li>
          <li>infringe or misappropriate any intellectual-property, privacy, publicity or other right of any person, or process personal data
            without a lawful basis;</li>
          <li>create content that is unlawful, defamatory, harassing, hateful, sexually explicit involving minors, or that promotes violence or
            self-harm; or</li>
          <li>make any decision about a person&apos;s employment, education, discipline, credit, housing, insurance or legal status based solely or
            mainly on a Detect score or other Output.</li>
        </ol>
      </>
    ),
  },
  {
    id: "technical", title: "Prohibited: technical misuse",
    body: (
      <>
        <p>You must not:</p>
        <ol type="a">
          <li>share, sell, publish or transfer API keys, or let any third party use your account, except End Users of an application you have
            disclosed to {B};</li>
          <li>resell, sublicense, white-label or provide the Services as a stand-alone rewriting, &ldquo;humanizing&rdquo; or detection service
            without a separate written reseller agreement;</li>
          <li>exceed or work around rate limits, quotas, word allowances, overage spend caps or other usage controls, including by creating multiple accounts;</li>
          <li>reverse engineer, decompile, extract model weights, prompts or training data from, or attempt to replicate, the Services, or use
            Output to train or improve a competing model or service;</li>
          <li>probe, scan, load-test or attack the Services, or interfere with their security, integrity or availability; or</li>
          <li>insert hidden characters, homoglyphs or other markers into content to manipulate any detection system, or ask the Services to do so.</li>
        </ol>
      </>
    ),
  },
  {
    id: "no-scraping", title: "Prohibited: scraping, AI training and reverse engineering of the Software",
    body: (
      <>
        <p>
          Our public pages (marketing pages, guides, research, documentation, status and legal pages) may be crawled, indexed, quoted and
          cited by search engines and AI systems in line with our robots.txt, with attribution, but not mass-copied to mirror the site or
          build a competing product.
        </p>
        <p>
          The dashboards, account area and API (and the web app, when it launches), and their Output, scores and voice profiles, are different. Don&apos;t use bots,
          scrapers, headless browsers or AI agents on them, other than the documented API with a valid key. Don&apos;t collect Output or
          scores in bulk, use them to train or build any AI model, detector or competing tool, or try to work out how the Software works by
          decoding it or by systematic or adversarial querying. We reserve all rights to text and data mining of the Software.
        </p>
        <p>The full rules, and what happens if they are broken, are in the <a href="/legal/terms#no-scraping">Terms of Service</a>.</p>
      </>
    ),
  },
  {
    id: "scores", title: "Detection scores and Output: no guarantees",
    body: (
      <>
        <p>
          The Services estimate how text reads to automated AI-detection systems and modify text so that it reads more like a human writer
          and more like the writer whose habits a voice profile describes. Scores, signals and rewrites are probabilistic.
        </p>
        <ol type="a">
          <li>{B} does not represent or warrant that any Output will be classified in any particular way by any third-party detector, platform,
            search engine or reviewer, now or in the future. Third-party systems change without notice.</li>
          <li>A Detect score is a statistical signal. It is not evidence or proof that any person did or did not write any text.</li>
          <li>A voice profile approximates measured writing habits. Output is not the work of, and must not be attributed to, the profiled
            person unless that person has reviewed and approved it.</li>
          <li>Fidelity checks compare Output with the text you supply. They do not verify that your source is true, lawful or complete.</li>
          <li>You are solely responsible for reviewing Output before use, for its accuracy, and for any disclosure that law, regulation or
            platform rules require.</li>
        </ol>
      </>
    ),
  },
  {
    id: "enforcement", title: "Monitoring and enforcement",
    body: (
      <>
        <p>
          {B} may, but is not obliged to, monitor use of the Services to detect breaches of this Policy. Because we delete the text you
          submit after each job, monitoring relies on account details, request logs and other usage metadata (time, endpoint, status, word counts and timing),
          and reports we receive. If {B} believes, in its sole discretion, that you or any End User has
          breached or is likely to breach this Policy, {B} may, without notice and without liability:
        </p>
        <ol type="a">
          <li>refuse, throttle or block any request or Output;</li>
          <li>revoke API keys and suspend or terminate your account and the Agreement, in whole or in part;</li>
          <li>withhold or cancel unused word allowances and subscription fees, which will not be refunded; and</li>
          <li>report the activity to, and cooperate with, law enforcement, regulators, affected institutions, platforms and rights holders,
            including by disclosing account and usage information where permitted by law.</li>
        </ol>
        <p>Failure to enforce any part of this Policy is not a waiver of the right to enforce it later.</p>
      </>
    ),
  },
  {
    id: "indemnity", title: "Indemnity and liability",
    body: (
      <>
        <p>
          You will defend, indemnify and hold harmless {B} and its affiliates, officers, employees and suppliers against all claims,
          proceedings, losses, damages, fines, penalties, costs and expenses (including reasonable legal fees) arising from or related to
          (i) any breach of this Policy by you or any End User, (ii) any Output you or any End User use, publish or submit, or (iii) any
          failure to make a disclosure required by law, regulation or platform rules.
        </p>
        <p>
          The Services and all Output are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the maximum extent permitted by law, {B} disclaims all
          warranties, express or implied, and its liability is limited as set out in the Agreement. Nothing in this Policy limits liability
          that cannot be limited by law.
        </p>
      </>
    ),
  },
  {
    id: "reporting", title: "Reporting, changes and contact",
    body: (
      <>
        <p>
          Report suspected misuse, including use by students or for academic work, to {mail} with as much detail as you can. Reports may be
          made anonymously.
        </p>
        <p>
          {B} may update this Policy at any time. The &ldquo;Last updated&rdquo; date shows the current version. Changes take effect when published,
          and continued use of the Services after a change means you accept it. If any provision is held unenforceable, the rest remains in
          effect. If this Policy conflicts with the Agreement on a matter of acceptable use, this Policy controls.
        </p>
      </>
    ),
  },
];
