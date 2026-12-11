import type { Rarity } from '../../loot'
import type { WeaponName } from '../../types'

/**
 * Dead Ink's cosmetics. Looks only: nothing here changes damage, handling or points, so a case can
 * never be a way to buy power.
 *
 * Every item is drawn in the game's ink. Colour appears only where rarity earns it (a gold watch, a
 * golden bullet), the same way loot rarity colours guns.
 */
export type CosmeticKind = 'watch' | 'charm' | 'camo' | 'knife' | 'gloves'
/**
 * `challenge`: a challenge camo, earned only from the camo challenges (never in a case), and owned per gun.
 * `source`: where an item comes from when it is not a case: the Shop's permanent shelf, a Career level, or an
 * account challenge. Such items are never in a case, and are owned outright like any other.
 */
export type CosmeticSource = 'shop' | 'level' | 'challenge'
export type CosmeticItem = { id: string; kind: CosmeticKind; name: string; rarity: Rarity; blurb: string; challenge?: true; source?: CosmeticSource }

export const WATCHES = ['diver', 'president', 'two-tone', 'tactical', 'diamond', 'skeleton'] as const
export const CHARMS = ['skull', 'dice', 'ink-drop', 'teddy', 'crane', 'golden-bullet', 'ink-heart'] as const
export const CASE_CAMOS = ['stripes', 'woodland', 'digital', 'obsidian', 'gold', 'nebula',
  // The second set: two of them move (Circuit Ink's pulses, Molten Ink's flow).
  'ink-wash', 'newsprint', 'topo', 'love-letter', 'circuit', 'molten',
  // The third set, all of them moving: waves, static, sparks and northern lights.
  'tide', 'static', 'ember', 'aurora',
  // Solo Hub's fourth set. Seven of them move.
  'hazard', 'carbon', 'leopard', 'bone', 'damascus', 'frost', 'roses', 'venom', 'brimstone', 'blood-moon', 'hellfire', 'glitch', 'sakura', 'koi'] as const
/** Moving camos that are only earned, each from an account challenge. Worn on any gun. */
export const EARNED_CAMOS = ['toxic', 'storm', 'holo', 'plasma', 'redeemed'] as const
/** Challenge camos, Tier 1 to Tier 4 of each gun's challenges, then Diamond for mastering every gun. */
export const CHALLENGE_CAMOS = ['crosshatch', 'blueprint', 'red-ink', 'black-gold', 'diamond'] as const
export const CAMOS = [...CASE_CAMOS, ...CHALLENGE_CAMOS, ...EARNED_CAMOS] as const
export const KNIVES = ['combat', 'bayonet', 'cleaver', 'karambit', 'butterfly', 'heartline', 'reaper', 'machete', 'hunter', 'knuckle'] as const
/** Gloves, drawn on both first-person hands. */
export const GLOVES = ['work', 'tactical', 'rubber', 'wraps', 'origami', 'boxing', 'bones', 'brute', 'midas', 'heartstring'] as const
export type WatchId = typeof WATCHES[number]
export type CharmId = typeof CHARMS[number]
export type CamoId = typeof CAMOS[number]
export type ChallengeCamoId = typeof CHALLENGE_CAMOS[number]
export type KnifeId = typeof KNIVES[number]
export type GloveId = typeof GLOVES[number]

/** What the first-person arms wear. `camos` is per gun type; a Pack-a-Punched gun ignores it. */
export type EquippedCosmetics = {
  watch: WatchId | null
  charm: CharmId | null
  camos: Partial<Record<WeaponName, CamoId | null>>
  knife: KnifeId
  gloves: GloveId | null
}
export const NO_COSMETICS: EquippedCosmetics = { watch: null, charm: null, camos: {}, knife: 'combat', gloves: null }

const item = (kind: CosmeticKind, id: string, name: string, rarity: Rarity, blurb: string): CosmeticItem =>
  ({ id: `${kind}:${id}`, kind, name, rarity, blurb })

const sourced = (kind: CosmeticKind, id: string, name: string, rarity: Rarity, blurb: string, source: CosmeticSource): CosmeticItem =>
  ({ ...item(kind, id, name, rarity, blurb), source })

