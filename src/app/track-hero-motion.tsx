"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./track-marketing.module.css";

const poster = "/marketing/workflow/grid-v3.webp";
const footage = "/marketing/workflow/track-hero-v4.mp4";

export default function TrackHeroMotion() {
  const figure = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [inView, setInView] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [failed, setFailed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const showVideo = motionAllowed && !failed;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => {
      setMotionAllowed(query.matches);
      if (!query.matches) {
        setHasFrame(false);
        setPlaying(false);
      }
    };
    update();
    query.addEventListener("change", update);
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    setSaveData(Boolean(connection?.saveData));

    const target = figure.current;
    if (!target || !("IntersectionObserver" in window)) {
      setInView(true);
      return () => query.removeEventListener("change", update);
    }

    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.1 });
    observer.observe(target);
    return () => {
      observer.disconnect();
      query.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (!inView || userPaused) player.pause();
    else if (!saveData) void player.play().catch(() => setPlaying(false));
  }, [showVideo, inView, userPaused, saveData]);

  function togglePlayback() {
    const player = video.current;
    if (!player) return;
    if (player.paused) {
      setUserPaused(false);
      void player.play().catch(() => setPlaying(false));
    } else {
      setUserPaused(true);
      player.pause();
    }
  }

  return (
    <figure className={styles.motionPreview} ref={figure} aria-labelledby="track-motion-caption">
      <div className={styles.motionEyebrow}>
        <span>Inside the workflow</span>
        <small>Sample data</small>
      </div>
      <div className={styles.motionViewport}>
        <picture>
          <source media="(max-width: 480px)" srcSet="/marketing/workflow/mobile-v3.webp" />
          <Image unoptimized src={poster} alt="SETU Track’s weekly timesheet with sample project hours." width={1120} height={680} fetchPriority="high" />
        </picture>
        {showVideo && (
          <video ref={video} src={footage} aria-hidden="true" tabIndex={-1}
            data-ready={hasFrame} muted loop playsInline preload="none"
            onPlaying={() => { setHasFrame(true); setPlaying(true); }}
            onPause={() => setPlaying(false)}
            onError={() => { setFailed(true); setPlaying(false); }} />
        )}
      </div>
      <figcaption id="track-motion-caption" className={styles.motionCaption}>
        <ol aria-label="Workflow shown">
          <li>Log time</li>
          <li>Approve hours</li>
          <li>Prepare payroll</li>
        </ol>
        {showVideo && <button type="button" className={styles.motionToggle} onClick={togglePlayback}
          aria-label={playing ? "Pause workflow motion" : "Play workflow motion"}>
          {playing ? "Pause" : "Play"}
        </button>}
      </figcaption>
    </figure>
  );
}
