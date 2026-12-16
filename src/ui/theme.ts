import { UI } from '../config';

/** Puts the spec palette and fonts from `src/config` into CSS variables. */
export function applyTheme(root: HTMLElement): void {
  const { palette, fonts, titleSkewDegrees } = UI;
  const variables: Record<string, string> = {
    '--bg': palette.background,
    '--text': palette.text,
    '--accent': palette.accent,
    '--danger': palette.danger,
    '--hp': palette.hp,
    '--ammo': palette.ammo,
    '--panel': palette.panel,
    '--panel-border': palette.panelBorder,
    '--muted': palette.muted,
    '--sign': palette.sign,
    '--font-title': fonts.title,
    '--font-label': fonts.label,
    '--font-body': fonts.body,
    '--title-skew': `${titleSkewDegrees}deg`,
  };
  for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
}
