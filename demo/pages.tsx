import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Code } from './Code';
import { CopyChip } from './CopyChip';
import {
  ColorPicker,
  CommandPalette,
  type Command,
  DockPanel,
  Icon,
  ICON_NAMES,
  IconButton,
  Gauge,
  GaugeRow,
  List,
  type ListItem,
  Menu,
  Panel,
  Platter,
  Popover,
  type PopoverPoint,
  type PopoverSide,
  ProgressBar,
  RadioGroup,
  Readout,
  Section,
  Select,
  Slider,
  SplashScreen,
  type SplashAction,
  Stepper,
  Table,
  type TableSort,
  Tabs,
  createTimeline,
  KeyRow,
  TextButton,
  TextField,
  Toggle,
  TimelineDock,
  type TimelineGroup,
  Toolbar,
  Tree,
  type TreeMove,
  type TreeNode,
  Vector,
} from '../src';
import type { PropRow } from './catalog';
import { ICONS as SPLASH_ICONS } from './pillotalk-studio/Splash';

// ---- Shared render helpers ------------------------------------------------

/** One token of a prop's type or value: a string literal, a built-in or
 *  boolean literal, a number (with an optional CSS unit, as in `380px`), a
 *  named type, a callback argument, a separator a long signature may wrap
 *  after, or other punctuation. Types, options and defaults all go through it,
 *  so each kind of token reads the same wherever it appears. */
const TYPE_TOKEN =
  /('[^']*')|(\b(?:string|number|boolean|null|undefined|void|true|false)\b)|(\b\d+(?:\.\d+)?(?:px|ms|s|%|em|rem)?\b)|([A-Z]\w*)|([a-z]\w*(?=\??:))|(=>|\|)|([()[\]<>,:?])/g;

/** The color each token kind is drawn in, as the `--code-*` token behind it. */
const TOKEN_COLOR: Record<string, string> = {
  'tok-string': 'var(--code-string)',
  'tok-keyword': 'var(--code-keyword)',
  'tok-number': 'var(--code-number)',
  'tok-tag': 'var(--code-tag)',
};

/** A type's or value's lead color: its first literal, built-in, number or
 *  named type. Argument names are skipped, so `(v: number) => void` reads as
 *  `number`, the word that says what the signature is about. Falls back to
 *  the plain text ink (a prose default like "from columns"). */
function leadColor(src: string) {
  for (const [, lit, prim, num, name] of src.matchAll(TYPE_TOKEN)) {
    if (lit) return TOKEN_COLOR['tok-string'];
    if (prim) return TOKEN_COLOR['tok-keyword'];
    if (num) return TOKEN_COLOR['tok-number'];
    if (name) return TOKEN_COLOR['tok-tag'];
  }
  return 'var(--doc-text)';
}

/** A prop's type, colored with the same `--code-*` tokens as the code blocks.
 *  Breaks are offered only after `|` and `=>`, so a long union wraps between
 *  its members rather than partway through a name. */
function TypeSig({ src }: { src: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of src.matchAll(TYPE_TOKEN)) {
    const [tok, lit, prim, num, name, arg, sep] = m;
    if (m.index > last) {
      // The space before a separator never breaks, so a wrapped line ends on
      // the `|` or `=>` rather than starting with it.
      const gap = src.slice(last, m.index);
      out.push(sep ? gap.replace(/ $/, '\u00a0') : gap);
    }
    const cls = lit
      ? 'tok-string'
      : prim
        ? 'tok-keyword'
        : num
          ? 'tok-number'
          : name
            ? 'tok-tag'
            : arg
              ? 'tok-attr'
              : 'type-punct';
    out.push(
      <span key={m.index} className={cls}>
        {tok}
      </span>,
    );
    if (sep) out.push(<wbr key={`w${m.index}`} />);
    last = m.index + tok.length;
  }
  out.push(src.slice(last));
  return <code className="type">{out}</code>;
}

/** A run of a prop block's text, in one box that shrinks to fit it. Without it
 *  Chrome paints a selection across several blocks past the end of each
 *  line, so the highlight runs on into the empty space beside the text. */
function Fit({ children }: { children: ReactNode }) {
  return <span className="prop-fit">{children}</span>;
}

/** Renders a component's props as a stack of blocks, one per prop: name and
 *  type on top, then what it does, then its default if it has one. The name is
 *  a copy chip — click it to copy — filled with the accent when the prop is
 *  required and its pale tint when it isn't; the "required" word is there for
 *  screen readers, since the color alone tells them nothing. The type, any
 *  options and the default are copy chips too, unfilled and colored by token
 *  the way a code block is. */
