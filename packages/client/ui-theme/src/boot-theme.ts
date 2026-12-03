/**
 * Theme bootstrap row for the browser's pre-plugin interval. Each index
 * render embeds the current durable preference, font sizes, and font-family
 * lists. Head CSS colors the document canvas before script execution; the body
 * script installs the palette selector and font variables that the client
 * presenters adopt.
 *
 * A built-in palette id paints that palette's own ground, so the first frame
 * already belongs to the chosen theme. `system` (and an id from a newer build)
 * falls back to the neutral pair and follows the operating system.
 */

import type { IndexInjection } from '@deepseek-ai/dsh-host-webserver'
import { paletteById } from './theme-palettes.ts'
import {
  DEFAULT_FONT_SIZES, DEFAULT_PREFERENCE, FONT_ROLES, FONT_SIZE_SPECS, fontFamilyVariable, normalizeFontFamily,
  type FontFamilies, type FontSizes, type ThemePreference,
} from './theme-settings.ts'

const LIGHT_BACKGROUND = '#fff'
const DARK_BACKGROUND = '#151517'

/** CSS that colors the document canvas before any script executes. */
function bootThemeStyle(preference: ThemePreference): string {
  const palette = paletteById(preference)
  if (palette !== undefined) {
    // The palette's own aliases ride the same rule as the ground: the interval
    // before the theme presenter runs otherwise paints the base sheet's tokens,
    // which is a different palette.
    const tokens = Object.entries(palette.tokens).map(([name, value]) => `${name}:${value}`).join(';')
    return `:root{color-scheme:${palette.colorScheme}}body{background-color:${palette.ground};--dsh-boot-bg:${palette.ground};${tokens}}`
  }
  const light = `:root{color-scheme:light}body{background-color:${LIGHT_BACKGROUND};--dsh-boot-bg:${LIGHT_BACKGROUND}}`
  const dark = `:root{color-scheme:dark}body{background-color:${DARK_BACKGROUND};--dsh-boot-bg:${DARK_BACKGROUND}}`
  return `${light}@media(prefers-color-scheme:dark){${dark}}`
}

/** Build the body script that installs the palette selector and font variables. */
function bootThemeBodyScript(preference: ThemePreference, fontSizes: FontSizes, fontFamilies: FontFamilies): string {
  const scheme = paletteById(preference)?.colorScheme ?? null
  const sizes = FONT_ROLES.map(role =>
    `\n  document.body.style.setProperty(${JSON.stringify(FONT_SIZE_SPECS[role].variable)}, ${JSON.stringify(`${fontSizes[role]}px`)})`).join('')
  const families = FONT_ROLES.flatMap((kind) => {
    const list = normalizeFontFamily(fontFamilies[kind])
    return list === '' ? [] : [`\n  document.body.style.setProperty(${JSON.stringify(fontFamilyVariable(kind))}, ${JSON.stringify(list)})`]
  }).join('')
  return `(() => {
  const preference = ${JSON.stringify(preference)}
  const paletteScheme = ${JSON.stringify(scheme)}
  const systemDark = paletteScheme === null && preference === 'system'
    && typeof matchMedia !== 'undefined'
    && matchMedia('(prefers-color-scheme: dark)').matches
  const dark = paletteScheme === 'dark' || systemDark
  document.documentElement.dataset.dsThemeSource = preference
  document.body.toggleAttribute('data-ds-dark-theme', dark)${sizes}${families}
})()`
}

/**
 * Theme bootstrap rows: head CSS colors the document canvas before
 * first paint, then the body script installs the palette selector, font
 * sizes, and font families before the shell mount and module script.
 * @param preference - Current Host-backed preference; a palette id also fixes the ground.
 * @param fontSizes - Current Host-backed font sizes in px by role.
 * @param fontFamilies - Current Host-backed font lists; each is normalized before embedding.
 * @returns head and body script rows in execution order.
 */
export function bootThemeInjections(
  preference: ThemePreference = DEFAULT_PREFERENCE,
  fontSizes: FontSizes = DEFAULT_FONT_SIZES,
  fontFamilies: FontFamilies = { text: '', code: '', terminal: '' },
): IndexInjection[] {
  return [
    { kind: 'style', text: bootThemeStyle(preference) },
    { kind: 'script', placement: 'body', text: bootThemeBodyScript(preference, fontSizes, fontFamilies) },
  ]
}
