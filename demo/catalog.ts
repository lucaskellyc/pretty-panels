/* The docs catalog: the families, the page registry, and the grouping helper.

   Split out of `pages.tsx` on purpose. vite-plugin-react can only Fast Refresh a
   module whose runtime exports are *all* components; mixing this data in with
   the example components made `pages.tsx` unrefreshable, so every edit to it
   invalidated and fast-refreshed `App.tsx` instead. That preserves component
   state and does not re-run mount-time effects, which left `useHashSlug`'s
   `hashchange` listener closed over whichever `sidebarOrder` existed when the
   tab first loaded — so a page added mid-session read as index -1 and navigated
   with the home transition. Data here, components there, and the module that
   holds the examples can refresh in place. */

import type { FC } from 'react';
import {
  ColorPickerExample,
  DockPanelExample,
  GaugeExample,
  GaugeRowExample,
  IconButtonExample,
  IconExample,
  CommandPaletteExample,
  ListExample,
  MenuExample,
  MenuGuide,
  PanelExample,
  PlatterExample,
  PopoverExample,
  PopoverGuide,
  ProgressBarExample,
  RadioGroupExample,
  ReadoutExample,
  SectionExample,
  SelectExample,
  SliderExample,
  SplashScreenExample,
  StepperExample,
  TableExample,
  TabsExample,
  TextButtonExample,
  TextFieldExample,
  TimelineExample,
  TimelineGuide,
  ToggleExample,
  ToolbarExample,
  TreeExample,
  VectorExample,
} from './pages';

/** The headings the catalog and the sidebar file components under. Every part
 *  files by what it actually does rather than sitting in one long list, and
 *  both views label by family alone. Ordered by flow rather than by name: the
 *  small parts you touch or read come first, then the ones that hold other
 *  parts, then Blocks — app-level pieces built from the rest, each used
 *  once per app. Components inside a family stay alphabetical (bar a lead
 *  page, see FAMILY_LEADS), and this order is the order the sidebar renders. */
export const FAMILIES = [
  'Controls',
  'Inputs',
  'Display',
  'Collections',
  'Layout',
  'Surfaces',
  'Blocks',
] as const;
export type Family = (typeof FAMILIES)[number];

/** One row of a component's props table. */
export interface PropRow {
  name: string;
  type: string;
  /** The string values a prop also takes besides `type`, listed on a row of
   *  their own ("Options") rather than spelled into the type as a long union. */
  options?: string[];
  required?: boolean;
  default?: string;
  description: string;
}

/** A single documentation page: one component, one route. */
export interface DocPage {
  slug: string;
  name: string;
  /** Heading to file this page under. Required: the catalog and sidebar label
   *  by family alone, so a page without one would have nowhere to sit. */
  family: Family;
  summary: string;
  /** A self-contained, interactive demo of the component. Omit to hide the
   *  Example section on that page. */
  Example?: FC;
  /** Prose that belongs to this component and nowhere else — a setup recipe,
   *  a platform caveat. Rendered above the props table, and responsible for
   *  its own `.doc-section` wrappers so it can carry several headings. */
  Guide?: FC;
  props: PropRow[];
}

// ---- Page registry --------------------------------------------------------

