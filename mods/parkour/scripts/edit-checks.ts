// The editor's data: an edit of a map is cleaned from anywhere, names things by ids that stay the same, is applied
// to what a map came with, and can be undone. Run: tsx scripts/edit-checks.ts
import assert from 'node:assert/strict'
import { FLATS, FLAT_SIZES, FONTS, IMAGE_MOST, IMAGE_SIDE, PICTURES_MOST, TEXT_MOST, WORDS_COLOUR, cleanImage, cleanText, isFlat, pngSize, LIMITS, PORTAL_COLOUR, addPortal, isDoer, isSized, pairOf, setDrop, BLANK_MAP, BLOCK, DOERS, EDIT_MAPS, EDIT_MOST, History, KINDS, LOOKS, MATERIALS, NAME_MOST, PIECES, PROP_NAMES, SIZES, cleanName, isOwnId, isSolid, newOwn, ownKey, relook, rename, add, changed, cleanEdit, editKey, emptyEdit, givenId, isMap, itemsOf, place, readEdit, remove, restore, solidsOf, tune, writeEdit, type Edit, type Given } from '../src/game/edit'
import { PLACES } from '../src/look/worlds'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { TIMES_KEY, TIMES_MOST, bestOn, cleanTimes, countable, printOf as courseOf, readTimes, record } from '../src/game/mytimes'
import { KIT, pieceGeometry, solidsGeometry } from '../src/world/edit-solids'
import { CollisionWorld } from '../src/world/collision'
import { BLANK, BLANK_START, buildBlank } from '../src/world/blank'
import { PLAY, boostOf, colourOf, doesAnything, doingOf, facing, finishAt, inRing, onPad, portalAt, reached, ringOf, through, upFor } from '../src/game/edit-play'
import { buildYard } from '../src/world/arena/yard'
import { moversOf } from '../src/game/edit'
import { moverAt, spinAt, touches } from '../src/game/edit-play'
import { intoPart, outOfPart } from '../src/world/worlds'
import { GHOST_MOST, ghostKey, readGhost, writeGhost } from '../src/game/ownghost'
import { setAll, repeat, REPEAT } from '../src/game/edit'
import { Recorder } from '../src/look/ghost'
import { frameOf } from '../src/world/edit-solids'
import { Worlds } from '../src/world/worlds'
import { Mover } from '../src/movement/mover'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }

// The maps: the run's nine by their keys, and the yard.
check(EDIT_MAPS.length === PLACES.length + 1 && PLACES.every(p => isMap(p.key)) && isMap('yard'), 'the ten places and The Yard can be edited')
check(!isMap('slipstream') && !isMap('') && !isMap(3) && !isMap(undefined), 'and nothing else (not the surf maps, yet)')
check(PROP_NAMES.length === 18 && new Set(PROP_NAMES).size === 18 && KINDS.length === 18 && PIECES.length === 6 && DOERS.length === 7 && FLATS.length === 2 && [...PIECES, ...DOERS, ...FLATS].every(p => (KINDS as readonly string[]).includes(p)), 'eighteen models and eighteen kinds of thing to add: six are the kit\'s pieces, seven do something, two are to look at')
check(editKey('yard') === 'runaway-edit-yard', 'an edit is kept under its map')

// What the yard came with, for something real to edit.
const given: Given[] = buildYard().props
check(given.length >= 10 && given.every(g => (PROP_NAMES as readonly string[]).includes(g.name)), `the yard comes with ${given.length} models, all ones there are`)
const ids = given.map((g, i) => givenId(i, g.name))
check(new Set(ids).size === ids.length && ids[0] === `0:${given[0].name}`, 'each has an id of its own: its place in the list and its name')

// Nothing changed: the map as it came.
let e: Edit = emptyEdit('yard')
check(!changed(e) && itemsOf(given, e).length === given.length && itemsOf(given, e).every((it, i) => it.given && !it.hidden && !it.moved && it.at[0] === given[i].x && it.scale === given[i].scale), 'an empty edit is the map as it came')

// Adding: ids count up and are never used twice.
const a1 = add(e, { kind: 'prop', name: 'Barrel_01', at: [1, 0, 2], turn: 0.5, scale: 1 })!
const a2 = add(a1.edit, { kind: 'box', at: [4, 0, 4], turn: 0, scale: 1, size: [3, 1, 3] })!
const a3 = add(a2.edit, { kind: 'lamp', at: [0, 4, 0], turn: 0, scale: 1, colour: 0xff8800, power: 20 })!
const a4 = add(a3.edit, { kind: 'diamond', at: [2, 1, 2], turn: 0, scale: 1 })!
const a5 = add(a4.edit, { kind: 'ramp', at: [8, 0, 8], turn: 1, scale: 1 })!
check([a1.id, a2.id, a3.id, a4.id, a5.id].join() === 'a1,a2,a3,a4,a5' && a5.edit.next === 6, 'things added are a1, a2, a3...')
check(e.added.length === 0 && a1.edit.added.length === 1, 'and the edit before is left as it was')
e = a5.edit
check(add(e, { kind: 'prop', name: 'a_dragon', at: [0, 0, 0], turn: 0, scale: 1 }) === null && add(e, { kind: 'castle' as never, at: [0, 0, 0], turn: 0, scale: 1 }) === null, 'a model there is not, or a kind there is not, is not added')
check(e.added[1].size!.join() === '3,1,3' && e.added[4].size!.join() === '3,1.5,5' && e.added[0].size === undefined && e.added[2].colour === 0xff8800 && e.added[3].rare === false, 'a block and a ramp have a size, a lamp a colour, a diamond a kind')
check(solidsOf(e).map(s => s.id).join() === 'a2,a5', 'the block and the ramp are what there is to stand on')
const gone = remove(e, 'a1'), again = add(gone, { kind: 'prop', name: 'old_tyre', at: [0, 0, 0], turn: 0, scale: 1 })!
check(gone.added.length === 4 && again.id === 'a6', 'an id is not given again after its thing is gone')

// Moving, hiding and bringing back what the map came with.
const moved = place(e, ids[3], { at: [9, 0, -9], turn: 2, scale: 1.5 })
const it3 = itemsOf(given, moved)[3]
check(it3.moved && it3.at.join() === '9,0,-9' && it3.turn === 2 && it3.scale === 1.5 && moved.moved.length === 1, 'a thing the map came with can be moved')
check(place(moved, ids[3], { at: [1, 1, 1], turn: 0, scale: 1 }).moved.length === 1, 'and moved again, still once in the edit')
const hid = remove(moved, ids[5])
check(itemsOf(given, hid)[5].hidden && hid.hidden.length === 1 && itemsOf(given, hid).length === given.length + 5, 'taking away a thing the map came with hides it; it is still in the list')
const back = restore(hid, ids[5]), home = restore(back, ids[3])
check(!itemsOf(given, back)[5].hidden && !itemsOf(given, home)[3].moved && itemsOf(given, home)[3].at[0] === given[3].x, 'bringing it back shows it, where it was to begin with')
const placed = place(e, 'a2', { at: [5, 2, 5], turn: 0.25, scale: 7, size: [10, 0.5, 2] })
check(placed.added[1].at.join() === '5,2,5' && placed.added[1].size!.join() === '10,0.5,2' && placed.added[1].scale === 1, 'a block is moved and sized (its scale stays 1: its size is what changes)')
check(tune(e, 'a3', { colour: 0x00ff00, power: 999 }).added[2].colour === 0x00ff00 && tune(e, 'a3', { power: 999 }).added[2].power === 60 && tune(e, 'a4', { rare: true }).added[3].rare === true, 'a lamp and a diamond can be changed, within bounds')
check(place(e, 'zzz', { at: [0, 0, 0], turn: 0, scale: 1 }).moved.length === 0 && remove(e, 'nope').hidden.length === 0, 'an id that is no id changes nothing')
check(itemsOf(given, { ...emptyEdit('yard'), moved: [{ id: '999:Barrel_01', at: [0, 0, 0], turn: 0, scale: 1 }], hidden: ['999:Barrel_01'] }).length === given.length, 'an id for a thing the map has not got is passed over')

