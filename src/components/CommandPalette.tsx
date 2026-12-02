import { type KeyboardEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState, forwardRef } from 'react';
import { cx } from './util';

/** One thing the palette can run. */
export interface Command {
  /** Identifies the command — this is what `onSelect` reports. */
  id: string;
  /** What it's called, and the text a query is matched against. A string, not
   *  a node, because it is searched: the matched letters are drawn bold. */
  label: string;
  /** The heading it files under. Commands sharing one gather beneath it, in
   *  the order the headings first appear; commands without one come first,
   *  unheaded. */
  group?: string;
  /** Leading glyph — an inline SVG or an `<Icon>`. */
  icon?: ReactNode;
  /** Trailing keystroke, set in the mono face — `⌘S`. A hint, as in `Menu`:
   *  binding the key is the app's job. */
  shortcut?: ReactNode;
  /** Other words that should find it — "save" for Export, "delete" for Remove.
   *  Matched whole-word-or-substring, never drawn. */
  keywords?: string[];
  /** Shown, but dimmed and out of reach of the arrows and Enter. */
  disabled?: boolean;
}

export interface CommandPaletteProps {
  /** Whether the palette is up (fully controlled). */
  open: boolean;
  /** Called when the palette asks to close — Escape, a press on the scrim, or a
   *  command being run. */
  onClose: () => void;
  /** Everything it can run, in the order to list them when nothing is typed. */
  commands: Command[];
  /** Called with the run command's `id`. The palette closes itself after. */
  onSelect: (id: string) => void;
  /** Placeholder in the search field. */
  placeholder?: string;
  /** What the list says when nothing matches. */
  emptyLabel?: ReactNode;
  /** Accessible name for the dialog and its list. */
  label?: string;
  /** Fills the nearest positioned ancestor instead of the window, so the
   *  palette can open inside a frame without covering the page. */
  contained?: boolean;
  /** Extra class names on the sheet. */
  className?: string;
}

/** How well `query` finds `text`, and which of its letters did the finding —
 *  or null for no match at all.
 *
 *  A run of the query's letters, unbroken, beats the same letters scattered:
 *  at the very start best, then at the start of a word, then anywhere. Failing
 *  that, the letters in order with gaps between — "nwp" finds "New project" —
 *  scored down by how far apart they had to reach. Case is ignored. */
export function matchCommand(query: string, text: string): { score: number; hits: number[] } | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, hits: [] };
  const t = text.toLowerCase();

  const at = t.indexOf(q);
  if (at >= 0) {
    const wordStart = at === 0 || /[\s\-_/.]/.test(t[at - 1]);
    const score = (at === 0 ? 100 : wordStart ? 80 : 60) - at * 0.1;
    return { score, hits: Array.from({ length: q.length }, (_, i) => at + i) };
  }

  const hits: number[] = [];
  let from = 0;
  for (const ch of q) {
    if (ch === ' ') continue;
    const i = t.indexOf(ch, from);
    if (i < 0) return null;
    hits.push(i);
    from = i + 1;
  }
  const spread = hits[hits.length - 1] - hits[0] - (hits.length - 1);
  return { score: 40 - spread, hits };
}

/** A command as listed: where it matched, and how well. */
interface Shown {
  command: Command;
  score: number;
  hits: number[];
}

/** The commands a query keeps, gathered under their headings — the best-scoring
 *  heading first once something is typed, and the best match first inside
 *  each. With no query it is just `commands`, grouped, in the given order. */
function filter(commands: Command[], query: string): { group?: string; items: Shown[] }[] {
  const typed = query.trim() !== '';
  const groups = new Map<string | undefined, Shown[]>();
  for (const command of commands) {
    let m = matchCommand(query, command.label);
    // The keywords can find a command, but they are never drawn, so a hit there
    // ranks under any hit on the label and lights no letters.
    if (!m && command.keywords?.some((k) => matchCommand(query, k))) m = { score: 10, hits: [] };
    if (!m) continue;
    const list = groups.get(command.group) ?? [];
    list.push({ command, ...m });
    groups.set(command.group, list);
  }
  const out = [...groups].map(([group, items]) => ({
    group,
    items: typed ? [...items].sort((a, b) => b.score - a.score) : items,
  }));
  if (typed) out.sort((a, b) => b.items[0].score - a.items[0].score);
  return out;
}

/** The label with its matched letters wrapped in `<mark>`, run by run. */
function highlight(label: string, hits: number[]): ReactNode {
  if (!hits.length) return label;
  const lit = new Set(hits);
  const parts: ReactNode[] = [];
  let run = '';
  let on = lit.has(0);
  for (let i = 0; i <= label.length; i++) {
    const now = i < label.length && lit.has(i);
    if (i === label.length || now !== on) {
      if (run) parts.push(on ? <mark key={i}>{run}</mark> : run);
      run = '';
      on = now;
    }
    if (i < label.length) run += label[i];
  }
  return parts;
}

