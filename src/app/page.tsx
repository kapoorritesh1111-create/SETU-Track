import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ClipboardCheck, Clock3, FileCheck2 } from "lucide-react";
import TrackWorkspaceRedirect from "./track-workspace-redirect";
import styles from "./track-marketing.module.css";

const siteUrl = "https://www.setutrack.com/";
const title = "SETU Track | Timesheets, approvals and payroll preparation";
const description = "Track project hours, review timesheets and prepare payroll-ready records in one workspace built for contractor-heavy teams.";
const socialImage = `${siteUrl}marketing/track-social.jpg`;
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

const workflow = [
  { title: "Log time", text: "Contractors record hours against projects and submit them for review.", Icon: Clock3 },
  { title: "Approve hours", text: "Managers see what is pending, review exceptions and approve the hours that should move forward.", Icon: ClipboardCheck },
  { title: "Prepare payroll", text: "Finance can close the period and export approved records, with receipts and run history for reconciliation.", Icon: FileCheck2 },
];

function WalkthroughLink() {
  return <a className={styles.primary} href={walkthrough}>Book a walkthrough <ArrowUpRight aria-hidden="true" size={17} /></a>;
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
              <p className={styles.kicker}>Workforce operations</p>
              <h1 id="track-heading">From timesheets to payroll-ready records.</h1>
              <p className={styles.lead}>Track hours by project, give managers a clear approval queue, and hand finance a reliable record for payroll.</p>
              <div className={styles.actions}>
                <WalkthroughLink />
                <a className={styles.textLink} href="#workflow">See how it works</a>
              </div>
            </div>
            <figure className={styles.preview}>
              <div className={styles.windowBar} aria-hidden="true"><span>SETU Track workspace</span><span>Product preview</span></div>
              <Image src="/marketing/track-dashboard.webp" alt="SETU Track dashboard showing sample total hours, approval status and payroll readiness" width={1320} height={790} priority unoptimized />
              <figcaption>SETU Track dashboard · sample data</figcaption>
            </figure>
          </div>
        </section>

        <section id="workflow" className={`${styles.wrap} ${styles.workflow}`} aria-labelledby="workflow-heading">
          <p className={styles.kicker}>One process, three clear handoffs</p>
          <h2 id="workflow-heading">Know what’s ready and what needs attention.</h2>
          <ol className={styles.steps}>
            {workflow.map(({ title: stepTitle, text, Icon }) => (
              <li key={stepTitle}>
                <span className={styles.stepIcon}><Icon aria-hidden="true" size={23} /></span>
                <h3>{stepTitle}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.founderBand} aria-labelledby="founder-heading" id="founder">
          <div className={styles.wrap}>
            <div className={styles.founder}>
              <Image src="/marketing/ritesh-kapoor.webp" width={152} height={190} alt="Ritesh Kapoor" unoptimized />
              <div>
                <p className={styles.kicker}>Why we built SETU Track</p>
                <h2 id="founder-heading">Ritesh Kapoor</h2>
                <p className={styles.founderRole}>Founder of SETU Groups</p>
                <p>Leading projects across teams taught Ritesh how much time gets lost between work done, hours approved and records ready for finance. SETU Track was built to make those handoffs visible.</p>
                <a className={styles.textLink} href="https://www.setugroups.com/en/company#founder">Read the founder story <ArrowUpRight aria-hidden="true" size={15} /></a>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.contact}`} aria-labelledby="contact-heading" id="contact">
          <div><p className={styles.kicker}>See it with your team</p><h2 id="contact-heading">Bring your current timesheet-to-payroll workflow.</h2></div>
          <div className={styles.contactLinks}>
            <WalkthroughLink />
            <a href="mailto:hello@setugroups.com">hello@setugroups.com</a>
            <a href="tel:+17069936121">US +1 706-993-6121</a>
            <a href="tel:+995551156868">Georgia +995 551 156 868</a>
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
