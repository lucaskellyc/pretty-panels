import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
// The SVG-only player, as the design canvas used — the default entry also
// carries the canvas/html renderers, which this page never asks for.
import lottie, { type AnimationItem } from 'lottie-web/build/player/lottie_svg';
import { ImportLine } from './ImportLine';
import { families, pages, type DocPage } from './catalog';
import { PropsList } from './pages';
import { Icon, IconButton, Menu, Slider, Stepper, TextButton, Toolbar } from '../src';
import { version } from '../package.json';
// Imported as URLs, not as modules: these two compositions are ~340KB of JSON
// together, and lottie fetches them itself rather than having them inlined into
// the demo bundle.
import prettyUrl from './pretty.json?url';
import panelsUrl from './panels.json?url';
import pillotalkIconUrl from './pillotalk-studio/assets/logo.jpg';

const GITHUB = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.03.08-2.13 0 0 .67-.21 2.2.82a7.6 7.6 0 014 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.93.08 2.13.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

/** An arrow out of a box: the experiment card opens a page of its own. */
const OPEN_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17L17 7M9 7h8v8" />
  </svg>
);

const REPO_URL = 'https://github.com/lucaskellyc/pretty-panels';

/** Page footer — a repo link and the full package version. */
function Footer() {
  return (
    <footer className="doc-footer">
      <a
        className="doc-footer-link"
        href={REPO_URL}
        target="_blank"
        rel="noreferrer"
      >
        {GITHUB}
        <span>GitHub</span>
      </a>
      <span className="doc-footer-version">v{version}</span>
    </footer>
  );
}

// Slugs in the order the sidebar actually renders them: by family, then
// alphabetically within it. The `pages` array is alphabetical across every
// family, so page-to-page slides key off *this* order instead — moving to a
// later entry slides down, an earlier one slides up, matching the sidebar.
const sidebarOrder = families.flatMap((f) => f.items.map((p) => p.slug));

/** Track the active component slug from the URL hash (`#/slider`; the last
 *  segment is what counts, so an older `#/atoms/slider` link still lands),
 *  animating swaps with a View Transition. <html> is tagged per navigation so
 *  the CSS can choose the motion: the sidebar slides in/out when it appears or
 *  disappears (to/from the home page), and page-to-page jumps slide vertically
 *  toward the target link's position in the sidebar order. */
