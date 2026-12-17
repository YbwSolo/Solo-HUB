// The flash on the wall: every design is ours, drawn as paths in a 100 x 100 box.
// `lines` are the outlines a client's stencil carries; `fills` are the areas shaded, each with its ink.
// Level is how far into a career the design turns up; pay is the base price in pounds.

export type Fill = { d: string; ink: string }
export type Design = { id: string; name: string; level: number; pay: number; lines: string[]; fills: Fill[] }

export const INKS: Record<string, { name: string; hex: string }> = {
  black: { name: 'Black', hex: '#0c0c10' },
  grey: { name: 'Grey wash', hex: '#4a4a52' },
  red: { name: 'Red', hex: '#b3121e' },
  green: { name: 'Green', hex: '#1d7a3c' },
  yellow: { name: 'Yellow', hex: '#e6b417' },
  blue: { name: 'Blue', hex: '#1f4aa8' },
  purple: { name: 'Purple', hex: '#6a2c91' },
  orange: { name: 'Orange', hex: '#e0661b' },
}

const heart = 'M50 84 C20 64 10 46 18 32 C26 18 44 20 50 34 C56 20 74 18 82 32 C90 46 80 64 50 84 Z'

export const DESIGNS: Design[] = [
  { id: 'heart', name: 'Simple heart', level: 1, pay: 40,
    lines: [heart], fills: [{ d: heart, ink: 'red' }] },
  { id: 'star', name: 'Nautical star', level: 1, pay: 55,
    lines: ['M50 10 L61 38 L91 39 L67 58 L75 88 L50 71 L25 88 L33 58 L9 39 L39 38 Z', 'M50 10 L50 71 M91 39 L33 58 M75 88 L39 38 M25 88 L61 38 M9 39 L67 58'],
    fills: [{ d: 'M50 10 L61 38 L50 50 Z M91 39 L67 58 L50 50 Z M75 88 L50 71 L50 50 Z M25 88 L33 58 L50 50 Z M9 39 L39 38 L50 50 Z', ink: 'black' }] },
  { id: 'moon', name: 'Crescent moon', level: 1, pay: 60,
    lines: ['M58 12 C30 16 16 40 22 62 C28 84 54 94 74 82 C52 82 36 66 36 46 C36 30 46 18 58 12 Z', 'M72 28 L75 36 L83 37 L77 42 L79 50 L72 45 L65 50 L67 42 L61 37 L69 36 Z'],
    fills: [{ d: 'M58 12 C30 16 16 40 22 62 C28 84 54 94 74 82 C52 82 36 66 36 46 C36 30 46 18 58 12 Z', ink: 'yellow' }, { d: 'M72 28 L75 36 L83 37 L77 42 L79 50 L72 45 L65 50 L67 42 L61 37 L69 36 Z', ink: 'yellow' }] },
  { id: 'bolt', name: 'Lightning bolt', level: 2, pay: 70,
    lines: ['M58 6 L26 54 L46 54 L36 94 L74 40 L54 40 L66 6 Z'],
    fills: [{ d: 'M58 6 L26 54 L46 54 L36 94 L74 40 L54 40 L66 6 Z', ink: 'yellow' }] },
  { id: 'anchor', name: 'Anchor', level: 2, pay: 90,
    lines: ['M50 14 C44 14 40 18 40 23 C40 28 44 32 50 32 C56 32 60 28 60 23 C60 18 56 14 50 14 Z', 'M47 32 L47 82 M53 32 L53 82', 'M34 42 L66 42 M34 47 L66 47', 'M16 58 C18 76 34 88 50 88 C66 88 82 76 84 58', 'M22 58 C24 72 36 82 50 82 C64 82 76 72 78 58', 'M16 58 L12 64 M16 58 L22 60 M84 58 L88 64 M84 58 L78 60'],
    fills: [{ d: 'M47 32 L53 32 L53 82 L47 82 Z M34 42 L66 42 L66 47 L34 47 Z M16 58 C18 76 34 88 50 88 C66 88 82 76 84 58 L78 58 C76 72 64 82 50 82 C36 82 24 72 22 58 Z', ink: 'black' }] },
  { id: 'diamond', name: 'Diamond', level: 2, pay: 85,
    lines: ['M30 20 L70 20 L88 40 L50 90 L12 40 Z', 'M12 40 L88 40 M30 20 L40 40 L50 20 L60 40 L70 20 M40 40 L50 90 L60 40'],
    fills: [{ d: 'M30 20 L50 20 L40 40 L12 40 Z M70 20 L88 40 L60 40 Z', ink: 'blue' }, { d: 'M50 20 L60 40 L40 40 Z M12 40 L40 40 L50 90 Z', ink: 'grey' }] },
  { id: 'dagger', name: 'Dagger', level: 3, pay: 120,
    lines: ['M50 6 L58 20 L58 62 L42 62 L42 20 Z', 'M50 10 L50 60', 'M30 62 L70 62 L70 68 L30 68 Z', 'M45 68 L55 68 L55 86 L45 86 Z', 'M50 86 C44 86 42 90 42 92 C42 96 46 98 50 98 C54 98 58 96 58 92 C58 90 56 86 50 86 Z'],
    fills: [{ d: 'M50 6 L58 20 L58 62 L42 62 L42 20 Z', ink: 'grey' }, { d: 'M30 62 L70 62 L70 68 L30 68 Z M50 86 C44 86 42 90 42 92 C42 96 46 98 50 98 C54 98 58 96 58 92 C58 90 56 86 50 86 Z', ink: 'yellow' }, { d: 'M45 68 L55 68 L55 86 L45 86 Z', ink: 'red' }] },
  { id: 'rose', name: 'Rose', level: 3, pay: 150,
    lines: ['M50 22 C34 22 24 34 26 48 C28 62 40 70 50 70 C60 70 72 62 74 48 C76 34 66 22 50 22 Z', 'M50 32 C42 32 38 38 40 44 C42 50 50 52 54 48 C58 44 56 38 50 36', 'M30 44 C36 54 46 58 56 56', 'M70 42 C66 54 58 60 48 62', 'M50 70 C50 80 48 88 44 96', 'M48 80 C40 74 30 76 26 82 C34 86 42 84 48 80 Z', 'M49 86 C56 80 66 80 70 86 C62 90 54 90 49 86 Z'],
    fills: [{ d: 'M50 22 C34 22 24 34 26 48 C28 62 40 70 50 70 C60 70 72 62 74 48 C76 34 66 22 50 22 Z', ink: 'red' }, { d: 'M48 80 C40 74 30 76 26 82 C34 86 42 84 48 80 Z M49 86 C56 80 66 80 70 86 C62 90 54 90 49 86 Z', ink: 'green' }] },
  { id: 'swallow', name: 'Swallow', level: 4, pay: 170,
    lines: ['M50 40 C58 34 72 30 92 34 C78 38 68 44 62 50 C70 52 78 58 82 66 C72 62 62 58 54 58 L46 78 L42 64 L28 72 L36 58 C26 56 16 50 8 40 C22 44 34 44 42 42 C44 38 46 36 50 40 Z', 'M42 42 C44 46 48 50 54 52'],
    fills: [{ d: 'M50 40 C58 34 72 30 92 34 C78 38 68 44 62 50 C56 48 52 46 50 40 Z M8 40 C22 44 34 44 42 42 C40 48 38 54 36 58 C26 56 16 50 8 40 Z', ink: 'blue' }, { d: 'M42 42 C44 46 48 50 54 52 L54 58 L46 78 L42 64 L28 72 L36 58 Z', ink: 'red' }] },
  { id: 'snake', name: 'Snake', level: 4, pay: 190,
    lines: ['M30 14 C44 8 58 14 56 26 C54 36 36 38 34 50 C32 62 50 66 60 60 C72 52 78 62 70 72 C62 82 44 86 36 92', 'M38 16 C48 14 52 20 50 26 C48 32 32 36 28 48 C24 62 42 74 58 66 C66 62 70 66 66 72 C60 80 44 82 34 88', 'M30 14 C26 16 24 20 28 22 C30 24 36 20 38 16', 'M34 92 L28 96 M36 92 L32 98'],
    fills: [{ d: 'M30 14 C44 8 58 14 56 26 C54 36 36 38 34 50 C32 62 50 66 60 60 C72 52 78 62 70 72 C62 82 44 86 36 92 L34 88 C44 82 60 80 66 72 C70 66 66 62 58 66 C42 74 24 62 28 48 C32 36 48 32 50 26 C52 20 48 14 38 16 Z', ink: 'green' }] },
  { id: 'butterfly', name: 'Butterfly', level: 5, pay: 230,
    lines: ['M50 30 C50 30 48 34 48 50 C48 66 50 74 50 74 C50 74 52 66 52 50 C52 34 50 30 50 30 Z', 'M48 40 C36 20 14 16 10 28 C6 42 26 52 48 52 Z', 'M52 40 C64 20 86 16 90 28 C94 42 74 52 52 52 Z', 'M48 54 C34 54 18 62 22 74 C26 84 42 78 48 64 Z', 'M52 54 C66 54 82 62 78 74 C74 84 58 78 52 64 Z', 'M50 30 C46 22 40 18 36 18 M50 30 C54 22 60 18 64 18'],
    fills: [{ d: 'M48 40 C36 20 14 16 10 28 C6 42 26 52 48 52 Z M52 40 C64 20 86 16 90 28 C94 42 74 52 52 52 Z', ink: 'purple' }, { d: 'M48 54 C34 54 18 62 22 74 C26 84 42 78 48 64 Z M52 54 C66 54 82 62 78 74 C74 84 58 78 52 64 Z', ink: 'orange' }] },
  { id: 'koi', name: 'Koi', level: 6, pay: 320,
    lines: ['M22 40 C30 26 50 22 66 30 C76 36 80 46 78 54 C76 62 66 68 54 68 C40 68 28 60 22 50 Z', 'M78 54 C86 50 92 44 94 36 C90 46 90 58 94 70 C90 62 84 58 78 58', 'M30 38 C28 40 28 44 30 46', 'M42 30 C46 40 46 54 40 64 M54 28 C58 40 58 54 54 66', 'M44 68 C42 76 36 80 30 80 C34 74 36 70 38 66', 'M50 24 C48 18 42 16 36 18 C40 22 44 24 46 26'],
    fills: [{ d: 'M22 40 C30 26 50 22 66 30 C76 36 80 46 78 54 C76 62 66 68 54 68 C40 68 28 60 22 50 Z', ink: 'orange' }, { d: 'M78 54 C86 50 92 44 94 36 C90 46 90 58 94 70 C90 62 84 58 78 58 Z M44 68 C42 76 36 80 30 80 C34 74 36 70 38 66 Z', ink: 'red' }] },
]

export const designById = (id: string) => DESIGNS.find(d => d.id === id) ?? DESIGNS[0]