// Kept and read back the same; rubbish is no edit; another map's is refused.
const full = remove(place(e, ids[3], { at: [9, 0, -9], turn: 2, scale: 1.5 }), ids[5])
check(writeEdit(readEdit(writeEdit(full))!) === writeEdit(full), 'an edit written and read back is the same edit')
check(JSON.stringify(itemsOf(given, readEdit(writeEdit(full), 'yard')!)) === JSON.stringify(itemsOf(given, full)), 'and gives the same map')
check(readEdit(writeEdit(full), 'neon') === null && readEdit(writeEdit({ ...full, map: 'slipstream' })) === null && readEdit(writeEdit({ ...full, map: 'castle' })) === null, "another map's edit, or one for a map there is not, is refused")
check(readEdit(null) === null && readEdit('nope') === null && readEdit('[]') === null && readEdit('{"map":"yard"}') === null && readEdit('{"map":"yard","version":2,"added":[]}') === null, 'rubbish is no edit')
const dirty = cleanEdit({ map: 'yard', version: 1, next: 'x', added: [
  { id: 'a1', kind: 'prop', name: 'Barrel_01', at: [1e9, 'x', -1e9], turn: 'round', scale: 1e6 }, { id: 'a1', kind: 'box', at: [0, 0, 0] }, { id: '<b>', kind: 'box', at: [0, 0, 0] },
  { id: 'a7', kind: 'box', at: [0, 0, 0], size: [0, 1e6, 'wide'], scale: 9 }, { id: 'a8', kind: 'prop', name: '../../etc', at: [0, 0, 0] }, { id: 'a9', kind: 'lamp', at: [0, 0, 0], colour: -5, power: -5 }, 7, null,
], moved: [{ id: '2:Barrel_01', at: [0, 0, 0], turn: 0, scale: 0 }, { id: '2:Barrel_01', at: [1, 1, 1] }, { id: '<img>', at: [0, 0, 0] }, 'x'], hidden: ['3:old_tyre', '3:old_tyre', 'everything', 4] })!
check(dirty.added.map(a => a.id).join() === 'a1,a7,a9' && dirty.next === 10, 'only things with a proper id and a kind and model there is are kept, each id once')
check(dirty.added[0].at.join() === '5000,0,-5000' && dirty.added[0].turn === 0 && dirty.added[0].scale === 20, 'places, turns and sizes are brought within bounds')
check(dirty.added[1].size!.join() === `0.2,80,${BLOCK[2]}` && dirty.added[1].scale === 1 && dirty.added[2].colour === 0 && dirty.added[2].power === 0, "a block's size and a lamp's light too")
check(dirty.moved.length === 1 && dirty.moved[0].scale === 0.1 && dirty.hidden.join() === '3:old_tyre', 'moved and hidden: proper ids only, each once')
check(cleanEdit({ map: 'yard', version: 1, added: Array.from({ length: EDIT_MOST + 50 }, (_x, i) => ({ id: `a${i + 1}`, kind: 'diamond', at: [0, 0, 0] })) })!.added.length === EDIT_MOST, `an edit holds ${EDIT_MOST} things at most`)

// An edit written by 0.51.0 (before the kit) reads as it was written, to the letter.
const OLD = '{"map":"yard","version":1,"next":7,"added":[{"id":"a1","kind":"prop","at":[-4,0.08,11],"turn":1.5707963267948966,"scale":1,"name":"Barrel_01"},{"id":"a2","kind":"box","at":[6,0.08,8.5],"turn":0,"scale":1,"size":[3,1,3]},{"id":"a3","kind":"ramp","at":[0,0,13],"turn":0.2618,"scale":1,"size":[3,1.5,5]},{"id":"a4","kind":"lamp","at":[-4,3.2,-8.5],"turn":0,"scale":1,"colour":16769200,"power":14},{"id":"a6","kind":"diamond","at":[2,0.2,8],"turn":0,"scale":1,"rare":false}],"moved":[{"id":"3:old_tyre","at":[9,0,-9],"turn":2,"scale":1.5}],"hidden":["5:Barrel_01"]}'
check(writeEdit(readEdit(OLD)!) === OLD, 'an edit from before the kit reads back to the letter')
check(solidsOf(readEdit(OLD)!).map(s => s.id).join() === 'a2,a3', 'and what was solid in it still is: its block and its ramp')

// The kit: each piece at its own size; turned any way; a material and a tint of its own; solid or not.
let k: Edit = emptyEdit('neon')
for (const kind of PIECES) k = add(k, { kind, at: [0, 0, 0], turn: 0, scale: 1 })!.edit
check(k.added.every((a, i) => a.size!.join() === SIZES[PIECES[i]].join() && a.tilt === undefined && a.mat === undefined && a.tint === undefined && a.solid === undefined), 'each piece comes at its own size, straight, in the place\'s own material, with nothing else written down')
check(k.added.map(a => isSolid(a)).join() === 'true,true,true,true,true,false' && solidsOf(k).length === 5, 'every piece is solid to begin with but a plane')
const floor = k.added[2].id, plane = k.added[5].id
k = place(k, floor, { at: [1, 2, 3], turn: 0.5, scale: 1, tilt: [Math.PI / 2, -0.25] })
check(k.added[2].tilt!.join() === `${Math.PI / 2},-0.25` && k.added[2].turn === 0.5, 'a floor tipped on its side is a wall')
check(place(k, floor, { at: [1, 2, 3], turn: 0.5, scale: 1 }).added[2].tilt!.join() === `${Math.PI / 2},-0.25`, 'moved without a word about its tilt, it keeps it')
check(place(k, floor, { at: [1, 2, 3], turn: 0.5, scale: 1, tilt: [0, 0] }).added[2].tilt === undefined, 'stood straight again, nothing of a tilt is kept')
check(place(k, floor, { at: [0, 0, 0], turn: 0, scale: 1, tilt: [99, -99] }).added[2].tilt!.join() === `${Math.PI},${-Math.PI}`, 'a tilt is kept within half a turn each way')
k = tune(k, floor, { mat: 'wood', tint: 0xff8800 })
check(k.added[2].mat === 'wood' && k.added[2].tint === 0xff8800, 'a material and a tint')
check(tune(k, floor, { mat: null }).added[2].mat === undefined && tune(k, floor, { tint: null }).added[2].tint === undefined && tune(k, floor, { tint: 0xffffff }).added[2].tint === undefined, 'and the place\'s own material and no tint again (white is no tint)')
check(tune(k, floor, { mat: 'unobtainium' as never }).added[2].mat === undefined && MATERIALS.length >= 20 && new Set(MATERIALS).size === MATERIALS.length, 'a material is one of the list or none')
check(isSolid(tune(k, plane, { solid: true }).added[5]) && tune(k, plane, { solid: true }).added[5].solid === true && tune(tune(k, plane, { solid: true }), plane, { solid: false }).added[5].solid === undefined, 'a plane made solid, and not again')
check(!isSolid(tune(k, floor, { solid: false }).added[2]) && solidsOf(tune(k, floor, { solid: false })).length === 4, 'a floor made a thing to walk through')
const model = add(k, { kind: 'prop', name: 'wooden_crate_02', at: [0, 0, 0], turn: 0, scale: 2 })!
check(!isSolid(model.edit.added[6]) && isSolid(tune(model.edit, model.id, { solid: true }).added[6]) && solidsOf(tune(model.edit, model.id, { solid: true })).length === 6, 'a model is looked at, until it is made solid')
check(tune(model.edit, model.id, { mat: 'wood', tint: 5 }).added[6].mat === undefined && tune(k, 'a1', { rare: true }).added[0].rare === undefined, 'a model has no material and a block is no diamond')
check(writeEdit(readEdit(writeEdit(k))!) === writeEdit(k), 'an edit with the kit in it is written and read back the same')
const bad = cleanEdit({ map: 'neon', version: 1, added: [{ id: 'a1', kind: 'wall', at: [0, 0, 0], tilt: 'over', mat: { toString: () => 'wood' }, tint: -4, solid: 'yes', size: [1e9, 0, 1] }, { id: 'a2', kind: 'plane', at: [0, 0, 0], tilt: [1, 2, 3], tint: 1e12, mat: 'glass', solid: true }] })!
check(JSON.stringify(bad.added[0]) === '{"id":"a1","kind":"wall","at":[0,0,0],"turn":0,"scale":1,"size":[80,0.2,1]}' && JSON.stringify(bad.added[1]) === '{"id":"a2","kind":"plane","at":[0,0,0],"turn":0,"scale":1,"size":[3,2,0.2],"mat":"glass","solid":true}', 'rubbish in a piece is left out, and what is sound in it kept')

