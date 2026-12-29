import type { CSSProperties } from 'react';
import { Icon, Platter } from '../src';
import type { History } from './history';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const UNDO_KEY = MAC ? '⌘Z' : 'Ctrl+Z';
const REDO_KEY = MAC ? '⇧⌘Z' : 'Ctrl+Shift+Z';

/** Redo is undo's arrow turned round. */
const MIRRORED = { transform: 'scaleX(-1)' };

/**
 * Undo | Redo, on a capsule of its own in the stage's top row: the studios'
 * on-screen half of ⌘Z, and the only half a touch screen has. Each button
 * greys out with nothing to step to.
 */
export function HistoryButtons({ history, className, style }: { history: History; className?: string; style?: CSSProperties }) {
  return (
    <div className={`plate-capsule${className ? ` ${className}` : ''}`} style={style}>
      <Platter
        label="History"
        items={[
          {
            icon: <Icon name="undo" size={20} />,
            label: `Undo (${UNDO_KEY})`,
            onClick: history.undo,
            disabled: !history.canUndo,
          },
          {
            icon: <Icon name="undo" size={20} style={MIRRORED} />,
            label: `Redo (${REDO_KEY})`,
            onClick: history.redo,
            disabled: !history.canRedo,
          },
        ]}
      />
    </div>
  );
}
