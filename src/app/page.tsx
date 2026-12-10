import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import TrackHeroMotion from "./track-hero-motion";
import TrackWorkspaceRedirect from "./track-workspace-redirect";
import styles from "./track-marketing.module.css";

const siteUrl = "https://www.setutrack.com/";
const title = "SETU Track | Project time, approvals and payroll preparation";
const description = "Log project hours, approve timesheets and export payroll-ready records in one workspace for project teams.";
const socialImage = `${siteUrl}marketing/track-social-v2.jpg`;
const walkthrough = "mailto:hello@setugroups.com?subject=SETU%20Track%20walkthrough&body=Hi%20SETU%20Groups%2C%0A%0AI%E2%80%99d%20like%20to%20see%20how%20SETU%20Track%20could%20work%20for%20our%20team.%0A%0ACompany%3A%20%0ATeam%20size%3A%20%0AWhat%20we%20want%20to%20improve%3A%20";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: siteUrl },
  openGraph: {
    type: "website", url: siteUrl, title, description, siteName: "SETU Track",
    images: [{ url: socialImage, width: 1200, height: 630, alt: "SETU Track dashboard preview with sample data" }],
  },
  twitter: { card: "summary_large_image", title, description, images: [socialImage] },
};

const screenshotRoot = "/marketing/workflow/";
const workflow = [
  {
    title: "Log project time", text: "Pick a project and date, save a draft, then review and submit the week. On mobile, open the day you want to work on.",
    screenshot: "grid-v2.webp", width: 1120, height: 680,
    alt: "Weekly project timesheet with a date selected and the time-entry editor open.",
  },
  {
    title: "Review submitted hours", text: "Managers see submissions for their team in one approval queue. They can review an entry before approving or sending it back.",
    screenshot: "review-v2.webp", width: 1120, height: 680,
    alt: "SETU Track Approvals workspace showing a synthetic submission ready for review.",
  },
  {
    title: "Prepare payroll", text: "Finance reviews the payroll report and exports records. Client invoices are a separate workflow.",
    screenshot: "payroll-v2.webp", width: 1120, height: 680,
    alt: "SETU Track payroll workspace with sample payroll periods.",
  },
] as const;

function WalkthroughLink() {
  return <a className={styles.primary} href={walkthrough}>Request a walkthrough <ArrowUpRight aria-hidden="true" size={17} /></a>;
}

function CountryFlag({ country }: { country: "US" | "GE" }) {
  if (country === "GE") {
    return (
      <svg className={styles.flag} viewBox="0 0 30 20" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
        <path fill="white" d="M0 0h30v20H0z" />
        <path fill="#d20e26" d="M13.5 0h3v20h-3zM0 8.5h30v3H0z" />
        {[{x:6.75,y:4.25},{x:23.25,y:4.25},{x:6.75,y:15.75},{x:23.25,y:15.75}].map(({x,y}) => (
          <path key={`${x}-${y}`} transform={`translate(${x} ${y})`} fill="#d20e26" d="M-.8-2.15Q0-1.88.8-2.15L.48-.48L2.15-.8Q1.88 0 2.15.8L.48.48L.8 2.15Q0 1.88-.8 2.15L-.48.48L-2.15.8Q-1.88 0-2.15-.8l1.67.32z" />
        ))}
      </svg>
    );
  }
  return (
    <svg className={styles.flag} viewBox="0 0 190 100" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
      <path fill="white" d="M0 0h190v100H0z" />
      <path stroke="#b31942" strokeWidth="7.6923" d="M0 3.846H190m-190 15.384H190m-190 15.385H190m-190 15.385H190m-190 15.385H190m-190 15.385H190m-190 15.384H190" />
      <path fill="#0a3161" d="M0 0h76v53.846H0z" />
      {Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 ? 5 : 6 }, (_, col) => (
        <path key={`${row}-${col}`} fill="white" transform={`translate(${(row % 2 ? 12.67 : 6.33) + col * 12.67} ${5.38 + row * 5.38})`} d="M0-3.1.73-1l2.22.04-1.77 1.35.65 2.12L0 1.23l-1.83 1.28.65-2.12L-2.95-.96-.73-1z" />
      )))}
    </svg>
  );
}