export function PropsList({ rows }: { rows: PropRow[] }) {
  return (
    <div className="props">
      {rows.map((r) => (
        <div className="prop" key={r.name}>
          <div className="prop-head">
            <Fit>
              <CopyChip
                value={r.name}
                tone={r.required ? 'solid' : 'soft'}
                title={r.required ? 'Required · click to copy' : 'Click to copy'}
              />
              {r.required && <span className="req"> required</span>}
            </Fit>
            <Fit>
              <CopyChip value={r.type} tone="plain" antsColor={leadColor(r.type)} label={`Copy type ${r.type}`}>
                <TypeSig src={r.type} />
              </CopyChip>
            </Fit>
          </div>
          <div className="prop-desc">
            <Fit>{r.description}</Fit>
          </div>
          {r.options && (
            <div className="prop-meta">
              <span className="prop-label">Options</span>
              <span className="prop-options">
                {r.options.map((o) => (
                  <CopyChip key={o} value={o} tone="plain" antsColor={leadColor(o)} label={`Copy option ${o}`}>
                    <TypeSig src={o} />
                  </CopyChip>
                ))}
              </span>
            </div>
          )}
          {r.default && (
            <div className="prop-meta">
              <span className="prop-label">Default</span>
              <CopyChip
                value={r.default}
                tone="plain"
                antsColor={leadColor(r.default)}
                label={`Copy default ${r.default}`}
              >
                <TypeSig src={r.default} />
              </CopyChip>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** A labelled control row used inside the composed examples. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="doc-row">
      <span className="doc-row-label">{label}</span>
      {children}
    </div>
  );
}

// ---- Icons (for the examples the kit's own set has no glyph for) ----------

const MOVE = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
  </svg>
);
const SCALE = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M4 15v5h5M20 9V4h-5M9 4H4v5M15 20h5v-5" />
  </svg>
);
const CHECK = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path d="M4 12.5l5 5 11-11" />
  </svg>
);
const PLUS = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

// ---- Live examples --------------------------------------------------------

export function SliderExample() {
  const [focus, setFocus] = useState(42);
  const [aperture, setAperture] = useState(2.8);
  const [gain, setGain] = useState(0.6);
  return (
    <Panel title="Camera">
      <Slider label="Focus" value={focus} min={0} max={100} step={1} onChange={setFocus} />
      <Slider
        label="Aperture"
        value={aperture}
        min={1.4}
        max={16}
        step={0.1}
        onChange={setAperture}
        format={(v) => `f/${v.toFixed(1)}`}
      />
      <Slider
        label="Gain"
        value={gain}
        min={0}
        max={1}
        step={0.01}
        onChange={setGain}
        format={(v) => `${Math.round(v * 100)}%`}
      />
    </Panel>
  );
}

export function ToggleExample() {
  const [grid, setGrid] = useState(true);
  const [ambient, setAmbient] = useState(false);
  const [snap, setSnap] = useState(true);
  return (
    <Panel title="Scene">
      <Toggle checked={grid} onChange={setGrid} label="Grid" hint="Reference floor grid" />
      <Toggle checked={ambient} onChange={setAmbient} label="Ambient light" hint="Fill the scene" />
      <Toggle checked={snap} onChange={setSnap} label="Snap to grid" />
    </Panel>
  );
}

export function TabsExample() {
  const [tab, setTab] = useState('lens');
  const [fov, setFov] = useState(90);
  const [vsync, setVsync] = useState(true);
  const [second, setSecond] = useState(false);
  return (
    <Panel
      title={
        <Tabs
          label="Panel sections"
          items={[
            { id: 'lens', label: 'Lens' },
            { id: 'display', label: 'Display' },
            { id: 'output', label: 'Output', disabled: true },
          ]}
          value={tab}
          onChange={setTab}
        />
      }
    >
      {tab === 'lens' ? (
        <>
          <Slider
            label="Field of view"
            value={fov}
            min={30}
            max={140}
            step={1}
            onChange={setFov}
            format={(v) => `${v}°`}
          />
          <Toggle checked={vsync} onChange={setVsync} label="VSync" hint="Sync to display refresh" />
        </>
      ) : (
        <Toggle
          checked={second}
          onChange={setSecond}
          label="Color management"
          hint="Lives on the second tab"
        />
      )}
    </Panel>
  );
}

const oneDecimal = (v: number) => v.toFixed(1);

export function ProgressBarExample() {
  const [load, setLoad] = useState(0.4);
  return (
    <Panel title="Import">
      <Row label="Assets">
        <ProgressBar value={load} label="Assets" />
      </Row>
      {/* Full, so the stripes come on by themselves. */}
      <Row label="Textures">
        <ProgressBar value={1} label="Textures" />
      </Row>
      <Row label="Indexing">
        <ProgressBar label="Indexing" />
      </Row>
      <Slider
        label="Assets loaded"
        value={Math.round(load * 100)}
        min={0}
        max={100}
        step={1}
        onChange={(v) => setLoad(v / 100)}
        format={(v) => `${v}%`}
      />
    </Panel>
  );
}

export function GaugeExample() {
  const [load, setLoad] = useState(60);
  return (
    <Panel title="Telemetry">
      <GaugeRow>
        <Gauge label="CPU" value={load} format={(v) => String(Math.round(v))} />
        <Gauge label="Latency" value={3.4} min={0} max={10} format={oneDecimal} />
        <Gauge label="Queue" value={8.2} min={0} max={10} format={oneDecimal} accent />
      </GaugeRow>
      <Slider
        label="CPU load"
        value={load}
        min={0}
        max={100}
        step={1}
        onChange={setLoad}
        format={(v) => `${v}%`}
      />
    </Panel>
  );
}

export function GaugeRowExample() {
  return (
    <Panel style={{ borderRadius: 75 }}>
      <GaugeRow>
        <Gauge label="Throughput" value={60} />
        <Gauge label="Latency" value={3.4} min={0} max={10} format={oneDecimal} />
        <Gauge label="Queue" value={8.2} min={0} max={10} format={oneDecimal} accent />
      </GaugeRow>
    </Panel>
  );
}

export function StepperExample() {
  const [size, setSize] = useState(256);
  const [samples, setSamples] = useState(8);
  const [bias, setBias] = useState(0);
  return (
    <Panel title="Render">
      <Stepper
        label="Texture size"
        hint="Power-of-two increments"
        value={size}
        min={64}
        max={512}
        step={64}
        onChange={setSize}
        format={(v) => `${v}px`}
      />
      <Stepper label="Samples" hint="Rays per pixel" value={samples} min={1} max={16} onChange={setSamples} />
      <Stepper label="Bias" hint="No bounds — steps forever" value={bias} step={0.25} onChange={setBias} />
    </Panel>
  );
}

export function SelectExample() {
  const [shading, setShading] = useState('rendered');
  const [format, setFormat] = useState('png');
  return (
    <Panel title="Viewport">
      <Select
        label="Shading"
        hint="How the viewport draws"
        value={shading}
        options={[
          { value: 'wireframe', label: 'Wireframe' },
          { value: 'solid', label: 'Solid' },
          { value: 'material', label: 'Material' },
          { value: 'rendered', label: 'Rendered' },
        ]}
        onChange={setShading}
      />
      <Select
        label="Still format"
        hint="Objects add their own label"
        value={format}
        options={[
          { value: 'png', label: 'PNG' },
          { value: 'jpg', label: 'JPEG' },
          { value: 'exr', label: 'OpenEXR' },
          { value: 'tiff', label: 'TIFF (soon)', disabled: true },
        ]}
        onChange={setFormat}
      />
    </Panel>
  );
}

export function RadioGroupExample() {
  const [axis, setAxis] = useState('y');
  const [quality, setQuality] = useState('med');
  return (
    <Panel title="Transform">
      <RadioGroup
        label="Up axis"
        hint="Exclusive choice"
        value={axis}
        options={[
          { value: 'x', label: 'X' },
          { value: 'y', label: 'Y' },
          { value: 'z', label: 'Z' },
        ]}
        onChange={setAxis}
      />
      <RadioGroup
        label="Preview"
        hint="One is disabled"
        value={quality}
        options={[
          { value: 'low', label: 'Low' },
          { value: 'med', label: 'Medium' },
          { value: 'high', label: 'High', disabled: true },
        ]}
        onChange={setQuality}
      />
    </Panel>
  );
}

export function TextFieldExample() {
  const [name, setName] = useState('Untitled 01');
  const [tag, setTag] = useState('');
  return (
    <Panel title="Document">
      <TextField label="Name" hint="Free-form entry" value={name} onChange={setName} />
      <TextField label="Tag" hint="Placeholder when empty" value={tag} placeholder="None" onChange={setTag} />
    </Panel>
  );
}

export function IconExample() {
  const [playing, setPlaying] = useState(false);
  const [tool, setTool] = useState('cursor');
  return (
    <div className="doc-stack" style={{ width: '100%' }}>
      {/* In the hardware it was drawn for. The buttons own the ink, so the same
          glyph goes dark on the quiet ground and white on the accent — and the
          transport swaps `play` for `pause` by swapping a string. */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <IconButton
          mode="toggle"
          active={playing}
          onChange={setPlaying}
          label={playing ? 'Pause' : 'Play'}
        >
          <Icon name={playing ? 'pause' : 'play'} size={15} />
        </IconButton>
        <Platter
          mode="single"
          label="Tool"
          value={tool}
          onChange={setTool}
          items={[
            { value: 'cursor', icon: <Icon name="cursor" />, label: 'Select' },
            { value: 'marquee', icon: <Icon name="marquee" />, label: 'Marquee' },
            { value: 'lasso', icon: <Icon name="lasso" />, label: 'Lasso' },
            { value: 'pen', icon: <Icon name="pen" />, label: 'Pen' },
          ]}
        />
        <TextButton icon={<Icon name="export" />} onClick={() => {}}>
          Export
        </TextButton>
      </div>
      {/* The whole set, each beside its name. A cell is a copy chip, so the
          name is a click away. */}
      <div className="doc-icon-grid">
        {ICON_NAMES.map((name) => (
          <CopyChip key={name} value={name} tone="plain" label={`Copy ${name}`}>
            <span className="doc-icon-cell">
              <Icon name={name} size={20} />
              <span>{name}</span>
            </span>
          </CopyChip>
        ))}
      </div>
    </div>
  );
}

export function IconButtonExample() {
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  return (
    <div className="plate-capsule doc-button-capsule">
      {/* Toggles: `active` is the state and the press comes back through
          `onChange`, so neither one has to flip the flag by hand. The glyphs
          are Pillotalk Studio's transport, at its 15px. */}
      <IconButton
        mode="toggle"
        active={playing}
        onChange={setPlaying}
        label={playing ? 'Pause' : 'Play'}
      >
        <Icon name={playing ? 'pause' : 'play'} size={15} />
      </IconButton>
      <IconButton mode="toggle" active={loop} onChange={setLoop} label="Loop">
        <Icon name="loop" size={15} />
      </IconButton>
      {/* A plain action — the quiet default tier. */}
      <IconButton onClick={() => {}} label="Go to end">
        <Icon name="skip-end" size={15} />
      </IconButton>
      {/* An accented action: the same paint the whole set used to wear at rest,
          now reserved for the one button in a cluster worth pressing. */}
      <IconButton active onClick={() => {}} label="Export">
        <Icon name="export" size={15} />
      </IconButton>
      <IconButton disabled label="Delete">
        <Icon name="trash" size={15} />
      </IconButton>
    </div>
  );
}

export function TextButtonExample() {
  const [snap, setSnap] = useState(true);
  return (
    <div className="plate-capsule doc-button-capsule">
      <TextButton onClick={() => {}}>Cancel</TextButton>
      <TextButton icon={PLUS} onClick={() => {}}>
        Add layer
      </TextButton>
      {/* Accent on an action marks the primary one — it is not a state, and
          nothing is announced as pressed. */}
      <TextButton active onClick={() => {}}>
        Apply
      </TextButton>
      {/* Accent on a toggle *is* the state. Same paint, different meaning. */}
      <TextButton mode="toggle" icon={CHECK} active={snap} onChange={setSnap}>
        Snap
      </TextButton>
      <TextButton disabled>Unavailable</TextButton>
    </div>
  );
}

export function PlatterExample() {
  const [transport, setTransport] = useState('pause');
  const [tool, setTool] = useState('move');
  const [belt, setBelt] = useState('zoom');
  const [guides, setGuides] = useState(true);
  const [locked, setLocked] = useState(false);
  return (
    // The stacked trays lead and the strips stack in a column beside them, so
    // the four share a row on a wide plate and wrap on a narrow one. Everything
    // hangs from one top line, one leading edge and one gap, so the edges line
    // up; the whole group shrinks to fit and centres on the plate.
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 20, width: 'fit-content', marginInline: 'auto' }}>
      <Platter
        mode="single"
        orientation="vertical"
        label="Transform tool"
        value={tool}
        onChange={setTool}
        items={[
          { value: 'move', icon: <Icon name="move" />, text: 'Move' },
          { value: 'rotate', icon: <Icon name="rotate" />, text: 'Rotate' },
          { value: 'scale', icon: <Icon name="scale" />, text: 'Scale' },
        ]}
      />
      {/* A toolbelt: the same single choice, in a grid two columns wide. */}
      <Platter
        mode="single"
        columns={2}
        label="Tools"
        value={belt}
        onChange={setBelt}
        items={[
          { value: 'select', icon: <Icon name="cursor" />, label: 'Select' },
          { value: 'zoom', icon: <Icon name="zoom-in" />, label: 'Zoom' },
          { value: 'marquee', icon: <Icon name="marquee" />, label: 'Marquee' },
          { value: 'lasso', icon: <Icon name="lasso" />, label: 'Lasso' },
          { value: 'move', icon: <Icon name="move" />, label: 'Move' },
          { value: 'rotate', icon: <Icon name="rotate" />, label: 'Rotate' },
          { value: 'scale', icon: <Icon name="scale" />, label: 'Scale' },
        ]}
      />
      <div className="doc-stack" style={{ alignItems: 'flex-start' }}>
        {/* One choice out of several — exactly one segment is ever lit, and the
            tray reports which through `onChange`. */}
        <Platter
          mode="single"
          label="Transport"
          value={transport}
          onChange={setTransport}
          items={[
            { value: 'play', icon: <Icon name="play" />, label: 'Play' },
            { value: 'pause', icon: <Icon name="pause" />, label: 'Pause' },
            { value: 'end', icon: <Icon name="skip-end" />, label: 'Skip to end' },
            { value: 'loop', icon: <Icon name="loop" />, label: 'Loop', disabled: true },
          ]}
        />
        {/* Independent toggles: both can be on at once, and each carries its own
            handler. Same tray, different job. */}
        <Platter
          label="View"
          items={[
            { icon: <Icon name="eye" />, text: 'Guides', active: guides, onClick: () => setGuides((v) => !v) },
            { icon: <Icon name="lock" />, text: 'Lock', active: locked, onClick: () => setLocked((v) => !v) },
            { icon: <Icon name="sparkle" />, text: 'Effects', disabled: true },
          ]}
        />
      </div>
    </div>
  );
}

export function ToolbarExample() {
  const [tool, setTool] = useState('move');
  const [guides, setGuides] = useState(true);
  const [locked, setLocked] = useState(false);
  const [shading, setShading] = useState('solid');
  // The bar folds against the box it is given, so narrowing this one is a panel
  // edge being dragged in. Drag it and the items leave the bar from the right,
  // one at a time, into the ⋯ that appears in their place.
  const [width, setWidth] = useState(100);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', width: '100%' }}>
      <div className="plate-capsule" style={{ width: `${width}%` }}>
        <Toolbar
          label="Viewport"
          overflow
          /* Status goes in `end` — it is what the bar reports, not what it
             offers, and it wants the far edge. It is also the one thing that
             never folds, which is why it survives the narrowest setting here. */
          end={
            <>
              <Readout label="FPS" value="60" />
              <Readout value="1920×1080" />
            </>
          }
        >
          <Platter
            mode="single"
            label="Transform tool"
            value={tool}
            onChange={setTool}
            items={[
              { value: 'move', icon: <Icon name="move" />, label: 'Move' },
              { value: 'rotate', icon: <Icon name="rotate" />, label: 'Rotate' },
              { value: 'scale', icon: <Icon name="scale" />, label: 'Scale' },
            ]}
          />
          {/* Independent toggles stand alone rather than share a tray: a tray
              says "pick one of these", and neither of these rules the other.
              Each is also an item of its own, so the fold takes them one at a
              time. */}
          <TextButton mode="toggle" icon={<Icon name="eye" />} active={guides} onChange={setGuides}>
            Guides
          </TextButton>
          <TextButton mode="toggle" icon={<Icon name="lock" />} active={locked} onChange={setLocked}>
            Lock
          </TextButton>
          {/* One more tray after them, so the fold has somewhere to go one step
              at a time rather than all at once. */}
          <Platter
            mode="single"
            label="Shading"
            value={shading}
            onChange={setShading}
            items={[
              { value: 'wire', text: 'Wire' },
              { value: 'solid', text: 'Solid' },
              { value: 'render', text: 'Render' },
            ]}
          />
        </Toolbar>
      </div>
      {/* Unwrapped, unlike the toggles elsewhere: a Slider draws its own label
          and value, so a Row around it would print the word twice. */}
      <Slider
        label="Bar width"
        value={width}
        min={30}
        max={100}
        step={1}
        onChange={setWidth}
        format={(v) => `${v}%`}
      />
    </div>
  );
}