// The pieces as they are built: each its own size, and solid where it is drawn (world/edit-solids.ts).
const drawn = readFileSync(new URL('../src/look/materials.ts', import.meta.url), 'utf8')
check(MATERIALS.every(m => KIT[m] && drawn.includes(`m.set('${KIT[m][0]}'`)) && Object.keys(KIT).length === MATERIALS.length, 'every material of the kit is one of the game\'s own')
for (const kind of PIECES) {
  const g = pieceGeometry({ kind, size: SIZES[kind] }, 'neon'), p = g.getAttribute('position')
  g.computeBoundingBox()
  const size = g.boundingBox!.getSize(new THREE.Vector3()), [w, h, d] = SIZES[kind]
  check(Array.from(p.array as Float32Array).every(Number.isFinite) && Math.abs(size.x - w) < 0.03 && Math.abs(size.y - h) < 1e-6 && Math.abs(size.z - (kind === 'plane' ? 0 : d)) < 0.03 && Math.abs(g.boundingBox!.min.y) < 1e-6, `a ${kind} is built its own size, standing on its base (${p.count} corners)`)
  check((g.userData.materials as string[]).every(m => drawn.includes(`m.set('${m}'`)) && (pieceGeometry({ kind, mat: 'wood' }, 'neon').userData.materials as string[]).join() === 'deck', `and is made of the place, or of what it is told to be`)
}
const down = new THREE.Vector3(0, -1, 0), along = new THREE.Vector3(0, 0, 1)
let w: Edit = add(emptyEdit('yard'), { kind: 'floor', at: [0, 10, 0], turn: 0, scale: 1 })!.edit
const worldOf = (e: Edit) => { const g = solidsGeometry(solidsOf(e), e.map, () => new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5))); return g ? new CollisionWorld(g) : null }
check(Math.abs(worldOf(w)!.raycast(new THREE.Vector3(2, 20, 2), down, 50)!.point.y - 10.25) < 1e-4 && worldOf(w)!.raycast(new THREE.Vector3(0, 10.1, -20), along, 50)!.distance > 16.9, 'a floor laid: stood on at its top, six metres across')
w = place(w, 'a1', { at: [0, 10, 0], turn: 0, scale: 1, tilt: [Math.PI / 2, 0] })
check(worldOf(w)!.raycast(new THREE.Vector3(2, 20, 2), down, 50) === null && Math.abs(worldOf(w)!.raycast(new THREE.Vector3(1, 11, -5), along, 50)!.distance - 5) < 1e-3 && worldOf(w)!.raycast(new THREE.Vector3(1, 14, -5), along, 50) === null, 'tipped on its side it is a wall: nothing to stand on there, and it stops what runs at it, three metres up and no higher')
check(worldOf(tune(w, 'a1', { solid: false })) === null, 'made not solid, there is nothing there to be stopped by')
w = add(emptyEdit('yard'), { kind: 'pillar', at: [0, 0, 0], turn: 0, scale: 1, size: [2, 4, 2] })!.edit
check(Math.abs(worldOf(w)!.raycast(new THREE.Vector3(0, 1, -5), along, 50)!.distance - 4) < 0.03 && worldOf(w)!.raycast(new THREE.Vector3(0.95, 1, -5), along, 50)!.distance > 4.6 && worldOf(w)!.raycast(new THREE.Vector3(1.05, 1, -5), along, 50) === null, 'a pillar is round')
w = tune(add(emptyEdit('yard'), { kind: 'prop', name: 'wooden_crate_02', at: [0, 3, 0], turn: 0, scale: 2 })!.edit, 'a1', { solid: true })
check(Math.abs(worldOf(w)!.raycast(new THREE.Vector3(0.9, 20, 0.9), down, 50)!.point.y - 5) < 1e-4 && worldOf(w)!.raycast(new THREE.Vector3(1.1, 20, 0), down, 50) === null, 'a model made solid is a box its own size')
const late: string[] = []
check(solidsGeometry(solidsOf(w), 'yard', () => null, n => late.push(n)) === null && late.join() === 'wooden_crate_02', 'and one whose model has not come is left out, and asked after')

// An edit written by 0.52.0 (the kit, before maps of one's own) reads back to the letter too.
const KITTED = '{"map":"neon","version":1,"next":5,"added":[{"id":"a1","kind":"floor","at":[10,2,11],"turn":0,"scale":1,"size":[6,0.25,6],"tilt":[1.5708,0],"mat":"wood","tint":16746496},{"id":"a2","kind":"plane","at":[0,0,0],"turn":1.5708,"scale":1,"size":[4,1.6,0.2],"mat":"glow-pink","solid":true},{"id":"a3","kind":"prop","at":[1,0,2],"turn":0,"scale":2,"name":"wooden_crate_02","solid":true},{"id":"a4","kind":"wall","at":[0,0,0],"turn":0,"scale":1,"size":[6,3,0.3],"solid":false}],"moved":[],"hidden":[]}'
check(writeEdit(readEdit(KITTED)!) === KITTED && readEdit(KITTED)!.own === undefined, 'an edit from 0.52.0 reads back to the letter, and is nobody\'s own map')

// A map of one's own: the blank base, an id, a name, a sky.
const mine = newOwn('abc12345', '  The   Works ', 'neon')
check(mine.map === BLANK_MAP && mine.own!.id === 'abc12345' && mine.own!.name === 'The Works' && mine.own!.look === 'neon' && !changed(mine) && ownKey('abc12345') === 'runaway-edit-own-abc12345', 'a new map: the blank base, named, with a sky, and nothing on it')
check(LOOKS.length === 11 && newOwn('abc12345', 'x', 'the moon').own!.look === 'monolith', 'its sky is one of the eleven the game has, or the first of them')
check(writeEdit(readEdit(writeEdit(mine))!) === writeEdit(mine) && readEdit(writeEdit(mine), BLANK_MAP)!.own!.name === 'The Works' && readEdit(writeEdit(mine), 'yard') === null, 'written and read back the same; and it is not an edit of a place')
check(cleanName('<img src=x onerror=alert(1)>') === 'img src=x onerror=alert(1)' && cleanName('a\u0000b\nc\u2028d') === 'a b c d' && cleanName('"quoted" & `ticked`') === 'quoted ticked' && cleanName("Shay's map") === "Shay's map", 'a name is one line of plain words: nothing that could be read as markup')
check([...cleanName('x'.repeat(500))].length === NAME_MOST && [...cleanName('😀'.repeat(50))].length === NAME_MOST && cleanName('   ') === 'My map' && cleanName(42) === 'My map' && cleanName(null, 'Kept') === 'Kept', `no longer than ${NAME_MOST} letters (a picture letter is one), and never nothing`)
check(isOwnId('abc12345') && !isOwnId('ABC12345') && !isOwnId('../../x') && !isOwnId('abc') && !isOwnId(12345678), 'an id is small letters and digits')
check(readEdit('{"map":"blank","version":1,"added":[]}') === null && readEdit('{"map":"blank","version":1,"added":[],"own":{"id":"../etc","name":"x","look":"neon"}}') === null && readEdit('{"map":"blank","version":1,"added":[],"own":"mine"}') === null, 'the blank base without whose it is, or with an id that is no id, is no map')
const dirtyOwn = readEdit('{"map":"blank","version":1,"added":[{"id":"a1","kind":"box","at":[0,0,0]}],"moved":[{"id":"2:Barrel_01","at":[0,0,0]}],"hidden":["3:old_tyre"],"own":{"id":"abc12345","name":"<b>Mine</b>","look":"nowhere","admin":true}}')!
check(JSON.stringify(dirtyOwn.own) === '{"id":"abc12345","name":"b Mine /b","look":"monolith"}' && dirtyOwn.moved.length === 0 && dirtyOwn.hidden.length === 0 && dirtyOwn.added.length === 1, 'its name and its sky are cleaned, nothing else of it is kept, and there is nothing of the base to move or hide')
const built = add(mine, { kind: 'floor', at: [0, 0, 0], turn: 0, scale: 1 })!.edit
check(built.own === mine.own || JSON.stringify(built.own) === JSON.stringify(mine.own), 'building on it leaves whose it is alone')
check(rename(built, ' Second  name ').own!.name === 'Second name' && rename(built, '').own!.name === 'The Works' && relook(built, 'golden').own!.look === 'golden' && relook(built, 'nowhere').own!.look === 'neon' && built.own!.name === 'The Works', 'renamed and given another sky (and the edit before is left as it was)')
check(rename(readEdit(OLD)!, 'x').own === undefined && relook(readEdit(OLD)!, 'neon').own === undefined && writeEdit(rename(readEdit(OLD)!, 'x')) === OLD, 'an edit of a place has no name and no sky to change')
const hist = new History(built); hist.did(rename(built, 'Other')); hist.undo()
check(hist.now.own!.name === 'The Works', 'a new name can be undone')

