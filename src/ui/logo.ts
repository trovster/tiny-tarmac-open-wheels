const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** A waving chequered flag, 5 squares by 3: `at` is a point on the cloth, from 0 to 1 each way. */
const at = (u: number, v: number) => `${(-17 + 122 * u - 9 * v).toFixed(1)} ${(46 + 72 * v - 8 * Math.sin(2 * Math.PI * u)).toFixed(1)}`
const cloth = (u0: number, u1: number, v0: number, v1: number) => {
  const across = Array.from({ length: 9 }, (_, i) => u0 + (u1 - u0) * i / 8)
  return `M${[...across.map(u => at(u, v0)), ...across.reverse().map(u => at(u, v1))].join('L')}z`
}
const SQUARES = Array.from({ length: 15 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => cloth(x / 5, (x + 1) / 5, y / 3, (y + 1) / 3)).join('')
const POLE = 'M-35 168L-16 42'
/** The Flat Out flag, the same on every game in the series. */
export const FLAG = `<path d="${POLE}" stroke="#1d1e23" stroke-width="18" stroke-linecap="round"/><path d="${POLE}" stroke="#7b8594" stroke-width="7" stroke-linecap="round"/>
    <path fill="#fff" d="${cloth(0, 1, 0, 1)}"/><path fill="#1d1e23" d="${SQUARES}"/><path fill="none" stroke="#1d1e23" stroke-width="7" stroke-linejoin="round" d="${cloth(0, 1, 0, 1)}"/>`
/** The app icon: a single-seater from the side, on a kerb, about 300 × 250 with its outline. */
const BODY = 'M-2 150q30-14 92-20l16-20 22-2 6 14q34 2 52-22l14-2-4 34 24 6 2 24H2q-10-4-4-12z', REAR = 'M202 74h52v16h-10l-8 40h-14l4-40h-24z', NOSE = 'M-20 158h48v14h-48z'
/** The car is drawn facing left, and flipped to face right, like every other game's. */
const RIGHT = 'translate(234 0) scale(-1 1)'
const tyre = (x: number, r: number) => `<circle cx="${x}" cy="${196 - r}" r="${r}"`
/** The car on its own, without the flag or the ground, and the white border that goes behind it: for the icon and the logo. */
const CAR = `<g transform="${RIGHT}" stroke="#1d1e23" stroke-width="8" stroke-linejoin="round">
    <path fill="#fff6e4" d="${REAR}"/><path fill="#fff6e4" d="${NOSE}"/><path fill="#7fd8f5" d="${BODY}"/>
    <circle cx="117" cy="106" r="17" fill="#ffbe3d"/><path fill="none" stroke-width="7" stroke-linecap="round" d="M104 108h16"/>
    ${tyre(50, 31)} fill="#2f3138"/>${tyre(210, 36)} fill="#2f3138"/>${tyre(50, 31).replace('r="31"', 'r="12"')} fill="#ffbe3d"/>${tyre(210, 36).replace('r="36"', 'r="14"')} fill="#ffbe3d"/>
  </g>`
const OUTLINE = `<g transform="${RIGHT}"><path d="${BODY}"/><path d="${REAR}"/><path d="${NOSE}"/>${tyre(50, 31)}/>${tyre(210, 36)}/><circle cx="126" cy="106" r="22"/></g>`
export const ICON = `
  <g fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round"><path d="M-19 195h272v26H-19zM24 160h160v36H24z"/>${OUTLINE}<path transform="translate(100 -38) scale(1.02)" d="${cloth(0, 1, 0, 1)}"/><path d="M64 133L84 5"/></g>
  <g transform="translate(100 -38) scale(1.02)">${FLAG}</g>
  <g stroke="#1d1e23" stroke-width="8" stroke-linejoin="round">
    <path fill="#fff" d="M-19 195h272v26H-19z"/><path fill="#d8352c" stroke="none" d="M-11 199h42v18h-42zM75 199h42v18H75zM161 199h42v18h-42z"/><path fill="none" d="M-19 195h272v26H-19z"/>
  </g>
  ${CAR}`
/** Where they stand on the logo: the flag is in the same place on every Flat Out game, and stays inside the end of the slab under it. */
const CAR_AT = 'translate(561 9) scale(.96)', FLAG_AT = 'translate(860 34) scale(.95)'
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: Tiny Tarmac's road-sign slabs with the car and the Flat Out flag, and a plate for the game's name. */
export const LOGO = `<svg class="logo-art" viewBox="0 -4 1000 604" role="img" aria-label="Tiny Tarmac: Open Wheels">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="${FLAG_AT}"><path d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="50" stroke-linecap="round"/></g><g transform="${CAR_AT}">${OUTLINE}<path d="M24 160h160v36H24z"/></g><path d="M196 414h610l-14 102H182z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="${FLAG_AT}">${FLAG}</g>
    <g transform="${CAR_AT}">${CAR}</g>
    <path fill="#7fd8f5" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M196 416h610l-14 100H182z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="90" fill="#26272d" textLength="520" lengthAdjust="spacingAndGlyphs">OPEN WHEELS</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" stroke-linejoin="round" paint-order="stroke">Brake late, not never.</text>`)}
  </g></svg>`