export function ReadoutExample() {
  const [fps, setFps] = useState(60);
  return (
    <Panel title="Viewport">
      <Row label="Target">
        <Stepper value={fps} onChange={setFps} min={24} max={120} step={12} />
      </Row>
      {/* Accent is the value someone set; the plain capsules below are what the
          panel reports back off it. */}
      <Row label="Set to">
        <Readout label="FPS" value={fps.toFixed(0)} accent />
      </Row>
      <Row label="Frame budget">
        {/* `ms` stays lower case: it is the SI symbol for a millisecond, and
            "MS" would be a different thing entirely. */}
        <Readout label="ms" value={(1000 / fps).toFixed(2)} />
      </Row>
      <Row label="Resolution">
        <Readout value="1920×1080" />
      </Row>
    </Panel>
  );
}

/** Immutably move one entry of a list to another index — what `onReorder`
 *  expects you to do with the pair of indices it hands you. */
function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function ListExample() {
  const [stack, setStack] = useState<ListItem[]>([
    { id: 'bloom', label: 'Bloom', meta: '0.42' },
    { id: 'grade', label: 'Color grade', meta: 'ACES' },
    { id: 'grain', label: 'Film grain', meta: '0.08' },
    { id: 'vignette', label: 'Vignette', meta: '0.25' },
    { id: 'output', label: 'Output', meta: 'sRGB', disabled: true },
  ]);
  return (
    <Panel title="Render stack">
      <List
        label="Render stack"
        items={stack}
        reorderable
        onReorder={(from, to) => setStack((s) => move(s, from, to))}
      />
    </Panel>
  );
}

