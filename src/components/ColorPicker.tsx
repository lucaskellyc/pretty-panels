import { type CSSProperties, type ReactNode, useId, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { ControlRow } from './ControlRow';
import { Popover } from './Popover';
import { Vector } from './Vector';
import { clamp, cx } from './util';

export interface ColorPickerProps {
  /** The color as `#rrggbb`. A three-digit `#rgb` is read too; what comes
   *  back through `onChange` is always the six-digit lower-case form. */
  value: string;
  onChange: (hex: string) => void;
  /** Bold row label. */
  label?: ReactNode;
  /** Secondary hint line under the label. */
  hint?: ReactNode;
  disabled?: boolean;
}

/** Hue in degrees [0, 360), saturation and value in [0, 1]. */
interface Hsv {
  h: number;
  s: number;
  v: number;
}
type Rgb = [number, number, number];

/** `#rgb` or `#rrggbb`, hash optional — `null` for anything else. */
function parseHex(text: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!m) return null;
  const d = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)) as Rgb;
}

const toHex = (rgb: Rgb) => '#' + rgb.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('');

function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return [f(5), f(3), f(1)];
}

/** `keep` supplies the hue (and saturation) a color doesn't carry: a grey has
 *  no hue and black has neither, and without it scrubbing the brightness to
 *  zero would throw the hue back to red. */
function rgbToHsv([r, g, b]: Rgb, keep?: Hsv): Hsv {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const d = max - Math.min(rn, gn, bn);
  let h = keep?.h ?? 0;
  if (d > 0) {
    h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  const s = max === 0 ? (keep?.s ?? 0) : d / max;
  return { h, s, v: max };
}

/** Same weights as the color `Vector`, so the capsule and its fields flip ink
 *  at the same point. */
const inkOn = ([r, g, b]: Rgb) => (0.299 * r + 0.587 * g + 0.114 * b > 140 ? '#000000' : '#FFFFFF');

/**
 * Hook up a pointer drag on a 2D area: `at` gets the pointer's position in it
 * as fractions of its width and height, clamped to [0, 1], on the press and on
 * every move after it. Pointer capture keeps the moves coming once the cursor
 * leaves the area.
 */
function dragArea(at: (x: number, y: number) => void) {
  const report = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    at(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      report(e);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) report(e);
    },
  };
}

/**
 * The `.color-picker` control — a capsule painted with the color it holds and
 * set with its hex, the same way the color `Vector` paints its fields. It
 * opens a `Popover` with a saturation / brightness pad, a hue strip, the RGB
 * channels as a color `Vector`, and the hex as text.
 *
 * The picker works in HSV and keeps that state itself, because `#rrggbb`
 * loses the hue of a grey and the saturation of black: drag the brightness to
 * the bottom and back up, and it comes back the color it left as.
 *
 * Keyboard: on the pad the arrows move saturation (left / right) and brightness
 * (up / down) by 1%, on the hue strip by 1°; Shift makes either ten times
 * bigger. In the hex field Enter commits and Escape puts back what it opened on.
 */