function useHashSlug() {
  const read = () => window.location.hash.split('/').pop() ?? '';
  const [slug, setSlug] = useState(read);
  const slugRef = useRef(slug);
  slugRef.current = slug;

  useEffect(() => {
    const onHash = () => {
      const prev = slugRef.current;
      const next = read();
      if (prev === next) return;

      // flushSync makes React commit the new page synchronously inside the
      // transition callback so the API captures it as the "new" state.
      const startViewTransition = (
        document as unknown as {
          startViewTransition?: (cb: () => void) => {
            ready: Promise<unknown>;
            finished: Promise<unknown>;
          };
        }
      ).startViewTransition;
      if (!startViewTransition) {
        setSlug(next);
        scrollContentToTop();
        return;
      }

      const prevIndex = sidebarOrder.indexOf(prev);
      const nextIndex = sidebarOrder.indexOf(next);
      // Home isn't in the sidebar order (index -1): entering or leaving it slides
      // the sidebar in / out while the content swaps. Page-to-page slides the
      // content vertically toward the target's position in the sidebar.
      const isHome = prevIndex === -1 || nextIndex === -1;
      let classes: string[];
      if (isHome) classes = ['vt-home']; // to / from home
      else if (nextIndex > prevIndex) classes = ['vt-down']; // target lower in list
      else classes = ['vt-up']; // target higher in list

      const root = document.documentElement;
      root.classList.add(...classes);
      const clear = () => root.classList.remove(...classes);

      if (isHome) {
        // Home nav has no doc-page slide — the `.doc` snapshot folds into the
        // static root — so old and new don't need a shared scroll offset. Reset
        // scroll *inside* the callback so the old snapshot captures the home page
        // where the user actually was, rather than flashing a frame of it jumped
        // to the top before the new page paints.
        const transition = startViewTransition.call(document, () => {
          flushSync(() => setSlug(next));
          scrollContentToTop();
        });
        transition.ready.then(rewindTransitionAnimations, () => {});
        transition.finished.then(clear, clear);
        return;
      }

      // Page → page slides doc-page vertically. Reset scroll *before* the old
      // snapshot is captured so old and new share a scroll position; otherwise the
      // transition group lurches the full scroll height instead of a small slide.
      scrollContentToTop();
      const transition = startViewTransition.call(document, () =>
        flushSync(() => setSlug(next)),
      );
      transition.ready.then(rewindTransitionAnimations, () => {});
      transition.finished.then(clear, clear);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // `sidebarOrder` is a real dependency, not a formality: the handler reads it
    // to decide direction. Declaring it is also what makes the listener survive
    // a hot update — a re-executed module builds a fresh array, the identity
    // changes, and the effect re-binds. With `[]` the listener kept the array
    // from first mount, so a page added mid-session looked like index -1 and
    // navigated with the home transition instead of the page slide.
  }, [sidebarOrder]);

  return slug;
}

export function App() {
  const slug = useHashSlug();
  const page = pages.find((p) => p.slug === slug);
  // Drawer state for the narrow-screen sidebar overlay. Ignored on wide screens,
  // where the sidebar is always a visible grid column.
  const [menuOpen, setMenuOpen] = useState(false);

  // Name the tab (and the history entry) after the page, so tabs, bookmarks and
  // a screen reader's page announcement say which component this is.
  useEffect(() => {
    document.title = page ? `${page.name} — PrettyPanels` : 'PrettyPanels';
  }, [page]);

  // Close the drawer after navigating (link click or back/forward)...
  useEffect(() => setMenuOpen(false), [slug]);
  // ...and on Escape while it's open.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <>
      {page && (
        <>
          {/* Clicking the drawer's blue area (outside the menu card) light-dismisses
              it, like the scrim; stopPropagation on the card keeps menu clicks from
              closing it (nav links still close via the slug effect). */}
          <aside
            className={`sidebar${menuOpen ? ' is-open' : ''}`}
            onClick={() => setMenuOpen(false)}
          >
            {/* The wordmark, detached from the card on a pill of its own above
                it. Narrow, the drawer toggle below takes its place. */}
            <a className="brand is-pill" href="#/">
              <span className="brand-name">PrettyPanels</span>
              <span className="brand-badge">beta</span>
            </a>
            <div className="sidebar-container" onClick={(e) => e.stopPropagation()}>
              <nav>
                {families.map((f) => (
                  // `data-family` tints the pills in the family's hue — the same
                  // one its catalog cell wears — so the grouping reads by colour
                  // as well as by caption.
                  <div className="nav-family" data-family={f.label} key={f.label}>
                    <div className="nav-family-title">{f.label}</div>
                    {f.items.map((p) => (
                      <a
                        key={p.slug}
                        className={`nav-link${p.slug === slug ? ' is-active' : ''}`}
                        href={`#/${p.slug}`}
                      >
                        {p.name}
                      </a>
                    ))}
                  </div>
                ))}
              </nav>
            </div>
          </aside>
          <div
            className={`docs-scrim${menuOpen ? ' is-open' : ''}`}
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          {/* Narrow only (on wide the sidebar is always a column): the
              drawer's toggle, a circle floating over the page's top-left
              corner where the drawer comes in from, and beside it the
              detached wordmark, standing in for the drawer's own as the link
              home. Both sit above the scrim, so a second press of the toggle
              closes the drawer as readily as the first opened it. */}
          <div className="docs-menu-fab">
            <button
              type="button"
              className="docs-menu-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              {menuOpen ? MENU_CLOSE : MENU_OPEN}
            </button>
            <a className="brand is-pill" href="#/">
              <span className="brand-name">PrettyPanels</span>
              <span className="brand-badge">beta</span>
            </a>
          </div>
        </>
      )}

      <main className="content">
        {page ? (
          <DocPageView page={page} />
        ) : (
          <Overview />
        )}
        <Footer />
      </main>
    </>
  );
}

