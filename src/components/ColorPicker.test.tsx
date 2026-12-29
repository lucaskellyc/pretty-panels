import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ColorPicker } from './ColorPicker';

function Owned({ start = '#50c878', onChange }: { start?: string; onChange?: (hex: string) => void }) {
  const [value, setValue] = useState(start);
  return (
    <ColorPicker
      label="Tint"
      value={value}
      onChange={(hex) => {
        setValue(hex);
        onChange?.(hex);
      }}
    />
  );
}

describe('ColorPicker', () => {
  it('paints the capsule with the color and names it by its label', () => {
    render(<Owned />);
    const button = screen.getByRole('button', { name: /Tint/ });
    expect(button.textContent).toBe('#50C878');
    expect(button.style.getPropertyValue('--pp-color')).toBe('#50c878');
  });

  it('opens onto the RGB channels and reports a scrubbed channel as hex', () => {
    const onChange = vi.fn();
    render(<Owned onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Tint/ }));
    const r = screen.getByLabelText('R') as HTMLInputElement;
    expect(r.value).toBe('80');
    fireEvent.focus(r);
    fireEvent.change(r, { target: { value: '255' } });
    expect(onChange).toHaveBeenLastCalledWith('#ffc878');
  });

  it('commits a typed hex on Enter and restores it on Escape', () => {
    const onChange = vi.fn();
    render(<Owned onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Tint/ }));
    const hex = screen.getByLabelText('Hex') as HTMLInputElement;
    fireEvent.focus(hex);
    fireEvent.change(hex, { target: { value: '#f00' } });
    fireEvent.keyDown(hex, { key: 'Enter' });
    fireEvent.blur(hex);
    expect(onChange).toHaveBeenLastCalledWith('#ff0000');
    fireEvent.focus(hex);
    fireEvent.change(hex, { target: { value: '0000ff' } });
    expect(onChange).toHaveBeenLastCalledWith('#0000ff');
    fireEvent.keyDown(hex, { key: 'Escape' });
    fireEvent.blur(hex);
    expect(onChange).toHaveBeenLastCalledWith('#ff0000');
  });

  it('keeps the hue through black', () => {
    render(<Owned start="#ff8000" />);
    fireEvent.click(screen.getByRole('button', { name: /Tint/ }));
    const pad = screen.getByRole('slider', { name: 'Saturation and brightness' });
    const hue = screen.getByRole('slider', { name: 'Hue' });
    expect(hue.getAttribute('aria-valuenow')).toBe('30');
    for (let i = 0; i < 10; i++) fireEvent.keyDown(pad, { key: 'ArrowDown', shiftKey: true });
    expect(screen.getByRole('button', { name: /Tint/ }).textContent).toBe('#000000');
    expect(hue.getAttribute('aria-valuenow')).toBe('30');
    for (let i = 0; i < 10; i++) fireEvent.keyDown(pad, { key: 'ArrowUp', shiftKey: true });
    expect(screen.getByRole('button', { name: /Tint/ }).textContent).toBe('#FF8000');
  });
});