/* A render queue: the columns a desktop app actually shows, with the numbers in
   their own mono columns so they stay on the decimal point as they change. */
const SHOTS = [
  { id: 'sh010', shot: 'sh010_bloom', frames: 248, size: '1.4 GB', status: 'Done' },
  { id: 'sh020', shot: 'sh020_grade', frames: 1024, size: '6.2 GB', status: 'Rendering' },
  { id: 'sh030', shot: 'sh030_grain', frames: 96, size: '0.4 GB', status: 'Queued' },
  { id: 'sh040', shot: 'sh040_vignette', frames: 512, size: '2.8 GB', status: 'Queued' },
];

export function TableExample() {
  const [sort, setSort] = useState<TableSort | null>({ key: 'frames', direction: 'desc' });

  // The table reports the sort it wants and nothing else — ordering the rows is
  // the caller's, exactly as applying a List's onReorder is.
  const rows = [...SHOTS].sort((a, b) => {
    if (!sort) return 0;
    const [x, y] = sort.direction === 'asc' ? [a, b] : [b, a];
    const key = sort.key as keyof typeof a;
    return typeof x[key] === 'number' && typeof y[key] === 'number'
      ? (x[key] as number) - (y[key] as number)
      : String(x[key]).localeCompare(String(y[key]));
  });

  return (
    <Panel title="Render queue">
      <Table
        label="Render queue"
        sort={sort}
        onSortChange={setSort}
        columns={[
          { key: 'shot', header: 'Shot', sortable: true },
          { key: 'frames', header: 'Frames', numeric: true, sortable: true, width: '88px' },
          { key: 'size', header: 'Size', numeric: true, width: '88px' },
          { key: 'status', header: 'Status', sortable: true, width: '104px' },
        ]}
        rows={rows}
        empty="Nothing queued"
      />
    </Panel>
  );
}

const insertAt = (list: TreeNode[], index: number, node: TreeNode) => {
  const out = list.slice();
  out.splice(index, 0, node);
  return out;
};

/** Apply what `onMove` describes: lift the node out of wherever it was, then
 *  drop it back in under its new parent. The two halves are why `index` counts
 *  siblings with the node already removed. */
function applyMove(nodes: TreeNode[], { id, parentId, index }: TreeMove): TreeNode[] {
  let moved: TreeNode | undefined;
  const lift = (list: TreeNode[]): TreeNode[] =>
    list.flatMap((n) => {
      if (n.id === id) {
        moved = n;
        return [];
      }
      return [n.children ? { ...n, children: lift(n.children) } : n];
    });
  const drop = (list: TreeNode[], under: string | null): TreeNode[] => {
    if (under === null) return insertAt(list, index, moved!);
    return list.map((n) => {
      if (n.id === under) return { ...n, children: insertAt(n.children ?? [], index, moved!) };
      return n.children ? { ...n, children: drop(n.children, under) } : n;
    });
  };
  const rest = lift(nodes);
  return moved ? drop(rest, parentId) : nodes;
}

const SCENE: TreeNode[] = [
  { id: 'camera', label: 'Camera', meta: '35mm' },
  {
    id: 'rig',
    label: 'Character rig',
    children: [
      {
        id: 'spine',
        label: 'Spine',
        children: [
          { id: 'head', label: 'Head', meta: 'mesh' },
          { id: 'arm-l', label: 'Arm.L', meta: 'mesh' },
        ],
      },
      { id: 'ik', label: 'IK targets', meta: '4' },
    ],
  },
  {
    id: 'lights',
    label: 'Lights',
    children: [
      { id: 'key', label: 'Key', meta: '900W' },
      { id: 'fill', label: 'Fill', meta: '200W' },
    ],
  },
  { id: 'world', label: 'World', meta: 'HDRI', disabled: true },
];

/** Flip one node's `disabled` flag wherever it sits in the tree. */
const toggleLock = (nodes: TreeNode[], id: string): TreeNode[] =>
  nodes.map((n) => {
    if (n.id === id) return { ...n, disabled: !n.disabled };
    return n.children ? { ...n, children: toggleLock(n.children, id) } : n;
  });

/** Find one node wherever it sits in the tree. */
const findNode = (nodes: TreeNode[], id: string): TreeNode | undefined => {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = n.children && findNode(n.children, id);
    if (hit) return hit;
  }
  return undefined;
};

export function TreeExample() {
  const [scene, setScene] = useState<TreeNode[]>(SCENE);
  // The node whose ⋯ was pressed, and the element that press came from. One
  // piece of state, because a menu with no node is not up.
  const [more, setMore] = useState<{ id: string; anchor: HTMLElement } | null>(null);

  return (
    <Panel title="Outliner">
      <Tree
        label="Scene"
        items={scene}
        defaultExpanded={['rig', 'spine', 'lights']}
        reorderable
        onMove={(m) => setScene((s) => applyMove(s, m))}
        // What the ⋯ is for. The tree reports the press and the element it came
        // from — the button under the pointer, or the row when the press came
        // from the keyboard — and the menu opens off that.
        onMore={(id, anchor) => setMore({ id, anchor })}
      />
      {/* End-aligned, so a menu opened from a button on the row's right edge
          opens back across the plate rather than off it. */}
      <Menu
        open={more != null}
        onClose={() => setMore(null)}
        anchor={more?.anchor ?? null}
        align="end"
        label="Node options"
        items={[
          { id: 'lock', label: 'Locked', checked: !!(more && findNode(scene, more.id)?.disabled) },
          { separator: true },
          { id: 'rename', label: 'Rename…', shortcut: '⏎', disabled: true },
        ]}
        onSelect={(cmd) => {
          if (cmd === 'lock' && more) setScene((s) => toggleLock(s, more.id));
        }}
      />
    </Panel>
  );
}

/** The overlays the View menu ticks. Every one carries an icon *and* a tick, so
 *  both leading columns stay uniform down the menu — a menu where only some
 *  commands have an icon starts its labels on two different rules. */