// The blank base itself (world/blank.ts): a deck, its start on it, and nothing else.
const base = buildBlank(), deck = new CollisionWorld(base.geometry)
const under = deck.raycast(BLANK_START.at.clone().setY(5), down, 50)
check(!!under && Math.abs(under.point.y) < 1e-6 && Math.abs(BLANK_START.at.y - 0.05) < 1e-6 && base.checkpoints[0] === BLANK_START, 'the blank base: the start stands on the deck')
check(deck.raycast(new THREE.Vector3(BLANK.half - 0.5, 5, BLANK.half - 0.5), down, 50) !== null && deck.raycast(new THREE.Vector3(BLANK.half + 0.5, 5, 0), down, 50) === null, `the deck is ${BLANK.half * 2} metres square, and beyond it there is nothing`)
check(base.props.length === 0 && base.diamonds.length === 0 && base.finish.z < -1e5 && base.lights.length >= 1 && [...base.decor.keys()].join() === 'laneMark', 'no models, no diamonds, no way out: only its ruled lines and a lamp')

// A map of one's own written by 0.53.0 reads back to the letter.
const OWNED = '{"map":"blank","version":1,"next":3,"added":[{"id":"a1","kind":"floor","at":[0,0,2.5],"turn":0,"scale":1,"size":[6,0.25,6]},{"id":"a2","kind":"lamp","at":[0,3.2,0],"turn":0,"scale":1,"colour":16769200,"power":14}],"moved":[],"hidden":[],"own":{"id":"abc12345","name":"The Works","look":"neon"}}'
check(writeEdit(readEdit(OWNED)!) === OWNED && readEdit(OWNED)!.drop === undefined, 'a map of one\'s own from 0.53.0 reads back to the letter')

// The things that do something (0.54.0): what each is, and what is kept of it.
let d: Edit = newOwn('abc12345', 'Doers', 'yard')
const st = add(d, { kind: 'start', at: [0, 0, 8], turn: 0.5, scale: 3 })!
check(st.edit.added[0].kind === 'start' && st.edit.added[0].scale === 1 && add(st.edit, { kind: 'start', at: [1, 1, 1], turn: 0, scale: 1 }) === null, 'a start: one to a map, and it has no size')
d = st.edit
d = add(d, { kind: 'checkpoint', at: [0, 0, -35], turn: 0, scale: 1 })!.edit
check(d.added[1].label === undefined && tune(d, 'a2', { label: '  <b>Half</b> way ' }).added[1].label === 'b Half /b way' && tune(tune(d, 'a2', { label: 'x' }), 'a2', { label: 'Checkpoint' }).added[1].label === undefined, 'a checkpoint has a name: plain words, and "Checkpoint" is not written down')
d = add(d, { kind: 'boost', at: [0, 0, 3], turn: 0, scale: 1 })!.edit
check(d.added[2].speed === LIMITS.speed[2] && d.added[2].lift === undefined && tune(d, 'a3', { speed: 999 }).added[2].speed === LIMITS.speed[1] && tune(d, 'a3', { speed: -5 }).added[2].speed === LIMITS.speed[0] && tune(d, 'a3', { speed: NaN }).added[2].speed === LIMITS.speed[2], `a booster's speed is ${LIMITS.speed[0]} to ${LIMITS.speed[1]} metres a second`)
check(tune(d, 'a3', { lift: 6 }).added[2].lift === 6 && tune(d, 'a3', { lift: 999 }).added[2].lift === LIMITS.lift[1] && tune(tune(d, 'a3', { lift: 6 }), 'a3', { lift: 0 }).added[2].lift === undefined, 'with a lift it is a speed jump; with none, nothing of a lift is kept')
d = add(d, { kind: 'bounce', at: [0, 0, -20], turn: 0, scale: 1 })!.edit
check(d.added[3].lift === LIMITS.bounce[2] && tune(d, 'a4', { lift: 0 }).added[3].lift === LIMITS.bounce[0] && tune(d, 'a4', { lift: 1e9 }).added[3].lift === LIMITS.bounce[1], `a bounce pad throws ${LIMITS.bounce[0]} to ${LIMITS.bounce[1]} metres`)
check(add(d, { kind: 'portal', at: [0, 0, 0], turn: 0, scale: 1 }) === null && add(d, { kind: 'exit', at: [0, 0, 0], turn: 0, scale: 1, of: 'a1' }) === null, 'a portal and an exit are not added one at a time')
const pp = addPortal(d, { at: [0, 0, -45], turn: 0, scale: 1 }, { at: [30, 10, -44], turn: 1 })!
check(pp.id === 'a5' && pp.exit === 'a6' && pp.edit.next === 7 && pp.edit.added[5].of === 'a5' && pairOf(pp.edit, 'a5') === 'a6' && pairOf(pp.edit, 'a6') === 'a5' && pairOf(pp.edit, 'a1') === null, 'a portal comes with its exit, and each knows the other')
d = pp.edit
check(remove(d, 'a5').added.length === 4 && remove(d, 'a6').added.length === 4 && remove(d, 'a4').added.length === 5, 'taking either away takes both')
check(d.added[4].colour === undefined && colourOf(d.added[4]) === PORTAL_COLOUR && tune(d, 'a5', { colour: 0xff5ad0 }).added[4].colour === 0xff5ad0, 'a portal has a colour (its own, unless it is given one)')
d = add(d, { kind: 'finish', at: [30, 10, -62], turn: 0, scale: 9 })!.edit
check(d.added[6].scale === LIMITS.size[1] && place(d, 'a7', { at: [30, 10, -62], turn: 0, scale: 0.01 }).added[6].scale === LIMITS.size[0] && place(d, 'a2', { at: [0, 0, -35], turn: 0, scale: 4 }).added[1].scale === 1, 'a gate, a ring and a pad have a size, within bounds; a post has none')
check(DOERS.every(k => isDoer(k)) && !isDoer('box') && ['finish', 'portal', 'boost', 'bounce'].every(isSized) && !isSized('start') && !isSized('exit') && !isSized('checkpoint'), 'which things do something, and which of them are sized')
check(writeEdit(readEdit(writeEdit(d))!) === writeEdit(d), 'written and read back the same')
const broken = readEdit('{"map":"yard","version":1,"added":[{"id":"a1","kind":"start","at":[0,0,0]},{"id":"a2","kind":"start","at":[5,0,0]},{"id":"a3","kind":"portal","at":[0,0,0]},{"id":"a4","kind":"exit","at":[0,0,0],"of":"a9"},{"id":"a5","kind":"exit","at":[0,0,0]},{"id":"a6","kind":"portal","at":[1,0,0]},{"id":"a7","kind":"exit","at":[2,0,0],"of":"a6"},{"id":"a8","kind":"exit","at":[3,0,0],"of":"a6"},{"id":"a10","kind":"boost","at":[0,0,0],"speed":"fast","lift":-3},{"id":"a11","kind":"checkpoint","at":[0,0,0],"label":7}]}')!
check(broken.added.map(a => a.id).join() === 'a1,a6,a7,a10,a11', 'from a file: one start, no portal without its exit, no exit without its portal, one exit to a portal')
check(broken.added[3].speed === LIMITS.speed[2] && broken.added[3].lift === undefined && broken.added[4].label === undefined, 'and settings that are no settings are the plain ones')
check(setDrop(d, 120).drop === 120 && setDrop(d, 5).drop === undefined && setDrop(d, 1e9).drop === LIMITS.drop[1] && setDrop(setDrop(d, 120), 24).drop === undefined && readEdit(writeEdit(setDrop(d, 120)))!.drop === 120 && d.drop === undefined, `the longest fall a map allows: ${LIMITS.drop[0]} (the game's own, not written down) to ${LIMITS.drop[1]} metres`)

