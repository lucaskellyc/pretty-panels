import type { Ref } from 'react';
import { DockPanel, Icon, type IconName } from '../../src';
import type { FontProject } from './font/model';
import { codepointLabel } from './font/model';
import { Inspector } from './Inspector';
import type { TimelineController } from '../../src';
import type { AnimProp } from './timeline/channels';
import type { EditMessage } from './types';

/** The docked column's width, which framing keeps the sheet clear of. */
export const DOCK_W = 320;
/** A rolled-up plate's icon, in px at its 24px size. */
const DOCK_ICON_SIZE = 24;

/** Icons whose ink sits off the middle of their frame, and the nudge that
 *  puts it back, in px at DOCK_ICON_SIZE: the negated centre of their ink,
 *  measured off the rendered glyph. The marquee's box outline outweighs its
 *  cursor, so its mass sits up and to the left. Under ~0.5px is left alone. */
const OPTICAL_OFFSET: Partial<Record<IconName, [number, number]>> = {
  marquee: [1.5, 1.5],
};

/** A kit icon sized for a rolled-up plate and centred by eye rather than by
 *  its frame. */
export function DockIcon({ name }: { name: IconName }) {
  const [x, y] = OPTICAL_OFFSET[name] ?? [0, 0];
  return (
    <span className="pt-dock-glyph" style={x || y ? { translate: `${x}px ${y}px` } : undefined}>
      <Icon name={name} size={DOCK_ICON_SIZE} />
    </span>
  );
}

/**
 * The inspector, docked over the stage's top-right corner. Edits go straight
 * to the studio's handler.
 */
export function Dock({
  dockRef,
  columnClass,
  width,
  reserve,
  sheet,
  project,
  keys,
  char,
  collapsed,
  onCollapsedChange,
  onEdit,
  onImport,
  onExport,
  onOpen,
  onSave,
  onHome,
}: {
  /** The DockPanel (the circle and plate's wrapper), measured for the room
   *  the open plate leaves the stage. */
  dockRef?: Ref<HTMLDivElement>;
  /** ' is-compact' when the stage is too narrow for both columns (App's
   *  MIN_ROOM), ' is-compact is-phone' when a plate spans it. */
  columnClass: string;
  /** The column's width, and the plate's open width. */
  width: number;
  /** What of the column the plate leaves to others (DockPanel's `reserve`). */
  reserve: number;
  /** Open as a bottom sheet (DockPanel's `sheet`). */
  sheet: boolean;
  /** The project at the playhead. */
  project: FontProject;
  keys: TimelineController<AnimProp>;
  char: string | null;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onEdit: (edit: EditMessage) => void;
  onImport: () => void;
  onExport: () => void;
  onOpen: () => void;
  onSave: () => void;
  onHome: () => void;
}) {
  const title = char ? `${char}  ${codepointLabel(char)}` : 'Inspector';

  return (
    // A column down the right edge; a tall inspector scrolls inside it.
    <div className={`pt-dock${columnClass}`} style={{ width }}>
      <DockPanel
        ref={dockRef}
        title={title}
        icon={<DockIcon name="dial" />}
        width={width}
        reserve={reserve}
        sheet={sheet}
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
      >
        <Inspector
          project={project}
          keys={keys}
          char={char}
          onBearingChange={(side, value) => char && onEdit({ type: side, char, value })}
          onWidthChange={(value) => char && onEdit({ type: 'width', char, value })}
          onOffsetChange={(value) => char && onEdit({ type: 'offsetY', char, value })}
          onStretchAtChange={(value) => char && onEdit({ type: 'stretchAt', char, value })}
          onTrimChange={(field, value) => char && onEdit({ type: 'trim', char, field, value })}
          onWeightChange={(value) => onEdit({ type: 'weight', value })}
          onFontChange={(field, value) => onEdit({ type: 'font', field, value })}
          onCapChange={(cap) => onEdit({ type: 'cap', cap })}
          onNameChange={(field, value) => onEdit({ type: 'name', field, value })}
          onImport={onImport}
          onExport={onExport}
          onOpen={onOpen}
          onSave={onSave}
          onHome={onHome}
        />
      </DockPanel>
    </div>
  );
}
