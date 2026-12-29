import { useEffect, useState } from 'react';
import { SplashScreen, type SplashAction } from '../../src';
import mark from './assets/mark.jpg';

/**
 * The loading screen and landing page in one: it walks its boot steps, then
 * offers the ways in, and stays up until one is chosen.
 */

/** What the studio is doing while the banner is up, and how far along that is. */
const BOOT_STEPS: [string, number][] = [
  ['Restoring project…', 0.35],
  ['Preparing glass…', 0.7],
  ['Loading artwork…', 1],
];
/** Long enough that each step reads as a beat rather than a flash. */
const STEP_MS = 450;

export interface SplashProps {
  open: boolean;
  /** Settles once the saved background and matte are back; the last step waits on it. */
  loaded: Promise<unknown>;
  /** The last session left work behind, so offer to pick it up. */
  canResume: boolean;
  onResume: () => void;
  onSample: () => void;
  /** Start the default glass over a picture or video of the user's. */
  onImage: () => void;
  /** Open a saved document. */
  onOpen: () => void;
}

export function Splash({ open, loaded, canResume, onResume, onSample, onImage, onOpen }: SplashProps) {
  const [step, setStep] = useState(0);
  const ready = step >= BOOT_STEPS.length;

  useEffect(() => {
    if (ready) return;
    let alive = true;
    const t = setTimeout(async () => {
      if (step === BOOT_STEPS.length - 1) await Promise.all([document.fonts.ready, loaded]);
      if (alive) setStep(step + 1);
    }, STEP_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ready, step, loaded]);

  const [status, progress] = BOOT_STEPS[Math.min(step, BOOT_STEPS.length - 1)];

  const actions: SplashAction[] = [
    ...(canResume
      ? [{ icon: ICONS.resume, label: 'Continue', description: 'Pick up the last session where you left it.', onClick: onResume }]
      : []),
    { icon: ICONS.sample, label: 'Start with sample', description: 'Refraction drifting over a grid.', onClick: onSample },
    { icon: ICONS.image, label: 'Start with your own', description: 'Refraction over your image or video.', onClick: onImage },
    { icon: ICONS.open, label: 'Open document', description: 'A file saved from an earlier session.', onClick: onOpen },
  ];

  return (
    <SplashScreen
      open={open}
      fullscreen
      logo={MARK}
      title="Refraction Studio"
      version="v0.1.0 · Demo"
      status={status}
      progress={progress}
      actions={ready ? actions : undefined}
      actionStyle="capsule"
      centered
    />
  );
}

/** The app mark, on a tile with a rim of light (studio.css). */
const MARK = (
  <span className="st-splash-mark" aria-hidden>
    <img src={mark} alt="" />
  </span>
);

/** Landing-page glyphs on an 82-unit frame, filled with the capsule's ink. */
const glyph = (...paths: string[]) => (
  <svg viewBox="0 0 82 82" fill="currentColor" fillRule="evenodd">
    {paths.map((d, i) => (
      <path key={i} d={d} />
    ))}
  </svg>
);
const ICONS = {
  resume: glyph('M63.125 41L18.125 67L18.125 15L63.125 41Z'),
  sample: glyph(
    'M55.108 61.5178L40.625 76L26.142 61.5178L40.625 47.0347L55.108 61.5178Z',
    'M34.5903 41L20.1072 55.483L5.625 41L20.1072 26.517L34.5903 41Z',
    'M75.625 41L61.1428 55.483L46.6597 41L61.1428 26.517L75.625 41Z',
    'M55.108 20.4822L40.625 34.9653L26.142 20.4822L40.625 6L55.108 20.4822Z',
  ),
  open: glyph(
    'M32.9221 24.7619H16.7272V63.948H56.1579V48.2918H64.2601V72H8.625V16.71H32.9221V24.7619Z',
    'M66.9978 41.1342L56.9354 31.1343L33.016 54.9064L26.9056 48.8339L50.825 25.0618L41.2965 15.5923L72.625 10L66.9978 41.1342Z',
  ),
  image: (
    <svg viewBox="0 0 84 84" fill="none">
      <rect x="15" y="15" width="53" height="53" strokeWidth="8" stroke="currentColor" />
      <path
        d="M45.4721 37.5272L57 37.5356V45.4644L45.4721 45.4721L45.4644 57H37.5356L37.5272 45.4721L26 45.4644V37.5356L37.5272 37.5272L37.5356 26H45.4644L45.4721 37.5272Z"
        fill="currentColor"
      />
    </svg>
  ),
};