/** Start every view-transition pseudo's animation from its first frame. WebKit
 *  hands a transition the *finished* animation left over from the last one
 *  that ran the same keyframes on the same pseudo, so from the second trip
 *  home → page on, the sidebar's slide-in and the page's fade-in were over
 *  before they began and both simply cut in. Chromium starts them fresh, where
 *  this is a no-op. */
function rewindTransitionAnimations() {
  for (const a of document.getAnimations()) {
    const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement;
    if (!pseudo?.startsWith('::view-transition')) continue;
    a.currentTime = 0;
    a.play();
  }
}

/** A new page starts at the top of the document. */
function scrollContentToTop() {
  window.scrollTo(0, 0);
}

/** The drawer toggle's glyphs: three bars, and the cross they become. */
const MENU_OPEN = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
    <path d="M4 6.5h16M4 12h16M4 17.5h16" />
  </svg>
);
const MENU_CLOSE = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

function DocPageView({ page }: { page: DocPage }) {
  const { Example, Guide } = page;
  // The display name carries a space ("Title Bar"); the export doesn't.
  const importLine = `import { ${page.name.replace(/\s/g, '')} } from 'pretty-panels';`;
  return (
    <article className="doc">
      <header className="doc-head">
        <h1 className="doc-title">{page.name}</h1>
        <p className="doc-summary">{page.summary}</p>
        <br></br>
        <div className="doc-import">
          <ImportLine code={importLine} label={`Copy import for ${page.name}`} />
        </div>
      </header>

      {/* The live example, under the header and its import line and above the
          props. Optional per page — a page without one must not render an
          undefined component. */}
      {Example && (
        <div className="doc-example plate-theme">
          <Example />
        </div>
      )}

      {Guide && <Guide />}

      <section className="doc-section doc-props">
        <PropsList rows={page.props} />
      </section>
    </article>
  );
}

/** Both Lottie compositions are 270 frames at 60fps — 4.5s — so one clock can
 *  drive the pair and keep them locked to each other. */
const BENCH_DUR = 4.5;
const BENCH_LAST_FRAME = 269;

/** The posterize ladder, in fps. The bench quantises a smooth 60fps clock down
 *  onto one of these: the artwork snaps to held frames while the timeline under
 *  it keeps running smoothly, and that gap is what the hero is demonstrating. */
const BENCH_FPS = [12, 24, 60];

/** Which rung of BENCH_FPS the bench starts on, as an index into it: 0 → 12fps,
 *  1 → 24fps, 2 → 60fps. Starts coarse, because the held frames are the whole
 *  point and 60fps just looks like ordinary playback. Change this one number to
 *  open on a different rate (or add a rung to BENCH_FPS above and point at it —
 *  the Stepper's bounds and readout both derive from the array). */
const BENCH_FPS_START = 1;

/** Whether the hero shows the interactive bench (stages and transport). Off
 *  for now; the tagline and install line stand alone. Flip to bring it back. */
const SHOW_BENCH = false;

/** The hero — a motion bench. Two Lottie stages run off a single posterized
 *  clock, and the transport under them is real pretty-panels hardware: a
 *  IconButton for play, a Slider that also scrubs, a Stepper on the frame rate.
 *  The page is the demo — a visitor is driving the library before reading a word
 *  about it. Drop the rate and each drawn frame is held longer while the
 *  timeline keeps moving, which is the whole point of the piece. */
