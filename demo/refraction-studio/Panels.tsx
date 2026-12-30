import { ColorPicker, KeyRow, Section, Select, Slider, Stepper, TextButton, Toggle } from '../../src';
import { METABALL_CHANNELS, metaballProp, channelOf, type AnimProp, type MetaballField } from './channels';
import { FRAME_PRESETS, isPicture, MAX_METABALLS, type BgKind, type FillBlend, type FillStyle, type GlassSource, type HighlightStyle, type Project, type ShadowBlend } from './model';
import { timeline } from './timeline';

/** The two plates' contents. `shown` is the document at the playhead; `edit`
 *  changes a field that can't be keyed, and keyable ones go through the timeline. */
type Edit = (patch: Partial<Project>) => void;

function Channel({ prop, value, range, format }: { prop: AnimProp; value: number; range?: [number, number]; format?: (v: number) => string }) {
  const c = channelOf(prop);
  return (
    <KeyRow prop={prop} timeline={timeline}>
      <Slider
        label={c.label}
        value={value}
        min={range?.[0] ?? c.min}
        max={range?.[1] ?? c.max}
        step={c.step}
        format={format ?? c.format}
        onChange={(v) => timeline.setValue(prop, v)}
      />
    </KeyRow>
  );
}

const BG_KINDS: { value: BgKind; label: string }[] = [
  { value: 'stripes', label: 'Stripes' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
];

const GLASS_SOURCES: { value: GlassSource; label: string }[] = [
  { value: 'metaballs', label: 'Metaballs' },
  { value: 'matte', label: 'Matte' },
  { value: 'both', label: 'Both, merged' },
];

const SHADOW_BLEND_ITEMS: { value: ShadowBlend; label: string }[] = [
  { value: 'multiply', label: 'Multiply' },
  { value: 'colorBurn', label: 'Color burn' },
  { value: 'linearBurn', label: 'Linear burn' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'softLight', label: 'Soft light' },
];

const HIGHLIGHT_STYLES: { value: HighlightStyle; label: string }[] = [
  { value: 'reflection', label: 'Reflection' },
  { value: 'rounded', label: 'Rounded' },
];

const FILL_BLEND_ITEMS: { value: FillBlend; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'softLight', label: 'Soft light' },
  { value: 'hardLight', label: 'Hard light' },
  { value: 'colorDodge', label: 'Color dodge' },
  { value: 'colorBurn', label: 'Color burn' },
  { value: 'linearBurn', label: 'Linear burn' },
  { value: 'difference', label: 'Difference' },
];

const FILL_STYLE_ITEMS: { value: FillStyle; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'linear', label: 'Linear gradient' },
  { value: 'radial', label: 'Radial gradient' },
  { value: 'edge', label: 'Edge gradient' },
];

/** Changing the background's fill. A picture starts upright and just covering the frame (360
 *  is its 100%), not at the pattern's tilt — unless those are animated. */
export function fillPatch(from: BgKind, bgKind: BgKind): Partial<Project> {
  const { tracks } = timeline.anim.get().doc;
  const upright = isPicture(bgKind) && !isPicture(from);
  return {
    bgKind,
    ...(upright && !tracks.bgAngle && { bgAngle: 0 }),
    ...(upright && !tracks.bgScale && { bgScale: 360 }),
  };
}