export default function HomePage() {
  return (
    <div className={styles.site}>
      <TrackWorkspaceRedirect />
      <a className={styles.skip} href="#main-content">Skip to content</a>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.nav}`}>
          <Link className={styles.brand} href="/" aria-label="SETU Track home">
            <Image src="/marketing/track-mark.webp" width={36} height={33} alt="" unoptimized />
            <span>SETU <strong>Track</strong></span>
          </Link>
          <nav aria-label="Main navigation">
            <a className={styles.workflowLink} href="#workflow">How it works</a>
            <Link className={styles.signIn} href="/login">Sign in</Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className={styles.hero} aria-labelledby="track-heading">
          <div className={`${styles.wrap} ${styles.heroGrid}`}>
            <div className={styles.heroText}>
              <p className={styles.kicker}>Time tracking for project teams</p>
              <h1 id="track-heading"><span>Log project time.</span>{" "}<span>Keep approvals simple.</span></h1>
              <p className={styles.lead}>Give contractors a place to log time, managers a clear approval queue, and finance a record of what’s ready to export.</p>
              <div className={styles.actions}>
                <WalkthroughLink />
                <a className={styles.textLink} href="#workflow">See how it works</a>
              </div>
            </div>
            <figure className={styles.preview}>
              <div className={styles.windowBar}><span>Inside SETU Track</span><span>Product walkthrough</span></div>
              <TrackHeroMotion />
              <figcaption className={styles.figcaption}><span>Actual app · sample data</span>
                <a href={`${screenshotRoot}grid-v2.webp`}>View desktop <ArrowUpRight aria-hidden="true" size={13} /></a>
                <a href={`${screenshotRoot}mobile-v2.webp`}>View mobile <ArrowUpRight aria-hidden="true" size={13} /></a>
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="workflow" className={`${styles.wrap} ${styles.workflow}`} aria-labelledby="workflow-heading">
          <p className={styles.kicker}>See the actual workflow</p>
          <h2 id="workflow-heading">One timesheet, start to finish.</h2>
          <p className={styles.workflowIntro}>From the first time entry to finance. These screens use sample data.</p>
          <ol className={styles.steps}>
            {workflow.map((step) => (
              <li key={step.title}>
                <div className={styles.stepHeading}><h3>{step.title}</h3></div>
                <p>{step.text}</p>
                <figure className={styles.stepFigure}>
                  <div className={`${styles.proofCrop} `}>
                    <Image src={`${screenshotRoot}${step.screenshot}`} width={step.width} height={step.height} alt={step.alt} unoptimized />
                  </div>
                  <figcaption><a href={`${screenshotRoot}${step.screenshot}`} aria-label={`Full screenshot: ${step.title.toLowerCase()}`}>Full screenshot <ArrowUpRight aria-hidden="true" size={13} /></a></figcaption>
                </figure>
              </li>
            ))}
          </ol>
          <div className={styles.procurement} aria-labelledby="finance-heading">
            <h3 id="finance-heading">What finance and IT should know</h3>
            <dl>
              <div><dt>Approval access</dt><dd>Contractors log time on assigned projects. Managers review their direct reports; admins can review organization submissions.</dd></div>
              <div><dt>Payroll handoff</dt><dd>Download the current payroll report as a CSV. SETU Track prepares records for payroll; it does not pay workers.</dd></div>
            </dl>
          </div>
        </section>

        <section className={styles.founderBand} aria-labelledby="founder-heading" id="founder">
          <div className={styles.wrap}>
            <div className={styles.founder}>
              <Image src="/marketing/ritesh-kapoor.webp" width={88} height={110} alt="Ritesh Kapoor" unoptimized />
              <div>
                <p className={styles.kicker}>Why we built SETU Track</p>
                <h2 id="founder-heading">Ritesh Kapoor</h2>
                <p>Founder of SETU Groups. SETU Track grew out of running projects where worked hours, approvals, and finance records lived in different places.</p>
                <a className={styles.textLink} href="https://www.setugroups.com/en/company#founder">Read the founder story <ArrowUpRight aria-hidden="true" size={15} /></a>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.contact}`} aria-labelledby="contact-heading" id="contact">
          <div><p className={styles.kicker}>See it with your team</p><h2 id="contact-heading">Talk through your workflow.</h2></div>
          <div className={styles.contactLinks}>
            <WalkthroughLink />
            <a href="mailto:hello@setugroups.com">hello@setugroups.com</a>
            <a href="tel:+17069936121"><CountryFlag country="US" /><span>United States +1 706-993-6121</span></a>
            <a href="tel:+995551156868"><CountryFlag country="GE" /><span>Georgia +995 551 156 868</span></a>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <a href="https://www.setugroups.com/en">A product by SETU Groups</a>
          <Link href="/login">Workspace sign in</Link>
        </div>
      </footer>
    </div>
  );
}