function HeroBench() {
  const prettyStage = useRef<HTMLDivElement>(null);
  const panelsStage = useRef<HTMLDivElement>(null);
  const anims = useRef<AnimationItem[]>([]);
  const raf = useRef(0);
  const lastTs = useRef<number | null>(null);
  const lastFrame = useRef<number | null>(null);
  const elapsed = useRef(0);

  const [playing, setPlaying] = useState(true);
  const [fpsIdx, setFpsIdx] = useState(BENCH_FPS_START);
  const [time, setTime] = useState(0);

  // The rAF loop is installed once and never torn down, so it reads the live
  // transport state through refs rather than closing over one render's values.
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const fpsIdxRef = useRef(fpsIdx);
  fpsIdxRef.current = fpsIdx;

  useEffect(() => {
    if (!SHOW_BENCH) return;
    const stages: [HTMLDivElement | null, string][] = [
      [prettyStage.current, prettyUrl],
      [panelsStage.current, panelsUrl],
    ];
    anims.current = stages
      .filter((s): s is [HTMLDivElement, string] => s[0] != null)
      .map(([container, path]) =>
        lottie.loadAnimation({
          container,
          renderer: 'svg',
          loop: false,
          autoplay: false,
          path,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        }),
      );

    const tick = (ts: number) => {
      raf.current = requestAnimationFrame(tick);
      const last = lastTs.current ?? ts;
      lastTs.current = ts;
      // Capped so a backgrounded tab doesn't fast-forward the clock on return.
      if (playingRef.current) elapsed.current += Math.min(0.1, (ts - last) / 1000);

      const now = elapsed.current % BENCH_DUR;
      const hold = 60 / BENCH_FPS[fpsIdxRef.current];
      const frame = Math.min(BENCH_LAST_FRAME, Math.floor((now * 60) / hold) * hold);
      if (frame !== lastFrame.current) {
        lastFrame.current = frame;
        for (const a of anims.current) a.goToAndStop(frame, true);
      }
      setTime(now);
    };
    raf.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf.current);
      for (const a of anims.current) a.destroy();
      anims.current = [];
    };
  }, []);

  // Scrubbing moves the shared clock; the next tick repaints both stages off it.
  // Clearing lastFrame forces that repaint even when the scrub lands inside the
  // frame currently being held, so the stages track the thumb at any rate.
  const seek = (v: number) => {
    elapsed.current = v;
    lastFrame.current = null;
    setTime(v);
  };

  // A drag pauses for its own duration — otherwise the clock keeps advancing
  // under the thumb and the two fight over the playhead. Release restores what
  // the transport was doing before, so a scrub started while paused stays
  // paused. Slider captures the pointer on its input, so a release outside the
  // track still bubbles pointerup through this wrapper.
  const resumeAfterScrub = useRef(false);
  const startScrub = () => {
    resumeAfterScrub.current = playingRef.current;
    setPlaying(false);
  };
  const endScrub = () => {
    if (resumeAfterScrub.current) setPlaying(true);
    resumeAfterScrub.current = false;
  };

  return (
    <div className="hero-poster" aria-label="pretty-panels live demo">
      {SHOW_BENCH && (
        <>
          <div className="hero-stages">
            <div className="hero-stage" ref={prettyStage} />
            <div className="hero-stage" ref={panelsStage} />
          </div>

          <div className="hero-transport">
            {/* The glyph is the only thing naming this control now, so `label`
                carries the whole accessible name (and the tooltip). */}
            <IconButton
              mode="toggle"
              active={playing}
              onChange={setPlaying}
              label={playing ? 'Pause' : 'Play'}
            >
              <Icon name={playing ? 'pause' : 'play'} size={15} />
            </IconButton>
            <div
              className="hero-seek"
              onPointerDown={startScrub}
              onPointerUp={endScrub}
              onPointerCancel={endScrub}
            >
              <Slider
                label="Time"
                value={time}
                min={0}
                max={BENCH_DUR}
                step={0.01}
                onChange={seek}
                format={(v) => `${v.toFixed(2)}s`}
                mode="absolute"
              />
            </div>
            {/* Stepped by index, not by fps — the rate ladder isn't evenly spaced.
                `format` turns the index back into the rate for display. */}
            <Stepper
              value={fpsIdx}
              onChange={setFpsIdx}
              min={0}
              max={BENCH_FPS.length - 1}
              step={1}
              format={(i) => `${BENCH_FPS[i]} FPS`}
            />
          </div>
        </>
      )}

      {/* With the bench hidden, the wordmark and release ride a pill over the
          headline, the sidebar's brand pill at a larger size. */}
      {!SHOW_BENCH && (
        <p className="hero-eyebrow">
          <span className="brand-name">PrettyPanels</span>
          <span className="hero-eyebrow-version">v{version}</span>
        </p>
      )}
      <h1 className={SHOW_BENCH ? 'hero-tagline' : 'hero-tagline is-headline'}>
        A compact, stylish component library
      </h1>
      <p className="hero-sub">
        Quickly assemble sophisticated control-panel UIs with an intuitive set of components.
      </p>

      {/* The install command, with the release it installs beside it. */}
      <div className="hero-install">
        <ImportLine code="npm install pretty-panels" lang="sh" label="Copy install command" />
        {SHOW_BENCH && <span className="hero-version">v{version}</span>}
      </div>
    </div>
  );
}