export const ColorPicker = forwardRef<HTMLButtonElement, ColorPickerProps>(function ColorPicker({
  value,
  onChange,
  label,
  hint,
  disabled,
}: ColorPickerProps, ref) {
  const id = useId();
  const labelId = label != null ? `${id}-label` : undefined;
  const triggerId = `${id}-trigger`;
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current!, []);
  const [open, setOpen] = useState(false);

  const rgb = parseHex(value) ?? [0, 0, 0];
  const hex = toHex(rgb);

  // The HSV the picker is showing, and the value it was worked out from. A new
  // `value` from outside that this HSV doesn't already produce re-derives it —
  // in render, rather than in an effect, so the pad never paints a frame
  // behind — keeping the hue and saturation that the new color has no say in.
  const [hsv, setHsv] = useState<Hsv>(() => rgbToHsv(rgb));
  const [seen, setSeen] = useState(hex);
  if (seen !== hex) {
    setSeen(hex);
    if (toHex(hsvToRgb(hsv)) !== hex) setHsv(rgbToHsv(rgb, hsv));
  }

  const setFromHsv = (next: Hsv) => {
    setHsv(next);
    const out = toHex(hsvToRgb(next));
    setSeen(out);
    if (out !== hex) onChange(out);
  };
  const setFromRgb = (next: Rgb) => setFromHsv(rgbToHsv(next, hsv));

  /** The hex field's text while it's focused, held the way `Vector` holds its
   *  fields' — so it can be half a color on the way to one. */
  const [hexDraft, setHexDraft] = useState<{ start: string; text: string } | null>(null);
  const hexEscaped = useRef(false);

  const pad = dragArea((x, y) => setFromHsv({ ...hsv, s: x, v: 1 - y }));
  const hue = dragArea((x) => setFromHsv({ ...hsv, h: Math.min(x * 360, 359.999) }));

  const hueInk = toHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 }));
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const style = { '--pp-color': hex, '--pp-color-ink': inkOn(rgb), '--pp-color-hue': hueInk } as CSSProperties;

  return (
    <ControlRow label={label} hint={hint} labelId={labelId}>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        className={cx('color-picker', open && 'is-open')}
        style={style}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId ? `${labelId} ${triggerId}` : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {hex.toUpperCase()}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={trigger} side="bottom" align="end">
        <div
          className="color-picker-panel"
          style={style}
          role="group"
          aria-label={typeof label === 'string' ? label : 'Color'}
        >
          <div
            className="color-picker-pad"
            role="slider"
            tabIndex={0}
            aria-label="Saturation and brightness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hsv.v * 100)}
            aria-valuetext={`Saturation ${pct(hsv.s)}, brightness ${pct(hsv.v)}`}
            {...pad}
            onKeyDown={(e) => {
              const n = e.shiftKey ? 0.1 : 0.01;
              const d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, n], ArrowDown: [0, -n] }[e.key];
              if (!d) return;
              e.preventDefault();
              e.stopPropagation();
              setFromHsv({ ...hsv, s: clamp(hsv.s + d[0], 0, 1), v: clamp(hsv.v + d[1], 0, 1) });
            }}
          >
            <span className="color-picker-thumb" style={{ left: pct(hsv.s), top: pct(1 - hsv.v) }} />
          </div>
          <div
            className="color-picker-hue"
            role="slider"
            tabIndex={0}
            aria-label="Hue"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            aria-valuetext={`${Math.round(hsv.h)}°`}
            {...hue}
            onKeyDown={(e) => {
              const n = e.shiftKey ? 10 : 1;
              const d = { ArrowLeft: -n, ArrowDown: -n, ArrowRight: n, ArrowUp: n }[e.key];
              if (!d) return;
              e.preventDefault();
              e.stopPropagation();
              setFromHsv({ ...hsv, h: (hsv.h + d + 360) % 360 });
            }}
          >
            <span className="color-picker-thumb" style={{ left: `${(hsv.h / 360) * 100}%` }} />
          </div>
          <Vector
            value={rgb}
            colorMode
            label="RGB"
            step={1}
            min={0}
            max={255}
            onChange={(axis, v) => setFromRgb(rgb.map((c, i) => (i === axis ? v : c)) as Rgb)}
          />
          <input
            type="text"
            className="text-field color-picker-hex"
            aria-label="Hex"
            spellCheck={false}
            value={hexDraft ? hexDraft.text : hex.toUpperCase()}
            onFocus={(e) => {
              hexEscaped.current = false;
              setHexDraft({ start: hex, text: e.currentTarget.value });
            }}
            onChange={(e) => {
              const text = e.target.value;
              setHexDraft((d) => (d ? { ...d, text } : d));
              // Live only once it's a whole six digits: a three-digit `#abc` is
              // also the first half of `#abcdef`, and jumping to it mid-entry
              // would flash a color nobody asked for.
              const next = /^#?[0-9a-f]{6}$/i.test(text.trim()) ? parseHex(text) : null;
              if (next) setFromRgb(next);
            }}
            onBlur={(e) => {
              const text = e.currentTarget.value;
              setHexDraft(null);
              if (hexEscaped.current) {
                hexEscaped.current = false;
                return;
              }
              const next = parseHex(text);
              if (next) setFromRgb(next);
            }}
            onKeyDown={(e) => {
              // Keys are text here — see `Vector`.
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                const start = hexDraft && parseHex(hexDraft.start);
                if (start && hexDraft.start !== hex) setFromRgb(start);
                hexEscaped.current = true;
                e.currentTarget.blur();
              }
            }}
          />
        </div>
      </Popover>
    </ControlRow>
  );
});
