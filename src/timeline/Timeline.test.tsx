import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createTimeline, type TimelineGroup } from './controller';
import { KeyRow } from './KeyRow';
import { TimelineDock } from './Timeline';

type Prop = 'x' | 'y' | 'size';
const GROUP: TimelineGroup<Prop> = { id: 'dot', name: 'Dot', props: ['x', 'y', 'size'] };

/** A timeline over a plain object, the way an app binds its document. */
function setup() {
  const base: Record<Prop, number> = { x: 10, y: 20, size: 4 };
  const tl = createTimeline<Prop>({ fps: 10, duration: 5, groupOf: () => GROUP.id });
  tl.bind({ get: (p) => base[p], set: (p, v) => (base[p] = v) });
  return { tl, base };
}

describe('createTimeline', () => {
  it('writes a static channel’s edit to the base, and keys an armed one at the playhead', () => {
    const { tl, base } = setup();
    tl.setValue('x', 50);
    expect(base.x).toBe(50);
    expect(tl.anim.get().doc.tracks.x).toBeUndefined();

    tl.toggleArmed('x');
    tl.seek(1);
    tl.setValue('x', 90);
    expect(tl.anim.get().doc.tracks.x!.map((k) => [k.t, k.v])).toEqual([
      [0, 50],
      [1, 90],
    ]);
    expect(tl.valueAt('x', 0.5)).toBeGreaterThan(50);
    expect(tl.valueAt('x', 0.5)).toBeLessThan(90);
  });

  it('freezes the value at the playhead into the base when disarmed', () => {
    const { tl, base } = setup();
    tl.toggleArmed('y');
    tl.seek(2);
    tl.setValue('y', 100);
    tl.seek(2);
    tl.toggleArmed('y');
    expect(tl.anim.get().doc.tracks.y).toBeUndefined();
    expect(base.y).toBe(100);
  });

  it('snaps the playhead to the frame grid and holds it inside the comp', () => {
    const { tl } = setup();
    tl.seek(0.123);
    expect(tl.transport.get().time).toBe(0.1);
    tl.seek(99);
    expect(tl.transport.get().time).toBe(5);
  });

  it('clamps the length and carries a work area that ran to the end', () => {
    const { tl } = setup();
    tl.setDuration(500);
    expect(tl.anim.get().doc.duration).toBe(120);
    expect(tl.transport.get().work.out).toBe(120);
  });

  it('removes a merged mark from every channel keyed there, and undoes it', () => {
    const { tl } = setup();
    tl.toggleArmed('x');
    tl.toggleArmed('size');
    tl.seek(1);
    tl.keyAtPlayhead('x');
    tl.keyAtPlayhead('size');
    tl.removeKey(GROUP, null, 1);
    expect(tl.anim.get().doc.tracks.x!.length).toBe(1);
    expect(tl.anim.get().doc.tracks.size!.length).toBe(1);
    tl.undo();
    expect(tl.anim.get().doc.tracks.x!.length).toBe(2);
  });

  it('ignores edits to a locked group', () => {
    const { tl, base } = setup();
    tl.toggleLocked(GROUP.id);
    tl.setValue('x', 77);
    tl.toggleArmed('x');
    expect(base.x).toBe(10);
    expect(tl.anim.get().doc.tracks.x).toBeUndefined();
  });
});

describe('TimelineDock', () => {
  it('lists its groups and plays from the bar', () => {
    const { tl } = setup();
    render(<TimelineDock timeline={tl} groups={[GROUP]} defaultCollapsed={false} />);
    expect(screen.getByRole('button', { name: 'Dot' })).toBeTruthy();
    const play = screen.getByRole('button', { name: 'Play' });
    act(() => fireEvent.click(play));
    expect(tl.transport.get().playing).toBe(true);
    expect(play.getAttribute('aria-pressed')).toBe('true');
    act(() => tl.toggle());
    tl.dispose();
  });

  it('folds and unfolds, controlled or not', () => {
    const { tl } = setup();
    const { container } = render(<TimelineDock timeline={tl} groups={[GROUP]} />);
    const dock = container.querySelector('.pp-timeline')!;
    expect(dock.classList.contains('is-collapsed')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Expand timeline' }));
    expect(dock.classList.contains('is-collapsed')).toBe(false);
  });

  it('hides the items it is told to while folded', () => {
    const { tl } = setup();
    const tools = [
      <button key="rec">Rec</button>,
      <button key="still">Still</button>,
    ];
    // Mounted unfolded: jsdom has no layout, so the bar's fold can never grow
    // past the items it first had.
    render(<TimelineDock timeline={tl} groups={[GROUP]} tools={tools} defaultCollapsed={false} hideWhenCollapsed={['loop', 'graph', 'rec']} />);
    expect(screen.getByRole('button', { name: 'Loop the work area' })).toBeTruthy();
    expect(screen.getByText('Graph')).toBeTruthy();
    expect(screen.getByText('Rec')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse timeline' }));
    expect(screen.queryByRole('button', { name: 'Loop the work area' })).toBeNull();
    expect(screen.queryByText('Graph')).toBeNull();
    expect(screen.queryByText('Rec')).toBeNull();
    expect(screen.getByText('Still')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go to start' })).toBeTruthy();
  });
});

describe('KeyRow', () => {
  it('arms its channel and keys the frame under the playhead', () => {
    const { tl } = setup();
    render(
      <KeyRow timeline={tl} prop="size">
        <span>control</span>
      </KeyRow>,
    );
    const diamond = screen.getByRole('button', { name: 'Add keyframe' }) as HTMLButtonElement;
    expect(diamond.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Animate' }));
    expect(tl.anim.get().doc.tracks.size).toHaveLength(1);
    // Arming keys the playhead's frame, so the diamond there is filled.
    expect(screen.getByRole('button', { name: 'Remove keyframe' })).toBeTruthy();
    act(() => tl.seek(2));
    fireEvent.click(screen.getByRole('button', { name: 'Add keyframe' }));
    expect(tl.anim.get().doc.tracks.size).toHaveLength(2);
  });

  it('renders the control alone without a timeline', () => {
    const { container } = render(
      <KeyRow prop="size">
        <span>control</span>
      </KeyRow>,
    );
    expect(container.querySelector('.pp-key-gutter')).toBeNull();
    expect(screen.getByText('control')).toBeTruthy();
  });
});
