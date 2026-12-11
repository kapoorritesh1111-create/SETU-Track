"use client";

import { useEffect, useState } from "react";
import type { TrackMarketingLanguage } from "../lib/trackMarketingLanguage";
import type { TrackCopy } from "./track-marketing-copy";
import styles from "./track-marketing.module.css";

const NOTICE = "setutrack_privacy_ack_v1";
const NOTICE_SECONDS = 180 * 24 * 60 * 60;

const policy = {
  en: {
    title: "Cookie and browser storage policy",
    scope: "This policy applies to the public SETU Track marketing homepage. SETU Groups LLC operates the site. This page does not load optional advertising or analytics scripts.",
    host: "Vercel hosts and delivers this site. We use its country-level estimate to suggest a language. We don’t save your location in a preference or ask for device location.",
    items: [
      ["setutrack_marketing_language", "SETU Track · first-party cookie", "Remembers English or Georgian after you choose it. Expires after 12 months."],
      ["setutrack_privacy_ack_v1", "SETU Track · first-party cookie", "Remembers that you dismissed the notice. It is not advertising or analytics consent. Expires after 180 days."],
    ],
    workspace: "If you enter the separate workspace, Supabase uses browser storage to manage your sign-in session. That storage serves authentication, not marketing, and is managed through workspace sign-out or your browser settings.",
    controls: "To switch languages, use the language links in the header. You can clear these preferences in your browser’s site data settings. If you block browser storage, the site may ask again and your language choice may not be remembered.",
    contact: "Privacy questions:",
  },
  ka: {
    title: "ქუქი-ფაილებისა და ბრაუზერის მეხსიერების პოლიტიკა",
    scope: "ეს პოლიტიკა ეხება SETU Track-ის საჯარო საინფორმაციო გვერდს. საიტს მართავს SETU Groups LLC. გვერდი არ ტვირთავს არასავალდებულო სარეკლამო ან ანალიტიკურ სკრიპტებს.",
    host: "Vercel უზრუნველყოფს საიტის ჰოსტინგსა და მიწოდებას. ენის შესათავაზებლად ვიყენებთ Vercel-ის მიერ ქვეყნის მიახლოებით განსაზღვრულ მონაცემს. არ ვითხოვთ მოწყობილობის მდებარეობაზე წვდომას და ადგილმდებარეობას პარამეტრად არ ვინახავთ.",
    items: [
      ["setutrack_marketing_language", "SETU Track · ამ საიტის ქუქი-ფაილი", "თქვენი არჩევანის შემდეგ იმახსოვრებს ინგლისურ ან ქართულ ენას. ინახება 12 თვე."],
      ["setutrack_privacy_ack_v1", "SETU Track · ამ საიტის ქუქი-ფაილი", "იმახსოვრებს, რომ შეტყობინება დახურეთ. ეს არ არის თანხმობა რეკლამაზე ან ანალიტიკაზე. ინახება 180 დღე."],
    ],
    workspace: "ცალკე სამუშაო სივრცეში შესვლისას Supabase იყენებს ბრაუზერის მეხსიერებას შესვლის სესიის სამართავად, არა მარკეტინგისთვის. სესიის დასრულება შეგიძლიათ სამუშაო სივრციდან გასვლით ან ბრაუზერის პარამეტრებიდან.",
    controls: "ენის შესაცვლელად გამოიყენეთ ზედა მენიუში მოცემული ბმულები. არჩევანის გასუფთავება შეგიძლიათ ბრაუზერის საიტის მონაცემების პარამეტრებში. მეხსიერების დაბლოკვისას საიტმა შეიძლება ისევ გაჩვენოთ შეტყობინება ან ვერ დაიმახსოვროს ენა.",
    contact: "კონფიდენციალურობის შესახებ კითხვები:",
  },
} as const;

export function TrackPrivacy({ lang, copy }: { lang: TrackMarketingLanguage; copy: TrackCopy["privacy"] }) {
  const [show, setShow] = useState(false);
  const p = policy[lang];
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = lang;
    setShow(!document.cookie.split(";").some(cookie => cookie.trim() === `${NOTICE}=yes`));
    return () => { root.lang = previous; };
  }, [lang]);
  const dismiss = () => {
    document.cookie = `${NOTICE}=yes; Max-Age=${NOTICE_SECONDS}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    setShow(false);
  };
  return (
    <>
      {show ? <aside className={styles.cookieNotice} aria-labelledby="track-cookie-title">
        <div>
          <strong id="track-cookie-title">{copy.label}</strong>
          <p>{copy.body}</p>
          <a href="#cookie-policy">{copy.settings}</a>
        </div>
        <button type="button" onClick={dismiss}>{copy.done}</button>
      </aside> : null}
      <section className={`${styles.wrap} ${styles.cookiePolicy}`} id="cookie-policy" aria-labelledby="track-cookie-policy-title">
        <h2 id="track-cookie-policy-title">{p.title}</h2>
        <p>{p.scope}</p><p>{p.host}</p>
        <dl>{p.items.map(([name, owner, detail]) => <div key={name}><dt><code>{name}</code></dt><dd>{owner} · {detail}</dd></div>)}</dl>
        <p>{p.workspace}</p><p>{p.controls}</p>
        <p>{p.contact} <a href="mailto:hello@setugroups.com">hello@setugroups.com</a></p>
      </section>
    </>
  );
}
