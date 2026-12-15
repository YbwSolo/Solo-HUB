// The editor's data: an edit of a map is cleaned from anywhere, names things by ids that stay the same, is applied
// to what a map came with, and can be undone. Run: tsx scripts/edit-checks.ts
import assert from 'node:assert/strict'
import { BLOCK, EDIT_MAPS, EDIT_MOST, History, KINDS, PROP_NAMES, add, changed, cleanEdit, editKey, emptyEdit, givenId, isMap, itemsOf, place, readEdit, remove, restore, solidsOf, tune, writeEdit, type Edit, type Given } from '../src/game/edit'
import { PLACES } from '../src/look/worlds'
import { buildYard } from '../src/world/arena/yard'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }

// The maps: the run's nine by their keys, and the yard.
check(EDIT_MAPS.length === PLACES.length + 1 && PLACES.every(p => isMap(p.key)) && isMap('yard'), 'the nine places and The Yard can be edited')
check(!isMap('slipstream') && !isMap('') && !isMap(3) && !isMap(undefined), 'and nothing else (not the surf maps, yet)')
check(PROP_NAMES.length === 18 && new Set(PROP_NAMES).size === 18 && KINDS.length === 5, 'eighteen models and five kinds of thing to add')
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

console.log(`edit checks: ok (${passed})`)