// What they do when a map is played (game/edit-play.ts).
const does = doingOf(d)
check(does.start!.id === 'a1' && does.checkpoints.length === 1 && does.boosts.length === 1 && does.bounces.length === 1 && does.portals.length === 1 && does.portals[0].way.id === 'a5' && does.portals[0].out.id === 'a6' && does.finishes.length === 1 && doesAnything(does) && !doesAnything(doingOf(readEdit(OWNED)!)), 'everything that does something, sorted out')
check(Math.abs(upFor(10) - Math.sqrt(380)) < 1e-9 && upFor(0) === 0 && upFor(-4) === 0 && Math.abs(upFor(10) ** 2 / (2 * PLAY.pull) - 10) < 1e-9, 'a height is the speed upward that reaches it')
check(facing(0).join() === '0,0,-1' && Math.abs(facing(Math.PI / 2)[0] + 1) < 1e-9 && Math.abs(facing(Math.PI / 2)[2]) < 1e-9, 'a thing turned by nothing faces -z; a quarter turn, -x')
const pad = { ...d.added[2], at: [10, 2, 10] as [number, number, number], turn: Math.PI / 2, scale: 2 }
check(onPad(pad, [10, 2, 10]) && onPad(pad, [10 - 3.9, 2.3, 10 + 2.9]) && !onPad(pad, [10 - 4.1, 2, 10]) && !onPad(pad, [10, 2, 10 + 3.1]) && !onPad(pad, [10, 2.7, 10]) && !onPad(pad, [10, 1.3, 10]), 'on a booster: longer than wide along the way it faces, twice the size at size 2, and only at its own height')
check(onPad(d.added[3], [1.4, 0, -21.4]) && !onPad(d.added[3], [1.6, 0, -20]) && !onPad(d.added[3], [0, 0, -18.4]), 'a bounce pad is as long as it is wide')
const bo = boostOf({ ...d.added[2], turn: Math.PI, speed: 30, lift: 6 })
check(Math.abs(bo.dir[2] - 1) < 1e-9 && Math.abs(bo.dir[0]) < 1e-9 && bo.speed === 30 && Math.abs(bo.up - upFor(6)) < 1e-9 && boostOf(d.added[2]).up === 0, 'a booster sends you the way it faces at its speed; with a lift, up as well')
const ring = ringOf(d.added[4])
check(ring.r === PLAY.ring && ring.mid.join() === `0,${PLAY.ring},-45` && inRing(d.added[4], [0, 0.9, -45]) && inRing(d.added[4], [1, 1.5, -45.5]) && !inRing(d.added[4], [0, 0.9, -47]) && !inRing(d.added[4], [0, 3.2, -45]) && ringOf(d.added[6]).r === PLAY.gate * LIMITS.size[1], 'a ring stands on its foot; a body is in it or not')
check(portalAt(does, [0, 0.9, -45])!.out.id === 'a6' && portalAt(does, [30, 10.9, -44]) === null, 'a portal takes you; its exit does not')
const out = through(d.added[5], [3, -2, -4])
check(out.at.join() === '30,10.05,-44' && out.yaw === 1 && Math.abs(Math.hypot(out.vel[0], out.vel[2]) - 5) < 1e-9 && out.vel[1] === -2 && Math.abs(out.vel[0] - -Math.sin(1) * 5) < 1e-9 && Math.abs(out.vel[2] - -Math.cos(1) * 5) < 1e-9, 'through a portal: out at its exit, facing its way, as fast along the ground as you went in, falling as you were')
check(reached(does, null, [1, 0, -34])!.id === 'a2' && reached(does, 'a2', [1, 0, -34]) === null && reached(does, null, [0, 0, -30]) === null && reached(does, null, [0, 3, -35]) === null, 'a checkpoint is reached within a few steps of it, once')
check(finishAt(does, [30, 10.9, -62])!.id === 'a7' && finishAt(does, [30, 10.9, -30]) === null, 'through the finish')

// The things to look at (0.55.0): words and pictures, flat, somebody's own.
const OLDER = '{"map":"blank","version":1,"next":5,"added":[{"id":"a1","kind":"start","at":[0,0.05,6],"turn":0,"scale":1},{"id":"a2","kind":"boost","at":[0,0,0],"turn":0,"scale":1,"speed":30,"lift":4},{"id":"a3","kind":"portal","at":[2,0,0],"turn":0,"scale":1,"colour":16711680},{"id":"a4","kind":"exit","at":[9,0,0],"turn":1,"scale":1,"of":"a3"}],"moved":[],"hidden":[],"own":{"id":"abc12345","name":"Doers","look":"neon"},"drop":60}'
check(writeEdit(readEdit(OLDER)!) === OLDER, 'a map from 0.54.0 reads back to the letter')
check(cleanText('  Hello\n there \n third line') === 'Hello\nthere' && cleanText('<script>x</script>') === 'script x /script' && cleanText('a\u0000b‮') === 'a b‮'.replace('‮', '‮') && cleanText('') === 'Words' && cleanText(42) === 'Words' && [...cleanText('é'.repeat(200))].length === TEXT_MOST, `words: two lines at most, ${TEXT_MOST} letters at most, no markup, never nothing`)
check(!/[<>]/.test(cleanText('<<<>>>a')) && cleanText('\n\n\nx') === 'x', 'and nothing that could be read as markup')
// A real PNG, made here: its signature, a header, the picture squeezed, an end.
const crcTable = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type: string, data: Buffer) => { const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, sum]) }
const png = (w: number, h: number, noise = false) => {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6
  const rows = Buffer.alloc((w * 4 + 1) * h); if (noise) { let x = 2463534242; for (let i = 0; i < rows.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; rows[i] = x & 255 } }
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64')
}
const pic = png(64, 32)
check(pngSize(pic)?.join() === '64,32' && cleanImage(pic) === pic && cleanImage(png(IMAGE_SIDE, IMAGE_SIDE)) !== null, 'a small PNG is a picture, and how big it is is read from it')
check(cleanImage(png(IMAGE_SIDE + 1, 8)) === null && cleanImage(png(8, 4000)) === null && cleanImage(png(200, 200, true)) === null, `bigger than ${IMAGE_SIDE} pixels each way, or longer than ${IMAGE_MOST} characters kept, it is not`)
check([pic.replace('image/png', 'image/svg+xml'), pic.replace('data:', 'https:'), pic + '"><img src=x>', 'data:image/png;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64').padEnd(60, 'A'), pic.replace('base64,', 'base64, '), 'javascript:alert(1)', 7, null].every(x => cleanImage(x) === null), 'nothing else is: not another kind of picture, not an address, not a PNG with more after it, not markup in a PNG\'s clothes')
let f = emptyEdit('neon')
const w1 = add(f, { kind: 'words', at: [1, 0, 1], turn: 0, scale: 1, text: 'Go <left>', font: 'mono', colour: 0xff0000, glow: true })!
check(w1.edit.added[0].text === 'Go left' && w1.edit.added[0].font === 'mono' && w1.edit.added[0].colour === 0xff0000 && w1.edit.added[0].glow === true && w1.edit.added[0].size!.join() === FLAT_SIZES.words.join() && !isSolid(w1.edit.added[0]) && isFlat('words') && !isFlat('plane'), 'words: cleaned, in a font, a colour, glowing; walked through unless made solid')
const plainWords = add(f, { kind: 'words', at: [0, 0, 0], turn: 0, scale: 1, font: 'runaway', colour: WORDS_COLOUR })!.edit.added[0]
check(plainWords.text === 'Words' && plainWords.font === undefined && plainWords.colour === undefined && plainWords.glow === undefined && plainWords.tilt === undefined && FONTS[0] === 'runaway', 'the plain case is not written down: the game\'s own font, white, not glowing, standing')
check(add(f, { kind: 'words', at: [0, 0, 0], turn: 0, scale: 1, font: 'comic' as never })!.edit.added[0].font === undefined && add(f, { kind: 'picture', at: [0, 0, 0], turn: 0, scale: 1 }) === null && add(f, { kind: 'picture', at: [0, 0, 0], turn: 0, scale: 1, image: 'data:image/png;base64,AAAA' }) === null, 'a font there is not is the game\'s own; a picture with no picture is nothing')
const p1 = add(w1.edit, { kind: 'picture', at: [0, 2, 0], turn: 0, scale: 1, image: pic, tilt: [-Math.PI / 2, 0], solid: true })!
check(p1.edit.added[1].image === pic && p1.edit.added[1].tilt![0] === -Math.PI / 2 && isSolid(p1.edit.added[1]) && solidsOf(p1.edit).map(a => a.id).join() === 'a2', 'a picture laid on a floor, made solid, is stood on')
check(tune(p1.edit, 'a1', { text: 'Second\nline' }).added[0].text === 'Second\nline' && tune(p1.edit, 'a2', { image: 'nope' }).added[1].image === pic && tune(p1.edit, 'a2', { image: png(10, 10) }).added[1].image === png(10, 10), 'words and a picture can be changed, and a picture only for a picture')
check(writeEdit(readEdit(writeEdit(p1.edit))!) === writeEdit(p1.edit), 'and they are kept as they are')
for (let i = 0; i < PICTURES_MOST + 3; i++) { const got = add(f, { kind: 'picture', at: [i, 0, 0], turn: 0, scale: 1, image: pic }); if (got) f = got.edit }
check(f.added.length === PICTURES_MOST && add(f, { kind: 'words', at: [0, 0, 0], turn: 0, scale: 1 }) !== null, `a map holds ${PICTURES_MOST} pictures at most (and as many words as anything else)`)
const many = cleanEdit({ map: 'neon', version: 1, added: Array.from({ length: 30 }, (_x, i) => ({ id: `a${i + 1}`, kind: 'picture', at: [0, 0, 0], image: pic })) })!
check(many.added.length === PICTURES_MOST, 'and from a file too')
const sneaky = cleanEdit({ map: 'neon', version: 1, added: [{ id: 'a1', kind: 'words', at: [0, 0, 0], text: { toString: () => '<b>' }, font: ['mono'], colour: 'red', glow: 'yes', solid: 1, image: pic, size: [1e6, -3, 2] }, { id: 'a2', kind: 'picture', at: [0, 0, 0], image: pic, text: 'x', font: 'mono' }] })!
check(sneaky.added[0].text === 'Words' && sneaky.added[0].font === undefined && sneaky.added[0].colour === undefined && sneaky.added[0].glow === undefined && sneaky.added[0].solid === undefined && sneaky.added[0].image === undefined && sneaky.added[0].size!.join() === '80,0.2,2' && sneaky.added[1].text === undefined && sneaky.added[1].font === undefined, 'from a file: nothing but what each may have, and that cleaned')
const flatGeo = solidsGeometry(solidsOf(p1.edit), 'neon')
check(!!flatGeo && flatGeo.getAttribute('position').count > 0, 'a solid flat thing is something to collide with')

