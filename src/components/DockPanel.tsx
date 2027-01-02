import { type CSSProperties, type ReactNode, forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Panel } from './Panel';
import { cx } from './util';

export interface DockPanelProps {
  /** What the plate is called. The circle is labelled "Show …" / "Hide …"
   *  by it. */
  title: string;
  /** What the circle shows while the plate is closed — an inline SVG or an
   *  `<Icon size={24}>`. */
  icon: ReactNode;
  /** The plate's open width, which its content is laid out at. */
  width?: number | string;
  /** Closed state (controlled). Pair with `onCollapsedChange`; omit for
   *  uncontrolled behavior via `defaultCollapsed`. */
  collapsed?: boolean;
  /** Start closed (uncontrolled). */
  defaultCollapsed?: boolean;
  /** Called with the next state when the circle is pressed. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Which side the circle and plate hang from: `'end'` for a dock in the
   *  right-hand corner, `'start'` for the left. */
  align?: 'start' | 'end';
  /** Given, the open body is held to its parent's height less this (what
   *  else takes the column besides the circle) and scrolls inside, fading
   *  out where it's cut off. The parent wants a definite height — usually
   *  the absolutely positioned column the dock sits in. */
  reserve?: number;
  /** Open, sit at the foot of the parent as a bottom sheet no taller than
   *  half of it — a phone's layout, keeping what's above in view. The circle
   *  stays put, and the plate still scales out of it. Needs `reserve`. */
  sheet?: boolean;
  /** Extra class names on the dock (the circle and plate's wrapper). */
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/** The circle's close glyph: a plain cross in the plate's ink, where the
 *  `close` icon is a filled badge with the cross knocked out of it. */
const CLOSE = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </svg>
);

/** The panel body's bottom margin (panels.css). */
const BODY_MARGIN = 4;
/** The circle, and the gap between it and the plate it opens (--space-3). */
const ORB = 48;
const ORB_GAP = 12;
/** A bottom sheet's share of its parent at most. */
const SHEET_MAX = 0.5;

/**
 * A plate docked in a corner, opened from a circle holding its icon. The
 * circle stays pinned whether or not the plate is open: open, the plate scales
 * out of it — headerless, under it — and the circle turns to a close button.
 * Closed, the plate is still laid out, so the room it takes is settled before
 * it opens, but it's scaled away and inert.
 *
 * It places nothing itself: put it in a column of your own, absolutely
 * positioned over the corner of the work.
 */
export const DockPanel = forwardRef<HTMLDivElement, DockPanelProps>(function DockPanel({
  title,
  icon,
  width = 320,
  collapsed: collapsedProp,
  defaultCollapsed = false,
  onCollapsedChange,
  align = 'end',
  reserve,
  sheet = false,
  className,
  style,
  children,
}: DockPanelProps, ref) {
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const collapsed = collapsedProp !== undefined ? collapsedProp : internalCollapsed;
  const slot = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [bodyRoom, setBodyRoom] = useState<number | null>(null);
  const [drop, setDrop] = useState(0);

  useImperativeHandle(ref, () => slot.current!, []);

  useLayoutEffect(() => {
    const column = slot.current?.parentElement;
    const panel = panelRef.current;
    const inner = panel?.querySelector<HTMLElement>('.panel-body-inner');
    if (reserve == null || !column || !panel || !inner) {
      setBodyRoom(null);
      setDrop(0);
      return;
    }
    const measure = () => {
      const top = ORB + ORB_GAP;
      // The plate's edge above and below the body: its border, or padding
      // standing in for one.
      const cs = getComputedStyle(panel);
      const edge = [cs.borderTopWidth, cs.borderBottomWidth, cs.paddingTop, cs.paddingBottom].reduce((n, v) => n + (parseFloat(v) || 0), 0) + BODY_MARGIN;
      const room = Math.max(0, (sheet ? column.clientHeight * SHEET_MAX : column.clientHeight - top - reserve) - edge);
      setBodyRoom(room);
      // How far below the circle the sheet's top lands: the parent's foot,
      // less the plate as it opens.
      setDrop(sheet ? Math.max(0, column.clientHeight - top - (edge + Math.min(inner.offsetHeight, room))) : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(column);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [reserve, sheet]);

  // Closed, the plate is scaled away but still laid out: keep it out of the
  // tab order and the accessibility tree.
  useLayoutEffect(() => {
    if (panelRef.current) panelRef.current.inert = collapsed;
  }, [collapsed]);

  const toggle = () => {
    if (collapsedProp === undefined) setInternalCollapsed(!collapsed);
    onCollapsedChange?.(!collapsed);
  };
  const label = collapsed ? `Show ${title}` : `Hide ${title}`;

  return (
    <div
      ref={slot}
      className={cx('pp-dock', align === 'start' && 'is-start', reserve != null && 'is-scrolling', !collapsed && 'is-open', className)}
      style={
        {
          ...(bodyRoom != null ? { '--pp-dock-body-room': `${bodyRoom}px` } : null),
          ...(drop ? { '--pp-dock-drop': `${drop}px` } : null),
          ...style,
        } as CSSProperties
      }
    >
      <button type="button" className="pp-dock-orb" aria-expanded={!collapsed} aria-label={label} title={label} onClick={toggle}>
        <span className="pp-dock-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="pp-dock-icon is-close" aria-hidden="true">
          {CLOSE}
        </span>
      </button>
      <Panel ref={panelRef} width={width}>
        {children}
      </Panel>
    </div>
  );
});