function challengeCamo(id: string, name: string, rarity: Rarity, blurb: string): CosmeticItem {
  return { ...item('camo', id, name, rarity, blurb), challenge: true }
}

/** No brand names or logos: these are drawings of kinds of watch, not of anyone's watch. */
export const CATALOGUE: readonly CosmeticItem[] = [
  item('watch', 'tactical', 'Night Shift', 'common', 'Black tactical watch, rubber strap'),
  item('watch', 'diver', 'Deep Water', 'uncommon', 'Steel diver with a turning bezel'),
  item('watch', 'two-tone', 'Half Measures', 'rare', 'Two-tone steel and gold'),
  item('watch', 'president', 'The Oyster', 'epic', 'Solid gold, fluted bezel, three-link bracelet'),
  item('watch', 'diamond', 'Ice Bezel', 'legendary', 'Gold case, a bezel set with diamonds'),
  item('watch', 'skeleton', 'Rose Skeleton', 'mythic', 'Open pink-gold case, every gear turning on show'),
  item('charm', 'dice', 'Loaded Dice', 'common', 'A pair of dice on a chain'),
  item('charm', 'ink-drop', 'Last Drop', 'common', 'A drop of ink, never dry'),
  item('charm', 'crane', 'Paper Crane', 'uncommon', 'Folded from a page of the notebook'),
  item('charm', 'teddy', 'Little Ted', 'rare', 'A tiny teddy bear'),
  item('charm', 'skull', 'Old Friend', 'epic', 'A grinning skull'),
  item('charm', 'golden-bullet', 'Golden Bullet', 'legendary', 'The one with your name on it'),
  item('charm', 'ink-heart', 'Ink Heart', 'mythic', 'A locket holding a heart of ink that glows'),
  item('camo', 'stripes', 'Tiger Ink', 'common', 'Hand-drawn tiger stripes'),
  item('camo', 'woodland', 'Woodland Ink', 'uncommon', 'Blotted woodland pattern'),
  item('camo', 'digital', 'Pixel Grid', 'rare', 'Squared-off digital pattern'),
  item('camo', 'obsidian', 'Obsidian', 'epic', 'Black glass with pale veins'),
  item('camo', 'gold', 'Gold Leaf', 'legendary', 'Every paper face gilded'),
  item('camo', 'nebula', 'Ink Nebula', 'mythic', 'Pink and violet ink swirling, full of stars'),
  item('camo', 'ink-wash', 'Ink Wash', 'common', 'Watercolour blots, dark at their edges'),
  item('camo', 'newsprint', 'Newsprint', 'uncommon', 'Halftone dots and columns of tiny type'),
  item('camo', 'topo', 'Contour Map', 'rare', 'Hand-drawn contour lines over old map paper'),
  sourced('camo', 'love-letter', 'Love Letter', 'epic', 'Pink letter paper, ruled lines and inked hearts', 'shop'),
  item('camo', 'circuit', 'Circuit Ink', 'epic', 'Traces on a dark board, pulses racing along them'),
  item('camo', 'molten', 'Molten Ink', 'legendary', 'Black crust split by rivers of glowing gold'),
  item('camo', 'tide', 'High Tide', 'rare', 'Deep blue swell rolling along the gun, foam on every crest'),
  item('camo', 'static', 'Dead Channel', 'epic', 'A screen of static, with bars of colour tearing across it'),
  item('camo', 'ember', 'Ember', 'epic', 'Charcoal that still glows, sparks climbing off it'),
  item('camo', 'aurora', 'Northern Ink', 'legendary', 'Green and violet curtains of light over a night sky'),
  item('camo', 'hazard', 'Hazard Tape', 'common', 'Yellow and black on the slant, scuffed with use'),
  item('camo', 'carbon', 'Carbon Weave', 'uncommon', 'Woven carbon, every tow catching the light'),
  item('camo', 'leopard', 'Snow Leopard', 'uncommon', 'Broken rosettes on pale fur'),
  item('camo', 'bone', 'Boneyard', 'rare', 'Old ivory, crazed with cracks'),
  item('camo', 'damascus', 'Damascus', 'rare', 'Folded steel, its layers wandering light and dark'),
  item('camo', 'frost', 'Frostbite', 'rare', 'Ice creeping over dark steel, glinting'),
  item('camo', 'roses', 'Black Roses', 'epic', 'Black blooms on deep red'),
  item('camo', 'venom', 'Venom', 'epic', 'Snake scales, violet at the root and acid green at the tip'),
  item('camo', 'brimstone', 'Brimstone', 'epic', 'Black rock, the sulphur in its cracks breathing yellow'),
  item('camo', 'blood-moon', 'Blood Moon', 'epic', 'A red night with cloud drifting across pale moons'),
  item('camo', 'hellfire', 'Hellfire', 'legendary', 'Flame climbing the gun, sparks coming off it'),
  item('camo', 'glitch', 'Glitch', 'legendary', 'A picture that will not hold: slipping, splitting, scanning'),
  sourced('camo', 'sakura', 'Cherry Blossom', 'legendary', 'Petals coming down past a dark bough', 'shop'),
  item('camo', 'koi', 'Koi Pond', 'legendary', 'Orange and white fish turning under dark water'),
  sourced('camo', 'toxic', 'Toxic Drip', 'epic', 'Black lacquer with neon green running down it', 'challenge'),
  sourced('camo', 'storm', 'Thunderhead', 'legendary', 'Rolling storm cloud, split by lightning', 'challenge'),
  sourced('camo', 'holo', 'Holo Foil', 'legendary', 'Cut foil that turns through every colour', 'challenge'),
  sourced('camo', 'plasma', 'Plasma', 'mythic', 'Violet and cyan plasma, alive and never still', 'challenge'),
  sourced('camo', 'redeemed', 'Redeemed', 'legendary', 'White light breaking through black rock, feathers falling past it', 'challenge'),
  challengeCamo('crosshatch', 'Crosshatch', 'uncommon', 'Dense pen hatching, drawn over and over'),
  challengeCamo('blueprint', 'Blueprint', 'rare', 'White construction lines on blue paper'),
  challengeCamo('red-ink', 'Red Ink', 'epic', 'Paper soaked through with red'),
  challengeCamo('black-gold', 'Black Gold', 'legendary', 'Black lacquer veined with gold'),
  challengeCamo('diamond', 'Diamond', 'legendary', 'Cut facets that catch the light'),
  item('knife', 'combat', 'Combat Knife', 'common', 'The knife you start with'),
  item('knife', 'bayonet', 'Bayonet', 'uncommon', 'Long fullered blade with a muzzle ring'),
  item('knife', 'cleaver', 'Cleaver', 'rare', 'Heavy square blade'),
  item('knife', 'karambit', 'Karambit', 'epic', 'Curved claw blade with a finger ring'),
  item('knife', 'butterfly', 'Butterfly', 'legendary', 'Two handles that flip open'),
  item('knife', 'heartline', 'Heartline', 'mythic', 'A karambit whose edge glows pink'),
  // Solo Hub: the blades Get Back is fought with. Everyone has them from the start.
  item('knife', 'reaper', 'Reaper', 'rare', 'A long hooked blade, saw-backed and cut through, on a cord-wrapped grip'),
  item('knife', 'machete', 'Machete', 'uncommon', 'A broad chopping blade, heavy at the tip'),
  item('knife', 'hunter', 'Hunter', 'common', 'A short drop-point blade on a moulded grip'),
  item('knife', 'knuckle', 'Knuckle Bowie', 'epic', 'A clip-point blade with a spiked knuckle guard'),
]

/** Owned from the first game, so the Armory is never empty and the knife always has a skin. */
export const STARTING_ITEMS = ['knife:combat', 'knife:reaper', 'knife:machete', 'knife:hunter', 'knife:knuckle']

export const cosmeticById = (id: string) => CATALOGUE.find(entry => entry.id === id)
export const isChallengeCamo = (id: string): id is ChallengeCamoId => (CHALLENGE_CAMOS as readonly string[]).includes(id)
/** 'watch:diver' -> 'diver'. */
export const cosmeticKey = (id: string) => id.slice(id.indexOf(':') + 1)