// Times on one's own maps (0.56.0): kept with what the map was made of, and only for a map with a start and a finish.
check(TIMES_KEY.startsWith('runaway-edit'), 'the times are kept under an editor\'s key (the only kind the editor\'s page may write)')
const run = readEdit(OLDER)!, runPrint = courseOf(run)
check(!countable(run) && countable(add(run, { kind: 'finish', at: [0, 0, -20], turn: 0, scale: 1 })!.edit) && !countable(emptyEdit('blank')), 'a time counts only on a map with a start and a finish')
check(courseOf(rename(run, 'Another name')) === runPrint && courseOf(relook(run, 'golden')) === runPrint && courseOf(add(run, { kind: 'diamond', at: [0, 0, 0], turn: 0, scale: 1 })!.edit) !== runPrint && courseOf(setDrop(run, 100)) !== runPrint, 'its fingerprint: what is on it and how far it lets you fall; not its name or its sky')
let tm = record({}, 'abc12345', runPrint, 42.1234, 1000)
check(tm.best && tm.was === null && tm.times.abc12345.t === 42.123 && bestOn(tm.times, 'abc12345', runPrint) === 42.123, 'a first time is the best')
const slower = record(tm.times, 'abc12345', runPrint, 50), faster = record(tm.times, 'abc12345', runPrint, 30)
check(!slower.best && slower.times === tm.times && slower.was === 42.123 && faster.best && faster.was === 42.123 && bestOn(faster.times, 'abc12345', runPrint) === 30, 'a slower one is not kept; a faster one is')
check(bestOn(tm.times, 'abc12345', 'zz:zz') === null && record(tm.times, 'abc12345', 'zz:zz', 99).best, 'a map changed since starts fresh')
check(!record(tm.times, '../etc', runPrint, 10).best && !record(tm.times, 'abc12345', runPrint, 0.1).best && !record(tm.times, 'abc12345', runPrint, NaN).best, 'no time for a map that is no map, or a time that is no time')
const dirtyTimes = cleanTimes({ abc12345: { t: 12, f: runPrint, at: 5 }, 'bad id': { t: 1, f: runPrint }, zzz99999: { t: '12', f: '<b>', at: 1 }, yyy11111: { t: 0.01, f: runPrint }, xxx22222: { t: 9, f: runPrint, at: -4, extra: 'x' }, __proto__: { t: 1, f: runPrint } })
check(JSON.stringify(dirtyTimes) === JSON.stringify({ abc12345: { t: 12, f: runPrint, at: 5 }, xxx22222: { t: 9, f: runPrint, at: 0 } }) && Object.keys(readTimes('[1,2]')).length === 0 && Object.keys(readTimes('nope')).length === 0 && Object.keys(readTimes(null)).length === 0, 'times from anywhere: only real times on real map ids, nothing else they carry')
let lots = {} as ReturnType<typeof cleanTimes>
for (let i = 0; i < TIMES_MOST + 10; i++) lots = record(lots, `m${String(i).padStart(7, '0')}`, runPrint, 20, 1000 + i).times
check(Object.keys(lots).length === TIMES_MOST && !!lots[`m${String(TIMES_MOST + 9).padStart(7, '0')}`] && !lots['m0000000'], `at most ${TIMES_MOST} maps' times; the oldest goes`)