/* The search field's glyph. Drawn here rather than added to the kit's set:
   it is the field's own furniture, not an icon a control would reach for. */
const SEARCH = (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/**
 * The ⌘K sheet: a search field over every command the app has, narrowing as
 * you type, run with Enter.
 *
 * It opens over a scrim near the top of the window and holds the focus in its
 * field the whole time — the list is never focused, only pointed at. That is
 * the ARIA combobox pattern: the field owns a listbox and names the row under
 * the highlight with `aria-activedescendant`, so typing never stops while the
 * arrows walk the results. ↑ / ↓ move and wrap, skipping disabled commands;
 * Enter runs; Escape, or a press on the scrim, closes; Tab goes nowhere,
 * because the dialog is modal. Focus returns to wherever it came from.
 *
 * Matching is loose: the letters in order find a command, an unbroken run of
 * them ranks higher, and a run at the start of the label or of a word ranks
 * highest. Matched letters are drawn bold. Commands file under `group`
 * headings, and `keywords` find a command by words its label doesn't use.
 *
 * Opening it is the app's job, like every key binding here — listen for ⌘K
 * and flip `open`.
 */
export const CommandPalette = forwardRef<HTMLDivElement, CommandPaletteProps>(function CommandPalette({
  open,
  onClose,
  commands,
  onSelect,
  placeholder = 'Type a command…',
  emptyLabel = 'No matching commands',
  label = 'Command palette',
  contained = false,
  className,
}: CommandPaletteProps, ref) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optionId = (i: number) => `${baseId}-opt-${i}`;

  const groups = useMemo(() => filter(commands, query), [commands, query]);
  /** Every listed command, in reading order — what the arrows step through and
   *  what `active` indexes. */
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const firstPickable = flat.findIndex((s) => !s.command.disabled);

  // Each opening starts clean: an empty query, the top row lit, the focus in
  // the field. What had the focus before gets it back on the way out.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    setQuery('');
    input.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [open]);

  // A new query re-lights the best match.
  useEffect(() => {
    setActive(Math.max(firstPickable, 0));
  }, [query, firstPickable]);

  // The lit row stays in view as the arrows walk past the list's edge.
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const step = (dir: 1 | -1) => {
    const n = flat.length;
    for (let i = 1; i <= n; i++) {
      const next = (((active + dir * i) % n) + n) % n;
      if (!flat[next].command.disabled) {
        setActive(next);
        return;
      }
    }
  };

  const run = (s: Shown | undefined) => {
    if (!s || s.command.disabled) return;
    onSelect(s.command.id);
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        step(1);
        break;
      case 'ArrowUp':
        step(-1);
        break;
      case 'Enter':
        run(flat[active]);
        break;
      case 'Escape':
        onClose();
        break;
      case 'Tab':
        // Modal: nowhere else to go, so the focus stays in the field.
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  // Numbered across groups, so `data-index` and the option ids line up with
  // `flat` however the headings break the list.
  let index = 0;
  const hasActive = flat[active] && !flat[active].command.disabled;

  return (
    <div
      className={cx('pp-palette-layer', contained && 'is-contained')}
      // A press on the scrim, not one that started inside the sheet and was
      // dragged out (a text selection overshooting the field).
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className={cx('pp-palette', className)} role="dialog" aria-modal="true" aria-label={label}>
        <label className="pp-palette-search">
          {SEARCH}
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={hasActive ? optionId(active) : undefined}
            aria-label={label}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>

        <div ref={list} id={listId} className="pp-palette-list" role="listbox" aria-label={label}>
          {flat.length === 0 && <div className="pp-palette-empty">{emptyLabel}</div>}
          {groups.map((g) => {
            const headId = `${baseId}-g-${g.group ?? ''}`;
            return (
              <div
                key={g.group ?? ''}
                role="group"
                className="pp-palette-group"
                aria-labelledby={g.group ? headId : undefined}
              >
                {g.group && (
                  <div id={headId} className="pp-palette-heading" role="presentation">
                    {g.group}
                  </div>
                )}
                {g.items.map((s) => {
                  const i = index++;
                  const { command } = s;
                  return (
                    <div
                      key={command.id}
                      id={optionId(i)}
                      data-index={i}
                      role="option"
                      aria-selected={i === active}
                      aria-disabled={command.disabled || undefined}
                      className="pp-palette-item"
                      data-active={(i === active && !command.disabled) || undefined}
                      // Move, not enter: a list scrolled by the arrows slides
                      // rows under a still pointer, and that shouldn't steal
                      // the highlight back.
                      onMouseMove={() => !command.disabled && i !== active && setActive(i)}
                      // Keep the focus in the field.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => run(s)}
                    >
                      {command.icon && <span className="pp-palette-icon">{command.icon}</span>}
                      <span className="pp-palette-label">{highlight(command.label, s.hits)}</span>
                      {command.shortcut != null && <span className="pp-palette-shortcut">{command.shortcut}</span>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="pp-palette-foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Run</span>
          <span><kbd>esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
});
