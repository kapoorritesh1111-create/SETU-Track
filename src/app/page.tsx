import type { Metadata } from "next";
import { headers } from "next/headers";
import { TRACK_LANGUAGE_HEADER, trackLanguage, type TrackMarketingLanguage } from "../lib/trackMarketingLanguage";
import { trackMarketingCopy, type TrackCopy } from "./track-marketing-copy";
import { TrackPrivacy } from "./track-marketing-privacy";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import TrackWorkflowDemo from "./track-workflow-demo";
import TrackHeroMotion from "./track-hero-motion";
import TrackWorkspaceRedirect from "./track-workspace-redirect";
import styles from "./track-marketing.module.css";

const siteUrl = "https://www.setutrack.com/";
const socialImage = `${siteUrl}marketing/track-social-v3.jpg`;
const walkthrough = "mailto:hello@setugroups.com?subject=SETU%20Track%20walkthrough&body=Hi%20SETU%20Groups%2C%0A%0AI%E2%80%99d%20like%20to%20see%20how%20SETU%20Track%20could%20work%20for%20our%20team.%0A%0ACompany%3A%20%0ATeam%20size%3A%20%0AWhat%20we%20want%20to%20improve%3A%20";

function currentLanguage(): TrackMarketingLanguage {
  return trackLanguage(headers().get(TRACK_LANGUAGE_HEADER)) ?? "en";
}

