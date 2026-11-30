import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DockPanel } from './DockPanel';

describe('DockPanel', () => {
  it('opens and closes from its circle, labelled by the title', () => {
    render(
      <DockPanel title="Inspector" icon={<svg />} defaultCollapsed>
        <p>body</p>
      </DockPanel>,
    );
    const orb = screen.getByRole('button', { name: 'Show Inspector' });
    expect(orb.getAttribute('aria-expanded')).toBe('false');
    expect(orb.closest('.pp-dock')!.classList.contains('is-open')).toBe(false);
    fireEvent.click(orb);
    expect(orb.getAttribute('aria-label')).toBe('Hide Inspector');
    expect(orb.closest('.pp-dock')!.classList.contains('is-open')).toBe(true);
  });

  it('keeps a closed plate inert', () => {
    const { container } = render(
      <DockPanel title="Inspector" icon={<svg />} defaultCollapsed>
        x
      </DockPanel>,
    );
    const panel = container.querySelector<HTMLElement>('.panel')!;
    expect(panel.inert).toBe(true);
    fireEvent.click(screen.getByRole('button'));
    expect(panel.inert).toBe(false);
  });

  it('is controlled by collapsed, reporting through onCollapsedChange without changing itself', () => {
    const onCollapsedChange = vi.fn();
    render(
      <DockPanel title="Inspector" icon={<svg />} collapsed={false} onCollapsedChange={onCollapsedChange}>
        x
      </DockPanel>,
    );
    const orb = screen.getByRole('button');
    fireEvent.click(orb);
    expect(onCollapsedChange).toHaveBeenCalledWith(true);
    expect(orb.getAttribute('aria-expanded')).toBe('true');
  });

  it('hangs from the start side when asked', () => {
    const { container } = render(
      <DockPanel title="Glyphs" icon={<svg />} align="start">
        x
      </DockPanel>,
    );
    expect(container.querySelector('.pp-dock')!.classList.contains('is-start')).toBe(true);
  });
});