export function CompositionPanel({
  shown,
  selected,
  hasImage,
  imageNote,
  clipName,
  clipNote,
  clipBusy,
  edit,
  onPick,
  onAdd,
  onImage,
  onVideo,
  fileBusy,
  onOpen,
  onSave,
  onExportVideo,
  videoProgress,
  onHome,
  lockView,
  onLockView,
}: {
  shown: Project;
  selected: string | null;
  hasImage: boolean;
  imageNote: string;
  clipName: string;
  clipNote: string;
  clipBusy: boolean;
  edit: Edit;
  onPick: (id: string) => void;
  onAdd: () => void;
  onImage: () => void;
  onVideo: () => void;
  /** A file is being read or written, so the document can't be. */
  fileBusy: boolean;
  onOpen: () => void;
  onSave: () => void;
  onExportVideo: () => void;
  /** How far an MP4 export has got (0–1), or null when none is running. */
  videoProgress: number | null;
  /** Back to the start screen, which can pick the work up again. */
  onHome: () => void;
  /** The camera is held centred on the composition, zoomed to fit. */
  lockView: boolean;
  onLockView: (locked: boolean) => void;
}) {
  const frame = FRAME_PRESETS.find((f) => f.width === shown.width && f.height === shown.height);
  const image = shown.bgKind === 'image';
  const grid = shown.bgKind === 'grid';
  const picture = isPicture(shown.bgKind);
  return (
    <>
      <Section title="Metaballs">
        <div className="st-outline" role="listbox" aria-label="Metaballs">
          {shown.metaballs.map((b) => (
            <button
              key={b.id}
              type="button"
              role="option"
              aria-selected={b.id === selected}
              className="st-outline-row"
              data-selected={b.id === selected || undefined}
              onClick={() => onPick(b.id)}
            >
              <span className="st-outline-name">{b.name}</span>
              <span className="st-outline-meta">{METABALL_CHANNELS.r.format(b.r)}</span>
            </button>
          ))}
        </div>
        <div className="st-actions">
          <TextButton label="Add a metaball" onClick={onAdd} disabled={shown.metaballs.length >= MAX_METABALLS}>
            Add metaball
          </TextButton>
        </div>
      </Section>
      <Section title="Background">
        <Select label="Fill" value={shown.bgKind} options={BG_KINDS} onChange={(v) => edit(fillPatch(shown.bgKind, v as BgKind))} />
        {image ? (
          <>
            <div className="st-actions">
              <TextButton label="Choose a background image" onClick={onImage}>
                {hasImage ? 'Replace image…' : 'Choose image…'}
              </TextButton>
            </div>
            {imageNote && <p className="st-hint">{imageNote}</p>}
          </>
        ) : shown.bgKind === 'video' ? (
          <>
            <div className="st-actions">
              <TextButton label="Choose a background video" onClick={onVideo} disabled={clipBusy}>
                {clipName ? 'Replace video…' : 'Choose video…'}
              </TextButton>
            </div>
            <p className="st-hint" role="status">
              {clipNote || clipName || 'Plays with the timeline, and repeats to fill it.'}
            </p>
          </>
        ) : (
          (grid ? shown.bgColors.slice(0, 2) : shown.bgColors).map((c, i) => (
            <ColorPicker
              key={i}
              label={grid ? ['Fill color', 'Stroke color'][i] : `Color ${i + 1}`}
              value={c}
              onChange={(v) => edit({ bgColors: shown.bgColors.map((old, j) => (j === i ? v : old)) })}
            />
          ))
        )}
        <Channel prop="bgScale" value={shown.bgScale} format={picture ? (v) => `${Math.round((v / 360) * 100)}%` : undefined} />
        {grid && <Channel prop="bgLine" value={shown.bgLine} />}
        <Channel prop="bgAngle" value={shown.bgAngle} />
        {!picture && <Channel prop="bgShift" value={shown.bgShift} />}
      </Section>
      <Section title="Around the glass">
        <Channel prop="bgBlur" value={shown.bgBlur} />
        <Channel prop="bgDim" value={shown.bgDim} />
        <p className="st-hint">Through the glass, the background stays sharp and bright.</p>
      </Section>
      <Section title="Frame">
        <Select
          label="Size"
          value={frame?.label ?? ''}
          options={FRAME_PRESETS.map((f) => ({ value: f.label, label: `${f.label} ${f.width}×${f.height}` }))}
          onChange={(label) => {
            const f = FRAME_PRESETS.find((f) => f.label === label);
            if (f) edit({ width: f.width, height: f.height });
          }}
        />
        <Toggle label="Lock camera" hint="Fitted to the room the open panels leave" checked={lockView} onChange={onLockView} />
      </Section>
      <Section title="Document">
        <div className="st-actions">
          <TextButton label="Open document" onClick={onOpen} disabled={fileBusy}>
            Open…
          </TextButton>
          <TextButton label="Save document" onClick={onSave} disabled={fileBusy}>
            Save
          </TextButton>
          <TextButton label="Export MP4" onClick={onExportVideo} disabled={fileBusy || videoProgress !== null}>
            {videoProgress !== null ? `Exporting MP4… ${Math.round(videoProgress * 100)}%` : 'Export MP4…'}
          </TextButton>
          <TextButton label="Main Menu" onClick={onHome} disabled={fileBusy}>
            Main Menu
          </TextButton>
        </div>
      </Section>
    </>
  );
}