export const pages: DocPage[] = [
  {
    slug: 'color-picker',
    name: 'Color Picker',
    family: 'Inputs',
    summary: 'The color Vector folded into one capsule: painted with the color and set with its hex, the width of the three RGB fields. Press it for a popover with a saturation / brightness pad, a hue strip, the RGB channels as a color Vector, and the hex as text. It works in HSV and keeps that itself, so a grey or black keeps the hue it had on the way there.',
    Example: ColorPickerExample,
    props: [
      { name: 'value', type: 'string', required: true, description: 'The color as #rrggbb. A three-digit #rgb is read too.' },
      { name: 'onChange', type: '(hex: string) => void', required: true, description: 'Called with the next color, always as six-digit lower-case #rrggbb.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the capsule and block opening.' },
      { name: 'ref', type: 'Ref<HTMLButtonElement>', description: 'Forwarded to the capsule button.' },
    ],
  },
  {
    slug: 'command-palette',
    name: 'Command Palette',
    family: 'Blocks',
    summary: 'The \u2318K sheet: a search field over every command the app has, narrowing as you type and run with Enter. It hangs near the top of the window over a scrim and keeps the focus in its field \u2014 the arrows walk the results without leaving it. Matching is loose, letters in order, with unbroken runs and word starts ranked first and the matched letters drawn bold. Commands file under group headings, and keywords find one by words its label doesn\u2019t use. Opening it is the app\u2019s job: listen for \u2318K and flip open.',
    Example: CommandPaletteExample,
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Whether the palette is up (fully controlled). Each opening starts with an empty query and the top command lit.' },
      { name: 'onClose', type: '() => void', required: true, description: 'Called when it asks to close \u2014 Escape, a press on the scrim, or a command being run. Focus goes back to where it came from.' },
      { name: 'commands', type: 'Command[]', required: true, description: 'Everything it can run, as { id, label, group, icon, shortcut, keywords, disabled }, in the order to list them when nothing is typed. Headings appear in the order their groups first do; ungrouped commands come first.' },
      { name: 'onSelect', type: '(id: string) => void', required: true, description: 'Called with the run command\u2019s id, by Enter or a click. The palette closes itself after.' },
      { name: 'placeholder', type: 'string', default: "'Type a command\u2026'", description: 'Placeholder in the search field.' },
      { name: 'emptyLabel', type: 'ReactNode', default: "'No matching commands'", description: 'What the list says when nothing matches.' },
      { name: 'label', type: 'string', default: "'Command palette'", description: 'Accessible name for the dialog, its field and its list.' },
      { name: 'contained', type: 'boolean', default: 'false', description: 'Fills the nearest positioned ancestor instead of the window, so the palette opens inside a frame without covering the page.' },
      { name: 'className', type: 'string', description: 'Extra class names on the sheet.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the sheet, the `role="dialog"` element. Null while closed.' },
    ],
  },
  {
    slug: 'dock-panel',
    name: 'Dock Panel',
    family: 'Surfaces',
    summary: 'A Panel docked in a corner, opened from a circle holding its icon. The circle stays pinned whether or not the plate is open: open, the plate scales out of it, headerless, and the circle turns to a close button. It places nothing itself; put it in an absolutely positioned column over the work, and only the circle and the open plate catch the pointer.',
    Example: DockPanelExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The plate’s body content.' },
      { name: 'title', type: 'string', required: true, description: 'What the plate is called. The circle is labelled “Show …” / “Hide …” by it.' },
      { name: 'icon', type: 'ReactNode', required: true, description: 'What the circle shows while the plate is closed — an inline SVG or an <Icon size={24}>.' },
      { name: 'width', type: 'number | string', default: '320', description: 'The plate’s open width, which its content is laid out at.' },
      { name: 'collapsed', type: 'boolean', description: 'Closed state (controlled). Pair with onCollapsedChange; omit to use defaultCollapsed.' },
      { name: 'defaultCollapsed', type: 'boolean', default: 'false', description: 'Start closed (uncontrolled).' },
      { name: 'onCollapsedChange', type: '(collapsed: boolean) => void', description: 'Called with the next state when the circle is pressed.' },
      { name: 'align', type: "'start' | 'end'", default: "'end'", description: 'Which side the circle and plate hang from: end for a dock in the right-hand corner, start for the left.' },
      { name: 'reserve', type: 'number', description: 'Given, the open body is held to its parent’s height less this and scrolls inside, fading out where it’s cut off. The parent wants a definite height.' },
      { name: 'sheet', type: 'boolean', default: 'false', description: 'Open, sit at the foot of the parent as a bottom sheet no taller than half of it — a phone’s layout. Needs reserve.' },
      { name: 'className', type: 'string', description: 'Extra class names on the dock (the circle and plate’s wrapper).' },
      { name: 'style', type: 'CSSProperties', description: 'Inline styles merged onto the dock. Set --pp-dock-rim to light the circle’s top edge.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the dock, the `.pp-dock` wrapper.' },
    ],
  },
  {
    slug: 'gauge',
    name: 'Gauge',
    family: 'Display',
    summary: 'A read-only 270° dial with a rounded fill, a tabular readout, and a caption. The range and the displayed number are independent, so 3.4-out-of-10 reads "3.4" on a 34%-full arc.',
    Example: GaugeExample,
    props: [
      { name: 'value', type: 'number', required: true, description: 'Current reading.' },
      { name: 'min', type: 'number', default: '0', description: 'Bottom of the swept range.' },
      { name: 'max', type: 'number', default: '100', description: 'Top of the swept range.' },
      { name: 'label', type: 'ReactNode', description: 'Caption under the dial.' },
      { name: 'format', type: '(v: number) => string', description: 'Format the number in the middle; the arc still fills from value.' },
      { name: 'accent', type: 'boolean', default: 'false', description: 'Paint the fill with the accent instead of the muted gauge fill.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the outer `.arc-gauge` wrapper.' },
    ],
  },
  {
    slug: 'gauge-row',
    name: 'Gauge Row',
    family: 'Layout',
    summary: 'The strip a set of Gauge dials sits in — spaced evenly across the plate and hung from a common top edge so their captions line up.',
    Example: GaugeRowExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The gauges — usually two to four Gauges.' },
      { name: 'className', type: 'string', description: 'Extra class names on the row.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the strip itself.' },
    ],
  },
  {
    slug: 'icon',
    name: 'Icon',
    family: 'Display',
    summary: "A glyph from the kit's own set, by name \u2014 the transport, tool and housekeeping marks a control panel keeps reaching for. Drawn solid so they read at 16px and inked in currentColor so a button's tier repaints them. One component and a string rather than an import per icon.",
    Example: IconExample,
    props: [
      { name: 'name', type: 'IconName', required: true, description: 'Which glyph. ICON_NAMES lists the set and IconName is their union, so a typo fails to compile and a picker can iterate them.' },
      { name: 'size', type: 'number | string', default: '16', description: 'Width and height, in px or any CSS length. Every glyph is drawn in a square frame, so one number sizes it.' },
      { name: 'label', type: 'string', description: 'Accessible name, for an icon that stands alone and means something — the one thing in a table cell. Left off, the icon is decorative and hidden from assistive tech, which is right beside a label or inside a button that already carries its own.' },
      { name: 'className', type: 'string', description: 'Extra class names on the svg.' },
      { name: 'style', type: 'CSSProperties', description: 'Inline styles on the svg — color, most often, since the ink is currentColor.' },
      { name: 'ref', type: 'Ref<SVGSVGElement>', description: 'Forwarded to the `<svg>`.' },
    ],
  },
  {
    slug: 'icon-button',
    name: 'Icon Button',
    family: 'Controls',
    summary: 'A round icon button on a panel-plate ground. Supply your own icon; the accent paints the primary action of a cluster, or — as a toggle — the on state.',
    Example: IconButtonExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The icon to render (e.g. an inline <svg>).' },
      { name: 'mode', type: "'standard' | 'toggle'", default: "'standard'", description: 'What the button is. standard is an action: it has no state, so nothing is announced as pressed, and it wears the quiet tier unless active marks it as the primary one. toggle is an on/off control: active is the state, onChange reports the press, aria-pressed says so, and on paints the accent.' },
      { name: 'onClick', type: '() => void', description: 'Click handler. Button mode only — a toggle reports through onChange.' },
      { name: 'active', type: 'boolean', default: 'false', description: 'Paint the accent. In standard mode that marks the primary action and nothing more; in toggle mode (where it is required) it is the on state.' },
      { name: 'onChange', type: '(active: boolean) => void', description: 'Toggle mode only (required there). Called with the state the press asks for — the opposite of active.' },
      { name: 'label', type: 'string', description: 'Accessible name + tooltip.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the button and block interaction.' },
      { name: 'ref', type: 'Ref<HTMLButtonElement>', description: 'Forwarded to the underlying button — what a Menu or Popover anchors to when this is the control that opens one.' },
      { name: 'aria-haspopup', type: 'boolean', options: ["'menu'", "'dialog'", "'listbox'", "'tree'", "'grid'"], description: 'Says this button opens a floating surface: menu for a Menu, dialog for a Popover holding a form. The surface cannot set it — it never sees the control that opened it.' },
      { name: 'aria-expanded', type: 'boolean', description: 'Whether the surface this button opens is currently up. Pair it with aria-haspopup; without it a screen reader announces a plain button and never says the menu is open.' },
      { name: 'className', type: 'string', description: 'Extra class names on the button.' },
    ],
  },
  {
    slug: 'list',
    name: 'List',
    family: 'Collections',
    summary: 'A stack of capsule rows — a leading icon, a label, and a mono readout pinned right. Turn on reorderable and each row grows a grip: drag it, or focus it and use the arrow keys.',
    Example: ListExample,
    props: [
      { name: 'items', type: '(string | ListItem)[]', required: true, description: 'The rows, top to bottom. A bare string is shorthand for { id: theString }; an object adds label, icon, meta and disabled.' },
      { name: 'reorderable', type: 'boolean', default: 'false', description: 'Give every enabled row a drag handle. Pair with onReorder.' },
      { name: 'onReorder', type: '(from: number, to: number) => void', description: 'Called once on drop, or on an arrow keypress, with the indices to move between. Applying it to items is yours.' },
      { name: 'label', type: 'string', description: "Accessible name for the list (the ul's aria-label)." },
      { name: 'className', type: 'string', description: 'Extra class names on the list.' },
      { name: 'ref', type: 'Ref<HTMLUListElement>', description: 'Forwarded to the `<ul>` that holds the rows.' },
    ],
  },
  {
    slug: 'menu',
    name: 'Menu',
    /* A list of commands, so it files with `List`, `Table` and `Tree` rather
       than with the surface it floats on. `Popover` is the surface of the pair: it hosts
       content of yours, and a menu hosts nothing — it takes items and renders
       them. */
    family: 'Collections',
    summary: "A Popover holding commands \u2014 the context menu, and the menu a \u22ef button opens. Capsule rows on a floating sheet, with an optional tick column, mono keystroke hints and the ARIA menu keyboard over them. It brings the surface's whole job with it: anchored to an element or to the point a right-click named, flipped and shifted to stay on screen, and dismissed by Escape, by Tab, or by a press outside it.",
    Example: MenuExample,
    Guide: MenuGuide,
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Whether the menu is up (fully controlled).' },
      { name: 'onClose', type: '() => void', required: true, description: 'Called when the menu asks to close \u2014 Escape, Tab, a press outside it, or a command being chosen.' },
      { name: 'anchor', type: 'RefObject<HTMLElement | null> | HTMLElement | PopoverPoint | null', required: true, description: "What the menu hangs off: an element, by ref or in the hand, or a viewport point \u2014 a right-click's clientX / clientY. A point keeps no gap from its anchor, so a context menu opens with its corner at the cursor. See Popover." },
      { name: 'items', type: 'MenuEntry[]', required: true, description: 'The commands, top to bottom. A bare string is shorthand for { id: theString }; an object adds label, icon, shortcut, checked and disabled, and { separator: true } fences off a run. One checkable command gives the whole menu a tick column; give every command an icon or none, since a mixed menu starts its labels on two different rules.' },
      { name: 'onSelect', type: '(id: string) => void', required: true, description: "Called with the chosen command's id, once its confirming blink has played (about 300ms; at once with closeOnSelect off or under reduced motion). One handler for the menu rather than one per item: what a menu does is a single switch, and splitting it across the items would hide half of it in the data." },
      { name: 'closeOnSelect', type: 'boolean', default: 'true', description: 'Whether choosing a command dismisses the menu, after a brief blink \u2014 which is what a menu is. Turn it off for a menu of checkboxes, where the point is to set several without reopening it each time \u2014 choices then land at once, with no blink.' },
      { name: 'side', type: "'top' | 'right' | 'bottom' | 'left'", default: "'bottom'", description: "Preferred edge of the anchor. Flips to the opposite one when the room isn't there." },
      { name: 'align', type: "'start' | 'center' | 'end'", default: "'start'", description: 'Which way the menu lines up along that edge. Shifts along it to stay on screen.' },
      { name: 'label', type: 'string', description: "Accessible name for the menu (the menu's aria-label)." },
      { name: 'className', type: 'string', description: "Extra class names on the column of commands \u2014 not on the surface under it, which is Popover's." },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the `role="menu"` surface inside the Popover — the element to measure or to look for focus in.' },
    ],
  },
  {
    slug: 'panel',
    name: 'Panel',
    family: 'Surfaces',
    summary: 'A static control-panel plate: the grey surface with an optional header bar and a padded body. Use it to group controls anywhere. Optionally folds its body away while keeping the plate width.',
    Example: PanelExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The panel body content.' },
      { name: 'title', type: 'ReactNode', description: 'Optional header bar. A string renders bold; pass a node for custom markup.' },
      { name: 'collapsible', type: 'boolean', default: 'false', description: "Show a header −/+ toggle that folds the plate's body away." },
      { name: 'collapsed', type: 'boolean', description: 'Collapsed state (controlled). Pair with onCollapsedChange; omit to use defaultCollapsed.' },
      { name: 'defaultCollapsed', type: 'boolean', default: 'false', description: 'Start collapsed (uncontrolled). Only meaningful with collapsible.' },
      { name: 'onCollapsedChange', type: '(collapsed: boolean) => void', description: 'Called with the next state when the collapse toggle is clicked.' },
      { name: 'width', type: 'number | string', default: '380px', description: 'Plate width. Unchanged while collapsed — only the body folds away.' },
      { name: 'className', type: 'string', description: 'Extra class names on the plate.' },
      { name: 'style', type: 'CSSProperties', description: 'Inline styles merged onto the plate.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the plate — the outer `.panel` div.' },
    ],
  },
  {
    slug: 'platter',
    name: 'Platter',
    family: 'Layout',
    summary: 'A capsule tray holding a row, column or grid of icon and text buttons, on the same quiet ground a standalone button sits on; a lit segment paints the accent. Two modes share the shape: multi for independent actions and toggles, single for one choice out of several.',
    Example: PlatterExample,
    props: [
      { name: 'items', type: 'PlatterItem[]', required: true, description: 'The segments. Each has an optional icon and/or text, plus disabled and an a11y label. A single tray identifies a segment by value; a multi tray gives each its own onClick and active.' },
      { name: 'mode', type: "'multi' | 'single'", default: "'multi'", description: 'What the tray is. multi holds independent actions — any number may be active, and the tray is a toolbar. single is one choice over real radio inputs: exactly one segment is lit, and the tray is a radiogroup.' },
      { name: 'value', type: 'string', description: "Single mode only (required there): the selected segment's value. Fully controlled." },
      { name: 'onChange', type: '(value: string) => void', description: "Single mode only (required there). Called with the newly selected segment's value." },
      { name: 'name', type: 'string', description: 'Single mode only. Shared name for the underlying radios. Generated when omitted — pass one only to join a wider native group.' },
      { name: 'orientation', type: "'horizontal' | 'vertical'", default: "'horizontal'", description: 'Lay the segments in a row or a column. Ignored when columns is set.' },
      { name: 'columns', type: 'number', description: 'Lay the segments in a grid this many columns wide, filled row by row \u2014 a toolbelt rather than a strip. Columns size to their widest segment, so icon-only tools stay square.' },
      { name: 'label', type: 'string', description: 'Accessible name for the group.' },
      { name: 'className', type: 'string', description: 'Extra class names on the tray.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the tray, the `role="toolbar"` or `role="radiogroup"` element.' },
    ],
  },
  {
    slug: 'popover',
    name: 'Popover',
    family: 'Surfaces',
    summary: "A surface that floats over the work, anchored to something in it \u2014 the mechanism Menu is built on, holding anything from a few controls to a form. It stays on screen, flipping and shifting as the room runs out. It sits in the browser's top layer without a portal, so nothing clips or covers it and your tokens and focus order still reach it. Escape or a press outside dismisses it.",
    Example: PopoverExample,
    Guide: PopoverGuide,
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Whether the surface is up (fully controlled, like every other state here).' },
      { name: 'onClose', type: '() => void', required: true, description: "Called when the surface asks to close \u2014 Escape, or a press anywhere outside it. A press on the anchor doesn't count, which is what lets the button that opened a popover be the one that closes it." },
      { name: 'anchor', type: 'RefObject<HTMLElement | null> | HTMLElement | PopoverPoint | null', required: true, description: "What the surface hangs off: an element, by ref or in the hand, or a viewport point \u2014 { x, y } from a right-click. The point is the context-menu case, not a convenience: a right-click has no element to open from, only the place it happened. A point keeps no gap from its anchor; an element is cleared by --pp-popover-gap." },
      { name: 'side', type: "'top' | 'right' | 'bottom' | 'left'", default: "'bottom'", description: "Preferred edge of the anchor. A preference, not an instruction: it flips to the opposite edge when this one cannot hold the surface and the other one has more room. The side actually used lands on the surface as data-side." },
      { name: 'align', type: "'start' | 'center' | 'end'", default: "'start'", description: "Which way the surface lines up along that edge \u2014 with the anchor's leading edge, its middle, or its trailing edge. It then shifts along the edge to stay inside the window, and keeps --pp-popover-inset off it." },
      { name: 'children', type: 'ReactNode', required: true, description: 'What floats. Bring the semantics with it: the surface takes no role and no name of its own, because a menu, a non-modal dialog and a tooltip want three different sets and a guess would be wrong two thirds of the time.' },
      { name: 'className', type: 'string', description: 'Extra class names on the surface. There is no style prop: where the surface sits is the placement\u2019s to write, and an inline left / top would only fight it.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the floating surface. Null while closed: the surface is not rendered then.' },
    ],
  },
  {
    slug: 'progress-bar',
    name: 'Progress Bar',
    family: 'Display',
    summary: 'A recessed capsule with a rounded fill, for load progress at a glance. Once the fill reaches the end it turns to running candy stripes, so a finished load reads as wrapping up rather than stalled at 100%. Omit value for an indeterminate bar.',
    Example: ProgressBarExample,
    props: [
      { name: 'value', type: 'number', description: 'How far along, 0\u20131. Omit for an indeterminate bar: full width, stripes running.' },
      { name: 'striped', type: 'boolean', description: 'Candy-stripe the fill. Unset, the stripes come on by themselves once the bar is full or indeterminate.' },
      { name: 'label', type: 'string', description: 'Accessible name, when nothing on screen labels the bar.' },
      { name: 'labelledBy', type: 'string', description: 'Id of the element that labels the bar, when something on screen does.' },
      { name: 'className', type: 'string', description: 'Extra class names on the track. Recolor it with --pp-progress-track and --pp-progress-fill.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the `role="progressbar"` capsule.' },
    ],
  },
  {
    slug: 'radio-group',
    name: 'Radio Group',
    family: 'Controls',
    summary: 'A row of dot-and-label choices over real radio inputs, so arrow-key roving and form semantics come from the platform. Reach for it over a Select when the options are few and short.',
    Example: RadioGroupExample,
    props: [
      { name: 'value', type: 'string', required: true, description: 'Currently selected value (controlled).' },
      { name: 'onChange', type: '(v: string) => void', required: true, description: 'Called with the newly selected value, once the menu\u2019s blink has played. Choosing the current value again does not call it.' },
      { name: 'options', type: '(string | RadioOption)[]', required: true, description: 'The choices. A bare string is shorthand for { value: theString }; an object adds label and disabled.' },
      { name: 'name', type: 'string', description: 'Shared name for the underlying radios. Generated when omitted — pass one only to join a wider native group.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Disable every choice in the group.' },
      { name: 'ref', type: 'Ref<HTMLSpanElement>', description: 'Forwarded to the `role="radiogroup"` span that holds the choices, not the row around it.' },
    ],
  },
  {
    slug: 'readout',
    name: 'Readout',
    family: 'Display',
    summary: 'A capsule that states a value and nothing else \u2014 no handler, no disabled state, nothing to touch. It hugs its content, and rests just off the plate rather than in a track, because a recessed track is the language of controls you aim at.',
    Example: ReadoutExample,
    props: [
      { name: 'value', type: 'ReactNode', required: true, description: 'The value on show. Set in the mono face with tabular figures, so a column of them stays aligned as the digits change.' },
      { name: 'label', type: 'ReactNode', description: 'Optional caption ahead of the value \u2014 "aperture f/2.8".' },
      { name: 'accent', type: 'boolean', default: 'false', description: 'Paint the capsule with the accent, the way Gauge accents its fill: a value someone set rather than one the panel is merely reporting.' },
      { name: 'className', type: 'string', description: 'Extra class names on the capsule.' },
      { name: 'ref', type: 'Ref<HTMLSpanElement>', description: 'Forwarded to the capsule.' },
    ],
  },
  {
    slug: 'section',
    name: 'Section',
    family: 'Layout',
    summary: 'A collapsible titled section: a bold header that folds its body with a smooth wipe. Nest these inside a Panel.',
    Example: SectionExample,
    props: [
      { name: 'title', type: 'string', required: true, description: 'Header label.' },
      { name: 'children', type: 'ReactNode', required: true, description: 'The section body content.' },
      { name: 'open', type: 'boolean', description: 'Open state (controlled). Pair with onOpenChange; omit to use defaultOpen.' },
      { name: 'defaultOpen', type: 'boolean', default: 'true', description: 'Start expanded (uncontrolled).' },
      { name: 'onOpenChange', type: '(open: boolean) => void', description: 'Called with the next state when the header is clicked.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the outer `.collapse-section` wrapper, head and body together.' },
    ],
  },
  {
    slug: 'select',
    name: 'Select',
    family: 'Controls',
    summary: 'A track capsule showing the current choice, which opens the choices as a Menu hung off it \u2014 the current one ticked, the way a platform popup button lists them. Drawn by the kit rather than the platform, so the list takes the theme too; choosing gets the menu\u2019s confirming blink before onChange fires.',
    Example: SelectExample,
    props: [
      { name: 'value', type: 'string', required: true, description: 'Currently selected value (controlled).' },
      { name: 'onChange', type: '(v: string) => void', required: true, description: 'Called with the newly selected value, once the menu\u2019s blink has played. Choosing the current value again does not call it.' },
      { name: 'options', type: '(string | SelectOption)[]', required: true, description: 'The choices. A bare string is shorthand for { value: theString }; an object adds label and disabled.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the capsule and block interaction.' },
      { name: 'ref', type: 'Ref<HTMLButtonElement>', description: 'Forwarded to the capsule, the button that opens the list — focus it to let the keyboard open the choices.' },
    ],
  },
  {
    slug: 'slider',
    name: 'Slider',
    family: 'Inputs',
    summary: 'Label + value + capsule track in one object. Drag sideways to nudge the value (Shift for fine), click or press Enter to type one, arrows to step. Set mode="absolute" for a seek bar that jumps to the pointer.',
    Example: SliderExample,
    props: [
      { name: 'label', type: 'string', required: true, description: 'Text shown on the left of the track.' },
      { name: 'value', type: 'number', required: true, description: 'Current value (fully controlled).' },
      { name: 'min', type: 'number', required: true, description: 'Lowest value.' },
      { name: 'max', type: 'number', required: true, description: 'Highest value.' },
      { name: 'step', type: 'number', required: true, description: 'Increment / snap grid.' },
      { name: 'onChange', type: '(v: number) => void', required: true, description: 'Called with the new value on drag or keypress.' },
      { name: 'format', type: '(v: number) => string', description: 'Format the displayed value; the underlying number is unchanged.' },
      { name: 'mode', type: "'relative' | 'absolute'", default: "'relative'", description: 'relative: a drag nudges the value from where it is and a click opens a field to type into. absolute: a press jumps to the pointer and a drag follows it, for seek bars.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the `role="slider"` element that takes the keyboard and the pointer: `.focus()` it, or read `aria-valuenow`.' },
    ],
  },
  {
    slug: 'splash-screen',
    name: 'Splash Screen',
    family: 'Blocks',
    summary: 'The banner an app shows while it starts: a borderless card mid-window, artwork edge to edge, the app\u2019s mark, name and version in a corner and a line of loading status at the foot. Not a dialog, but it catches the pointer so the half-loaded app behind can\u2019t be used. Set open to false and it fades out before it unmounts; pass actions and it becomes a landing page that waits for a choice.',
    Example: SplashScreenExample,
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Whether the splash is up (fully controlled). Going false plays the fade-out, then unmounts.' },
      { name: 'title', type: 'ReactNode', required: true, description: 'The app\u2019s name, set large in the banner\u2019s top corner.' },
      { name: 'logo', type: 'ReactNode', description: 'A mark beside the title \u2014 an <img> or inline SVG, capped at 48px.' },
      { name: 'version', type: 'ReactNode', description: 'A small mono line under the title, usually the version.' },
      { name: 'status', type: 'ReactNode', description: 'What is loading right now, along the foot. Announced politely as it changes.' },
      { name: 'progress', type: 'number', description: 'Load progress, 0\u20131, as a ProgressBar under the status that candy-stripes once full. Omit for no bar \u2014 status text alone.' },
      { name: 'actions', type: 'SplashAction[]', description: 'Turns the splash into a landing page: once set, the status and progress give way to a row of cards (label, description, icon, onClick, disabled) that fade in, and the banner stays up until open goes false. Leave unset while loading.' },
      { name: 'fullscreen', type: 'boolean', default: 'false', description: 'Fills the window edge to edge instead of floating as a card \u2014 no gutter, corners or shadow; the cards keep a readable width in the middle.' },
      { name: 'contained', type: 'boolean', default: 'false', description: 'Fills the nearest positioned ancestor instead of the window, so the splash plays inside a frame without covering the page.' },
      { name: 'art', type: 'ReactNode', description: 'Artwork filling the banner behind the text \u2014 an <img>, <video> or SVG, cropped to cover. Defaults to a wash of the theme\u2019s accent.' },
      { name: 'children', type: 'ReactNode', description: 'Small print in the bottom-right corner \u2014 credits, a copyright line.' },
      { name: 'onExited', type: '() => void', description: 'Called once the fade-out has finished and the splash has unmounted.' },
      { name: 'className', type: 'string', description: 'Extra class names on the banner.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the full-window layer. Null once it has faded out and unmounted.' },
    ],
  },
  {
    slug: 'stepper',
    name: 'Stepper',
    family: 'Inputs',
    summary: 'A recessed capsule holding −/+ buttons around a tabular readout. For values that move in discrete increments; the buttons disable at the bounds.',
    Example: StepperExample,
    props: [
      { name: 'value', type: 'number', required: true, description: 'Current value (fully controlled).' },
      { name: 'onChange', type: '(v: number) => void', required: true, description: 'Called with the new value on each press.' },
      { name: 'step', type: 'number', default: '1', description: 'Amount one press moves the value.' },
      { name: 'min', type: 'number', description: 'Clamp to this minimum; the − button disables once the value reaches it.' },
      { name: 'max', type: 'number', description: 'Clamp to this maximum; the + button disables once the value reaches it.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'format', type: '(v: number) => string', description: 'Format the displayed value; the underlying number is unchanged.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim both buttons and block interaction.' },
      { name: 'ref', type: 'Ref<HTMLSpanElement>', description: 'Forwarded to the `role="group"` capsule around the buttons and readout; the type-in field only exists while editing.' },
    ],
  },
  {
    slug: 'table',
    name: 'Table',
    family: 'Collections',
    summary: "List's capsule rows are arranged by column, ordering rows by field rather than sequence or depth. A row is a plain record, and numeric columns automatically adopt a mono, tabular-figure format.",
    Example: TableExample,
    props: [
      { name: 'columns', type: 'TableColumn[]', required: true, description: 'The columns, left to right. Each has a key (the row field it reads, and the name sort uses) plus optional header, numeric, align, width and sortable.' },
      { name: 'rows', type: 'TableRow[]', required: true, description: 'The rows, top to bottom, already in the order they should appear. Every field beyond id and disabled is a cell, looked up by its column key.' },
      { name: 'sort', type: 'TableSort | null', description: 'Which column the table is sorted by, and which way — { key, direction }. It paints the arrow on that heading; it does not order rows.' },
      { name: 'onSortChange', type: '(sort: TableSort) => void', description: 'Called with the sort a heading press asks for: the same column flips direction, a new one starts ascending. Applying it to rows is yours, like every other control here.' },
      { name: 'empty', type: 'ReactNode', description: 'Shown in place of the body when there are no rows. Without it an empty table is just its headings, which reads as broken rather than as empty.' },
      { name: 'minWidth', type: 'string', default: 'from columns', description: 'The width the rows refuse to fall below; narrower than this the table scrolls sideways inside its plate rather than squeezing every column to an ellipsis, so a row stays a whole capsule. Defaults to a floor built from columns — every width you declared, plus --pp-table-col-min (112px) for each column that left it off. Pass 0 to squeeze instead of scrolling.' },
      { name: 'label', type: 'string', description: "Accessible name for the table (its aria-label). Also names the scroller as a region while it scrolls." },
      { name: 'className', type: 'string', description: 'Extra class names on the table.' },
      { name: 'ref', type: 'Ref<HTMLTableElement>', description: 'Forwarded to the `<table>` itself, inside its scroll box.' },
    ],
  },
  {
    slug: 'tabs',
    name: 'Tabs',
    family: 'Layout',
    summary: "A capsule tab strip. Hand it to a Panel's title and it becomes the plate's flush header; drop it anywhere else and it's a self-contained bar. It renders only the strip — which body to show is yours to switch on value.",
    Example: TabsExample,
    props: [
      { name: 'items', type: '(string | TabItem)[]', required: true, description: 'The tabs, left to right. A bare string is shorthand for { id: theString }; an object adds label and disabled.' },
      { name: 'value', type: 'string', required: true, description: 'Active tab id (fully controlled).' },
      { name: 'onChange', type: '(id: string) => void', required: true, description: 'Called with the newly selected tab id, on click or arrow key.' },
      { name: 'label', type: 'string', description: "Accessible name for the strip (the tablist's aria-label)." },
      { name: 'className', type: 'string', description: 'Extra class names on the strip.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the `role="tablist"` strip.' },
    ],
  },
  {
    slug: 'text-button',
    name: 'Text Button',
    family: 'Controls',
    summary: "IconButton's text-label sibling: a capsule that hugs its label on a panel-plate ground, with an optional leading icon. It takes the same two modes — an action whose accent marks it primary, or a toggle whose accent is a state.",
    Example: TextButtonExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The button label.' },
      { name: 'mode', type: "'standard' | 'toggle'", default: "'standard'", description: 'What the button is. standard is an action: it has no state, so nothing is announced as pressed, and it wears the quiet tier unless active marks it as the primary one. toggle is an on/off control: active is the state, onChange reports the press, aria-pressed says so, and on paints the accent.' },
      { name: 'onClick', type: '() => void', description: 'Click handler. Button mode only — a toggle reports through onChange.' },
      { name: 'icon', type: 'ReactNode', description: 'Optional leading icon (e.g. an inline <svg>), placed before the label.' },
      { name: 'active', type: 'boolean', default: 'false', description: 'Paint the accent. In standard mode that marks the primary action — the Apply beside a Cancel — and nothing more; in toggle mode (where it is required) it is the on state.' },
      { name: 'onChange', type: '(active: boolean) => void', description: 'Toggle mode only (required there). Called with the state the press asks for — the opposite of active.' },
      { name: 'label', type: 'string', description: 'Tooltip + accessible-name override. Defaults to the visible label.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the button and block interaction.' },
      { name: 'ref', type: 'Ref<HTMLButtonElement>', description: 'Forwarded to the underlying button — what a Menu or Popover anchors to when this is the control that opens one.' },
      { name: 'aria-haspopup', type: 'boolean', options: ["'menu'", "'dialog'", "'listbox'", "'tree'", "'grid'"], description: 'Says this button opens a floating surface: menu for a Menu, dialog for a Popover holding a form. The surface cannot set it — it never sees the control that opened it.' },
      { name: 'aria-expanded', type: 'boolean', description: 'Whether the surface this button opens is currently up. Pair it with aria-haspopup; without it a screen reader announces a plain button and never says the menu is open.' },
      { name: 'className', type: 'string', description: 'Extra class names on the button.' },
    ],
  },
  {
    slug: 'text-field',
    name: 'Text Field',
    family: 'Inputs',
    summary: 'A track capsule for free-form entry, set in the mono face so typed identifiers line up with the numeric readouts around them.',
    Example: TextFieldExample,
    props: [
      { name: 'value', type: 'string', required: true, description: 'Current text (fully controlled).' },
      { name: 'onChange', type: '(v: string) => void', required: true, description: 'Called with the new text on every keystroke.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'placeholder', type: 'string', description: 'Shown while the field is empty.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the capsule and block interaction.' },
      { name: 'spellCheck', type: 'boolean', default: 'false', description: 'Native spellcheck. Off by default — these fields usually hold identifiers rather than prose.' },
      { name: 'ref', type: 'Ref<HTMLInputElement>', description: 'Forwarded to the text input: `.focus()` or `.select()` it.' },
    ],
  },
  {
    slug: 'timeline-dock',
    name: 'Timeline Dock',
    family: 'Blocks',
    summary: 'A keyframe timeline on a full-width plate: transport, a seeker with a draggable work area, one merged lane per group with its keyed channels folded under it, and a graph editor for the curves between keys. The channel names fold away to give the lanes the dock’s whole width, and past its height the lanes scroll under a ruler that stays put. It works by touch too: tap to seek, swipe through the lanes, pinch to zoom in time. A grip on its top edge sizes it, and it folds down to the transport bar with a scrubber. It edits a timeline made by createTimeline, and KeyRow gives an inspector control the matching keyframe gutter.',
    Example: TimelineExample,
    Guide: TimelineGuide,
    props: [
      { name: 'timeline', type: 'TimelineController<P>', required: true, description: 'The timeline to show and edit, from createTimeline: its clock, keys, mutes, locks and undo history.' },
      { name: 'groups', type: 'TimelineGroup<P>[]', required: true, description: 'The rows, top to bottom, as { id, name, props }. Each is one merged lane; its twisty opens a lane per keyed channel. The graph shows one group’s channels at a time.' },
      { name: 'tools', type: 'ReactNode', description: 'Extra buttons for the bar, after Graph. They fold into the ⋯ sheet first when the bar runs out of room.' },
      { name: 'collapsed', type: 'boolean', description: 'Folded to the transport bar (controlled). Pair with onCollapsedChange; omit to use defaultCollapsed.' },
      { name: 'defaultCollapsed', type: 'boolean', default: 'true', description: 'Start folded (uncontrolled).' },
      { name: 'onCollapsedChange', type: '(collapsed: boolean) => void', description: 'Called with the next state when the fold button is pressed.' },
      { name: 'className', type: 'string', description: 'Extra class names on the dock, the `.pp-timeline` plate.' },
      { name: 'style', type: 'CSSProperties', description: 'Inline styles merged onto the dock.' },
    ],
  },
  {
    slug: 'toolbar',
    name: 'Toolbar',
    family: 'Layout',
    summary: 'Lays a row of controls out the way Panel stacks a column, but paints nothing: no ground, no edge, no shadow. Platters and Readouts float on whatever is behind, so it goes anywhere \u2014 on the stage or inside a Panel \u2014 without stacking one surface on an identical one; its contents take their character from where you put it. Set overflow and whatever runs out of room folds into a \u22ef that opens as a sheet.',
    Example: ToolbarExample,
    props: [
      { name: 'children', type: 'ReactNode', required: true, description: 'The bar\u2019s contents, laid out from the leading edge \u2014 Platters, buttons, a Select, whatever the job needs.' },
      { name: 'end', type: 'ReactNode', description: 'Content pinned to the trailing edge with the slack between: the status a bar reports rather than the controls it offers, usually Readouts.' },
      { name: 'orientation', type: "'horizontal' | 'vertical'", default: "'horizontal'", description: 'A strip across the top of a view, or a tool palette down its side.' },
      { name: 'overflow', type: 'boolean', default: 'false', description: 'Fold the items there is no room for into a trailing \u22ef, which opens them as a sheet. Items fold whole and last-first \u2014 a Platter is one item however many segments are on it \u2014 and nothing in the bar shrinks to make room, since a squeezed Platter drops its labels and a squeezed Readout reports 19\u2026. Off by default: a bar that spills, wraps or scrolls is a good answer too, and which one you want is layout. The trade is that folding an item moves it into the sheet, which re-mounts it. A bar folds against the box it is given \u2014 a row always has a width, but a vertical bar wants a height before it can run out of one \u2014 and end never folds, so the \u22ef plus whatever end holds is the floor.' },
      { name: 'overflowLabel', type: 'string', default: "'More tools'", description: 'Accessible name and tooltip for the overflow button, and the name of the sheet it opens. Worth setting in a localised app.' },
      { name: 'label', type: 'string', description: 'Accessible name. With one the bar becomes a labelled group; without, it is chrome, and the things inside carry their own semantics.' },
      { name: 'className', type: 'string', description: 'Extra class names on the bar.' },
      { name: 'style', type: 'CSSProperties', description: 'Inline styles merged onto the bar. It fills the width it is given \u2014 set one here if it should hug its contents instead.' },
      { name: 'ref', type: 'Ref<HTMLDivElement>', description: 'Forwarded to the bar — the element the overflow measures against.' },
    ],
  },
  {
    slug: 'toggle',
    name: 'Toggle',
    family: 'Controls',
    summary: 'A capsule on/off switch, optionally paired with a bold label and a hint line. The whole row is the click target.',
    Example: ToggleExample,
    props: [
      { name: 'checked', type: 'boolean', required: true, description: 'On/off state (controlled).' },
      { name: 'onChange', type: '(checked: boolean) => void', required: true, description: 'Called with the next state.' },
      { name: 'label', type: 'ReactNode', description: 'Bold row label.' },
      { name: 'hint', type: 'ReactNode', description: 'Secondary hint line under the label.' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Dim the switch and block interaction.' },
      { name: 'ref', type: 'Ref<HTMLInputElement>', description: 'Forwarded to the checkbox input behind the switch.' },
    ],
  },
  {
    slug: 'tree',
    name: 'Tree',
    family: 'Collections',
    summary: "List's rows arranged by depth — a scene outliner, with a chevron on any node that has children. Dragging a node works in two axes: up and down picks the gap to land in, left and right picks the depth at that gap.",
    Example: TreeExample,
    props: [
      { name: 'items', type: 'TreeNode[]', required: true, description: 'The roots. Each node has the List row fields plus optional children.' },
      { name: 'expanded', type: 'string[]', description: 'Ids of the expanded nodes (controlled). Omit to use defaultExpanded.' },
      { name: 'defaultExpanded', type: 'string[]', default: '[]', description: 'Ids expanded on first render (uncontrolled).' },
      { name: 'onExpandedChange', type: '(ids: string[]) => void', description: 'Called with the next set of expanded ids.' },
      { name: 'reorderable', type: 'boolean', default: 'false', description: 'Give every enabled node a drag handle, and turn on the Alt+arrow moves.' },
      { name: 'onMove', type: '(move: TreeMove) => void', description: 'Called once on drop, or on an Alt+arrow keypress, with { id, parentId, index } — index counts siblings with the node already lifted out. Applying it to items is yours.' },
      { name: 'onMore', type: '(id: string, anchor: HTMLElement) => void', description: 'Give every leaf a \u22ef button on its right edge and call this when it is pressed. Branches get a spacer instead — actions belong to the things a container holds. Omit it and no button renders. The second argument is the element to hang a Menu off: the button under the pointer, or the row itself when the press came from the keyboard, where the \u22ef is not what was aimed at and is not yet on screen. A handler that only wants the id still fits. The example opens a Menu that locks the node.' },
      { name: 'label', type: 'string', description: "Accessible name for the tree (the tree's aria-label)." },
      { name: 'className', type: 'string', description: 'Extra class names on the tree.' },
      { name: 'ref', type: 'Ref<HTMLUListElement>', description: 'Forwarded to the `role="tree"` list.' },
    ],
  },
  {
    slug: 'vector',
    name: 'Vector',
    family: 'Inputs',
    summary: 'A segmented capsule with 2, 3, or 4 numeric fields. Drag a field vertically to scrub or type a value; color mode paints each field with its live rgb.',
    Example: VectorExample,
    props: [
      { name: 'value', type: 'number[]', required: true, description: 'The field values. The capsule renders one field per entry — use 2, 3, or 4.' },
      { name: 'onChange', type: '(axis: number, v: number) => void', required: true, description: 'Called with the changed field index and its new value.' },
      { name: 'step', type: 'number', default: '0.5', description: 'Scrub / type increment.' },
      { name: 'min', type: 'number', description: 'Clamp values to this minimum.' },
      { name: 'max', type: 'number', description: 'Clamp values to this maximum.' },
      { name: 'colorMode', type: 'boolean', default: 'false', description: 'Paint each field with its live rgb value from the first three entries; a missing channel reads as 0.' },
      { name: 'label', type: 'string', description: 'Accessible name for the group of fields, e.g. "Rotation". Give it whenever no visible label says what the capsule sets.' },
      { name: 'fieldLabels', type: 'string[]', description: 'Accessible name for each field. Defaults to X / Y / Z / W, or R / G / B / A with colorMode.' },
      { name: 'ref', type: 'Ref<HTMLSpanElement>', description: 'Forwarded to the `role="group"` capsule around the fields.' },
    ],
  },
];

/** The families in display order, each holding its pages. Only families with a
 *  page come back, so neither the catalog nor the sidebar prints an empty tray. */
/** Pages that lead their family instead of taking their alphabetical place:
 *  the splash is the first thing an app shows, so it opens Blocks. */
const FAMILY_LEADS: Partial<Record<Family, string>> = {
  Blocks: 'splash-screen',
};

export const families: { label: Family; items: DocPage[] }[] = FAMILIES.map((label) => {
  const items = pages.filter((p) => p.family === label);
  const lead = items.findIndex((p) => p.slug === FAMILY_LEADS[label]);
  if (lead > 0) items.unshift(...items.splice(lead, 1));
  return { label, items };
}).filter((f) => f.items.length > 0);