// Pieces that move (0.60.0): there and back, a plain function of time; stood on, they carry you.
{
  let m = newOwn('mov12345', 'Moving', 'neon')
  m = add(m, { kind: 'floor', at: [0, 0, 0], turn: 0, scale: 1, size: [6, 0.25, 6] })!.edit
  const plat = add(m, { kind: 'floor', at: [0, 4, -12], turn: 0, scale: 1, size: [4, 0.25, 4], go: [8, 0, 0], rate: 2, wait: 1 })!
  m = plat.edit
  const p = m.added[1]
  check(p.go!.join() === '8,0,0' && p.rate === 2 && p.wait === undefined && moversOf(m).map(a => a.id).join() === 'a2' && solidsOf(m).map(a => a.id).join() === 'a1', 'a floor that moves: where it goes and its pace kept (its wait is the plain one), stood on as a mover, not as part of the map')
  check(writeEdit(readEdit(writeEdit(m), BLANK_MAP)!) === writeEdit(m) && tune(m, 'a2', { go: null }).added[1].go === undefined && tune(m, 'a2', { go: [0.1, 0, 0] }).added[1].go === undefined && tune(m, 'a2', { go: [999, 0, 0], rate: 99, wait: -3 }).added[1].go!.join() === `${LIMITS.travel},0,0` && tune(m, 'a2', { rate: 99 }).added[1].rate === LIMITS.rate[1] && tune(m, 'a2', { wait: -3 }).added[1].wait === 0, 'kept as it is; going nowhere is not moving; within bounds')
  check(readEdit('{"map":"neon","version":1,"added":[{"id":"a1","kind":"box","at":[0,0,0],"go":"far","rate":"fast"},{"id":"a2","kind":"lamp","at":[0,0,0],"go":[5,0,0]}]}')!.added.every(a => a.go === undefined && a.rate === undefined), 'from a file: only a piece moves, and only to somewhere')
  const at = (t: number) => { const o: [number, number, number] = [0, 0, 0]; moverAt(p, t, o); return o[0] }
  check(at(0) === 0 && at(0.9) === 0 && Math.abs(at(3) - 4) < 1e-9 && at(5) === 8 && at(5.9) === 8 && Math.abs(at(8) - 4) < 1e-9 && Math.abs(at(10) - 0) < 1e-9 && Math.abs(at(13) - 4) < 1e-9 && Math.abs(at(-7) - at(3)) < 1e-9, 'it waits, goes out at its pace, waits, comes back, and again: the same at the same time for everyone')
  // Stood on: a runner standing on it is carried along, and is still on it at the far end.
  const base = new CollisionWorld(solidsGeometry(solidsOf(m), 'neon')!)
  const g = pieceGeometry({ kind: 'floor', size: p.size, mat: p.mat }, 'neon'); g.applyMatrix4(frameOf({ at: [0, 0, 0], turn: p.turn }))
  const part = { world: new CollisionWorld(g), at: new THREE.Vector3(...p.at) }
  const runner = new Mover(new Worlds(base, [part]), new THREE.Vector3(0, 4.4, -12))
  const was = new THREE.Vector3(), now: [number, number, number] = [0, 0, 0], STEP = 1 / 120
  let onIt = 0
  for (let t = 0; t < 6; t += STEP) {
    runner.step(STEP, { forward: 0, right: 0, jump: false, slide: false, sprint: false, yaw: 0, pitch: 0 })
    was.copy(part.at); moverAt(p, t, now); part.at.set(p.at[0] + now[0], p.at[1] + now[1], p.at[2] + now[2])
    if (runner.state === 'ground' && part.world.raycast(runner.feet.clone().sub(was).setY(runner.feet.y - was.y + 0.3), new THREE.Vector3(0, -1, 0), 0.45)) { runner.feet.add(part.at.clone().sub(was)); onIt++ }
  }
  check(onIt > 500 && Math.abs(runner.feet.x - 8) < 0.3 && Math.abs(runner.feet.y - 4.25) < 0.1, `stood on it, a runner is carried to its far end (${runner.feet.x.toFixed(2)}, ${runner.feet.y.toFixed(2)})`)
}

// Pieces that spin (0.63.0): kept within bounds; stood on as movers; the world turned with them; a runner turned round.
{
  let m = newOwn('spin1234', 'Spinning', 'neon')
  m = add(m, { kind: 'floor', at: [0, 0, 0], turn: 0, scale: 1, size: [6, 0.25, 6] })!.edit
  m = add(m, { kind: 'floor', at: [0, 4, -12], turn: 0, scale: 1, size: [8, 0.25, 2], spin: 90 })!.edit
  const p = m.added[1]
  check(p.spin === 90 && moversOf(m).map(a => a.id).join() === 'a2' && solidsOf(m).map(a => a.id).join() === 'a1', 'a floor that spins is stood on as a mover, not as part of the map')
  check(tune(m, 'a2', { spin: 999 }).added[1].spin === LIMITS.spin[1] && tune(m, 'a2', { spin: 0.4 }).added[1].spin === undefined && tune(m, 'a2', { spin: null }).added[1].spin === undefined && tune(m, 'a2', { spin: -30.04 }).added[1].spin === -30, 'within bounds; barely turning is not spinning; turned off; the other way')
  check(readEdit('{"map":"neon","version":1,"added":[{"id":"a1","kind":"box","at":[0,0,0],"spin":"fast"},{"id":"a2","kind":"lamp","at":[0,0,0],"spin":40}]}')!.added.every(a => a.spin === undefined), 'from a file: only a piece spins, and only by a number')
  check(Math.abs(spinAt(p, 1) - Math.PI / 2) < 1e-12 && spinAt({}, 5) === 0, 'how far round it is: its pace by the time')
  const g = pieceGeometry({ kind: 'floor', size: p.size, mat: p.mat }, 'neon'); g.applyMatrix4(frameOf({ at: [0, 0, 0], turn: p.turn }))
  const part = { world: new CollisionWorld(g), at: new THREE.Vector3(...p.at), yaw: 0 }
  const w = new Worlds(new CollisionWorld(solidsGeometry(solidsOf(m), 'neon')!), [part]), down = new THREE.Vector3(0, -1, 0)
  const hitAt = (x: number, z: number) => !!w.raycast(new THREE.Vector3(x, 5, z), down, 2)
  check(hitAt(3, -12) && !hitAt(0, -15), 'at rest: along x')
  part.yaw = Math.PI / 2
  check(!hitAt(3, -12) && hitAt(0, -15) && hitAt(0, -8.5), 'a quarter round: along z (three\'s own turning)')
  const v = new THREE.Vector3(1, 2, 3); check(outOfPart(part, intoPart(part, v.clone())).distanceTo(v) < 1e-12, 'into its frame and out again is where it was')
  // A runner standing near its end is turned round with it.
  part.yaw = 0
  const runner = new Mover(w, new THREE.Vector3(3, 4.26, -12)), STEP = 1 / 120, local = new THREE.Vector3()
  let onIt = 0
  for (let t = 0; t < 1; t += STEP) {
    runner.step(STEP, { forward: 0, right: 0, jump: false, slide: false, sprint: false, yaw: 0, pitch: 0 })
    const on = runner.state === 'ground' && !!part.world.raycast(intoPart(part, local.copy(runner.feet)).setY(local.y + 0.3), down, 0.45)
    if (on) intoPart(part, local.copy(runner.feet))
    part.yaw = spinAt(p, t + STEP)
    if (on) { runner.feet.copy(outOfPart(part, local)); onIt++ }
  }
  check(onIt > 100 && Math.abs(runner.feet.x) < 0.3 && Math.abs(runner.feet.z + 15) < 0.3 && Math.abs(runner.feet.y - 4.25) < 0.1, `stood on it, a runner goes round with it (${runner.feet.x.toFixed(2)}, ${runner.feet.y.toFixed(2)}, ${runner.feet.z.toFixed(2)})`)
  // A spinning deadly bar is touched where it has turned to.
  const bar = { ...p, deadly: true }
  check(touches(bar, [0, 0, 0], [3, 4.25, -12]) && !touches(bar, [0, 0, 0], [3, 4.25, -12], Math.PI / 2) && touches(bar, [0, 0, 0], [0, 4.25, -15], Math.PI / 2), 'deadly and spinning: touched where it has turned to, not where it was')
}

// The ghost of your best on a map of your own (0.64.0): kept with the map's fingerprint, read back only as a tape.
{
  const r = new Recorder()
  for (let t = 0; t < 12; t += 0.05) r.add(12, t, new THREE.Vector3(t, 1, -t * 2), 1)
  const tape = r.tape(1, 12), text = writeGhost(tape, 'print-a')!
  const back = readGhost(text, 'print-a')!
  check(!!back && back.time === 12 && back.n === 5 && back.places[12].length === tape.places[12].length && back.places[0].length === 0, 'a ghost is kept and read back as it was')
  check(readGhost(text, 'print-b') === null, 'a changed map has no ghost')
  check(ghostKey('abc123').startsWith('runaway-edit-') && !ghostKey('abc123').startsWith('runaway-edit-own-'), 'kept where the editor page may write, and never taken for a map')
  const bad = (o: unknown) => readGhost(JSON.stringify(o), 'p') === null
  check(bad({ print: 'p', tape: { time: 3, places: [['x']], n: 5 } }) && bad({ print: 'p', tape: { time: 3, places: [[1, 2, 3]], n: 5 } }) && bad({ print: 'p', tape: { time: -1, places: [], n: 5 } }) && bad({ print: 'p', tape: { time: 3, places: [], n: 9 } }) && bad({ print: 'p', tape: { time: 3, places: '[]', n: 5 } }) && readGhost('not json', 'p') === null && readGhost('x'.repeat(GHOST_MOST + 1), 'p') === null, 'anything else is no ghost')
  const long = new Recorder(); for (let t = 0; t < 3000; t += 0.1) long.add(0, t, new THREE.Vector3(t, t, t), 1)
  check(writeGhost(long.tape(1, 3000), 'p') === null, 'a run too long to keep is not kept')
}

