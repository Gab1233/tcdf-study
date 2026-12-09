import { describe, expect, it } from 'vitest';

import { paletteOf, parseScheme, ratingColorsOf, themedCache } from '@/ui/palette';

describe('modo claro e escuro', () => {
  it('as cores acompanham o modo escolhido', () => {
    const light = paletteOf('light');
    const dark = paletteOf('dark');
    expect(light.surface).toBe('#FFFFFF');
    expect(light.panel).toBe('#17211E');
    expect(dark.surface).toBe('#161C1A');
    expect(dark.ink).toBe('#E6EBE8');
    expect(ratingColorsOf('dark').BOM.fg).toBe('#AFCDF4');
    expect(ratingColorsOf('light').BOM.fg).toBe('#1b4f94');
    expect(parseScheme('dark')).toBe('dark');
    expect(parseScheme('qualquer')).toBe('light');
  });

  it('themedCache faz cache uma vez por modo', () => {
    let calls = 0;
    const styles = themedCache((colors) => {
      calls++;
      return { box: { backgroundColor: colors.bg } };
    });
    expect(styles('light').box.backgroundColor).toBe('#F4F5F2');
    expect(styles('light').box.backgroundColor).toBe('#F4F5F2');
    expect(styles('dark').box.backgroundColor).toBe('#0E1311');
    expect(styles('light').box.backgroundColor).toBe('#F4F5F2');
    expect(calls).toBe(2);
  });
});
