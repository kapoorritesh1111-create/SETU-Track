"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./track-marketing.module.css";

const poster = "/marketing/workflow/grid-v2.webp";
const footage = "/marketing/workflow/track-overview-v2.mp4";

export default function TrackHeroMotion() {
  const video = useRef<HTMLVideoElement>(null);
  const [eligible, setEligible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 881px) and (prefers-reduced-motion: no-preference)");
    const update = () => setEligible(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <div className={styles.motion}>
      <picture>
        <source media="(max-width: 880px)" srcSet="/marketing/workflow/mobile-v2.webp" />
        <Image unoptimized src={poster} alt="SETU Track My week showing sample entries by project and date." width={1120} height={680} fetchPriority="high" />
      </picture>
      {eligible && !failed && <>
        <video ref={video} poster={poster} src={footage} aria-hidden="true" tabIndex={-1}
          autoPlay muted loop playsInline preload="none"
          onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onError={() => { setFailed(true); setPlaying(false); }} />
        <button type="button" className={styles.motionToggle} onClick={() => {
          const player = video.current;
          if (!player) return;
          if (player.paused) void player.play().catch(() => setPlaying(false));
          else player.pause();
        }}>{playing ? "Pause motion" : "Play motion"}</button>
      </>}
    </div>
  );
}