/** How the catalog is laid out: in its family cells, or one run by name. */
type CatalogSort = 'family' | 'az' | 'za';

const SORT_LABELS: Record<CatalogSort, string> = {
  family: 'By family',
  az: 'Name A–Z',
  za: 'Name Z–A',
};

/** The sort button's glyph — the kit's set has none: a pair of arrows, one
 *  up and one down. */
const SORT_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />
  </svg>
);

/** One component's card. `data-family` tints it in its family's hue, so a
 *  card keeps its colour when a name sort takes it out of its family's cell. */
function CatalogCard({ page }: { page: DocPage }) {
  return (
    <li data-family={page.family}>
      <a className="catalog-row" href={`#/${page.slug}`}>
        <span className="catalog-name">{page.name}</span>
      </a>
    </li>
  );
}

/** Blocks are whole app pieces rather than parts, so the home page shows
 *  them as thumbnails over the catalog instead of as cards in it. The sidebar
 *  still files them under their family. */
const blocks = pages.filter((p) => p.family === 'Blocks');
const parts = pages.filter((p) => p.family !== 'Blocks');
const partFamilies = families.filter((f) => f.label !== 'Blocks');

/** The hue every block card's thumbnail is drawn in shades of. */
const BLOCK_HUE = 290;

/** A block's thumbnail: a simplified drawing of what it puts on screen,
 *  in plain boxes, so the pair reads at a glance without mounting either. */
