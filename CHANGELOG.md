# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
While the version stays below `1.0.0` the minor slot carries breaking changes as
well as features, so read the **Changed** notes before bumping a minor.

## [Unreleased]

### Added

- **A `sidebar` icon** in `Icon`'s set: a frame split into a narrow pane and
  a wide one. `TimelineDock`'s Names button wears it.
- **`TimelineDock` folds its names away.** A Names button on the bar folds
  the channel-names column, easing it to nothing so the lanes get the dock's
  whole width, and takes its buttons out of the tab order while folded.
- **`TimelineDock` can hide bar items while folded.** `hideWhenCollapsed`
  lists what to take off the bar, and out of its ⋯ sheet, while the dock is
  folded: `'transport'`, `'names'`, `'loop'`, `'graph'`, `'tools'` for every
  extra button, or one tool's React key. The scrubber, timecode and fold
  button always stay. With the transport hidden, play stays on the bar.
  Unfolding brings the items back. The `TimelineBarItem` type names them.
- **`TimelineDock` works by touch.** The seeker takes every touch on itself,
  so a finger never starts a page pan under it. A tap jumps the playhead, a
  double-tap fits the view, a sideways drag scrubs, and an up-or-down swipe
  scrolls the lanes, with a fling. Two fingers zoom and pan in time, never
  the rows. A finger needs more travel than a pointer before a press on a key
  or a graph handle becomes a drag, and the work area's edges reach out
  18px.
- **Fingertip hit areas ship in `styles.css`.** On a coarse pointer the
  timeline's keys, graph keys and handles, twisties, mute and lock dots,
  grip, and `KeyRow`'s circle and diamond grow invisible targets round
  themselves. Below 560px wide the keys and handles are also drawn larger,
  and the lanes are taller. Apps no longer need CSS of their own for this.

### Changed

- **`TimelineDock`'s ruler sticks.** Once the lanes outgrow the dock they
  scroll under the ruler, which stays at the top with the playhead's head and
  the zoom readout on it, and feathers the lanes passing under it. The edge
  the scroll cuts the canvas at keeps a rounded corner. The side padding the
  playhead and work area sit against is `--pp-tl-pad` on `.pp-tl-canvas`.
- **`TimelineDock`'s zoom readout is a button** that fits the whole timeline,
  as a double-click on the seeker does. A double-tap isn't something every
  touch browser reports.
- On a touch screen the timeline's hover fills light while pressed instead,
  and the seek bar doesn't stay lit after a tap.
- **A dock circle's rim thickness is `--pp-dock-rim-width`** (default
  `1px`), beside `--pp-dock-rim` for its color, so it can match the rim an
  app paints on its plates.
- **`DockPanel` counts a plate's padding as its edge** when it fits a
  `reserve` body into the room, as well as the border. A plate themed with
  padding instead of a border no longer runs 4px past the room.

### Removed

- **The graph editor's overshoot chips** (None / Anticipate / Overshoot /
  Both over the curve). Curves are shaped with the handles. `OVERSHOOT_OF` is
  still exported for setting one in code. So is `setCurve`, on the
  controller.

### Docs site

- **One rim on every plate.** In dark mode the studios' and docs' plates,
  capsules, timeline dock and dock circles all catch the same 1.5px inset
  light along their top edge. Before, the circles had a 1px rim and the rest
  a 2px one. The plates' 2px edge is padding now, so nothing moves.
- **Pillotalk Studio locks its camera.** A Lock camera toggle in the Canvas
  tab's Frame section holds the frame centred and fitted in the room the open
  plates leave, easing as they open and close. On a phone it frames above the
  open sheet. It's remembered as a view preference, outside the document.
- **Pillotalk Studio's stage takes on the canvas's ground**, desaturated and
  faded toward white, or toward black in the dark, as Refraction Studio's
  does. The glyph sheet keeps plain white or black.
- In both studios the stage tint waits out the splash, then fades in over
  1.2s. In Pillotalk it also fades across the switch between Glyphs and
  Canvas.
- The Timeline Dock page describes the names fold, the sticky ruler and the
  touch gestures, in a new "Working the dock" section.

## [0.5.1-beta] — 2026-12-29

A `ColorPicker`, a grid `Platter`, and a second app on the kit: Refraction
Studio. Nothing breaks.

### Added

- **`ColorPicker`.** A control row whose swatch opens a popover: a
  saturation / brightness pad, a hue strip and a hex field. It works in HSV and
  keeps that state itself, so a grey or black keeps its hue and saturation as
  you drag back out of it. Controlled (`value` / `onChange`, `#rrggbb` out;
  `#rgb` is read too), with `label`, `hint` and `disabled`. The arrows move the
  pad by 1% and the hue by 1° (Shift for ten times that); in the hex field
  Enter commits and Escape reverts. Its styles ship in `styles.css`.
- **`Platter` `columns`.** Lays the segments in a grid filled row by row, each
  column as wide as its widest segment, so icon-only tools stay square: a
  toolbelt rather than a strip.

### Changed

- **`TimelineDock` folded.** The collapsed bar drops the timecode capsule and
  the overflow button, so the fold toggle no longer spills off the plate. A
  play button rides in the bar's `end` while the transport is folded away,
  and the scrubber starts after it.
- Comments and docs spell "color" throughout.

### Docs site

- **Refraction Studio**, a second app built on the kit, is served at
  `/pretty-panels/refraction-studio/` and linked from Experiments: metaball
  glass over an image or video, shaped by the metaballs, a matte, or both.
  A matte can be stretched to loop a set number of times per timeline. Fingers
  drag metaballs instead of panning.