export function GlassPanel({
  shown,
  selected,
  matteName,
  matteFrames,
  matteNote,
  matteBusy,
  edit,
  onDelete,
  onMatte,
}: {
  shown: Project;
  selected: string | null;
  edit: Edit;
  onDelete: (id: string) => void;
  /** The matte's file name, or empty with none loaded. */
  matteName: string;
  /** How many frames the matte has: one for a still. */
  matteFrames: number;
  matteNote: string;
  matteBusy: boolean;
  onMatte: () => void;
}) {
  const metaball = shown.metaballs.find((b) => b.id === selected);
  const row = (field: MetaballField, range?: [number, number]) =>
    metaball && <Channel prop={metaballProp(field, metaball.id)} value={metaball[field]} range={range} />;
  return (
    <>
      {metaball && (
        <Section title={metaball.name}>
          {row('r')}
          {row('x', [-shown.width / 2, shown.width / 2])}
          {row('y', [-shown.height / 2, shown.height / 2])}
          {row('wander')}
          <div className="st-actions">
            <TextButton label={`Delete ${metaball.name}`} onClick={() => onDelete(metaball.id)}>
              Delete metaball
            </TextButton>
          </div>
        </Section>
      )}
      <Section title="Shape">
        <Select
          label="Glass from"
          value={shown.glassSource}
          options={GLASS_SOURCES}
          onChange={(v) => edit({ glassSource: v as GlassSource })}
        />
        {(shown.glassSource !== 'metaballs' || matteBusy || matteNote) && (
          <>
            <div className="st-actions">
              <TextButton label="Choose a matte" onClick={onMatte} disabled={matteBusy}>
                {matteName ? 'Replace matte…' : 'Choose matte…'}
              </TextButton>
            </div>
            <p className="st-hint" role="status">
              {matteNote || matteName || 'A black and white video or picture. White becomes glass.'}
            </p>
          </>
        )}
        {shown.glassSource !== 'metaballs' && matteName && (
          <>
            <Channel prop="matteScale" value={shown.matteScale} />
            <Channel prop="matteThreshold" value={shown.matteThreshold} />
            <Channel prop="matteSmooth" value={shown.matteSmooth} />
            <Toggle label="Invert" hint="Black becomes glass" checked={shown.matteInvert} onChange={(matteInvert) => edit({ matteInvert })} />
            {matteFrames > 1 && (
              <Stepper
                label="Loops"
                hint={shown.matteLoops > 0 ? 'Per timeline, stretched to fit' : 'At its own speed'}
                value={shown.matteLoops}
                step={1}
                min={0}
                max={12}
                format={(v) => (Math.round(v) > 0 ? `${Math.round(v)}×` : 'Own')}
                onChange={(v) => edit({ matteLoops: Math.round(v) })}
              />
            )}
          </>
        )}
      </Section>
      <Section title="Goo">
        <Channel prop="goo" value={shown.goo} />
        <Channel prop="drift" value={shown.drift} />
        <Channel prop="waveHeight" value={shown.waveHeight} />
        <Channel prop="waveLength" value={shown.waveLength} />
        <Stepper
          label="Cycles"
          hint="Per timeline, always loops"
          value={shown.cycles}
          step={1}
          min={1}
          max={12}
          format={(v) => `${Math.round(v)}×`}
          onChange={(v) => edit({ cycles: Math.round(v) })}
        />
      </Section>
      <Section title="Glass">
        <Channel prop="magnify" value={shown.magnify} />
        <Channel prop="ior" value={shown.ior} />
        <Channel prop="thickness" value={shown.thickness} />
        <Channel prop="bevel" value={shown.bevel} />
        <Channel prop="gap" value={shown.gap} />
        <Channel prop="dispersion" value={shown.dispersion} />
        <Channel prop="frost" value={shown.frost} />
      </Section>
      <Section title="Fill">
        <Select
          label="Fill style"
          value={shown.fillStyle}
          options={FILL_STYLE_ITEMS}
          onChange={(v) => edit({ fillStyle: v as FillStyle })}
        />
        {shown.fillStyle === 'solid' ? (
          <ColorPicker label="Fill color" value={shown.fillColor} onChange={(fillColor) => edit({ fillColor })} />
        ) : (
          <>
            <ColorPicker
              label={shown.fillStyle === 'linear' ? 'Start color' : 'Inner color'}
              value={shown.fillColor}
              onChange={(fillColor) => edit({ fillColor })}
            />
            <ColorPicker
              label={shown.fillStyle === 'linear' ? 'End color' : 'Outer color'}
              value={shown.fillColor2}
              onChange={(fillColor2) => edit({ fillColor2 })}
            />
          </>
        )}
        {shown.fillStyle === 'linear' && <Channel prop="fillAngle" value={shown.fillAngle} />}
        <Channel prop="fillAmount" value={shown.fillAmount} />
        <Select
          label="Fill blend"
          value={shown.fillBlend}
          options={FILL_BLEND_ITEMS}
          onChange={(v) => edit({ fillBlend: v as FillBlend })}
        />
      </Section>
      <Section title="Inner shadow">
        <ColorPicker label="Shadow color" value={shown.innerShadowColor} onChange={(innerShadowColor) => edit({ innerShadowColor })} />
        <Channel prop="innerShadow" value={shown.innerShadow} />
        <Channel prop="innerShadowBlur" value={shown.innerShadowBlur} />
        <Channel prop="innerShadowDistance" value={shown.innerShadowDistance} />
      </Section>
      <Section title="Stroke">
        <Channel prop="stroke" value={shown.stroke} />
        <ColorPicker label="Stroke color" value={shown.strokeColor} onChange={(strokeColor) => edit({ strokeColor })} />
        {shown.glassSource !== 'metaballs' && <Channel prop="strokeCorner" value={shown.strokeCorner} />}
        <Channel prop="strokeTaper" value={shown.strokeTaper} />
        <Channel prop="strokeLength" value={shown.strokeLength} />
        <div className="st-actions">
          <TextButton
            label="Shuffle the random taper"
            onClick={() => edit({ strokeSeed: 1 + Math.floor(Math.random() * 1e6) })}
            disabled={!shown.stroke || !shown.strokeTaper}
          >
            Shuffle taper
          </TextButton>
        </div>
      </Section>
      <Section title="Highlight">
        <Select
          label="Highlight style"
          value={shown.highlightStyle}
          options={HIGHLIGHT_STYLES}
          onChange={(v) => edit({ highlightStyle: v as HighlightStyle })}
        />
        <Channel prop="highlight" value={shown.highlight} />
        {shown.highlightStyle === 'rounded' && (
          <>
            <ColorPicker label="Highlight color" value={shown.highlightColor} onChange={(highlightColor) => edit({ highlightColor })} />
            <Channel prop="highlightWidth" value={shown.highlightWidth} />
            <Channel prop="highlightInset" value={shown.highlightInset} />
            <Channel prop="highlightLength" value={shown.highlightLength} />
          </>
        )}
      </Section>
      <Section title="Light">
        <ColorPicker label="Tint color" value={shown.tint} onChange={(tint) => edit({ tint })} />
        <Channel prop="tintAmount" value={shown.tintAmount} />
        <Channel prop="lightAngle" value={shown.lightAngle} />
        <Channel prop="shadow" value={shown.shadow} />
        <Channel prop="shadowDistance" value={shown.shadowDistance} />
        <Select
          label="Shadow blend"
          value={shown.shadowBlend}
          options={SHADOW_BLEND_ITEMS}
          onChange={(v) => edit({ shadowBlend: v as ShadowBlend })}
        />
      </Section>
    </>
  );
}