function BlockThumb({ slug }: { slug: string }) {
  if (slug === 'splash-screen') {
    return (
      <div className="thumb thumb-splash" aria-hidden="true">
        <span className="thumb-splash-mark">
          <Icon name="hammer" />
        </span>
        <span className="thumb-splash-name">Workbench</span>
        <div className="thumb-splash-actions">
          {[0, 1, 2, 3].map((i) => (
            <span className="thumb-splash-action" key={i}>
              <i />
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (slug === 'command-palette') {
    return (
      <div className="thumb thumb-palette" aria-hidden="true">
        {/* The sheet over a dimmed window: the field, then a heading and
            rows, the second one lit. */}
        <div className="thumb-palette-sheet">
          <div className="thumb-palette-field">
            <i />
            <span />
          </div>
          <span className="thumb-palette-heading" />
          {[0, 1, 2].map((i) => (
            <div className="thumb-palette-row" key={i}>
              <i />
              <span />
              <b />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (slug === 'timeline-dock') {
    return (
      <div className="thumb thumb-timeline" aria-hidden="true">
        {/* The scene the dock is keying: a ball partway along its arc. */}
        <svg className="thumb-timeline-scene" viewBox="0 0 180 50">
          <path className="thumb-scene-path" d="M30 44 Q90 -12 150 44" />
          <circle className="thumb-scene-ball" cx="78" cy="17.1" r="6" />
        </svg>
        <div className="thumb-timeline-dock">
          <div className="thumb-timeline-transport">
            <i />
            <i />
            <i />
            <span className="thumb-timeline-time" />
          </div>
          <div className="thumb-timeline-ruler">
            <span className="thumb-timeline-head" />
          </div>
          {[
            [12, 46, 80],
            [28, 64],
            [12, 38, 72],
          ].map((keys, i) => (
            <div className="thumb-timeline-lane" key={i}>
              {keys.map((x) => (
                <b key={x} style={{ left: `${x}%` }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }
  return <div className="thumb" aria-hidden="true" />;
}

function Overview() {
  const [sort, setSort] = useState<CatalogSort>('family');
  const [sortOpen, setSortOpen] = useState(false);
  const sortButton = useRef<HTMLButtonElement>(null);
  const byName = sort === 'family' ? [] : [...parts].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'za') byName.reverse();

  return (
    <article className="home">
      <HeroBench />
      <div className="catalog-wave" aria-hidden="true" />
      <section className="blocks">
        <h3 className="catalog-count blocks-title">Blocks</h3>
        <ul className="blocks-list">
          {blocks.map((p) => (
            <li key={p.slug}>
              <a
                className="block-card"
                href={`#/${p.slug}`}
                style={{ '--thumb-hue': BLOCK_HUE } as CSSProperties}
              >
                <BlockThumb slug={p.slug} />
                <span className="block-name">{p.name}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <div className="catalog-wave blocks-wave" aria-hidden="true" />
      <Toolbar
        className="catalog-bar"
        label="Components"
        end={
          <TextButton
            ref={sortButton}
            className="catalog-sort"
            icon={SORT_ICON}
            aria-haspopup="menu"
            aria-expanded={sortOpen}
            onClick={() => setSortOpen((o) => !o)}
          >
            {SORT_LABELS[sort]}
          </TextButton>
        }
      >
        <span className="catalog-count">{parts.length} components</span>
      </Toolbar>
      <Menu
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        anchor={sortButton}
        align="end"
        label="Sort components"
        items={(Object.keys(SORT_LABELS) as CatalogSort[]).map((id) => ({ id, label: SORT_LABELS[id], checked: sort === id }))}
        onSelect={(id) => setSort(id as CatalogSort)}
      />
      {sort === 'family' ? (
        <section className="catalog">
          {partFamilies.map((f) => (
            // `data-family` tints the cell's caption in the family's own hue,
            // as its cards are; the Experiments cell below carries none and
            // stays on the neutral palette.
            <div className="catalog-cell" data-family={f.label} key={f.label}>
              <h3 className="catalog-cell-title">{f.label}</h3>
              <ul className="catalog-list">
                {f.items.map((p) => (
                  <CatalogCard page={p} key={p.slug} />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : (
        // By name, one cell across the column: the families give way to the
        // order, but each card keeps its family's tint.
        <section className="catalog is-flat">
          <div className="catalog-cell">
            <ul className="catalog-list">
              {byName.map((p) => (
                <CatalogCard page={p} key={p.slug} />
              ))}
            </ul>
          </div>
        </section>
      )}
      <div className="catalog-wave is-between" aria-hidden="true" />
      {/* Apps built on the kit, each a page of its own beside the docs: a
          feature card apiece, wider and louder than a component's, since it's
          the kit put to work rather than one part of it. */}
      <section className="experiments">
        <h3 className="catalog-count experiments-title">Experiments</h3>
        {/* Not a link itself: only the Open pill goes anywhere. */}
        <div className="experiment-card">
          <img className="experiment-icon" src={pillotalkIconUrl} width={64} height={64} alt="" />
          <div className="experiment-text">
            <span className="experiment-title">Pillotalk Studio</span>
            <span className="experiment-desc">
              Draw a typeface stroke by stroke, animate it on a timeline, and export it as a font, Lottie, GIF or video.
            </span>
          </div>
          <a
            className="experiment-open"
            href={`${import.meta.env.BASE_URL}pillotalk-studio/`}
            target="_blank"
            rel="noreferrer"
            aria-label="Open Pillotalk Studio"
          >
            <span className="experiment-open-label">Open</span>
            {OPEN_ICON}
          </a>
        </div>
      </section>
    </article>
  );
}