const OVERLAYS = [
  { id: 'grid', label: 'Grid', icon: PLUS },
  { id: 'guides', label: 'Guides', icon: MOVE },
  { id: 'safe', label: 'Safe area', icon: SCALE },
];

export function MenuExample() {
  // Where the right-click landed. The point *is* the open state — a context menu
  // that has nowhere to be is not up — so there is no second flag to keep in
  // step with it.
  const [at, setAt] = useState<PopoverPoint | null>(null);
  const [view, setView] = useState(false);
  const [shown, setShown] = useState<string[]>(['grid', 'safe']);
  const [pinned, setPinned] = useState(false);
  const [last, setLast] = useState('—');
  // The button itself is the anchor: both buttons forward a ref to their
  // `<button>` for exactly this.
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div className="doc-stack" style={{ width: '100%' }}>
      <div className="plate-capsule">
        <Toolbar end={<Readout label="Chose" value={last} />}>
          {/* The trigger's half of the contract: what it opens, and whether that
              is up. The menu can't say either — it never sees this button. */}
          <TextButton
            ref={trigger}
            icon={CHECK}
            active={view}
            aria-haspopup="menu"
            aria-expanded={view}
            onClick={() => setView((o) => !o)}
          >
            View
          </TextButton>
        </Toolbar>
      </div>

      {/* A scrap of stage to press on. Right-click is the whole point of the
          point anchor: the menu opens with its corner at the cursor, and near
          the bottom of the window it opens upward instead. */}
      <div
        className="doc-stage"
        style={{
          height: 180,
          display: 'grid',
          placeItems: 'center',
          font: 'var(--type-ui)',
          color: 'var(--ctl-hint)',
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setAt({ x: e.clientX, y: e.clientY });
        }}
      >
        Right-click the stage
      </div>

      <Menu
        open={at != null}
        onClose={() => setAt(null)}
        anchor={at}
        label="Stage"
        items={[
          { id: 'frame', label: 'Frame selection', shortcut: 'F' },
          { id: 'duplicate', label: 'Duplicate', shortcut: '⌘D' },
          /* One checkable command gives the whole menu a tick column, which is
             what keeps these labels on one rule. */
          { id: 'pin', label: 'Pin to view', checked: pinned },
          { separator: true },
          { id: 'reset', label: 'Reset stage', shortcut: '⌥R' },
          { id: 'delete', label: 'Delete', shortcut: '⌫', disabled: true },
        ]}
        onSelect={(id) => {
          if (id === 'pin') setPinned((p) => !p);
          setLast(id);
        }}
      />

      {/* A menu of checkboxes: the point is to set several at once, so choosing
          one leaves it up. Hung off the button's end so it opens under the
          toolbar rather than out into the page. */}
      <Menu
        open={view}
        onClose={() => setView(false)}
        anchor={trigger}
        label="Overlays"
        closeOnSelect={false}
        items={OVERLAYS.map((o) => ({ ...o, checked: shown.includes(o.id) }))}
        onSelect={(id) => {
          setShown((s) => (s.includes(id) ? s.filter((o) => o !== id) : [...s, id]));
          setLast(id);
        }}
      />
    </div>
  );
}

export function PopoverExample() {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<PopoverSide>('bottom');
  const [exposure, setExposure] = useState(0.4);
  const [auto, setAuto] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <Panel title="Camera">
      <Row label="Exposure">
        {/* `dialog` rather than `menu`: what this one opens is a couple of
            controls, not a list of commands. */}
        <TextButton
          ref={trigger}
          icon={PLUS}
          active={open}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          Adjust
        </TextButton>
      </Row>
      <Select
        label="Opens toward"
        value={side}
        onChange={(v) => setSide(v as PopoverSide)}
        options={['top', 'right', 'bottom', 'left']}
      />

      {/* Rendered inside the plate, which clips (`.panel { overflow: hidden }`)
          — and the surface is in the top layer, so it hangs off the button and
          out over the page regardless. Pick a side with no room and watch it
          flip to the other one. */}
      <Popover open={open} onClose={() => setOpen(false)} anchor={trigger} side={side} align="center">
        {/* The surface takes no role of its own: what floats says what it is. */}
        <div
          role="group"
          aria-label="Exposure"
          style={{ display: 'flex', flexDirection: 'column', width: 220 }}
        >
          <Slider
            label="EV"
            value={exposure}
            min={-3}
            max={3}
            step={0.1}
            onChange={setExposure}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
          />
          <Toggle label="Auto" checked={auto} onChange={setAuto} />
        </div>
      </Popover>
    </Panel>
  );
}

/** Immutably set one field of a numeric vector. */
const withAxis = (v: number[], axis: number, next: number) =>
  v.map((n, i) => (i === axis ? next : n));

export function VectorExample() {
  const [uv, setUv] = useState<number[]>([0.5, 0.5]);
  const [color, setColor] = useState<number[]>([80, 200, 120]);
  const [rot, setRot] = useState<number[]>([0, 0, 0, 1]);
  return (
    <Panel title="Vectors">
      {/* The GLSL type names stay lower case — `vec3` is how the language
          spells it — and only the English half takes a capital. */}
      <Row label="vec2 · UV">
        <Vector
          value={uv}
          label="UV"
          fieldLabels={['U', 'V']}
          min={0}
          max={1}
          step={0.01}
          onChange={(axis, v) => setUv((p) => withAxis(p, axis, v))}
        />
      </Row>
      <Row label="vec3 · Color">
        <Vector
          value={color}
          colorMode
          label="Color"
          step={1}
          min={0}
          max={255}
          onChange={(axis, v) => setColor((c) => withAxis(c, axis, v))}
        />
      </Row>
      <Row label="vec4 · Rotation">
        <Vector
          value={rot}
          label="Rotation"
          step={0.01}
          onChange={(axis, v) => setRot((r) => withAxis(r, axis, v))}
        />
      </Row>
    </Panel>
  );
}

export function ColorPickerExample() {
  const [tint, setTint] = useState('#50c878');
  const [fog, setFog] = useState('#8a94a6');
  const [color, setColor] = useState<number[]>([80, 200, 120]);
  return (
    <Panel title="Material">
      <ColorPicker label="Tint" value={tint} onChange={setTint} />
      <ColorPicker label="Fog" value={fog} onChange={setFog} />
      {/* The field it folds up from, for comparison: same width, same paint. */}
      <Row label="vec3 · Color">
        <Vector
          value={color}
          colorMode
          label="Color"
          step={1}
          min={0}
          max={255}
          onChange={(axis, v) => setColor((c) => withAxis(c, axis, v))}
        />
      </Row>
    </Panel>
  );
}

/** The steps the example's fake boot walks through, with how far along each
 *  one leaves the progress bar. */
const BOOT_STEPS: [string, number][] = [
  ['Reading preferences\u2026', 0.2],
  ['Loading fonts\u2026', 0.45],
  ['Initializing plug-ins\u2026', 0.75],
  ['Restoring workspace\u2026', 1],
];