- Both studios undo and redo: one history over the document and its keys, a
  step per gesture, on ⌘Z / ⇧⌘Z and Undo | Redo buttons beside the view
  switcher.
- The hero is a bento of mock panels in place of the Lottie motion bench.
- The install line reads `npm install github:lucaskellyc/pretty-panels`; the
  import line caps at 300px, fades its overflow, and its text is selectable.
- The narrow drawer and popovers no longer make iOS Safari paint its bars
  solid.

## [0.5.0-beta] — 2026-12-02

Pillotalk Studio's keyframe timeline joins the kit as `TimelineDock`, beside a
⌘K `CommandPalette`. A minor bump because `SplashScreen` drops `progressStyle`;
see **Changed**.

### Added

- **`CommandPalette`.** The ⌘K sheet: a search field over every command the
  app has, hung near the top of the window over a scrim. It narrows as you
  type, with loose matching (letters in order; unbroken runs and word starts
  rank first) and the matched letters drawn bold. Commands file under `group`
  headings, carry an `icon` and a `shortcut` hint, and `keywords` find one by
  words its label doesn't use. Focus stays in the field (the ARIA combobox
  pattern): ↑ / ↓ walk the results, Enter runs, Escape or the scrim closes,
  and focus goes back where it came from. Controlled (`open` / `onClose` /
  `onSelect`); `contained` fills a positioned ancestor instead of the window.
  Binding ⌘K is the app's job. Also exported: the `Command` type. Its styles
  ship in `styles.css`, under `pp-palette-*`.

- **`TimelineDock`, `KeyRow` and `createTimeline`.** Pillotalk Studio's
  keyframe timeline, moved into the kit. `createTimeline<P>()` makes the
  engine — a wall-clock playhead snapped to the frame grid, a work area to
  loop, keyframe tracks over channels you name, mute and lock per group, and
  coalescing undo — with your document's static values bound in through
  `bind({ get, set })`. `TimelineDock` draws it as a full-width plate:
  transport, a zoomable seeker with a draggable work area, one merged lane
  per group with its keyed channels under a twisty, keys that drag to
  retime, a graph editor for the curves between keys (with anticipate /
  overshoot presets), a resize grip, and a fold down to the transport bar
  with a scrubber. Controlled (`collapsed` / `onCollapsedChange`) or not.
  `KeyRow` wraps an inspector control in the matching gutter: a circle to
  animate the setting and a diamond to key the frame under the playhead.
  Also exported: `sampleTrack`, `sampleCurve`, `CURVE_OF`, `OVERSHOOT_OF`,
  the frame helpers (`frameAt`, `frameCount`, `snapToFrame`, `timecode`)
  and the model's types. Its styles ship in `styles.css`, under `pp-tl-*`,
  `pp-timeline` and `pp-key-*`.

- **Plus Jakarta Sans**, vendored like Plex and JetBrains Mono (400, 500 and
  700; latin and latin-ext; OFL, licence beside the woff2s) and exposed as
  `--font-splash`.

### Changed

- **`SplashScreen`'s title sets in Plus Jakarta Sans.** Smaller text —
  version, status, actions, credits — stays on the body sans; the version line
  leaves the mono for it, with tabular figures.
- **`SplashScreen` drops `progressStyle`.** Progress is always the
  `ProgressBar` under the status, candy-striping once full; the hairline along
  the banner's bottom edge (`'line'`, the old default) and its
  `.pp-splash-progress` styles are gone. Remove `progressStyle` from call sites.

### Docs site

- The Panel page has an example of its own — a plain plate beside a
  collapsible one — instead of borrowing Dock Panel's.
- A Command Palette page, whose example binds ⌘K and runs a motion app's
  commands inside a framed stage.
- A Timeline Dock page, whose example keys a dot from a docked inspector.
- Pillotalk Studio runs on the kit's timeline; its plate theme now lights the
  dock's rim too.
- **Seven families instead of nine.** Controls, Inputs, Display, Collections,
  Layout, Surfaces and Blocks, in that order, so the catalog sits as an
  even grid. Buttons and Choices merge into Controls, Glyphs and Monitors
  into Display; Values is renamed Inputs and Structures Collections; Groups
  splits, Menu going to Collections and Gauge Row and Platter to Layout (as
  does Toolbar). Timeline Dock and Splash Screen leave Surfaces for
  Blocks: app-level pieces built from the rest, each used once per app.

## [0.4.3-beta] — 2026-11-30

The first beta: the API has settled enough to build on, and changes from here
on are listed under **Changed** whenever they could break you.

### Added

- **`DockPanel`.** A `Panel` docked in a corner, opened from a circle holding
  its icon. The circle stays pinned whether or not the plate is open; open,
  the plate scales out of it, headerless, and the circle turns to a close
  button. Closed, the plate stays laid out but is inert. `align` hangs it
  from the start or end corner; `reserve` holds the open body to its parent's
  height and scrolls it, fading at the cut edges; `sheet` opens it as a
  bottom sheet for phones. Controlled (`collapsed` / `onCollapsedChange`) or
  not (`defaultCollapsed`). `--pp-dock-rim` lights the circle's top edge. It
  was Pillotalk Studio's, which now uses the kit's.
- `SplashScreen` takes `contained`: the splash fills its nearest positioned
  ancestor instead of the window, so it can play inside a frame.

### Fixed

