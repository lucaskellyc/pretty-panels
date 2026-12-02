import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CommandPalette, matchCommand, type Command } from './CommandPalette';

const COMMANDS: Command[] = [
  { id: 'new', label: 'New project', group: 'File', shortcut: '⌘N' },
  { id: 'save', label: 'Save', group: 'File', disabled: true },
  { id: 'export', label: 'Export movie', group: 'File', keywords: ['render'] },
  { id: 'undo', label: 'Undo', group: 'Edit' },
];

function Host({ onSelect }: { onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <CommandPalette open={open} onClose={() => setOpen(false)} commands={COMMANDS} onSelect={onSelect} />
    </>
  );
}

const field = () => screen.getByRole('combobox');
const options = () => screen.getAllByRole('option');
const lit = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '');

describe('matchCommand', () => {
  it('ranks a run at the start over one at a word start over one anywhere', () => {
    const start = matchCommand('pro', 'Projects')!.score;
    const word = matchCommand('pro', 'New project')!.score;
    const inside = matchCommand('ject', 'New project')!.score;
    expect(start).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(inside);
  });

  it('finds scattered letters in order, below any unbroken run, and says which', () => {
    const m = matchCommand('nwp', 'New project')!;
    expect(m.hits).toEqual([0, 2, 4]);
    expect(m.score).toBeLessThan(matchCommand('ject', 'New project')!.score);
    expect(matchCommand('pwn', 'New project')).toBeNull();
  });
});

describe('CommandPalette', () => {
  it('opens with the focus in its field and the first command lit, grouped under headings', () => {
    render(<Host onSelect={() => {}} />);
    fireEvent.click(screen.getByText('Open'));
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    expect(document.activeElement).toBe(field());
    expect(lit()?.textContent).toContain('New project');
    expect(screen.getByRole('group', { name: 'File' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Edit' })).toBeTruthy();
  });

  it('walks the list with the arrows, wrapping and skipping disabled commands', () => {
    render(<Host onSelect={() => {}} />);
    fireEvent.click(screen.getByText('Open'));
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    expect(lit()?.textContent).toContain('Export movie');
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    expect(lit()?.textContent).toContain('New project');
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    expect(lit()?.textContent).toContain('Undo');
  });

  it('narrows as you type, bolds the matched letters, and finds by keyword', () => {
    render(<Host onSelect={() => {}} />);
    fireEvent.click(screen.getByText('Open'));
    fireEvent.change(field(), { target: { value: 'und' } });
    expect(options()).toHaveLength(1);
    expect(options()[0].querySelector('mark')?.textContent).toBe('Und');
    fireEvent.change(field(), { target: { value: 'render' } });
    expect(options()[0].textContent).toContain('Export movie');
    fireEvent.change(field(), { target: { value: 'zzz' } });
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No matching commands')).toBeTruthy();
  });

  it('runs the lit command on Enter, then closes and hands the focus back', () => {
    const onSelect = vi.fn();
    render(<Host onSelect={onSelect} />);
    const trigger = screen.getByText('Open');
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.change(field(), { target: { value: 'exp' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('export');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('runs a clicked command but not a disabled one, and closes on Escape', () => {
    const onSelect = vi.fn();
    render(<Host onSelect={onSelect} />);
    fireEvent.click(screen.getByText('Open'));
    fireEvent.click(screen.getByText('Save'));
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Undo'));
    expect(onSelect).toHaveBeenCalledWith('undo');
    fireEvent.click(screen.getByText('Open'));
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