const PALETTE_COMMANDS: Command[] = [
  { id: 'new', label: 'New project', group: 'File', icon: <Icon name="sparkle" />, shortcut: '\u2318N' },
  { id: 'open', label: 'Open project\u2026', group: 'File', icon: <Icon name="pen" />, shortcut: '\u2318O' },
  { id: 'export', label: 'Export movie\u2026', group: 'File', icon: <Icon name="export" />, shortcut: '\u21e7\u2318E', keywords: ['render', 'save'] },
  { id: 'undo', label: 'Undo', group: 'Edit', icon: <Icon name="undo" />, shortcut: '\u2318Z' },
  { id: 'duplicate', label: 'Duplicate layer', group: 'Edit', icon: <Icon name="circles" />, shortcut: '\u2318D', keywords: ['copy'] },
  { id: 'delete', label: 'Delete layer', group: 'Edit', icon: <Icon name="trash" />, shortcut: '\u232b', keywords: ['remove'] },
  { id: 'play', label: 'Play from start', group: 'Playback', icon: <Icon name="play" />, shortcut: '\u21e7Space' },
  { id: 'loop', label: 'Loop work area', group: 'Playback', icon: <Icon name="loop" /> },
  { id: 'zoom', label: 'Zoom to fit', group: 'View', icon: <Icon name="zoom-in" />, shortcut: '\u21e71' },
  { id: 'inspector', label: 'Show inspector', group: 'View', icon: <Icon name="eye" />, shortcut: '\u2318I' },
  { id: 'lock', label: 'Lock all layers', group: 'View', icon: <Icon name="lock" />, disabled: true },
];

/** The example opens the palette inside a framed stage, and binds \u2318K (or
 *  Ctrl+K) while the page is up — the binding is the app's job, so it lives
 *  here rather than in the component. Arrives open, so there's something to
 *  see. */
export function CommandPaletteExample() {
  const [open, setOpen] = useState(true);
  const [ran, setRan] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const label = PALETTE_COMMANDS.find((c) => c.id === ran)?.label;

  return (
    <Panel title="Commands">
      <Row label="Palette">
        <TextButton onClick={() => setOpen(true)} disabled={open}>
          Open ⌘K
        </TextButton>
      </Row>
      <div className="doc-splash-stage">
        <p className="doc-splash-behind">{label ? `\u201c${label}\u201d ran.` : 'Press \u2318K to open.'}</p>
        <CommandPalette
          open={open}
          onClose={() => setOpen(false)}
          commands={PALETTE_COMMANDS}
          onSelect={setRan}
          placeholder="Search commands…"
          contained
        />
      </div>
    </Panel>
  );
}

/** The example plays the Pillotalk Studio landing page — centered mark and
 *  title, a candy-stripe bar while it boots, then capsule choices — inside a
 *  framed stage of its own, so it never covers the docs page. */