- **`Vector` in Safari.** WebKit sized the capsule off each field's default
  input width (about 20 characters) rather than its 58px basis, so a vec2
  claimed 332px and the row it sat in wrapped. The fields now carry the width
  explicitly.

### Docs site

- The samples wear Pillotalk Studio's plate theme — its colors, edge
  highlight and shadows — from one stylesheet both share. Toolbars and the
  button samples sit on capsule surfaces with the studio timeline bar's 31px
  controls; independent toggles stand alone rather than sharing a tray; the
  samples use the kit's own icons.
- Each page's live example sits under the header and import line, above the
  props. Panel and the new Dock Panel page play the studio's docked
  inspector.
- The sample splash screen no longer stalls halfway when Landing page is on.
- The logo sits detached above the sidebar; on narrow screens it floats beside
  a menu button and links home.
- The home page gets a copyable install line with the GitHub link and version,
  a bar over the catalog with the component count and a sort (by family or by
  name), wavy dividers, and a reworked Experiments row.

## [0.4.2-alpha] — 2026-11-24

### Added

- `Toolbar` takes `overflowSide`, the side of the `⋯` its sheet opens on
  (below a row and beside a column by default, still flipping when the window
  has no room). A bar along the foot of a view wants `'top'`. Pillotalk
  Studio's timeline uses it.

### Fixed

- **A folding `Toolbar` under CSS `zoom` or a scale.** It measured its items in
  screen pixels but its own room in layout pixels, so a bar drawn 1.15× larger
  folded items it had room for. The room is now scaled to screen pixels too.
- **A `Popover` under CSS `zoom`.** It placed itself in screen pixels but wrote
  its position and size caps in its own, which the top layer still scales by
  an ancestor's `zoom`, so a surface in a zoomed subtree landed off its anchor
  (and off the screen). They are now divided by the zoom, and the gap off the
  anchor scales with it.

### Pillotalk Studio (docs demo)

- The docked plates open from their circles: the circle stays in its corner
  and the plate scales out of it, headerless, with the circle turned to a
  close button.
- The stage draws on under the floating timeline instead of stopping above it.
- A tall plate's body fades at its scroll edges instead of cutting off square.
- The view switcher and the plate circles are flattened to three colors.
- Timeline keys are drawn like the inspector's key diamonds.
- The ruler spaces its labels by width, so a narrow timeline doesn't run
  them together; long graph channel names ellipsize.
- The launch screen's contents are drawn larger on phones.

## [0.4.1-alpha] — 2026-11-24

### Added

- A `collapsible` `Panel`'s header stays pinned to the top of its scroller
  while any of the plate is in view, so the −/+ is always in reach. Its ground
  is a fade from the plate's color to transparent, letting the controls
  slide under it. The plate now clips with `overflow: clip` rather than
  `hidden` (same rounded trim, but not a scroll container), which is what lets
  the header stick.
- `Icon` gains `lock` and `unlock`, a padlock shut and open, filed with the
  housekeeping marks after `close`. Pillotalk Studio's timeline lock uses them.
- `Select` takes `native`: the capsule becomes a real `<select>`, so the list
  is the platform's own popup (an NSMenu on macOS) rather than the kit's
  `Menu`. It doesn't take the theme. The ref isn't forwarded in this mode.
- `SplashScreen` takes `actionStyle="capsule"`: the landing actions become a
  two-column grid of pill rows on a List row's ground, each led by its glyph.
  `'card'` stays the default. `centered` gathers the mark, title and actions
  (or load bar, its status underneath) into one column in the middle of the
  banner. When the actions arrive, the mark and title glide up to make
  room for them rather than jumping (skipped under reduced motion). Pillotalk
  Studio's launch screen uses both, with its own glyph set in place of the
  lucide icons.

### Changed

- **`Tabs`' strip has no background.** It painted the plate's color, which
  hid a sticky collapsible header's fade; it is transparent now and shows
  whatever it sits on.
- **Docs site: no more atomic tiers.** The sidebar and the home catalog file
  components by family alone (Buttons, Choices, Glyphs …), each family in a
  hue of its own; the A1 / M2 / O1 part codes and the "Atoms / Slider" path in
  a page's title are gone. Routes are `#/<slug>` now — an older `#/atoms/slider` link
  still opens the right page. On narrow screens the drawer opens from a
  floating menu button in the bottom-right corner instead of the title's
  directory segment.
- **Docs site: Pillotalk Studio fits narrow screens.** The "needs a wider
  window" notice is gone. When the stage can't hold both plates beside the
  sheet, they open one at a time and the sheet takes the full width; below
  480px an open plate drops beneath the other's strip. A plate's open body is
  held to the room it has and scrolls inside, so its fold runs in step with its
  width rather than snapping. The timeline is a floating plate, its corners
  concentric with the pills inside, and its lanes no longer hang into the
  padding with overlay scrollbars.

### Fixed

- **`SplashScreen` in dark mode.** The layer behind the banner was always
  white while the banner's ink followed the plate, so a dark plate put light
  text on white. It now takes the plate's own ground when dark (white when
  light), and `--pp-splash-bg` overrides it.

## [0.4.0-alpha] — 2026-11-10

`Slider` drags are relative now; a seek bar wants `mode="absolute"`. See
**Changed**.

### Added

- **Every component forwards a ref.** `IconButton` and `TextButton` already
  did; now the other twenty-three do too, so an app can focus a `TextField`
  or `Select` after opening a `Popover`, measure a `Panel`, or hand a
  `Toolbar` to a positioning library. Each lands on the element you'd
  expect — the `<input>` of a `TextField` or `Toggle`, the track of a `Slider`, the trigger
  button of a `Select`, the plate of a `Panel`, the `<table>` of a `Table`,
  the `<ul>` of a `List` or `Tree` — and each docs page's props table says
  which. A `Popover`'s is null while closed, a `SplashScreen`'s once it has
  faded out.
