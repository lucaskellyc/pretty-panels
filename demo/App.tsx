import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ImportLine } from './ImportLine';
import { families, pages, type DocPage } from './catalog';
import { PropsList } from './pages';
import { Icon, Toolbar, type IconName } from '../src';
import { version } from '../package.json';
import pillotalkIconUrl from './pillotalk-studio/assets/splash-icon.jpg';
import refractionIconUrl from './refraction-studio/assets/mark.jpg';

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
  // ...and on a press outside the card and its toggle. Done from the document
  // rather than with a scrim: iOS Safari hit-tests the window's edges to
  // decide whether to let the page show through its status bar and toolbar,
  // and a full-window box that takes presses turns both solid. The press that
  // dismisses is swallowed, as a scrim would, so it doesn't also follow
  // whatever link was under it.
  const drawerCard = useRef<HTMLDivElement>(null);
  const menuFab = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const inside = (t: EventTarget | null) =>
      t instanceof Node && (drawerCard.current?.contains(t) || menuFab.current?.contains(t));
    let swallow = false;
    const onDown = (e: PointerEvent) => {
      if (inside(e.target)) return;
      swallow = true;
      setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      // The click that ends the dismissing press lands after this cleanup, so
      // leave its swallower up for that one event.
      if (swallow) setTimeout(() => document.removeEventListener('click', onClick, true), 400);
      else document.removeEventListener('click', onClick, true);
    };
  }, [menuOpen]);

  return (
    <>
      {page && (
        <>
          {/* Narrow, a press outside the card closes the drawer (the effect
              above); nav links close it through the slug effect. */}
          <aside className={`sidebar${menuOpen ? ' is-open' : ''}`}>
            {/* The wordmark, detached from the card on a pill of its own above
                it. Narrow, the drawer toggle below takes its place. */}
            <a className="brand is-pill" href="#/">
              <span className="brand-name">PrettyPanels</span>
              <span className="brand-badge">beta</span>
            </a>
            <div className="sidebar-container" ref={drawerCard}>
              <nav>
                {families.map((f) => (
                  // `data-family` tints the pills in the family's hue — the same
                  // one its catalog cell wears — so the grouping reads by color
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
          {/* Narrow only (on wide the sidebar is always a column): the
              drawer's toggle, a circle floating over the page's top-left
              corner where the drawer comes in from, and beside it the
              detached wordmark, standing in for the drawer's own as the link
              home. Both sit above the drawer, and count as inside it for
              dismissal, so a second press of the toggle closes the drawer as
              readily as the first opened it. */}
          <div className="docs-menu-fab" ref={menuFab}>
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

/** A mock's tone: how far its ground mixes toward the text color, or with
 *  `light`, toward the light gradient stop. */
type MockPlace = { amt: string; light?: boolean };

/** A mock's tone, as the CSS variable `.hero-mock` reads. */
function mockStyle({ amt }: MockPlace) {
  return { '--amt': amt } as CSSProperties;
}
const mockClass = (kind: string, p: MockPlace) => `hero-mock ${kind}${p.light ? ' is-light' : ''}`;

/** A generic panel's rows, top to bottom: a title bar, or a labelled
 *  control — slider, switch, mini segmented control or a row of round
 *  buttons. Varying the order is what keeps the panels apart. */
type PanelRow = 'title' | 'slider' | 'switch' | 'seg' | 'dots';

function MockPanel(p: MockPlace & { rows?: PanelRow[]; w?: number }) {
  const rows = p.rows ?? ['title', 'slider', 'slider', 'slider', 'switch'];
  return (
    <div
      className={mockClass('mock-panel', p)}
      style={p.w ? { ...mockStyle(p), width: `calc(${p.w} * var(--u))` } : mockStyle(p)}
    >
      {rows.map((r, i) => {
        if (r === 'title') return <span className="mock-title" key={i} />;
        return (
          <div className="mock-row" key={i}>
            <span className="mock-label" />
            {r === 'slider' && (
              <span className="mock-track">
                <b style={{ width: `${(i * 23 + parseInt(p.amt) * 7) % 70 + 20}%` }} />
              </span>
            )}
            {r === 'switch' && <span className="mock-switch" />}
            {r === 'seg' && (
              <span className="mock-mini-seg">
                {[0, 1, 2].map((k) => (
                  <i className={k === (i + 1) % 3 ? 'is-on' : undefined} key={k} />
                ))}
              </span>
            )}
            {r === 'dots' && (
              <span className="mock-dots">
                {[0, 1, 2].map((k) => (
                  <i className={k === i % 3 ? 'is-on' : undefined} key={k} />
                ))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MockPlatter(p: MockPlace & { lit: number; wide?: boolean }) {
  return (
    <div className={mockClass(p.wide ? 'mock-platter is-wide' : 'mock-platter', p)} style={mockStyle(p)}>
      {Array.from({ length: 10 }, (_, i) => (
        <span className={i === p.lit ? 'mock-tile is-on' : 'mock-tile'} key={i}>
          <i />
        </span>
      ))}
    </div>
  );
}

/** A 270° dial from 7:30 round to 4:30; pathLength makes the filled arc's
 *  dash a plain fraction of it. */
const DIAL = 'M10.1 29.9 A14 14 0 1 1 29.9 29.9';

function MockGauges(p: MockPlace & { values: number[] }) {
  return (
    <div className={mockClass('mock-gauges', p)} style={mockStyle(p)}>
      {p.values.map((v, i) => (
        <svg className="mock-gauge" viewBox="0 0 40 40" key={i}>
          <path className="mock-gauge-track" d={DIAL} pathLength={1} />
          <path className="mock-gauge-fill" d={DIAL} pathLength={1} strokeDasharray={`${v} 1`} />
          <circle className="mock-gauge-hub" cx="20" cy="20" r="3" />
        </svg>
      ))}
    </div>
  );
}

function MockToolbar(p: MockPlace & { short?: boolean }) {
  return (
    <div className={mockClass('mock-toolbar', p)} style={mockStyle(p)}>
      <i className="is-on" />
      <i />
      {!p.short && <i />}
      <span className="mock-divider" />
      <i />
      {!p.short && <span className="mock-text" />}
    </div>
  );
}

function MockSeg(p: MockPlace & { n: number; on: number }) {
  return (
    <div className={mockClass('mock-seg', p)} style={mockStyle(p)}>
      {Array.from({ length: p.n }, (_, i) => (
        <i className={i === p.on ? 'is-on' : undefined} key={i} />
      ))}
    </div>
  );
}

function MockList(p: MockPlace & { on: number; lines: number[] }) {
  return (
    <div className={mockClass('mock-list', p)} style={mockStyle(p)}>
      {p.lines.map((w, i) => (
        <div className={i === p.on ? 'mock-item is-on' : 'mock-item'} key={i}>
          <i />
          <span style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

/** An app icon: a squircle tile holding one of the kit's glyphs, like the
 *  Splash Screen thumbnail's mark. */
function MockIcon(p: MockPlace & { icon: IconName }) {
  return (
    <div className={mockClass('mock-icon', p)} style={mockStyle(p)}>
      <Icon name={p.icon} />
    </div>
  );
}

/** A bento tile: a plain ground in its own tone with one mock centred on
 *  it, for the pieces that keep their own shape (platters and the capsule
 *  controls) rather than filling the cell. */
function Tile({ children, ...p }: MockPlace & { children: ReactNode }) {
  return (
    <div className={mockClass('bento-tile', p)} style={mockStyle(p)}>
      {children}
    </div>
  );
}

/** A bento block's pieces, each with its grid area (row / column / span
 *  rows / span columns) on an 8×4 grid. Two blocks alternate across the
 *  cloud so the pattern repeats without the same piece landing side by
 *  side. */
type Bento = [area: string, piece: JSX.Element][];

const BENTO_A: Bento = [
  ['1 / 1 / span 2 / span 3', <MockPanel amt="12%" rows={['title', 'switch', 'slider']} />],
  ['1 / 4', <MockIcon amt="30%" light icon="pen" />],
  ['2 / 4 / span 2', <MockPlatter amt="20%" lit={2} />],
  ['4 / 4', <MockIcon amt="14%" icon="sparkle" />],
  ['3 / 1 / span 1 / span 3', <MockGauges amt="26%" light values={[0.72, 0.4, 0.88]} />],
  ['4 / 1 / span 1 / span 2', <Tile amt="8%"><MockSeg amt="8%" n={4} on={1} /></Tile>],
  ['4 / 3', <MockIcon amt="34%" light icon="cursor" />],
  ['1 / 5 / span 2 / span 2', <MockList amt="32%" light on={2} lines={[60, 85, 45, 72]} />],
  ['1 / 7', <MockIcon amt="10%" icon="hammer" />],
  ['1 / 8', <MockIcon amt="24%" light icon="dial" />],
  ['2 / 7 / span 1 / span 2', <MockPlatter amt="16%" wide lit={1} />],
  ['3 / 5 / span 2', <MockPlatter amt="36%" light lit={5} />],
  ['3 / 6 / span 2 / span 3', <MockPanel amt="9%" rows={['dots', 'slider', 'switch']} />],
];

const BENTO_B: Bento = [
  ['1 / 1 / span 2 / span 2', <MockList amt="28%" light on={1} lines={[70, 50, 82, 58]} />],
  ['1 / 3 / span 1 / span 2', <MockPlatter amt="10%" wide lit={3} />],
  ['2 / 3', <MockIcon amt="18%" icon="play" />],
  ['2 / 4', <MockIcon amt="34%" light icon="eye" />],
  ['3 / 1 / span 1 / span 2', <MockGauges amt="14%" values={[0.8, 0.25]} />],
  ['4 / 1 / span 1 / span 2', <Tile amt="30%" light><MockToolbar amt="30%" light short /></Tile>],
  ['3 / 3 / span 2 / span 3', <MockPanel amt="22%" light rows={['slider', 'seg', 'dots']} />],
  ['1 / 5 / span 2', <MockPlatter amt="12%" lit={6} />],
  ['1 / 6 / span 2 / span 3', <MockPanel amt="8%" rows={['title', 'slider', 'slider']} />],
  ['3 / 6 / span 1 / span 3', <MockGauges amt="32%" light values={[0.45, 0.7, 0.2]} />],
  ['4 / 6 / span 1 / span 2', <Tile amt="18%"><MockSeg amt="18%" n={3} on={2} /></Tile>],
  ['4 / 8', <MockIcon amt="26%" light icon="lasso" />],
];

/** The hero's backdrop: a still bento of mini mockups of panels the kit
 *  builds — panels, lists and gauges filling their cells, platters and
 *  capsule controls on tiles, and app icons — drawn in plain boxes
 *  like the block thumbnails. The two blocks tile in every direction from
 *  the top of the window to past the install line, where the backdrop fades
 *  out; the cloud clips what runs past its edges. */
function HeroCloud() {
  // Three rows of six blocks, alternating A and B along a row and starting
  // on the other one each row down, so no block sits beside or under its
  // twin.
  return (
    <div className="hero-cloud" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div className="bento-row" key={row}>
          {[0, 1, 2, 3, 4, 5].map((b) => (
            <div className="bento" key={b}>
              {((b + row) % 2 ? BENTO_B : BENTO_A).map(([area, piece], i) => (
                <div className="bento-cell" style={{ gridArea: area }} key={i}>
                  {piece}
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The hero: the mockup cloud with the wordmark pill and headline over its
 *  clear middle, then the supporting line and the install line. */
function Hero() {
  // Stuck once the sticky track has left its place at the top of the home
  // page; the pill only wears its capsule then, bare over the hero.
  const bar = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const update = () => {
      const home = el.parentElement!.getBoundingClientRect().top;
      setStuck(el.getBoundingClientRect().top - home > 0.5);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <>
      {/* The wordmark pill, outside the poster so it can stick to the top of
          the window for the whole home page. It starts where it sat in the
          hero, over the headline, and the hero keeps that room clear. */}
      <div className={`hero-eyebrow-bar${stuck ? ' is-stuck' : ''}`} ref={bar}>
        <p className="hero-eyebrow">
          <span className="brand-name">PrettyPanels</span>
          <span className="hero-eyebrow-version">v{version}</span>
        </p>
      </div>
      <div className="hero-poster">
        {/* The headline and supporting line, centred over the cloud. */}
        <div className="hero-visual">
          <HeroCloud />
          <h1 className="hero-tagline">A component library for React</h1>
          <p className="hero-sub">
            Quickly assemble sophisticated control-panel UIs with an intuitive set of components.
          </p>
        </div>
        <div className="hero-install">
          <ImportLine code="npm install github:lucaskellyc/pretty-panels" lang="sh" label="Copy install command" />
        </div>
      </div>
    </>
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

/** The catalog's sort picker. The site's own popover rather than the kit's
 *  Menu: the page is docs chrome, so it dresses in the docs' surface and
 *  type, not as one of the parts it's listing. */
function SortMenu({ value, onChange }: { value: CatalogSort; onChange: (s: CatalogSort) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const ids = Object.keys(SORT_LABELS) as CatalogSort[];

  // Focus the checked row on open; close on Escape or a press outside.
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && root.current?.contains(e.target))) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onListKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
  };

  return (
    <div className="catalog-sort-wrap" ref={root}>
      <button
        ref={button}
        type="button"
        className="catalog-sort"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {SORT_ICON}
        {SORT_LABELS[value]}
      </button>
      {open && (
        <div className="catalog-sort-menu" role="menu" aria-label="Sort components" onKeyDown={onListKey}>
          {ids.map((id) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={value === id}
              className="catalog-sort-item"
              onClick={() => {
                onChange(id);
                setOpen(false);
                button.current?.focus();
              }}
            >
              {SORT_LABELS[id]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** One component's card. `data-family` tints it in its family's hue, so a
 *  card keeps its color when a name sort takes it out of its family's cell. */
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
const blocks = families.find((f) => f.label === 'Blocks')?.items ?? [];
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
  const byName = sort === 'family' ? [] : [...parts].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'za') byName.reverse();

  return (
    <article className="home">
      <Hero />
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
        end={<SortMenu value={sort} onChange={setSort} />}
      >
        <span className="catalog-count">{parts.length} components</span>
      </Toolbar>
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
        <h3 className="catalog-count experiments-title">Demos</h3>
        {/* Not a link itself: only the Open pill goes anywhere. */}
        <div className="experiment-card">
          {/* Wrapped so demo.css can lay the edge highlight over the image. */}
          <span className="experiment-icon">
            <img src={pillotalkIconUrl} width={64} height={64} alt="" />
          </span>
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
        <div className="experiment-card">
          <span className="experiment-icon">
            <img src={refractionIconUrl} width={64} height={64} alt="" />
          </span>
          <div className="experiment-text">
            <span className="experiment-title">Refraction Studio</span>
            <span className="experiment-desc">
              Lay refracting glass over a picture or video, animate it on a timeline, and export it as a video.
            </span>
          </div>
          <a
            className="experiment-open"
            href={`${import.meta.env.BASE_URL}refraction-studio/`}
            target="_blank"
            rel="noreferrer"
            aria-label="Open Refraction Studio"
          >
            <span className="experiment-open-label">Open</span>
            {OPEN_ICON}
          </a>
        </div>
      </section>
    </article>
  );
}