export function SplashScreenExample() {
  const [open, setOpen] = useState(true);
  const [landing, setLanding] = useState(true);
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const ready = step >= BOOT_STEPS.length;

  // A stand-in for an app's real startup: walk the steps on a timer, then
  // either wait on the choices or let the splash go.
  useEffect(() => {
    if (!open) return;
    if (ready) {
      if (landing) return;
      const t = setTimeout(() => {
        setChosen(null);
        setOpen(false);
      }, 600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setStep((s) => s + 1), 650);
    return () => clearTimeout(t);
  }, [open, step, ready, landing]);

  const launch = () => {
    setStep(0);
    setChosen(null);
    setOpen(true);
  };
  const choose = (label: string) => () => {
    setChosen(label);
    setOpen(false);
  };
  const [status, progress] = BOOT_STEPS[Math.min(step, BOOT_STEPS.length - 1)];

  const actions: SplashAction[] = [
    { icon: SPLASH_ICONS.resume, label: 'Continue', description: 'Pick up the last session where you left it.', onClick: choose('Continue') },
    { icon: SPLASH_ICONS.template, label: 'Start with template', description: 'A sample project with everything wired up.', onClick: choose('Start with template') },
    { icon: SPLASH_ICONS.scratch, label: 'Start from scratch', description: 'An empty workspace with the defaults.', onClick: choose('Start from scratch') },
    { icon: SPLASH_ICONS.open, label: 'Open project', description: 'A project saved from a prior session.', onClick: choose('Open project') },
  ];

  return (
    <Panel title="Startup">
      <Toggle checked={landing} onChange={setLanding} label="Landing page" hint="Off fades out once loaded" />
      <Row label="Splash">
        <TextButton onClick={launch} disabled={open}>
          Launch
        </TextButton>
      </Row>
      <div className="doc-splash-stage">
        <p className="doc-splash-behind">{chosen ? `\u201c${chosen}\u201d chosen.` : 'The app, loaded.'}</p>
        <SplashScreen
          open={open}
          contained
          fullscreen
          centered
          logo={SPLASH_MARK}
          title="Workbench"
          status={status}
          progress={progress}
          actions={landing && ready ? actions : undefined}
          actionStyle="capsule"
        />
      </div>
    </Panel>
  );
}

/** The example plays Pillotalk Studio's docked inspector — a headerless plate
 *  that scales out of a circle pinned to the stage's corner, the circle turning
 *  to a close button while it's open — inside a framed stage of its own. */
export function DockPanelExample() {
  const [collapsed, setCollapsed] = useState(false);
  const [weight, setWeight] = useState(48);
  const [tracking, setTracking] = useState(0);
  const [lsb, setLsb] = useState(40);
  const [rsb, setRsb] = useState(40);
  return (
    <div className="doc-dock-stage">
      <p className="doc-splash-behind">The stage.</p>
      <div className="doc-dock-column">
        <DockPanel
          title="Inspector"
          icon={<Icon name="dial" size={24} />}
          width={280}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
        >
          <Section title="Font">
            <Slider label="Weight" value={weight} min={8} max={120} step={1} onChange={setWeight} />
            <Stepper label="Tracking" value={tracking} min={-200} max={400} step={10} onChange={setTracking} />
          </Section>
          <Section title="Glyph">
            <Stepper label="Left" value={lsb} min={-200} max={400} step={10} onChange={setLsb} />
            <Stepper label="Right" value={rsb} min={-200} max={400} step={10} onChange={setRsb} />
          </Section>
        </DockPanel>
      </div>
    </div>
  );
}

type DotProp = 'x' | 'y' | 'size';
const DOT_GROUP: TimelineGroup<DotProp> = { id: 'dot', name: 'Dot', props: ['x', 'y', 'size'] };
const DOT_LABELS: Record<DotProp, string> = { x: 'Position X', y: 'Position Y', size: 'Size' };

/** The example animates a dot: its inspector's controls are keyable rows, and
 *  the dock under the stage shows and retimes their keys. Arrives with a few
 *  keys already set, so the lanes and the graph have something in them. */
export function TimelineExample() {
  const [base, setBase] = useState<Record<DotProp, number>>({ x: 50, y: 50, size: 48 });
  const baseRef = useRef(base);
  baseRef.current = base;
  const [timeline] = useState(() => {
    const tl = createTimeline<DotProp>({ fps: 30, duration: 4, groupOf: () => DOT_GROUP.id, label: (p) => DOT_LABELS[p] });
    tl.replace({
      duration: 4,
      tracks: {
        x: [
          { t: 0, v: 15, ease: 'ease' },
          { t: 2, v: 85, ease: 'ease' },
          { t: 4, v: 15 },
        ],
        size: [
          { t: 0, v: 32, ease: 'ease' },
          { t: 1, v: 72, ease: 'ease' },
          { t: 2, v: 32 },
        ],
      },
    });
    // Bound as it is made, so the first render already reads the base values.
    tl.bind({
      get: (p) => baseRef.current[p],
      set: (p, v) => setBase((b) => (baseRef.current = { ...b, [p]: Math.round(v) })),
    });
    return tl;
  });
  useEffect(() => () => timeline.dispose(), [timeline]);

  const { tracks } = timeline.anim.use().doc;
  const time = timeline.transport.useSelect((s) => s.time);
  const at = useMemo(
    () => (p: DotProp) => timeline.valueAt(p, time),
    // valueAt reads the base and the tracks: re-derive when either moves.
    [timeline, time, tracks, base],
  );
  const row = (p: DotProp, min: number, max: number) => (
    <KeyRow timeline={timeline} prop={p}>
      <Slider label={DOT_LABELS[p]} value={Math.round(at(p))} min={min} max={max} step={1} onChange={(v) => timeline.setValue(p, v)} />
    </KeyRow>
  );

  return (
    <div className="doc-timeline-stage">
      <div className="doc-timeline-view">
        <span
          className="doc-timeline-dot"
          style={{ left: `${at('x')}%`, top: `${at('y')}%`, width: at('size'), height: at('size') }}
        />
        <div className="doc-dock-column">
          <DockPanel title="Inspector" icon={<Icon name="dial" size={24} />} width={260} defaultCollapsed={false}>
            <Section title="Dot">
              {row('x', 0, 100)}
              {row('y', 0, 100)}
              {row('size', 8, 120)}
            </Section>
          </DockPanel>
        </div>
      </div>
      <TimelineDock timeline={timeline} groups={[DOT_GROUP]} defaultCollapsed={false} />
    </div>
  );
}

export function TimelineGuide() {
  return (
    <>
      <section className="doc-section">
        <h2>Wiring one up</h2>
        <p className="doc-prose">
          The dock draws a timeline it is handed. <code>createTimeline</code> makes
          one &mdash; a clock, the keyframe document and its undo history &mdash;
          over channels you name. A channel with no track reads its static value,
          which stays in your own state: <code>bind</code> tells the timeline how
          to read and write it, so an edit to an unanimated setting lands where it
          always did.
        </p>
        <Code lang="tsx">{`type Prop = 'x' | 'y' | 'opacity';

const timeline = createTimeline<Prop>({
  fps: 30,
  duration: 10,
  groupOf: () => 'layer',          // what mute and lock act on
  label: (p) => LABELS[p],         // the lane's name
  storageKey: 'my-app:anim',       // optional: keep keys across reloads
});

// Once, wherever your document lives:
useEffect(() => timeline.bind({
  get: (p) => docRef.current[p],
  set: (p, v) => setDoc((d) => ({ ...d, [p]: v })),
}), []);`}</Code>
      </section>
      <section className="doc-section">
        <h2>Keyable controls</h2>
        <p className="doc-prose">
          Wrap an inspector control in <code>KeyRow</code> and it grows the gutter:
          the circle animates the setting, the diamond keys the frame under the
          playhead. Edits go through <code>timeline.setValue</code>, which keys an
          armed channel and moves a static one&rsquo;s value. Read values back with{' '}
          <code>valueAt</code> at the playhead, subscribing to the playhead only
          when something is animated, so a still document doesn&rsquo;t redraw
          while it&rsquo;s scrubbed.
        </p>
        <Code lang="tsx">{`const time = timeline.transport.useSelect((s) => s.time);

<KeyRow timeline={timeline} prop="opacity">
  <Slider
    label="Opacity"
    value={timeline.valueAt('opacity', time)}
    min={0} max={100} step={1}
    onChange={(v) => timeline.setValue('opacity', v)}
  />
</KeyRow>

<TimelineDock timeline={timeline} groups={[{ id: 'layer', name: 'Layer', props: ['x', 'y', 'opacity'] }]} />`}</Code>
        <p className="doc-prose">
          The dock binds no keys of its own beyond Delete for a selected key and
          Escape to cancel a retime: Space to play, &#8984;Z to undo, are the
          app&rsquo;s to bind &mdash; to <code>timeline.toggle</code> and{' '}
          <code>timeline.undo</code>, or to history of its own. Put the dock at the
          foot of a flex column under the stage; it keeps its own height and the
          stage takes the rest.
        </p>
      </section>
      <section className="doc-section">
        <h2>Working the dock</h2>
        <p className="doc-prose">
          Drag the seeker to scrub, and drag the work area&rsquo;s dashed edges to
          set what plays and what Loop repeats. &#8984;-scroll or pinch on the
          seeker zooms in time, never the rows. The zoom readout in its corner
          fits the whole timeline again, as a double-click does. Names, on the
          bar, folds the channel names away so the lanes get the dock&rsquo;s
          whole width. Once the lanes outgrow the dock they scroll under the
          ruler, which stays at the top with the playhead&rsquo;s head on it.
        </p>
        <p className="doc-prose">
          The dock takes every touch on the seeker, so a finger never starts a
          page pan under it. A tap jumps the playhead and a double-tap fits the
          view. A sideways drag scrubs, and an up-or-down swipe scrolls the lanes,
          which keep moving after you let go. Two fingers zoom and pan in time.
          Keys, handles and the work area&rsquo;s edges reach out to a
          fingertip&rsquo;s width, and on a narrow screen the keys are drawn
          larger. None of this needs styles of your own: the hit areas ship in{' '}
          <code>styles.css</code>.
        </p>
      </section>
    </>
  );
}

/** Pillotalk's mark treatment: a rounded tile with a soft drop and an edge
 *  highlight (demo.css). */
const SPLASH_MARK = (
  <span className="doc-splash-mark">
    <svg viewBox="0 0 88 88" aria-hidden="true">
      <rect width="88" height="88" fill="var(--ctl-on-track)" />
      <rect x="22" y="26" width="44" height="11" rx="5.5" fill="var(--ctl-accent)" />
      <rect x="22" y="51" width="26" height="11" rx="5.5" fill="var(--ctl-accent)" opacity="0.7" />
    </svg>
  </span>
);

/** Two plates side by side: a plain one with a header, and a collapsible one
 *  whose −/+ folds the body away while the plate keeps its width. */
export function PanelExample() {
  const [exposure, setExposure] = useState(0.4);
  const [grain, setGrain] = useState(true);
  const [fps, setFps] = useState(24);
  const [loop, setLoop] = useState(false);
  return (
    <div className="doc-panel-pair">
      <Panel title="Look" width={260}>
        <Slider label="Exposure" value={exposure} min={-2} max={2} step={0.1} onChange={setExposure} />
        <Toggle checked={grain} onChange={setGrain} label="Film grain" />
      </Panel>
      <Panel title="Playback" width={260} collapsible>
        <Stepper label="Frame rate" value={fps} min={12} max={60} step={6} onChange={setFps} />
        <Toggle checked={loop} onChange={setLoop} label="Loop" />
      </Panel>
    </div>
  );
}

export function SectionExample() {
  const [focus, setFocus] = useState(42);
  const [gain, setGain] = useState(0.6);
  const [snap, setSnap] = useState(true);
  return (
    <Panel title="Inspector">
      <Section title="Camera">
        <Slider label="Focus" value={focus} min={0} max={100} step={1} onChange={setFocus} />
        <Toggle checked={snap} onChange={setSnap} label="Snap" />
      </Section>
      <Section title="Advanced" defaultOpen={false}>
        <Slider label="Gain" value={gain} min={0} max={1} step={0.01} onChange={setGain} />
      </Section>
    </Panel>
  );
}

/** What a menu needs from the thing that opens it — the one part of the
 *  arrangement neither `Menu` nor `Popover` can see from where they stand. */
export function MenuGuide() {
  return (
    <>
      <section className="doc-section">
        <h2>Opening one</h2>
        <p className="doc-prose">
          A menu is controlled, like every other state here: you hold{' '}
          <code>open</code>, and the menu asks to be closed. What it hangs off is
          either an element or a point, and which of the two you reach for is
          decided by the gesture rather than by taste &mdash; a button press has
          an element, a right-click has only the place it happened.
        </p>
        <Code lang="tsx">{`const [at, setAt] = useState<PopoverPoint | null>(null);

<div onContextMenu={(e) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }); }}>
  …
</div>
<Menu
  open={at != null}
  onClose={() => setAt(null)}
  anchor={at}
  items={[{ id: 'duplicate', shortcut: '⌘D' }, { separator: true }, { id: 'delete' }]}
  onSelect={run}
/>`}</Code>
        <p className="doc-prose">
          The point <em>is</em> the open state there, so there is no second flag
          to keep in step with it. A button-anchored menu takes a ref instead
          &mdash; <code>IconButton</code> and <code>TextButton</code> both forward
          one to their <code>&lt;button&gt;</code>. Any element will do, since the
          menu only ever measures it, so a box of your own around something else
          works the same way.
        </p>
        <Code lang="tsx">{`const trigger = useRef<HTMLButtonElement>(null);

<TextButton
  ref={trigger}
  aria-haspopup="menu"
  aria-expanded={open}
  onClick={() => setOpen((o) => !o)}
>
  View
</TextButton>
<Menu open={open} onClose={() => setOpen(false)} anchor={trigger} … />`}</Code>
        <p className="doc-prose">
          Pressing the anchor doesn&rsquo;t count as pressing outside, which is
          what lets that button close the menu it opened rather than dismissing
          and reopening it a moment apart.
        </p>
      </section>
      <section className="doc-section">
        <h2>The trigger&rsquo;s half</h2>
        <p className="doc-prose">
          <code>aria-haspopup</code> and <code>aria-expanded</code> belong on the
          control that opens the menu &mdash; a control the menu never sees, so
          neither is something it could set for you. Both buttons take them:{' '}
          <code>&quot;menu&quot;</code> for a list of commands,{' '}
          <code>&quot;dialog&quot;</code> for a <code>Popover</code> holding a
          form. Without them a screen reader announces a plain button and never
          says the menu is open.
        </p>
        <p className="doc-prose">
          A menu on a <code>Tree</code> row&rsquo;s <code>⋯</code> needs nothing
          extra: <code>onMore</code> reports the node&rsquo;s <code>id</code>{' '}
          <em>and</em> the element the press came from &mdash; the button under
          the pointer, or the row itself when the press came from the keyboard,
          where the ⋯ is not what was aimed at and is not even on screen yet. The
          example on the <a href="#/tree">Tree</a> page is exactly that,
          end-aligned so it opens back across the plate &mdash; and the ⋯ stays
          drawn for as long as its menu is up, which is the anchor mark described
          on the <a href="#/popover">Popover</a> page.
        </p>
      </section>
      <section className="doc-section">
        <h2>Keyboard</h2>
        <p className="doc-prose">
          The ARIA menu pattern. The menu takes focus when it opens, arrows move
          between commands and wrap at the ends, Home and End jump to them, and
          Enter or Space chooses &mdash; the commands are real buttons, so that
          part is the platform&rsquo;s. Escape dismisses. Tab also dismisses, and
          lets the focus carry on out: a menu is not somewhere to tab{' '}
          <em>through</em>. Disabled commands are stepped over rather than landed
          on, and focus returns to whatever had it when the menu opened &mdash;
          unless the press that dismissed the menu has already given focus to
          something else, which is an answer, not something to undo.
        </p>
        <p className="doc-prose">
          Submenus are deliberately absent. Nesting one surface&rsquo;s dismissal
          inside another&rsquo;s is a different problem from this one, and a flat
          menu with a <code>separator</code> is usually the better answer anyway.
        </p>
      </section>
    </>
  );
}

/** Why the surface floats the way it does — the part that is easy to get wrong
 *  by hand, and the reason this is a component at all. */
export function PopoverGuide() {
  return (
    <>
      <section className="doc-section">
        <h2>Why it floats free</h2>
        <p className="doc-prose">
          Where the browser has a top layer, the surface is put in it. That is not
          a flourish: <code>Panel</code> clips its plate (
          <code>overflow: hidden</code>, so the body can fold away) and{' '}
          <code>Table</code> puts its rows in a scroller, so a menu opened on
          anything inside either would otherwise be cut off at the plate&rsquo;s
          edge or hidden behind the next stacking context. In the top layer
          nothing can clip it and nothing can paint over it.
        </p>
        <p className="doc-prose">
          It gets there without a portal, which matters for more than tidiness:
          the surface stays where you rendered it in the tree, so a{' '}
          <code>data-mono</code> subtree&rsquo;s tokens still reach it, the press
          that opened it is still inside it, and focus moves in and out of it in
          document order. A portal to <code>document.body</code> would have left
          all three behind. Browsers with no Popover API fall back to{' '}
          <code>position: fixed</code> at <code>--z-overlay</code> &mdash; the
          same placement, one stacking context lower.
        </p>
      </section>
      <section className="doc-section">
        <h2>Staying on screen</h2>
        <p className="doc-prose">
          <code>side</code> and <code>align</code> are a preference, not an
          instruction. The surface flips to the opposite side when the side you
          asked for cannot hold it and the other one has more room, then slides
          along the cross axis until it is back inside the window &mdash; the
          least movement that puts it on screen. What is left over
          it reports rather than fixes: the room it landed with becomes a cap on
          its own size, so a menu taller than the space below it scrolls inside
          that space instead of running off the bottom of the window.
        </p>
        <p className="doc-prose">
          An anchor is re-measured after every render and on scroll and resize, so
          a surface hung off a row keeps up with it while the list scrolls under
          the pointer.
        </p>
      </section>
      <section className="doc-section">
        <h2>What it leaves to you</h2>
        <p className="doc-prose">
          The surface has no <code>role</code> and no name. A menu, a non-modal
          dialog and a tooltip are three different sets of semantics, and a
          surface that guessed at one of them would be wrong two thirds of the
          time &mdash; so the content brings its own, the way <code>Menu</code>{' '}
          puts <code>role=&quot;menu&quot;</code> inside it. Focus is not trapped
          either: this is a popover, not a modal, and the page behind it stays
          live until a press out there dismisses it.
        </p>
        <p className="doc-prose">
          What it does do for the trigger is mark it: the anchor carries{' '}
          <code>data-pp-anchored</code> for as long as the surface is up. That is
          what keeps a <code>Tree</code> row&rsquo;s <code>⋯</code> &mdash; drawn
          only while the row is hovered &mdash; on screen once its menu has taken
          the focus away from the row, instead of fading out and leaving the menu
          hanging off nothing. Any trigger of your own that appears on hover can
          key off the same attribute:
        </p>
        <Code lang="css">{`.my-row-action { opacity: 0; }
.my-row:hover .my-row-action,
.my-row-action[data-pp-anchored] { opacity: 1; }`}</Code>
        <p className="doc-prose">
          A data attribute rather than <code>aria-expanded</code>, which is the
          trigger&rsquo;s own claim about itself &mdash; a surface has no business
          putting words in its mouth. This one is CSS state, and it says only what
          is true from where the surface stands: something is anchored here right
          now.
        </p>
      </section>
    </>
  );
}