- **`Icon`**, the kit's own glyphs by name: `<Icon name="trash" />`.
  Twenty-three solid marks drawn for control panels — transport (`play`,
  `pause`, `skip-end`, `loop`, `clock`), tools (`cursor`, `marquee`, `lasso`,
  `pen`, `move`, `rotate`, `scale`, `zoom-in`, `eye`), housekeeping (`undo`,
  `export`, `trash`, `close`) and a few shapes (`circles`, `diamonds`,
  `dashed-circle`, `dial`, `sparkle`). `size` sets the square it fills (16px
  by default), the ink is `currentColor`, and `label` names one that stands
  alone — without it the icon is hidden from assistive tech. `ICON_NAMES`
  lists the set and `IconName` is their union.
- **`ProgressBar`**, a recessed capsule that fills from `value` (0–1). Once
  full, the fill turns to running candy stripes; `striped` forces them on or
  off, and leaving out `value` gives an indeterminate bar. Recolor it with
  `--pp-progress-track` and `--pp-progress-fill`.
- **`SplashScreen`**, the banner an app shows while it starts. A borderless
  card floating mid-window over a blurred page, with optional artwork edge
  to edge (`art`), the app's mark, name and version, a line of loading `status`, and
  credits in the corner. `progress` adds a hairline along the bottom edge, or,
  with `progressStyle="bar"`, a `ProgressBar` under the status.
  Controlled through `open`; it fades out before it unmounts, and `onExited`
  fires once it has.
- **`Section` can be controlled.** Pass `open` with `onOpenChange` to own its
  state, the way `Panel` takes `collapsed` with `onCollapsedChange`. Without
  `open` it behaves as before, starting from `defaultOpen`.
- **Type a value into a `Slider`.** Click the row, or press Enter while it
  has focus, to swap the readout for a field. Enter or blur commits (snapped
  to `step` and clamped to `min`/`max`), Escape cancels, and anything that
  isn't a number is ignored.
- **`Slider` `mode="absolute"`** keeps the old pointer behaviour for seek
  bars: a press jumps the value to the pointer and a drag follows it. Enter
  still opens the field.

### Changed

- **Sections are brighter on a dark plate.** `--ctl-section` now sits 16
  points above `--mono-l` in dark mode (it was 6), so a `Section` reads as a
  raised card with its controls recessed into it. Light mode is unchanged.
- **`Slider` drags are relative.** A press no longer jumps the value to the
  pointer. Drag sideways and the value moves from where it is, one track width
  covering the full range; hold Shift for a tenth of the speed. A press that
  doesn't move at least 3 px counts as a click (see above), and a mostly
  vertical drag is ignored, so on touch the page scrolls instead.
- **`Stepper` opens its value field on a single click** of the readout, not a
  double-click, matching `Slider`.

### Fixed

- **A formatted `Slider` is announced by its formatted value in Chrome.**
  The track was a native `<input type="range">`, and Chrome ignores
  `aria-valuetext` on one of those: a slider showing "60%" was read as
  "0.6". It is now an element with `role="slider"`, which every browser
  reads through `aria-valuetext`. The keys are the native ones (arrows step,
  Page Up / Down move a tenth of the range, Home and End go to the ends) and
  the pointer behaviour is unchanged. Anything styling
  `.slider-row input[type="range"]` should target `.slider-track` instead;
  the forwarded ref is now an `HTMLDivElement`.

## [0.3.3-alpha] — 2026-10-27

pretty-panels is a browser library now. The desktop window chrome and the
Electron integration that were in development alongside it are gone.

### Removed

- **The `pretty-panels/window`, `pretty-panels/electron`,
  `pretty-panels/preload` and `pretty-panels/main` subpaths**, and everything
  they exported: `AppShell`, `TitleBar`, `WindowControls` and `detectPlatform`;
  `useWindowState()`, `useNativeTheme()` and `getWindowBridge()`; the preload's
  `createWindowBridge()` and `exposeWindowBridge()`; and `panelWindowOptions()`,
  `attachWindowBridge()`, `stageColor()` and `plateColor()`. None of them were documented as released, but 0.3.x packages
  did carry these entries in `exports`, so an app importing any of them has to
  stop before upgrading. The root export and `styles.css` are unaffected.
- `electron` as an optional peer dependency, and the runnable app under
  `examples/electron/`.

### Fixed

- **Toggles folded into a `Toolbar`'s overflow sheet no longer close it.** The
  sheet closed on any button press, which caught a multi `Platter`'s segments
  and toggle-mode `IconButton` / `TextButton`s along with actions, so each
  toggle took a reopen. It now closes only for buttons without `aria-pressed`,
  which is how the kit marks every toggle.
- **Clicking a `Slider` no longer leaves a focus ring on it.** The ring keyed
  off `:focus-within`, and a click focuses the range input so the arrow keys
  work afterwards, so the ring stayed until focus moved elsewhere. It now shows
  only for keyboard focus (`:focus-visible`), like every other control.
- **A `Panel` with `Tabs` for a title and `collapsible` no longer draws a dark
  block behind the −/+.** The header took the bar color while the strip
  painted the plate's over it, so the only place the bar showed was around the
  toggle. The header now has no ground of its own.