// Every diamond before the finish (0.66.0): kept only as true, part of the map's fingerprint only when set.
{
  let m = newOwn('all12345', 'Collect', 'neon')
  m = add(m, { kind: 'start', at: [0, 0, 0], turn: 0, scale: 1 })!.edit
  const plain = writeEdit(m), print = courseOf(m)
  const on = setAll(m, true)
  check(on.all === true && readEdit(writeEdit(on), BLANK_MAP)!.all === true && writeEdit(setAll(on, false)) === plain, 'set, kept, and unset back to the letter')
  check(readEdit(plain.replace('"version":1', '"version":1,"all":"yes"'), BLANK_MAP)!.all === undefined, 'only as true')
  check(courseOf(on) !== print && courseOf(setAll(on, false)) === print, 'a map that wants every diamond is timed apart; without it, as before')
}

// Repeat (0.68.0): copies, each a step further and turned a little more; within the limits; not a start, a portal or a given thing.
{
  let m = newOwn('rep12345', 'Stairs', 'neon')
  m = add(m, { kind: 'start', at: [0, 0, 0], turn: 0, scale: 1 })!.edit
  m = add(m, { kind: 'box', at: [0, 0, -2], turn: 0, scale: 1, size: [2, 0.5, 1], mat: 'steel', deadly: true })!.edit
  const box = m.added[1].id
  const got = repeat(m, box, 4, [0, 0.5, -1.5], 30)!
  const made = got.edit.added.filter(a => got.ids.includes(a.id))
  check(got.ids.length === 4 && made.length === 4 && made[3].at.join() === '0,2,-8' && Math.abs(made[1].turn - Math.PI / 3) < 1e-9 && made.every(a => a.mat === 'steel' && a.deadly && a.size!.join() === '2,0.5,1'), 'four copies, each a step on and turned 30 degrees more, made of what the first is made of')
  check(repeat(m, box, 0, [1, 0, 0], 0) === null && repeat(m, m.added[0].id, 3, [1, 0, 0], 0) === null && repeat(m, 'a999', 3, [1, 0, 0], 0) === null, 'none asked for, a start, or nothing: no copies')
  const far = repeat(m, box, 500, [999, 0, 0], 9999)!
  const last = far.edit.added.find(a => a.id === far.ids[far.ids.length - 1])!
  check(far.ids.length === REPEAT.most && last.at[0] === REPEAT.step * REPEAT.most && Math.abs(last.turn) <= Math.PI + 1e-9, 'no more than fifty, each no further than fifty metres, and turns kept in one round')
  const round = repeat(m, box, 12, [0, 0, 0], 180)!
  check(round.edit.added.every(a => Math.abs(a.turn) <= Math.PI + 1e-9) && writeEdit(readEdit(writeEdit(round.edit), BLANK_MAP)!) === writeEdit(round.edit), 'kept as it is made')
}

// Undo and redo.
const h = new History(emptyEdit('yard'))
check(!h.canUndo && !h.canRedo && !h.undo() && !h.redo(), 'nothing to undo to begin with')
let now = h.now
for (let i = 0; i < 60; i++) { now = add(now, { kind: 'diamond', at: [i, 0, 0], turn: 0, scale: 1 })!.edit; h.did(now) }
check(h.now.added.length === 60 && h.canUndo, 'sixty changes made')
for (let i = 0; i < 55; i++) h.undo()
check(h.now.added.length === 5 && h.canRedo, 'fifty-five undone')
h.redo(); h.redo()
check(h.now.added.length === 7, 'two done again')
h.did(remove(h.now, 'a1'))
const count = () => h.now.added.length
check(count() === 6 && !h.canRedo && h.undo() && count() === 7, 'a new change ends what could be done again, and can itself be undone')
const small = new History(emptyEdit('yard'), 3); let s = small.now
for (let i = 0; i < 10; i++) { s = add(s, { kind: 'diamond', at: [i, 0, 0], turn: 0, scale: 1 })!.edit; small.did(s) }
let undone = 0; while (small.undo()) undone++
check(undone === 3 && small.now.added.length === 7, 'no more is kept to undo than it is told to keep')

// Deadly pieces (0.62.0): kept only on pieces, as true; touched where they are, turned, tipped and moved.
{
  const e0 = cleanEdit({ map: 'yard', version: 1, next: 9, added: [
    { id: 'a1', kind: 'floor', at: [0, 0, 0], turn: 0, scale: 1, size: [4, 0.25, 4], deadly: true },
    { id: 'a2', kind: 'diamond', at: [0, 0, 0], turn: 0, scale: 1, deadly: true },
    { id: 'a3', kind: 'box', at: [0, 0, 0], turn: 0, scale: 1, deadly: 'yes' },
  ], moved: [], hidden: [] })!
  check(e0.added[0].deadly === true && e0.added[1].deadly === undefined && e0.added[2].deadly === undefined, 'deadly is kept on a piece, and only as true')
  check(doingOf(e0).deadly.length === 1 && doesAnything(doingOf(e0)), 'a deadly piece is something a map does')
  const plain = cleanEdit({ map: 'yard', version: 1, next: 9, added: [{ id: 'a1', kind: 'floor', at: [0, 0, 0], turn: 0, scale: 1, size: [4, 0.25, 4] }], moved: [], hidden: [] })!
  check(!('deadly' in plain.added[0]) && writeEdit(tune(plain, 'a1', { deadly: false })) === writeEdit(plain), 'a piece that is not deadly says nothing of it (an older edit reads back to the letter)')
  check(tune(plain, 'a1', { deadly: true }).added[0].deadly === true, 'and is made deadly by tuning it')
  const zero: [number, number, number] = [0, 0, 0]
  const lava = e0.added[0]
  check(touches(lava, zero, [0, 0.25, 0]) && touches(lava, zero, [1.9, 0.25, -1.9]), 'standing on lava touches it')
  check(!touches(lava, zero, [2.6, 0.25, 0]) && !touches(lava, zero, [0, 0.6, 0]), 'beside it, or a jump above it, does not')
  check(touches(lava, zero, [2.2, 0, 0]), 'brushing its edge does')
  check(!touches(lava, [10, 0, 0], [0, 0.25, 0]) && touches(lava, [10, 0, 0], [10, 0.25, 0]), 'a moving one is touched where it has gone, not where it was put')
  // A laser: a plane, turned and tipped; against three's own turning of the same piece, at many points.
  const laser = cleanEdit({ map: 'yard', version: 1, next: 9, added: [{ id: 'a1', kind: 'wall', at: [3, 1, -2], turn: 0.7, tilt: [0.4, -0.3], scale: 1, size: [6, 0.3, 0.2], deadly: true }], moved: [], hidden: [] })!.added[0]
  const inv = frameOf(laser).invert(), q = new THREE.Vector3()
  let agree = 0, tried = 0, rnd = 7
  const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 4000; i++) {
    const f: [number, number, number] = [3 + (r() - 0.5) * 9, 1 + (r() - 0.5) * 6, -2 + (r() - 0.5) * 9]
    // Inside it, by three: any of the body's points within the piece grown by the player's width (and a little up and down).
    let inside = false
    for (const lift of PLAY.body) { q.set(f[0], f[1] + lift, f[2]).applyMatrix4(inv); if (Math.abs(q.x) < 3 + PLAY.wide && Math.abs(q.z) < 0.1 + PLAY.wide && q.y > -0.12 && q.y < 0.42) inside = true }
    tried++; if (inside === touches(laser, zero, f)) agree++
  }
  check(agree === tried, `a turned and tipped one is touched exactly where three says it stands (${agree} of ${tried})`)
  const ramp = cleanEdit({ map: 'yard', version: 1, next: 9, added: [{ id: 'a1', kind: 'ramp', at: [0, 0, 0], turn: 0, scale: 1, size: [3, 2, 4], deadly: true }], moved: [], hidden: [] })!.added[0]
  check(touches(ramp, zero, [0, 1.02, -0.05]) && !touches(ramp, zero, [0, 1.7, 1.6]), 'a ramp is touched on its slope, not in the air over its low end')
}

console.log(`edit checks: ok (${passed})`)
