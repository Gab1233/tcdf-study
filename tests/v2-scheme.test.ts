import { describe, expect, it } from 'vitest';

import { applyScheme, colors, currentScheme, ratingColors, themed } from '@/ui/palette';

describe('modo claro e escuro', () => {
  it('as cores acompanham o modo escolhido', () => {
    applyScheme('light');
    expect(colors.surface).toBe('#FFFFFF');
    expect(colors.panel).toBe('#17211E');
    applyScheme('dark');
    expect(currentScheme()).toBe('dark');
    expect(colors.surface).toBe('#161C1A');
    expect(colors.ink).toBe('#E6EBE8');
    expect(ratingColors.BOM.fg).toBe('#AFCDF4');
    applyScheme('light');
    expect(ratingColors.BOM.fg).toBe('#1b4f94');
  });

  it('valores feitos com themed são refeitos uma vez por modo', () => {
    let calls = 0;
    const tone = themed(() => {
      calls++;
      return { bg: colors.bg };
    });
    applyScheme('light');
    expect(tone.bg).toBe('#F4F5F2');
    expect(tone.bg).toBe('#F4F5F2');
    applyScheme('dark');
    expect(tone.bg).toBe('#0E1311');
    applyScheme('light');
    expect(tone.bg).toBe('#F4F5F2');
    expect(calls).toBe(2);
  });
});