- **`Vector` fields can be emptied while typing.** They were controlled
  `type="number"` inputs, which report an empty field — and a lone `-` or `1.` —
  as `""`, so deleting the last digit was ignored and the digit re-rendered
  straight back. They now hold their text while focused, the way `Stepper`'s
  readout does: in-range numbers are reported as they are typed, Enter or
  clicking away clamps and commits, an empty field falls back to the value it
  started on, and Escape restores it. Clamping no longer happens mid-entry, so
  a value below `min` on its way to a valid one (`2` → `25` with `min={10}`) is
  no longer snapped up. ArrowUp / ArrowDown still step by `step`.
- **Scrubbing a `Vector` field no longer scrolls the page or selects text on the
  way** ([#4](https://github.com/lucaskellyc/pretty-panels/issues/4)). Once a
  mouse drag passes 3px the cursor is locked to the field (Pointer Lock) and
  hidden until release, so it can't reach a screen edge or wander onto other
  controls; the value follows raw mouse travel. Where the lock is refused, the
  page still turns off selection and hover for the length of the drag. Fields
  take `touch-action: none`, so a touch drag scrubs instead of panning.
- **Panels no longer clip their controls on narrow screens**
  ([#6](https://github.com/lucaskellyc/pretty-panels/issues/6)). A
  `.switch-row` (`Toggle`, `TextField`, `RadioGroup`, `Stepper`, `Select`) whose label and
  control don't fit side by side now wraps, dropping the control to its own
  line, still right-aligned, instead of running past the plate's edge where
  `.panel-body` cut it off. The label gives up width first, so a row only wraps
  when even its longest word won't fit beside the control. A `GaugeRow` wraps
  too, and a `Vector`'s fields shrink from 58px when the capsule is wider than
  its row. Panels wide enough for their rows lay out exactly as before.
- **Controls no longer stay lit after a tap on a touch screen**
  ([#2](https://github.com/lucaskellyc/pretty-panels/issues/2)). A touch screen
  leaves the last-tapped element "hovered" until the next tap lands elsewhere,
  so buttons, tabs and platter segments held their hover ground after being
  pressed. Every hover style is now gated to `@media (hover: hover)`. On touch
  screens (`hover: none`) buttons, tabs, platter segments, stepper buttons and
  the panel collapse toggle show their hover ground while pressed (`:active`)
  instead, and drop the browser's rectangular tap flash. A `Tree` row's `⋯`
  button, which only appeared on hover, is always shown on touch screens.
- **`Slider`, `Vector` and `Section` are named for assistive tech.** A
  `Slider`'s range input is labelled by its visible name, and with `format` the
  formatted readout is its `aria-valuetext`. Each `Vector` field is named
  X / Y / Z / W (R / G / B / A in `colorMode`), overridable with the new
  `fieldLabels`, and the capsule is a `role="group"` named by the new `label`.
  A `Section`'s toggle carries `aria-controls` for the region it folds.
- **A 2-field `Vector` in `colorMode` paints.** The color is built from the
  first three entries with a missing channel read as 0; it used to emit
  `rgb(r,g,undefined)`, which is invalid and painted nothing.

### Changed

- **`Platter`'s modes are renamed: `select` is now `single` and `standard` is
  now `multi`** (still the default), naming what each one allows instead of how
  it is built. The exported types follow: `PlatterSelectProps` is now
  `PlatterSingleProps` and `PlatterStandardProps` is now `PlatterMultiProps`.
  Breaking — replace `mode="select"` with `mode="single"`; a platter that never
  set `mode` needs no change. `IconButton` and `TextButton` keep their own
  `standard` mode.
- **`TextField`, `Vector`, `Stepper`, `Slider` and `Select` carry dark text on a light plate.** They
  draw from four new tokens — `--ctl-field`, `--ctl-field-hover`,
  `--ctl-field-deep-hover` and `--ctl-field-text` — which follow the plate
  ramp in light mode (a step below the plate, with `--ctl-text` ink, at least
  5.7:1) and match the pinned track and white `--ctl-on-track` in dark mode,
  so dark panels look as before. A `Vector` in `colorMode` still paints its own
  ground and picks its ink from the live rgb. A `Slider`'s label and value
  turn white where the accent fill runs under them, splitting mid-glyph at the
  fill's edge; it does this with a second, `aria-hidden` copy of the label and
  value (`.slider-ink`) clipped to the fill. An app that overrode
  `--ctl-track` or `--ctl-on-track` to restyle these five now needs the
  `--ctl-field*` tokens instead.
- **A row carried in a `Tree` drag draws in to hug its content** — grip,
  chevron, icon, label and meta — instead of spanning the column, and drops its
  `⋯` while carried. It eases in where the browser can animate to a content
  size (`interpolate-size`) and snaps elsewhere; a long label still clips at the
  column's width.
- **`Select` opens a `Menu` instead of a native `<select>`.** The capsule is now
  a button showing the current choice; pressing it (or Enter, Space, ArrowDown,
  ArrowUp) opens the choices as a `Menu` at least as wide as the capsule, with
  the current one ticked and focused. The list is drawn by the kit, so it takes
  the theme like everything else, and choosing gets the menu's blink before
  `onChange` fires. What a native select did for free and this does not: the
  platform's own picker on touch devices, type-to-jump, and form participation
  (`Select` never took a `name`, so nothing submitted it before either). The
  row is no longer a `<label>`; the capsule is named by `aria-labelledby`.
- **`Menu` blinks the chosen command before acting on it**, the way a native
  menu confirms a choice: two quick off/on beats on the highlighted row, then
  `onSelect` fires and the menu closes. That puts `onSelect` about 300ms after
  the click or keypress instead of on it. Dismissing the menu mid-blink
  abandons the choice. A menu that stays open (`closeOnSelect={false}`) doesn't
  blink, and neither does any menu under `prefers-reduced-motion`; both fire
  `onSelect` at once, as before.
- `--stage-bg`, the ground an app's panels float on, moves from the removed
  window layer into `colors.css`, so it is still defined under the root
  stylesheet.

## [0.3.2-alpha] — 2026-10-17

Lighter capsule tracks, and Pillotalk Studio on the docs site. Nothing here is
breaking.

### Added

- **Pillotalk Studio, an app built on the kit, is served beside the docs** at
  `/pretty-panels/pillotalk-studio/` and linked from a new Experiments section
  on the home page. It is a font editor: import SVG glyphs, set weight, caps and
  spacing in a docked inspector, and export an `.otf`. It is a demo page, not
  part of the package — nothing under `src/` depends on it.

  Since its first cut it has gained a **Canvas** tab beside the glyph sheet (a
  fixed frame with a line of text set in the font: tracking, leading, staggered
  repeats and weight, and a write-on), **keyframes** on weight, width, offset
  and the new trim-paths controls, a **timeline** along the bottom that resizes
  and folds down to its transport, **Export as MP4** of the canvas over the
  timeline's work area, and Space to play and pause on the Canvas tab. The
  Preview panel is gone. Its capsules follow the plate's polarity — dark labels
  on pale tracks in light mode, white on deep ones in dark.

  `mediabunny` (WebCodecs encoding and MP4 muxing) joins opentype.js and
  clipper-lib as a devDependency for the docs build only, loaded the first time
  a video is exported.

### Changed

- **Capsule tracks are lighter.** `--ctl-track` goes from 38% to 54% lightness
  and `--ctl-track-hover` from 32% to 46%, so every capsule ground — `Slider`,
  `TextField`, `Select`, `Vector`, `Stepper`, the radio dots — reads as a
  mid-tone rather than a deep one, in both polarities. Hue and saturation still
  come from `--mono-h` / `--mono-s`.

  The labels on them are unchanged: `--ctl-on-track` is still pinned at 96%. On
  a grey ramp that takes white-on-track from about 5.6:1 down to about 3.2:1
  (4.2:1 on hover), under WCAG AA's 4.5:1 for small text. An app that needs AA
  can set `--ctl-track` / `--ctl-track-hover` back, or flip `--ctl-on-track` to
  dark on a light plate the way Pillotalk Studio does (above).

## [0.3.1-alpha] — 2026-09-26

A surface that floats over the work, the commands that usually go on it, and a
bar that folds away what it has no room for. Nothing here is breaking.

### Added

- **`Popover` and `Menu` — a surface that floats over the work, and the commands
  that usually go on it.** `Popover` is the mechanism: it hangs off an element
  (by ref, or in the hand) or off a viewport point, which is the context-menu
  case — a right-click has no element to open from, only the place it happened.
  From there it flips to the anchor's other side when the room runs out, shifts
  along the edge to stay inside the window, and caps itself to what is left, so
  a surface with nowhere to go scrolls instead of running off the screen.

  It floats in the browser's **top layer**, which is the part that could not be
  had by hand: `.panel` clips its plate and `Table` puts its rows in a scroller,
  so a menu opened on anything inside either would otherwise be cut off at the
  plate's edge. It gets there without a portal, so a `data-mono` subtree's tokens
  still reach it, the press that opened it is still inside it, and focus moves in
  and out of it in document order. Browsers with no Popover API fall back to
  `position: fixed` at `--z-overlay`. Dismissal is Escape or a press outside —
  and a press on the anchor is not "outside", so the button that opened a surface
  is the one that closes it.

  While it is up it marks its anchor with **`data-pp-anchored`**. That is what
  keeps a trigger drawn only on hover — a `Tree` row's `⋯` — on screen once its
  menu has taken the focus away from the row, rather than fading out and leaving
  the menu hanging off nothing; `.pp-list-more` keys off it, and so can a trigger
  of your own. A data attribute rather than `aria-expanded`, which is the
  trigger's own claim about itself and not a surface's to make.

  `Menu` is that surface holding commands: capsule rows on the sheet, an optional
  tick column (one checkable command opens it for the whole menu, so the labels
  stay on one rule), trailing keystroke hints in the mono face, `{ separator:
  true }` between runs, and the ARIA menu keyboard over all of it — arrows that
  wrap, Home / End, Enter and Space from the buttons themselves, Escape to
  dismiss and Tab to leave. `closeOnSelect={false}` keeps a menu of checkboxes up
  while several are set. Submenus are deliberately absent.

  Two components rather than one because they are two jobs. `Popover` says
  nothing about what floats — no `role`, no name — since a menu, a non-modal
  dialog and a tooltip want three different sets of semantics and a guess would
  be wrong two thirds of the time; the content brings its own, the way `Menu`
  puts `role="menu"` inside it.

- **`IconButton` and `TextButton` can be a trigger.** Both now forward a ref to
  their `<button>` — which is what a `Menu` or `Popover` anchors to — and both
  take **`aria-haspopup`** and **`aria-expanded`**, the trigger's half of the
  contract. A surface cannot set either one for you: it never sees the control
  that opened it, and without them a screen reader announces a plain button and
  never says the menu is open.

- **`Toolbar` folds what it has no room for.** The new **`overflow`** prop gives
  the bar the bargain the window strip already makes: items leave it from the
  trailing end, one at a time, into a `⋯` that opens them as a sheet — built on
  `Popover`, so the sheet stays on screen, dismisses on Escape or an outside
  press, and floats clear of whatever the bar is sitting in. **`overflowLabel`**
  names the button and the sheet.

  One item at a time rather than all or nothing, because a toolbar's contents are
  a list where a strip's are two slots — but an item folds *whole*: a `Platter`
  is one item however many segments are on it, since half a segmented control is
  not a control. **Nothing shrinks** to make room, which is the premise the count
  rests on: a squeezed `Platter` drops its labels and a squeezed `Readout`
  reports `19…`, so a bar out of room is better off taking items away than
  making them smaller. Each item's width is recorded while it is in the bar and
  kept after it leaves, filed under its key rather than its index — that stored
  number is the only one that can decide to put it back.

  `end` does not fold. It is what the bar *reports* rather than what it offers,
  and it already sits at the edge the sheet opens from, so folding it would trade
  a glance for a click — which makes the `⋯` plus whatever `end` holds the floor,
  and narrower than that the bar spills the way it always has. Pressing a button
  in the sheet closes it, the way the strip's does; anything you set rather than
  press — a slider, a toggle — leaves it up. A vertical bar folds against its
  height and so wants one: a column is otherwise as tall as its contents and
  never runs out of room, where a row fills its parent and always has a width.

  Off by default, and deliberately: a bar that spills, wraps or scrolls is a good
  answer too, and which one a layout wants is not this component's call. It also
  has a cost worth knowing about — folding an item moves it into the sheet, which
  re-mounts it, so anything holding state the DOM owns rather than your props
  loses it at the fold.

- **`Table` scrolls sideways when the plate is too narrow for it.** The rows now
  sit in a scroller of their own and hold a floor — so the squeeze falls on the
  plate rather than on the columns, and a row stays a whole capsule instead of
  going to ellipses everywhere at once or, where the declared widths already
  came to more than the plate, running past its edge with its rounded ends
  clipped off. The floor is built from `columns`: every `width` that was
  declared, plus `--pp-table-col-min` (112px) for each column that left it off.
  The new **`minWidth`** prop sets it yourself — a CSS length, or `'0'` for the
  old squeeze. While it is actually scrolling the scroller takes a tab stop, so
  the far columns are reachable without a pointer, and `label` names it as a
  region; a table that fits adds nothing to the tab order.

  The row stays a **whole capsule at every scroll position**. Its ground is no
  longer painted by the cells between them — a row that scrolls is cut square
  wherever the scrollport ends, and no cell can round an edge it doesn't know
  about. One zero-width cell leads each row and carries the capsule as a pseudo,
  pinned to the scrollport and exactly as wide as it, so the cut falls on the
  text instead of on the shape.

### Fixed

- **`Table` no longer overflows its container.** Its cells have always carried
  `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`, but under
  the default `table-layout: auto` a column can never be narrower than its own
  content — so `width: 100%` was a preference, not a limit. A table of long
  values grew past the plate, a `Panel` clipped the rows' outer corners off, and
  the ellipsis never fired, because nothing ever asked a cell to shrink. It now
  lays out `fixed`. That is the table's `min-width: 0` — the same job the flex
  rule already does for a `List`'s label.

### Changed

- **`Tree`'s `onMore` also hands over the element to open a menu on**, as a
  second argument: the ⋯ button when the press came from the pointer, and the
  row itself when it came from the keyboard, where the ⋯ is not what was aimed
  at and is not even on screen yet. Additive — a handler that only wants the
  `id` still fits — and it is what turns the ⋯ from a reported press into a
  menu. The `Tree` example now opens a real `Menu` from it.
- **`.pp-table` and `.pp-table-scroll` are now a pair.** The row's ground
  measures the scroller as a container (`100cqi`), so hand-written table markup
  wants the wrapper too — the component renders it for you. Cells no longer
  carry a `background` or corner radii of their own; both moved to
  `.pp-table-ground`, the zero-width cell that leads every row.
- **`TableColumn.width` is now honoured exactly**, and the columns that leave it
  off split what is left over evenly, where before each took what its own
  content needed. This follows from the fixed layout above. Size the predictable
  columns — a count, a status — and let the open-ended one take the slack.

### Removed

- `Splitter`, which an earlier draft of this section named as coming. It never
  reached a release, so nothing that shipped is affected.

### Notes

- Still unreleased: desktop window chrome (`AppShell`, `TitleBar`,
  `WindowControls`) on a `pretty-panels/window` subpath, and the Electron
  integration behind `pretty-panels/electron`, `pretty-panels/preload` and
  `pretty-panels/main`.
- Docs site: the sidebar card's fill and shadow lived in a narrow-screen media
  block, so above it the card floated over the content with neither — one rule
  now paints it at every width. The overlay pages (`Menu`, `Popover`) join the
  catalogue, and `Toolbar`'s example gains a width slider to fold it with.
- Docs site: props-table descriptions hold a 40ch measure rather than absorbing
  whatever the other columns leave, so a long entry wraps to about three lines
  instead of six or seven and the table scrolls sideways instead of the row
  growing tall. Example wells and the page header drop their borders in favour
  of shadow and spacing.

## [0.3.0-alpha] — 2026-09-24

Five new components, and the stylesheet stops reaching for the network.

### Added

- **`List`** — a stack of capsule rows with a mono readout pinned right.
  Optionally reorderable.
- **`Table`** — `List`'s rows arranged by column, with opt-in sortable headings
  and mono numeric columns.
- **`Tree`** — `List`'s rows arranged by depth, where a drag picks both the gap
  and the destination depth. Optionally reorderable.
- **`Readout`** — a capsule that states a value and nothing else; an atom beside
  `Gauge` under Monitors.
- **`Toolbar`** — a surfaceless row for `Platter`s and `Readout`s: controls lead,
  status pins to the end.
- **`mode="toggle"`** on `IconButton` and `TextButton`, turning either into an
  on/off control that reports through `onChange` instead of `onClick`.
- **`mode="select"`** on `Platter`, making the tray one exclusive choice rather
  than a set of independent buttons. `PlatterItem` gains an optional `value`,
  which is what `onChange` reports.
- Vendored **IBM Plex Sans and JetBrains Mono** (latin subsets, upright, only the
  weights the tokens name), emitted to `dist/fonts/` beside the stylesheet.

### Changed

- **Fonts are no longer fetched at runtime.** The hosted `@import` is gone. It
  failed silently under a desktop app's `default-src 'self'` CSP and offline,
  and the only symptom was every label quietly rendering in the system face.
  Token stacks still fall back to system fonts, so dropping the faces costs
  nothing but the brand.

  `src/styles/index.css` deliberately does not import `fonts.css`: Vite's
  library mode inlines every asset a stylesheet references with no way to opt
  out, which would base64 all eleven files into the bundle and take it from
  ~19 kB to ~330 kB. The `pretty-panels:vendor-fonts` plugin in `vite.config.ts`
  copies the files and prepends the `@font-face` rules at build time instead.

- **`IconButtonProps`, `TextButtonProps` and `PlatterProps` are now union types**
  rather than interfaces, discriminated on `mode`. Existing usage compiles
  unchanged, and no prop was removed or renamed — but `interface Mine extends
  IconButtonProps` no longer type-checks, because a union cannot be extended.
  Use `type Mine = IconButtonProps & { … }`, or target one arm directly through
  the new `IconButtonStandardProps` / `IconButtonToggleProps` exports (and their
  `TextButton` / `Platter` equivalents).

- Shared `clamp` / `cx` / `decimalsOf` helpers moved to an internal
  `components/util.ts` that seventeen components now import instead of
  redeclaring them. Internal only; nothing about it is exported from the
  package.

### Notes

- `ListRow` backs `List`, `Table` and `Tree` but is intentionally **not**
  exported — it is an implementation detail, not a public component.
- Repository only: design-sync configuration, conventions and per-component
  docs and previews now live under `.design-sync/`.

## [0.2.0-alpha] — 2026-09-14

### Added

- Seven new components: `Gauge`, `GaugeRow`, `RadioGroup`, `Select`, `Stepper`,
  `Tabs` and `TextField`. (An eighth, `ControlRow`, exists internally and is not
  exported.)

### Changed

- The hand-picked palette is replaced by the generative **mono** ramp, dialled
  from `--mono-h` / `--mono-s` / `--mono-l`, with `--mono-sgn` reversing the
  offsets on its own when the plate goes dark.
- `Platter` hover moves to `--ctl-deep-hover`.

### Fixed

- **Contrast.** The light plate failed WCAG AA on 17 of 25 text pairs: the five
  capsule grounds rode the plate, so on a light plate they landed mid-grey and
  capsule labels fell to ~3.3:1, with hover reaching 2.7:1. Those grounds are
  now pinned to fixed lightnesses and take only hue and saturation from the
  knobs. All 24 text pairs clear AA in both polarities, tightest 4.90, with no
  non-text pair regressed.
- Nine `--webkit-user-select` typos that declared no-op custom properties, an
  undeclared `--doc-shadow` that left the hero spec pills shadowless, and
  `-webkit-border-*-spacing` with no standard fallback.

### Removed

- Nine dead tokens, the unused `.divider` rule, a redundant
  `.tab[aria-selected]:hover` rule, and dead `border-color` on borderless
  buttons.

## [0.1.0-alpha] — 2026-08-19

### Added

- First release: `Panel`, `Section`, `Slider`, `Vector`, `Toggle`, `IconButton`,
  `TextButton` and `Platter`, shipped as ESM + CJS bundles with TypeScript types
  and a single extracted stylesheet.

[Unreleased]: https://github.com/lucaskellyc/pretty-panels/compare/v0.5.1-beta...HEAD
[0.5.1-beta]: https://github.com/lucaskellyc/pretty-panels/compare/v0.5.0-beta...v0.5.1-beta
[0.5.0-beta]: https://github.com/lucaskellyc/pretty-panels/compare/v0.4.3-beta...v0.5.0-beta
[0.4.3-beta]: https://github.com/lucaskellyc/pretty-panels/compare/v0.4.2-alpha...v0.4.3-beta
[0.4.2-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.4.1-alpha...v0.4.2-alpha
[0.4.1-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.4.0-alpha...v0.4.1-alpha
[0.4.0-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.3.3-alpha...v0.4.0-alpha
[0.3.3-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.3.2-alpha...v0.3.3-alpha
[0.3.2-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.3.1-alpha...v0.3.2-alpha
[0.3.1-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.3.0-alpha...v0.3.1-alpha
[0.3.0-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.2.0-alpha...v0.3.0-alpha
[0.2.0-alpha]: https://github.com/lucaskellyc/pretty-panels/compare/v0.1.0-alpha...v0.2.0-alpha
[0.1.0-alpha]: https://github.com/lucaskellyc/pretty-panels/releases/tag/v0.1.0-alpha