export function generateMetadata(): Metadata {
  const lang = currentLanguage();
  const { title, description, socialAlt } = trackMarketingCopy[lang];
  const canonical = `${siteUrl}?lang=${lang}`;
  return {
    title,
    description,
    alternates: { canonical, languages: { en: `${siteUrl}?lang=en`, ka: `${siteUrl}?lang=ka`, "x-default": siteUrl } },
    openGraph: {
      type: "website", url: canonical, title, description, siteName: "SETU Track",
      locale: lang === "ka" ? "ka_GE" : "en_US",
      images: [{ url: socialImage, width: 1200, height: 630, alt: socialAlt }],
    },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}

const screenshotRoot = "/marketing/workflow/";
const workflowScreens = ["grid-v3.webp", "review-v3.webp", "payroll-v3.webp"] as const;

function WalkthroughLink({ label }: { label: TrackCopy["walkthrough"] }) {
  return <a className={styles.primary} href={walkthrough}>{label} <ArrowUpRight aria-hidden="true" size={17} /></a>;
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
  const lang = currentLanguage();
  const copy = trackMarketingCopy[lang];
  const groupsLocale = lang === "ka" ? "ka" : "en";
  return (
    <div className={styles.site} lang={lang}>
      <TrackWorkspaceRedirect />
      <a className={styles.skip} href="#main-content">{copy.skip}</a>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.nav}`}>
          <Link className={styles.brand} href="/" aria-label={copy.home}>
            <Image src="/brand/track-mark-v3.webp" width={34} height={34} alt="" unoptimized />
            <span>SETU <strong>Track</strong></span>
          </Link>
          <nav aria-label={copy.nav}>
            <a className={styles.workflowLink} href="#workflow">{copy.how}</a>
            <span role="group" aria-label={copy.language} className={styles.language}>
              <a href="/?lang=en" lang="en" hrefLang="en" aria-current={lang === "en" ? "true" : undefined}>EN</a>
              <a href="/?lang=ka" lang="ka" hrefLang="ka" aria-current={lang === "ka" ? "true" : undefined}>ქართული</a>
            </span>
            <Link className={styles.signIn} href="/login">{copy.signIn}</Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className={styles.hero} aria-labelledby="track-heading">
          <div className={`${styles.wrap} ${styles.heroGrid}`}>
            <div className={styles.heroText}>
              <p className={styles.kicker}>{copy.kicker}</p>
              <h1 id="track-heading">{copy.heroStart}{" "}<span>{copy.heroEnd}</span></h1>
              <p className={styles.lead}>{copy.lead}</p>
              <div className={styles.actions}>
                <WalkthroughLink label={copy.walkthrough} />
                <a className={styles.textLink} href="#workflow">{copy.realScreens}</a>
              </div>
            </div>
            <TrackHeroMotion copy={copy.motion} />
          </div>
        </section>

        <section id="workflow" className={`${styles.wrap} ${styles.workflow}`} aria-labelledby="workflow-heading">
          <p className={styles.kicker}>{copy.actualWorkflow}</p>
          <h2 id="workflow-heading">{copy.workflowHeading}</h2>
          <p className={styles.workflowIntro}>{copy.workflowIntro}</p>
          <div className={styles.proofLinks}><a className={styles.textLink} href={`${screenshotRoot}track-hero-v4.mp4`}>{copy.watch} <ArrowUpRight aria-hidden="true" size={14} /></a><a className={styles.textLink} href={`${screenshotRoot}mobile-v3.webp`}>{copy.mobile} <ArrowUpRight aria-hidden="true" size={14} /></a></div>
          <ol className={styles.steps}>
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <div className={styles.stepHeading}><h3>{step.title}</h3></div>
                <p>{step.text}</p>
                <figure className={styles.stepFigure}>
                  <div className={`${styles.proofCrop} `}>
                    <Image src={`${screenshotRoot}${workflowScreens[index]}`} width={1120} height={680} alt={step.alt} unoptimized />
                  </div>
                  <figcaption><a href={`${screenshotRoot}${workflowScreens[index]}`} aria-label={`${copy.fullScreenshot}: ${step.title}`}>{copy.fullScreenshot} <ArrowUpRight aria-hidden="true" size={13} /></a></figcaption>
                </figure>
              </li>
            ))}
          </ol>
          <div className={styles.workflowDemo}><TrackWorkflowDemo copy={copy.demo} /></div>
          <div className={styles.procurement} aria-labelledby="finance-heading">
            <h3 id="finance-heading">{copy.finance}</h3>
            <dl>
              <div><dt>{copy.approvalAccess}</dt><dd>{copy.approvalAccessDescription}</dd></div>
              <div><dt>{copy.handoff}</dt><dd>{copy.handoffDescription}</dd></div>
            </dl>
          </div>
        </section>

        <section className={styles.founderBand} aria-labelledby="founder-heading" id="founder">
          <div className={styles.wrap}>
            <div className={styles.founder}>
              <Image src="/marketing/ritesh-kapoor.webp" width={88} height={110} alt={copy.founder} unoptimized />
              <div>
                <p className={styles.kicker}>{copy.founderKicker}</p>
                <h2 id="founder-heading">{copy.founder}</h2>
                <p>{copy.founderDescription}</p>
                <a className={styles.textLink} href={`https://www.setugroups.com/${groupsLocale}/company#founder`}>{copy.story} <ArrowUpRight aria-hidden="true" size={15} /></a>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.contact}`} aria-labelledby="contact-heading" id="contact">
          <div><p className={styles.kicker}>{copy.contactKicker}</p><h2 id="contact-heading">{copy.contact}</h2></div>
          <div className={styles.contactLinks}>
            <WalkthroughLink label={copy.walkthrough} />
            <a href="mailto:hello@setugroups.com">hello@setugroups.com</a>
            <a href="tel:+17069936121"><CountryFlag country="US" /><span>{copy.unitedStates} +1 706-993-6121</span></a>
            <a href="tel:+995551156858"><CountryFlag country="GE" /><span>{copy.georgia} +995 551 15 68 58</span></a>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <a href={`https://www.setugroups.com/${groupsLocale}`}>{copy.by}</a>
          <Link href="/login">{copy.workspace}</Link>
          <a href="#cookie-policy">{copy.privacy.settings}</a>
        </div>
      </footer>
      <TrackPrivacy lang={lang} copy={copy.privacy} />
    </div>
  );
}
