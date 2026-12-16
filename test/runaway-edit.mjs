// Runaway's map editor from the hub: the menu's rail opens it (the page opened with ?edit; the Modes page has it
// too), The Yard is picked, a model and a block are added, the model is moved by a number typed in, a thing the yard came with is picked by a
// click and hidden, that is undone and done again, the edit is read back from its own text, "Play from here"
// stands the player on the block, nothing the game keeps has changed but the edit, and back on the run the yard
// is as it was made while the edit is still there for the editor. And the building kit: a floor laid and stood
// on, moved by numbers with Tab between them, made of wood and tinted, made not solid and solid again, then
// tipped on its side, where it is a wall that stops whoever runs at it. And a map of one's own with the things
// that do something on it: a start, a booster, a bounce pad, a portal and its exit, a checkpoint, a finish and a
// longest fall, each doing what it says when the map is played from its start.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-edit-"));
const app = await electron.launch({
  args: [".", "--no-sandbox"],
  env: { ...process.env, SOLO_USER_DATA: path.join(tmp, "data"), SOLO_GAMES_DIR: path.join(tmp, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" },
});
try {
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type("Shay");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.waitForSelector("#dock");
  await page.click('#dock [data-view="games"]');
  await page.waitForSelector('.card[data-key="builtin:runaway"]');
  const [win] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  const problems = [];
  win.on("pageerror", (e) => problems.push("error: " + String(e.message || e)));
  win.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  win.on("requestfailed", (r) => problems.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  win.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
  const ready = () => win.waitForFunction(() => !!window.__parkour && !!window.__course && !!window.__menu?.menu, null, { timeout: 90000, polling: 500 });
  await ready();
  await win.waitForFunction(() => document.body.classList.contains("making") && !!document.querySelector("#runner-done"), null, { timeout: 60000, polling: 500 });
  await win.evaluate(() => document.querySelector("#runner-done").click());

  // The Modes page has the editor, and it opens the page another way.
  const modes = await win.evaluate(() => { window.__menu.menu.show("modes"); return [...document.querySelectorAll("#modes button")].map((b) => b.dataset.mode); });
  assert.deepEqual(modes, ["run", "surf", "endless", "gym", "edit"], "the modes, the editor last");
  assert.match(await win.evaluate(() => document.querySelector('#menu .rail [data-act="editor"]')?.innerText ?? ""), /MAP EDITOR/i, "and it is in the rail, with the studios");
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate(() => document.querySelector('#menu .rail [data-act="editor"]').click())]);
  assert.match(win.url(), /^sologame:\/\/builtin\.runaway\/index\.html\?edit$/);
  await ready();
  await win.waitForFunction(() => !!window.__editor?.open, null, { timeout: 60000, polling: 500 });
  await win.waitForTimeout(3000);
  const draw = () => win.evaluate(() => { window.__parkour.advance(() => null); });
  // (Clicks and typing are done in the page: on the test machine the window draws too slowly for the driver's own.)
  const click = async (q) => { await win.evaluate((q) => document.querySelector(q).click(), q); await draw(); };
  const type = async (q, v) => { await win.evaluate(([q, v]) => { const el = document.querySelector(q); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }, [q, v]); await draw(); };
  // Everything the game keeps, but the edits: it must be the same at the end.
  const kept = () => win.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => !k.startsWith("runaway-edit")).sort().map((k) => [k, localStorage.getItem(k)])));
  const before = await kept();

  const first = await win.evaluate(() => ({
    shown: !document.querySelector("#editor").hidden, menu: document.querySelector("#overlay").hidden, editing: document.body.classList.contains("editing"),
    maps: [...document.querySelectorAll("#ed-map option")].map((o) => o.value), models: document.querySelectorAll('[data-ed="add:prop"]').length,
  }));
  assert.deepEqual(first, { shown: true, menu: true, editing: true, maps: ["monolith", "neon", "whiteout", "eye", "harbour", "deep", "ember", "golden", "bluehour", "crossing", "yard"], models: 18 }, "the editor is up, over nothing of the menu: " + JSON.stringify(first));

  // The Yard.
  await type("#ed-map", "neon");
  await win.waitForFunction(() => window.__editor.map === "neon" && window.__course.index === 1, null, { timeout: 30000 });
  await type("#ed-map", "yard");
  await win.waitForFunction(() => window.__editor.map === "yard" && window.__course.index === 10, null, { timeout: 30000 });
  await win.waitForTimeout(1500); await draw();
  const yard = await win.evaluate(() => { const e = window.__editor; return { given: e.given.length, drawn: e.things.size, changed: e.edit.added.length + e.edit.moved.length + e.edit.hidden.length }; });
  assert.ok(yard.given >= 10 && yard.drawn === yard.given && yard.changed === 0, "the yard as it came, each of its models there to be picked: " + JSON.stringify(yard));

  // A model, where the middle of the view meets the ground; then moved by a number typed in.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(0, 9, 22); e.yaw = 0; e.pitch = -0.6; }); await draw();
  await click('[data-ed="add:prop"][data-name="Barrel_01"]');
  let state = await win.evaluate(() => { const e = window.__editor; return { added: e.edit.added, picked: e.picked, title: document.querySelector(".ed-right h4").textContent, undo: !document.querySelector('[data-ed="undo"]').disabled }; });
  assert.equal(state.added.length, 1); assert.equal(state.added[0].id, "a1"); assert.equal(state.added[0].name, "Barrel_01"); assert.equal(state.picked, "a1");
  assert.match(state.title, /Barrel/); assert.ok(state.undo, "there is something to undo");
  assert.ok(Math.abs(state.added[0].at[1]) < 0.3 && state.added[0].at[2] < 22 && state.added[0].at[2] > 0, "it stands on the yard's floor, ahead of the camera: " + JSON.stringify(state.added[0].at));
  await type('.ed-right [data-f="x"]', "-4");
  await type('.ed-right [data-f="turn"]', "90");
  state = await win.evaluate(() => { const e = window.__editor, o = e.things.get("a1"); return { at: e.edit.added[0].at, turn: e.edit.added[0].turn, drawn: [o.position.x, o.rotation.y] }; });
  assert.equal(state.at[0], -4); assert.ok(Math.abs(state.turn - Math.PI / 2) < 1e-6); assert.ok(state.drawn[0] === -4 && Math.abs(state.drawn[1] - Math.PI / 2) < 1e-6, "and is drawn where it now is");

  // A block: solid.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(6, 9, 22); }); await draw();
  await click('[data-ed="add:box"]');
  const box = await win.evaluate(() => window.__editor.edit.added[1]);
  assert.equal(box.id, "a2"); assert.equal(box.kind, "box"); assert.deepEqual(box.size, [3, 1, 3]);

  // A thing the yard came with: picked by a click on it, hidden with Delete; undone, and done again.
  let picked = null;
  for (let k = 0; k < 6 && !(picked && /^\d+:/.test(picked)); k++) {
    // (Over it and a little back, looking down at it: it is in the middle of the view.)
    const spot = await win.evaluate((k) => {
      const e = window.__editor, [id, o] = [...e.things].filter(([id]) => /^\d+:/.test(id))[k];
      e.camera.position.set(o.position.x, o.position.y + 5, o.position.z + 6); e.yaw = 0; e.pitch = -Math.atan2(4.7, 6);
      window.__parkour.advance(() => null); e.camera.updateMatrixWorld();
      const p = o.position.clone(); p.y += 0.3; p.project(e.camera);
      return { id, x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight };
    }, k);
    await win.mouse.click(spot.x, spot.y); await draw();
    picked = await win.evaluate(() => window.__editor.picked);
  }
  assert.ok(picked && /^\d+:/.test(picked), "a click on one of the yard's own models picks it");
  assert.match(await win.evaluate(() => document.querySelector(".ed-right h4").textContent), /came with the map/);
  await win.keyboard.press("Delete"); await draw();
  state = await win.evaluate(() => { const e = window.__editor; return { hidden: e.edit.hidden, drawn: e.things.size, picked: e.picked, note: document.querySelector(".ed-note").textContent }; });
  assert.deepEqual(state.hidden, [picked]); assert.equal(state.drawn, yard.given + 2 - 1, "it is no longer drawn"); assert.equal(state.picked, null); assert.match(state.note, /brought back/);
  await win.keyboard.press("Control+z"); await draw();
  assert.deepEqual(await win.evaluate(() => { const e = window.__editor; return [e.edit.hidden.length, e.things.size, e.edit.added.length]; }), [0, yard.given + 2, 2], "undone: it is back");
  await win.keyboard.press("Control+y"); await draw();
  assert.deepEqual(await win.evaluate(() => { const e = window.__editor; return [e.edit.hidden.length, e.things.size]; }), [1, yard.given + 1], "done again: it is hidden");

  // The edit is kept on this computer as it is made, and its own text reads back as the same edit.
  const text = await win.evaluate(() => JSON.stringify(window.__editor.edit));
  assert.equal(await win.evaluate(() => localStorage.getItem("runaway-edit-yard")), text, "kept as it is made");
  await click('[data-ed="clear"]');
  assert.deepEqual(await win.evaluate(() => { const e = window.__editor; return [e.edit.added.length, e.edit.hidden.length, e.things.size, localStorage.getItem("runaway-edit-yard")]; }), [0, 0, yard.given, null], "start again: the yard as it came");
  assert.match(await win.evaluate(() => window.__editor.import("this is not a map")), /not a Runaway map edit/);
  assert.match(await win.evaluate((t) => window.__editor.import(t), text), /Opened: 2 added, 0 moved, 1 hidden/); await draw();
  assert.equal(await win.evaluate(() => JSON.stringify(window.__editor.edit)), text, "the edit read back from its own text is the same edit");

  // Play from here: over the block, and the player stands on its top.
  await win.evaluate((b) => { const e = window.__editor; e.camera.position.set(b.at[0], b.at[1] + 6, b.at[2]); e.yaw = 0; e.pitch = -0.4; }, box); await draw();
  await win.evaluate(() => document.querySelector('[data-ed="play"]').click());
  const stood = await win.evaluate(() => { const r = window.__parkour.advance(() => ({}), 1.5), e = window.__editor; return { ...r, playing: e.playing, open: e.open, editing: document.body.classList.contains("editing"), shown: !document.querySelector("#editor").hidden, menu: document.querySelector("#overlay").hidden, hud: document.querySelector("#hud-distance").innerText }; });
  assert.equal(stood.state, "ground"); assert.ok(Math.abs(stood.feet[1] - (box.at[1] + box.size[1])) < 0.06, `standing on the block's top (${box.at[1] + box.size[1]}): ${JSON.stringify(stood.feet)}`);
  assert.deepEqual([stood.playing, stood.open, stood.editing, stood.shown, stood.menu], [true, false, false, false, true], "the game is what is on the screen, not the editor and not the menu");
  assert.match(stood.hud, /Editor/i, "and says it is the editor's: " + stood.hud);
  // Beside the block: the yard's own floor, as it ever was.
  const off = await win.evaluate((b) => { const p = window.__parkour; p.mover.teleport(p.mover.feet.clone().set(b.at[0] + 3.5, b.at[1] + 2.5, b.at[2] + 2)); p.mover.vel.set(0, 0, 0); return p.advance(() => ({}), 1.5); }, box);
  assert.ok(off.state === "ground" && Math.abs(off.feet[1] - box.at[1]) < 0.1, "beside it, the floor the block stands on: " + JSON.stringify(off.feet));
  const back = await win.evaluate(() => { const e = window.__editor; e.back(); window.__parkour.advance(() => null); return { playing: e.playing, open: e.open, shown: !document.querySelector("#editor").hidden }; });
  assert.deepEqual(back, { playing: false, open: true, shown: true }, "and back to the editor");
  assert.equal(await kept(), before, "nothing the game keeps has changed: only the edit");

  // The building kit. A floor: laid where the view meets the ground, and stood on.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(10, 9, 27.2); e.yaw = 0; e.pitch = -0.6; }); await draw();
  await click('[data-ed="add:floor"]');
  const laid = await win.evaluate(() => { const e = window.__editor; return { it: e.edit.added[2], picked: e.picked, fields: [...document.querySelectorAll(".ed-right [data-f]")].map((el) => el.dataset.f), mats: document.querySelectorAll("#ed-mat option").length, solid: document.querySelector("#ed-solid").checked, lines: e.things.get("a3").children.filter((c) => c.userData.outline && c.visible).length }; });
  assert.equal(laid.it.kind, "floor"); assert.deepEqual(laid.it.size, [6, 0.25, 6]); assert.equal(laid.picked, "a3");
  assert.deepEqual(laid.fields, ["x", "y", "z", "turn", "tip", "lean", "w", "h", "d"], "its numbers: where, how turned (three ways), how big");
  assert.ok(laid.mats > 20 && laid.solid === true && laid.lines === 1, "materials to pick from, solid to begin with, its edges drawn while editing: " + JSON.stringify([laid.mats, laid.solid, laid.lines]));
  const probe = (from, dir) => win.evaluate(([f, d]) => { const p = window.__parkour, v = (a) => p.mover.feet.clone().set(a[0], a[1], a[2]); const hit = window.__course.here().world.raycast(v(f), v(d), 60); return hit ? [hit.point.x, hit.point.y, hit.point.z].map((n) => Math.round(n * 1000) / 1000) : null; }, [from, dir]);
  // (Put by numbers onto open ground, whatever the view happened to meet.)
  // (In the yard that is between the block's north face, at z 8, and the step up at z 15.)
  const g = (await probe([10, 2.5, 11], [0, -1, 0]))[1];
  await type('.ed-right [data-f="x"]', "10"); await type('.ed-right [data-f="y"]', String(g)); await type('.ed-right [data-f="z"]', "11");
  const [fx, fy, fz] = await win.evaluate(() => window.__editor.edit.added[2].at);
  assert.deepEqual([fx, fy, fz], [10, g, 11]);
  const near = (a, b, by = 0.02) => a !== null && Math.abs(a - b) < by;
  const on = await probe([fx + 2, fy + 9, fz + 2], [0, -1, 0]), beside = await probe([fx - 4, fy + 9, fz], [0, -1, 0]);
  assert.ok(near(on?.[1], fy + 0.25) && near(beside?.[1], fy), "the floor is stood on, and beside it is the yard's own ground: " + JSON.stringify([laid.it.at, on, beside]));
  // Numbers, with Tab from one to the next: the number is taken and the next one has the caret.
  const tabbed = await win.evaluate((y) => { const el = document.querySelector('.ed-right [data-f="y"]'); el.focus(); el.value = String(y); el.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); return { y: window.__editor.edit.added[2].at[1], focus: document.activeElement?.dataset?.f ?? null }; }, fy + 2);
  await draw();
  assert.deepEqual(tabbed, { y: fy + 2, focus: "z" }, "Tab takes the number and goes on to the next");
  assert.ok(near((await probe([fx + 2, fy + 9, fz + 2], [0, -1, 0]))?.[1], fy + 2.25), "raised two metres, it is stood on two metres up");
  // Made of wood, tinted; the tint taken off again.
  await type("#ed-mat", "wood"); await type("#ed-tint", "#ff8800");
  let made = await win.evaluate(() => { const e = window.__editor, a = e.edit.added[2], m = e.things.get("a3").children[0].material; return { mat: a.mat, tint: a.tint, drawn: e.things.get("a3").userData.made, colours: (Array.isArray(m) ? m : [m]).map((x) => x.color.getHexString()), none: !!document.querySelector('[data-ed="untint"]') }; });
  assert.equal(made.mat, "wood"); assert.equal(made.tint, 0xff8800); assert.match(made.drawn, /\|wood\|16746496\|/); assert.ok(made.none, "a way to take the tint off");
  await click('[data-ed="untint"]');
  const plain = await win.evaluate(() => { const e = window.__editor, m = e.things.get("a3").children[0].material; return { tint: e.edit.added[2].tint, colours: (Array.isArray(m) ? m : [m]).map((x) => x.color.getHexString()) }; });
  assert.ok(plain.tint === undefined && plain.colours.join() !== made.colours.join(), "the tint is drawn, and gone when taken off: " + JSON.stringify([made.colours, plain.colours]));
  // Not solid: walked through. Solid again.
  const solid = async (on) => { await win.evaluate((on) => { const el = document.querySelector("#ed-solid"); el.checked = on; el.dispatchEvent(new Event("change", { bubbles: true })); }, on); await draw(); };
  await solid(false);
  assert.ok(near((await probe([fx + 2, fy + 9, fz + 2], [0, -1, 0]))?.[1], fy), "made not solid, there is nothing there to stand on");
  await solid(true);
  assert.ok(near((await probe([fx + 2, fy + 9, fz + 2], [0, -1, 0]))?.[1], fy + 2.25), "and solid again");
  // Tipped on its side it is a wall: nothing to stand on where the floor was, and it stops whoever runs at it.
  await type('.ed-right [data-f="tip"]', "90");
  const wall = await win.evaluate(() => { const e = window.__editor, a = e.edit.added[2], o = e.things.get("a3"); return { tilt: a.tilt, drawn: o.rotation.x, straight: !!document.querySelector('[data-ed="flat"]') }; });
  assert.ok(Math.abs(wall.tilt[0] - Math.PI / 2) < 1e-6 && wall.tilt[1] === 0 && Math.abs(wall.drawn - Math.PI / 2) < 1e-6 && wall.straight, "tipped a quarter turn, drawn so, and a way to stand it straight");
  assert.ok(near((await probe([fx + 2, fy + 9, fz + 2], [0, -1, 0]))?.[1], fy) && near((await probe([fx, fy + 1, fz - 2.5], [0, 0, 1]))?.[2], fz), "a wall now: its face is where the floor's edge was");
  await win.evaluate(([x, y, z]) => { const e = window.__editor; e.camera.position.set(x, y + 4, z - 2.5); e.yaw = Math.PI; e.pitch = -0.2; }, [fx, fy, fz]); await draw();
  await win.evaluate(() => document.querySelector('[data-ed="play"]').click());
  const ran = await win.evaluate(() => { const p = window.__parkour; p.advance(() => ({}), 0.8); p.view.yaw = Math.PI; return p.advance(() => ({ forward: 1 }), 2); });
  assert.ok(ran.feet[2] < fz - 0.2 && ran.feet[2] > fz - 1 && Math.abs(ran.feet[0] - fx) < 0.6, `run at it from two and a half metres, the wall stops you (its face is at ${fz}): ` + JSON.stringify(ran.feet));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });
  await win.evaluate(() => { window.__editor.pick("a3"); }); await draw();
  await click('[data-ed="flat"]');
  assert.equal(await win.evaluate(() => window.__editor.edit.added[2].tilt), undefined, "stood straight again");
  await win.keyboard.press("Control+z"); await draw();
  const text2 = await win.evaluate(() => JSON.stringify(window.__editor.edit));
  assert.match(text2, /"kind":"floor".*"tilt":\[1\.57/, "(undone: it is the wall again, and that is what is kept)");
  assert.equal(await kept(), before, "still nothing the game keeps has changed");

  // A map of one's own, from nothing: New map makes the blank base, named and with a sky; it is built on, played
  // (a fall puts you back at the start), kept, listed, duplicated and deleted; and the yard's edit is untouched.
  await click('[data-ed="new"]');
  await win.waitForFunction(() => window.__editor.map === "blank" && window.__course.index === 11 && !!window.__editor.edit.own, null, { timeout: 30000 });
  await win.waitForTimeout(1000); await draw();
  const fresh = await win.evaluate(() => { const e = window.__editor, own = e.edit.own; return { own, things: e.things.size, added: e.edit.added.length, mine: e.mine.length, box: document.querySelector("#ed-map").value, groups: [...document.querySelectorAll("#ed-map optgroup")].map((g) => g.label), kept: !!localStorage.getItem("runaway-edit-own-" + own.id), last: localStorage.getItem("runaway-edit-map"), name: document.querySelector("#ed-name").value, skies: document.querySelectorAll("#ed-look option").length }; });
  assert.match(fresh.own.id, /^[a-z0-9]{8}$/); assert.equal(fresh.own.name, "My map 1"); assert.equal(fresh.own.look, "yard", "it takes the sky of the place it was made from");
  assert.deepEqual([fresh.things, fresh.added, fresh.mine, fresh.box, fresh.kept, fresh.last, fresh.name, fresh.skies], [0, 0, 1, "own:" + fresh.own.id, true, "own:" + fresh.own.id, "My map 1", 11], "nothing on it, listed, kept, and the one that is open: " + JSON.stringify(fresh));
  assert.deepEqual(fresh.groups, ["My maps", "The game's places"]);
  await type("#ed-name", "  The <b>Works</b>  "); await type("#ed-look", "neon");
  const named = await win.evaluate(() => { const e = window.__editor; return { own: e.edit.own, option: document.querySelector("#ed-map option:checked").textContent, html: document.querySelector("#ed-map").innerHTML.includes("<b>"), kept: JSON.parse(localStorage.getItem("runaway-edit-own-" + e.edit.own.id)).own }; });
  assert.deepEqual(named.own, { id: fresh.own.id, name: "The b Works /b", look: "neon" }, "named (as plain words) and given a night sky");
  assert.ok(named.option === "The b Works /b" && named.html === false && named.kept.name === named.own.name && named.kept.look === "neon", "and that is what is shown and kept");
  // Built on: a floor on the deck.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(0, 7, 17); e.yaw = 0; e.pitch = -0.45; }); await draw();
  await click('[data-ed="add:floor"]');
  const slab = await win.evaluate(() => window.__editor.edit.added[0]);
  assert.ok(slab.kind === "floor" && Math.abs(slab.at[1]) < 0.01 && Math.abs(slab.at[0]) <= 10 && Math.abs(slab.at[2]) <= 10, "a floor laid on the deck: " + JSON.stringify(slab.at));
  assert.ok(near((await probe([slab.at[0] + 1, 9, slab.at[2] + 1], [0, -1, 0]))?.[1], slab.at[1] + 0.25), "and stood on");
  // Played: on the deck at the start; off its edge, and back at the start.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(0, 5, 6); e.yaw = 0; e.pitch = -0.3; }); await draw();
  await win.evaluate(() => document.querySelector('[data-ed="play"]').click());
  const atStart = await win.evaluate(() => { const p = window.__parkour, r = p.advance(() => ({}), 1); return { ...r, hud: document.querySelector("#hud-distance").innerText, html: document.querySelector("#hud-distance").innerHTML.includes("<b>Works") }; });
  assert.ok(atStart.state === "ground" && Math.abs(atStart.feet[1]) < 0.3 && Math.abs(atStart.feet[2] - 6) < 0.5, "standing on the deck where play began: " + JSON.stringify(atStart.feet));
  assert.ok(/The b Works \/b/i.test(atStart.hud) && !atStart.html, "the game says whose map it is, in plain words: " + atStart.hud);
  const fell = await win.evaluate(() => { const p = window.__parkour; p.view.yaw = Math.PI / 2; let low = 0, far = 0, t = 0; const r = p.advance((m) => { low = Math.min(low, m.feet.y); far = Math.max(far, Math.abs(m.feet.x)); t += 1 / 120; return t < 3 ? { forward: 1 } : {}; }, 8); return { ...r, low, far }; });
  assert.ok(fell.far > 10 && fell.low < -10 && fell.state === "ground" && Math.abs(fell.feet[0]) < 0.5 && Math.abs(fell.feet[2] - 6) < 0.5 && Math.abs(fell.feet[1]) < 0.3, "run off the deck's edge: a long fall, and back at the start: " + JSON.stringify(fell));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });
  assert.equal(await kept(), before, "nothing the game keeps has changed: only the maps");
  // Duplicated, and the copy deleted (asked once).
  await win.evaluate(() => window.__editor.pick(null)); await draw();
  await click('[data-ed="dupmap"]');
  await win.waitForFunction((id) => window.__editor.edit.own && window.__editor.edit.own.id !== id, fresh.own.id, { timeout: 30000 });
  await draw();
  const copy = await win.evaluate(() => { const e = window.__editor; return { own: e.edit.own, added: e.edit.added.length, mine: e.mine.map((m) => m.name), things: e.things.size }; });
  assert.ok(copy.own.name === "The b Works /b copy" && copy.own.look === "neon" && copy.added === 1 && copy.things === 1 && copy.mine.length === 2, "a copy, with what was built on it: " + JSON.stringify(copy));
  await click('[data-ed="delmap"]');
  assert.deepEqual(await win.evaluate(() => [window.__editor.mine.length, document.querySelector('[data-ed="delmap"]').textContent, window.__editor.edit.own.id]), [2, "Really delete it?", copy.own.id], "Delete asks once");
  await click('[data-ed="delmap"]');
  await win.waitForFunction((id) => window.__editor.edit.own?.id === id, fresh.own.id, { timeout: 30000 });
  await draw();
  const after = await win.evaluate((gone) => { const e = window.__editor; return { mine: e.mine.map((m) => m.name), gone: localStorage.getItem("runaway-edit-own-" + gone), added: e.edit.added.length, note: document.querySelector(".ed-note").textContent }; }, copy.own.id);
  assert.deepEqual([after.mine, after.gone, after.added], [["The b Works /b"], null, 1], "the copy is gone, the first map is open again with its floor");
  assert.match(after.note, /is deleted/);
  // The things that do something, on the map of one's own. Each is added from the panel and put by numbers.
  await win.evaluate(() => { const e = window.__editor; e.camera.position.set(0, 9, 14); e.yaw = 0; e.pitch = -0.6; }); await draw();
  const put = async (kind, at, more = {}) => {
    await click(`[data-ed="add:${kind}"]`);
    for (const [f, v] of [["x", at[0]], ["y", at[1]], ["z", at[2]], ...Object.entries(more)]) await type(`.ed-right [data-f="${f}"]`, String(v));
    return win.evaluate(() => window.__editor.picked);
  };
  const ids = {};
  ids.start = await put("start", [-8, 0, 8], { turn: 0 });
  ids.boost = await put("boost", [-8, 0, 3], { turn: 0, speed: 30 });
  ids.bounce = await put("bounce", [7, 0, 7], { lift: 10 });
  ids.portal = await put("portal", [0, 0, -5], { turn: 0 });
  ids.exit = await win.evaluate(() => { document.querySelector('[data-ed="pair"]').click(); return window.__editor.picked; }); await draw();
  for (const [f, v] of [["x", 7], ["y", 0], ["z", -7], ["turn", 90]]) await type(`.ed-right [data-f="${f}"]`, String(v));
  ids.cp = await put("checkpoint", [-7, 0, -7], { turn: 0 }); await type("#ed-label", "Half");
  ids.finish = await put("finish", [7, 0, 0], { turn: 0 });
  const set = await win.evaluate((ids) => { const e = window.__editor, by = (id) => e.edit.added.find((a) => a.id === id); return { kinds: Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, by(id)?.kind])), boost: by(ids.boost), bounce: by(ids.bounce), exit: by(ids.exit), cp: by(ids.cp), starts: e.edit.added.filter((a) => a.kind === "start").length, drawn: Object.values(ids).every((id) => e.things.has(id)), groups: [...document.querySelectorAll(".ed-left h4")].map((h) => h.textContent) }; }, ids);
  assert.deepEqual(set.kinds, { start: "start", boost: "boost", bounce: "bounce", portal: "portal", exit: "exit", cp: "checkpoint", finish: "finish" }, "each was added, and the portal came with its exit");
  assert.ok(set.boost.speed === 30 && set.bounce.lift === 10 && set.exit.of === ids.portal && Math.abs(set.exit.turn - Math.PI / 2) < 1e-6 && set.cp.label === "Half" && set.drawn, "their settings are as typed: " + JSON.stringify([set.boost, set.bounce, set.exit, set.cp]));
  assert.ok(set.groups.includes("Makes things happen"));
  await click('[data-ed="add:start"]');
  assert.deepEqual(await win.evaluate(() => { const e = window.__editor; return [e.edit.added.filter((a) => a.kind === "start").length, /one start/.test(document.querySelector(".ed-note").textContent)]; }), [1, true], "a second start moves the first: there is one to a map");
  await type('.ed-right [data-f="x"]', "-8"); await type('.ed-right [data-f="y"]', "0"); await type('.ed-right [data-f="z"]', "8"); await type('.ed-right [data-f="turn"]', "0");
  // Played from the start, against the clock.
  const playStart = () => win.evaluate(() => { document.querySelector('[data-ed="playstart"]').click(); const p = window.__parkour, r = p.advance(() => ({}), 0.5); return { ...r, yaw: p.view.yaw, hud: document.querySelector("#hud-distance").innerText }; });
  const hudNow = () => win.evaluate(() => document.querySelector("#hud-distance").innerText);
  const place = (x, y, z, vx = 0, vz = 0, yaw = 0) => win.evaluate(([x, y, z, vx, vz, yaw]) => { const p = window.__parkour; p.mover.teleport(p.mover.feet.clone().set(x, y, z)); p.mover.vel.set(vx, 0, vz); p.view.yaw = yaw; }, [x, y, z, vx, vz, yaw]);
  const go = (drive, most) => win.evaluate(([drive, most]) => { const p = window.__parkour; let top = 0, high = -1e9; const r = p.advance((m) => { top = Math.max(top, m.speed); high = Math.max(high, m.feet.y); return drive; }, most); return { ...r, top, high, yaw: p.view.yaw, banner: document.querySelector("#banner").innerText }; }, [drive, most]);
  const began = await playStart();
  assert.ok(began.state === "ground" && Math.abs(began.feet[0] + 8) < 0.2 && Math.abs(began.feet[2] - 8) < 0.2 && /Ready/i.test(began.hud), "Play begins at the start, the clock waiting: " + JSON.stringify(began));
  const sped = await go({ forward: 1 }, 1.3);
  assert.ok(sped.top > 29.5 && sped.top < 30.5 && /\d:\d\d/.test(await hudNow()), "over the booster: thirty metres a second, and the clock is running: " + JSON.stringify([sped.top, await hudNow()]));
  await place(7, 0.05, 7);
  const thrown = await go({}, 2.2);
  assert.ok(thrown.high > 9.4 && thrown.high < 11, "the bounce pad throws ten metres up: " + thrown.high);
  await place(-7, 0.05, -5.5);
  const held = await go({}, 0.3);
  assert.match(held.banner, /CHECKPOINT\s+HALF/i, "the checkpoint is reached, by its name: " + held.banner);
  // Off the deck's edge from there: a fall, and back at the checkpoint (not where play began, and not the edge).
  const backAt = await win.evaluate(() => { const p = window.__parkour; p.view.yaw = Math.PI / 2; let low = 0, t = 0; const r = p.advance((m) => { low = Math.min(low, m.feet.y); t += 1 / 120; return t < 1.5 ? { forward: 1 } : {}; }, 7); return { ...r, low }; });
  assert.ok(backAt.low < -10 && backAt.state === "ground" && Math.abs(backAt.feet[0] + 7) < 0.5 && Math.abs(backAt.feet[2] + 7) < 0.5, "a fall puts you back at the checkpoint: " + JSON.stringify(backAt));
  await place(0, 0.05, -2, 0, -8, 0);
  const warped = await go({ forward: 1 }, 0.7);
  assert.ok(Math.abs(warped.yaw - Math.PI / 2) < 1e-6 && warped.feet[0] < 7 && warped.feet[0] > -3 && Math.abs(warped.feet[2] + 7) < 1 && warped.top > 6, "through the portal: out at its exit, facing its way, still moving: " + JSON.stringify(warped));
  await place(7, 0.05, 3.5, 0, 0, 0);
  const done = await go({ forward: 1 }, 1.2);
  assert.match(done.banner, /FINISH\s+\d:\d\d\.\d/i, "through the finish: the run is over, with its time: " + done.banner);
  const stopped = await hudNow(); await go({}, 1);
  assert.equal(await hudNow(), stopped, "and the clock has stopped");
  // R held: the whole thing again, from the start, the clock waiting.
  await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR", key: "r", bubbles: true }))); await win.waitForTimeout(900);
  await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyR", key: "r", bubbles: true })));
  const again = await go({}, 0.3);
  assert.ok(Math.abs(again.feet[0] + 8) < 0.3 && Math.abs(again.feet[2] - 8) < 0.3 && /Ready/i.test(await hudNow()), "R held: at the start again, the clock waiting: " + JSON.stringify([again.feet, await hudNow()]));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });
  // The longest fall: forty metres down onto the deck is too far as the game has it, and allowed once the map says sixty.
  const slabId = await win.evaluate(() => window.__editor.edit.added.find((a) => a.kind === "floor").id);
  await win.evaluate((id) => window.__editor.pick(id), slabId); await draw();
  await type('.ed-right [data-f="x"]', "0"); await type('.ed-right [data-f="y"]', "40"); await type('.ed-right [data-f="z"]', "2");
  const longFall = async () => { await playStart(); await place(0, 40.3, 2); await go({}, 0.5); await place(5, 40.3, 2); const r = await go({}, 4); await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); }); return r; };
  const tooFar = await longFall();
  assert.ok(Math.abs(tooFar.feet[0] + 8) < 0.5 && Math.abs(tooFar.feet[2] - 8) < 0.5, "forty metres is too far to fall: back at the start: " + JSON.stringify(tooFar.feet));
  await win.evaluate(() => window.__editor.pick(null)); await draw();
  await type("#ed-drop", "60");
  assert.equal(await win.evaluate(() => window.__editor.edit.drop), 60);
  const allowed = await longFall();
  assert.ok(allowed.state === "ground" && Math.abs(allowed.feet[0] - 5) < 0.5 && Math.abs(allowed.feet[1]) < 0.3 && Math.abs(allowed.feet[2] - 2) < 0.5, "with a longest fall of sixty metres, you land on the deck: " + JSON.stringify(allowed.feet));
  assert.equal(await kept(), before, "and still nothing the game keeps has changed");

  // Things to look at (0.55.0): words, graffiti drawn on the pad, a picture from a file.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:words"]');
  const wid = await win.evaluate(() => window.__editor.edit.added.at(-1).id);
  for (const [f, v] of [["x", "-5"], ["y", "0"], ["z", "3"], ["turn", "0"]]) await type(`.ed-right [data-f="${f}"]`, v);
  await type("#ed-text", "Run\nit <b>back</b>\nthird line");
  await type("#ed-font", "mono"); await type("#ed-colour", "#ff2aa0"); await click("#ed-glow");
  const words = await win.evaluate((id) => { const e = window.__editor, it = e.edit.added.find((a) => a.id === id); let tex = null; e.things.get(id).traverse((o) => { if (o.material?.map?.image?.width) tex = [o.material.map.image.width, o.material.map.image.height, o.material.type]; }); return { it, tex, made: e.things.get(id).userData.made, kept: localStorage.getItem("runaway-edit-own-" + e.edit.own.id).includes("it b back /b") }; }, wid);
  assert.ok(words.it.kind === "words" && words.it.text === "Run\nit b back /b" && words.it.font === "mono" && words.it.colour === 0xff2aa0 && words.it.glow === true && words.it.at.join() === "-5,0,3" && words.kept, "words placed, two lines of plain letters, in a font, a colour, glowing, and kept: " + JSON.stringify(words.it));
  assert.ok(words.tex && words.tex[0] === 1024 && words.tex[1] === 256 && words.tex[2] === "MeshBasicMaterial" && /Run/.test(words.made), "drawn on a sheet as wide as the words are: " + JSON.stringify(words.tex));
  assert.equal(await probe([-5, 0.5, 6], [0, 0, -1]), null, "walked through, as it is not solid");
  await click("#ed-solid");
  assert.ok(near((await probe([-5, 0.5, 6], [0, 0, -1]))?.[2], 3.04, 0.06), "made solid, it stops you");
  await click('[data-ed="layflat"]');
  assert.ok(Math.abs((await win.evaluate((id) => window.__editor.edit.added.find((a) => a.id === id).tilt[0], wid)) + Math.PI / 2) < 1e-6, "and it can be laid on the floor");
  // Graffiti, drawn on the pad.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(4, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  const count = () => win.evaluate(() => window.__editor.edit.added.length);
  const had = await count();
  await click('[data-ed="graffiti"]');
  assert.equal(await win.evaluate(() => !document.querySelector("#ed-pad").hidden && getComputedStyle(document.querySelector("#ed-pad")).display !== "none"), true, "the drawing pad is up");
  await win.evaluate(() => {
    const c = document.querySelector("#ed-pad canvas"), r = c.getBoundingClientRect();
    const ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, button: 0, buttons: 1, pointerId: 1, clientX: r.left + x * r.width, clientY: r.top + y * r.height }));
    document.querySelector('#ed-pad [data-tool="marker"]').click(); document.querySelector('#ed-pad [data-size="24"]').click();
    ev("pointerdown", 0.2, 0.2); for (let i = 1; i <= 30; i++) ev("pointermove", 0.2 + i * 0.02, 0.2 + i * 0.02); ev("pointerup", 0.8, 0.8);
    document.querySelector('#ed-pad [data-tool="spray"]').click();
    ev("pointerdown", 0.8, 0.2); for (let i = 1; i <= 30; i++) ev("pointermove", 0.8 - i * 0.02, 0.2 + i * 0.02); ev("pointerup", 0.2, 0.8);
  });
  await click('#ed-pad [data-act="keep"]');
  await win.waitForFunction((n) => window.__editor.edit.added.length === n + 1, had, { timeout: 10000 });
  const graf = await win.evaluate(() => { const e = window.__editor, it = e.edit.added.at(-1), c = document.createElement("canvas"); return { kind: it.kind, head: it.image.slice(0, 22), long: it.image.length, size: it.size, drawn: e.things.has(it.id), hidden: document.querySelector("#ed-pad").hidden }; });
  assert.ok(graf.kind === "picture" && graf.head === "data:image/png;base64," && graf.long < 80000 && graf.drawn && graf.hidden && graf.size[0] === 2 && graf.size[1] === 2, "graffiti drawn on the pad is put in the map as a small picture: " + JSON.stringify(graf));
  // A picture of one's own, from a file (a PNG made here, wider than a map keeps: it is made smaller).
  await win.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 600; c.height = 400; const g = c.getContext("2d");
    g.fillStyle = "#2f6bff"; g.fillRect(0, 0, 600, 400); g.fillStyle = "#ffc93c"; g.beginPath(); g.arc(300, 200, 120, 0, 7); g.fill();
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png")), file = new File([blob], "mine.png", { type: "image/png" }), dt = new DataTransfer();
    dt.items.add(file);
    const input = document.querySelector("#ed-pic"); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await win.waitForFunction((n) => window.__editor.edit.added.length === n + 2, had, { timeout: 10000 }); await draw();
  const pic = await win.evaluate(() => { const it = window.__editor.edit.added.at(-1); const b = atob(it.image.slice(22, 54)); const u = (i) => (b.charCodeAt(i) << 24 >>> 0) + (b.charCodeAt(i + 1) << 16) + (b.charCodeAt(i + 2) << 8) + b.charCodeAt(i + 3); return { kind: it.kind, w: u(16), h: u(20), size: it.size, says: document.querySelector(".ed-right .does")?.textContent ?? "" }; });
  assert.ok(pic.kind === "picture" && pic.w === 256 && pic.h === 171 && pic.size[0] === 2 && Math.abs(pic.size[1] - 1.34) < 0.01 && /yours/.test(pic.says), "a picture from a file, made small enough to keep, sized as it is shaped, and the panel says it must be yours: " + JSON.stringify(pic));
  await click('[data-ed="copy"]');
  const copied = await win.evaluate(() => { const a = window.__editor.edit.added; return a.at(-1).image === a.at(-2).image && a.at(-1).kind === "picture"; });
  assert.ok(copied, "and copied with its picture");
  // Not a picture at all: nothing is added.
  await win.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(["<svg xmlns='http://www.w3.org/2000/svg'/>"], "x.svg", { type: "image/svg+xml" })); const input = document.querySelector("#ed-pic"); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); });
  await win.waitForTimeout(800); await draw();
  assert.equal(await count(), had + 3, "a file that is not a PNG or JPG adds nothing");
  assert.match(await win.evaluate(() => document.querySelector(".ed-note").textContent), /not a PNG or JPG/);
  assert.equal(await kept(), before, "and still nothing the game keeps has changed");

  // A piece that moves (0.60.0): a floor set to move, played: whoever stands on it is carried.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:floor"]');
  const fid = await win.evaluate(() => window.__editor.edit.added.at(-1).id);
  for (const [f, v] of [["x", "6"], ["y", "1"], ["z", "-4"], ["turn", "0"], ["w", "3"], ["h", "0.25"], ["d", "3"]]) await type(`.ed-right [data-f="${f}"]`, v);
  await click("#ed-moves");
  for (const [f, v] of [["gx", "0"], ["gy", "0"], ["gz", "-6"], ["rate", "2"], ["wait", "0"]]) await type(`.ed-right [data-f="${f}"]`, v);
  const moving = await win.evaluate((id) => { const e = window.__editor, it = e.edit.added.find((a) => a.id === id); let far = false; e.things.get(id).traverse((o) => { if (o.userData.far && o.visible) far = true; }); return { go: it.go, rate: it.rate, wait: it.wait, far }; }, fid);
  assert.ok(moving.go.join() === "0,0,-6" && moving.rate === 2 && moving.wait === 0 && moving.far, "a floor set to move: where it goes, its speed, its wait, and its far end shown while editing: " + JSON.stringify(moving));
  const ride = await win.evaluate(() => {
    document.querySelector('[data-ed="play"]').click();
    const p = window.__parkour;
    p.advance(() => ({}), 0.1);
    p.mover.teleport(p.mover.feet.clone().set(6, 1.3, -4)); p.mover.vel.set(0, 0, 0);
    p.advance(() => ({}), 0.6);
    const from = p.mover.feet.z;
    p.advance(() => ({}), 2);
    return { from, to: p.mover.feet.z, y: p.mover.feet.y, state: p.mover.state };
  });
  assert.ok(ride.state === "ground" && ride.from - ride.to > 3 && Math.abs(ride.y - 1.25) < 0.15, "played: standing on it, you are carried along with it: " + JSON.stringify(ride));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });
  assert.ok(await win.evaluate((id) => Math.abs(window.__editor.things.get(id).position.z + 4) < 0.01, fid), "and back in the editor, it is where it was put");

  // A deadly piece (0.62.0): lava on the floor; touched, you are back at the start.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:floor"]');
  const lid = await win.evaluate(() => window.__editor.edit.added.at(-1).id);
  for (const [f, v] of [["x", "-6"], ["y", "1"], ["z", "-4"], ["turn", "0"], ["w", "3"], ["h", "0.25"], ["d", "3"]]) await type(`.ed-right [data-f="${f}"]`, v);
  await click("#ed-deadly");
  const lava = await win.evaluate((id) => { const it = window.__editor.edit.added.find((a) => a.id === id); return { deadly: it.deadly, mat: it.mat, tint: it.tint }; }, lid);
  assert.ok(lava.deadly === true && lava.mat === "glow-pink" && lava.tint === 0xff5010, "a floor made deadly, and glowing like lava: " + JSON.stringify(lava));
  const burnt = await win.evaluate(() => {
    document.querySelector('[data-ed="play"]').click();
    const p = window.__parkour;
    p.advance(() => ({}), 0.2);
    const start = p.mover.feet.clone();
    p.mover.teleport(p.mover.feet.clone().set(-9, 1.3, -4)); p.mover.vel.set(0, 0, 0);
    p.advance(() => ({}), 0.4);
    const beside = p.mover.feet.distanceTo(start);
    p.mover.teleport(p.mover.feet.clone().set(-6, 1.3, -4)); p.mover.vel.set(0, 0, 0);
    p.advance(() => ({}), 0.3);
    return { beside, back: p.mover.feet.distanceTo(start) };
  });
  assert.ok(burnt.beside > 2 && burnt.back < 1, "played: beside it you are where you are; on it you are back at the start: " + JSON.stringify(burnt));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });

  // A piece that spins (0.63.0): a long floor turning at 90 degrees a second; stood on near its end, you go round with it.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:floor"]');
  const sid = await win.evaluate(() => window.__editor.edit.added.at(-1).id);
  for (const [f, v] of [["x", "-6"], ["y", "3"], ["z", "-14"], ["turn", "0"], ["w", "8"], ["h", "0.25"], ["d", "2"]]) await type(`.ed-right [data-f="${f}"]`, v);
  await click("#ed-spins");
  await type('.ed-right [data-f="spin"]', "90");
  assert.equal(await win.evaluate((id) => window.__editor.edit.added.find((a) => a.id === id).spin, sid), 90, "a floor set to spin at 90 degrees a second");
  const round = await win.evaluate((id) => {
    document.querySelector('[data-ed="play"]').click();
    const p = window.__parkour, ang = () => Math.atan2(-(p.mover.feet.z + 14), p.mover.feet.x + 6);
    p.advance(() => ({}), 0.1);
    p.mover.teleport(p.mover.feet.clone().set(-6 + 3 * Math.cos(0), 3.26, -14)); p.mover.vel.set(0, 0, 0);
    // (Stood where the bar is now: put on it at its turn at this moment.)
    const o = window.__editor.things.get(id).rotation.y, r = 3;
    p.mover.teleport(p.mover.feet.clone().set(-6 + r * Math.cos(o), 3.26, -14 - r * Math.sin(o))); p.mover.vel.set(0, 0, 0);
    p.advance(() => ({}), 0.2);
    const a0 = ang(), y0 = p.mover.feet.y;
    p.advance(() => ({}), 1);
    const a1 = ang(), d = Math.hypot(p.mover.feet.x + 6, p.mover.feet.z + 14);
    let turned = (a1 - a0) * 180 / Math.PI; while (turned < -180) turned += 360; while (turned > 180) turned -= 360;
    return { turned, d, y0, y: p.mover.feet.y, state: p.mover.state, shown: window.__editor.things.get(id).rotation.y !== o };
  }, sid);
  assert.ok(Math.abs(round.turned - 90) < 15 && Math.abs(round.d - 3) < 0.5 && Math.abs(round.y - 3.25) < 0.15 && round.state === "ground" && round.shown, "played: standing near its end, you go round with it: " + JSON.stringify(round));
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); });

  // Every diamond before the finish (0.66.0): a diamond put out, the map set to want it; short of it the finish says so.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:diamond"]');
  for (const [f, v] of [["x", "-3"], ["y", "0"], ["z", "8"]]) await type(`.ed-right [data-f="${f}"]`, v);
  await win.evaluate(() => window.__editor.pick(null)); await draw();
  await click("#ed-all");
  assert.equal(await win.evaluate(() => window.__editor.edit.all), true, "the map wants every diamond");
  await playStart(); await go({ forward: 1 }, 0.4);
  await place(7, 0.05, 3.5);
  const shortOf = await go({ forward: 1 }, 1.2);
  assert.ok(/every diamond first/i.test(shortOf.banner) && /0\s*\/\s*1/.test(shortOf.banner) && !/\d:\d\d\.\d/.test(shortOf.banner), "short of it, the finish lets you through to nothing, and says so: " + shortOf.banner);
  await place(-3, 0.05, 8); await go({}, 0.3);
  await place(7, 0.05, 3.5);
  const allIn = await go({ forward: 1 }, 1.2);
  assert.ok(/FINISH\s+\d:\d\d\.\d/i.test(allIn.banner) && /1 \/ 1 diamonds/i.test(allIn.banner), "with it, through the finish, and it counts them: " + allIn.banner);
  await win.evaluate(() => { window.__editor.back(); window.__parkour.advance(() => null); window.__editor.pick(null); }); await draw();
  await click("#ed-all");
  assert.equal(await win.evaluate(() => window.__editor.edit.all), undefined, "and unset again");

  // Repeat (0.68.0): a block made into a flight of six steps at once, and one Undo takes them all away.
  await win.evaluate(() => { const e = window.__editor; e.pick(null); e.camera.position.set(0, 3, 12); e.yaw = 0; e.pitch = -0.15; }); await draw();
  await click('[data-ed="add:box"]');
  for (const [f, v] of [["x", "10"], ["y", "0"], ["z", "10"], ["turn", "0"], ["w", "2"], ["h", "0.5"], ["d", "1"]]) await type(`.ed-right [data-f="${f}"]`, v);
  const repBefore = await win.evaluate(() => window.__editor.edit.added.length);
  await win.evaluate(() => { document.querySelector(".ed-repeat").open = true; });
  for (const [k, v] of [["n", "6"], ["x", "0"], ["y", "0.5"], ["z", "-1"], ["t", "0"]]) await win.evaluate(([k, v]) => { const el = document.querySelector(`.ed-repeat [data-r="${k}"]`); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }, [k, v]);
  await click('[data-ed="repeat"]');
  const steps = await win.evaluate(() => { const a = window.__editor.edit.added; return { n: a.length, top: a.at(-1).at, note: document.querySelector(".ed-note").textContent, drawn: a.slice(-6).every((x) => window.__editor.things.has(x.id)) }; });
  assert.ok(steps.n === repBefore + 6 && steps.top.join() === "10,3,4" && /6 copies made/.test(steps.note) && steps.drawn, "six steps up, each half a metre higher and a metre on, all drawn: " + JSON.stringify(steps));
  await win.evaluate(() => window.__editor.undo()); await draw();
  assert.equal(await win.evaluate(() => window.__editor.edit.added.length), repBefore, "one Undo takes all six away");

  // Several at once (0.69.0): three things picked (Shift-click), moved together, copied together, deleted together.
  const three = await win.evaluate(() => { const e = window.__editor, a = e.edit.added.filter((x) => x.kind !== "start" && x.kind !== "portal" && x.kind !== "exit").slice(-3); e.pick(a[0].id); e.toggle(a[1].id); e.toggle(a[2].id); window.__parkour.advance(() => null); return { ids: a.map((x) => x.id), ys: a.map((x) => x.at[1]), title: document.querySelector(".ed-right h4").textContent, boxes: e.alsoBoxes.children.length }; });
  assert.ok(three.title === "3 things picked" && three.boxes === 2, "three picked, the two added ones shown by boxes: " + JSON.stringify(three));
  for (const [k, v] of [["x", "0"], ["y", "2"], ["z", "0"]]) await win.evaluate(([k, v]) => { const el = document.querySelector(`.ed-group [data-g="${k}"]`); el.value = v; }, [k, v]);
  await click('[data-ed="gmove"]');
  const moved = await win.evaluate((ids) => ids.map((id) => window.__editor.edit.added.find((x) => x.id === id).at[1]), three.ids);
  assert.ok(moved.every((y, i) => Math.abs(y - three.ys[i] - 2) < 1e-6), "Move by: all three two metres up: " + JSON.stringify([three.ys, moved]));
  const n0 = await win.evaluate(() => window.__editor.edit.added.length);
  await click('[data-ed="gcopy"]');
  const copied3 = await win.evaluate(() => ({ n: window.__editor.edit.added.length, title: document.querySelector(".ed-right h4").textContent }));
  assert.ok(copied3.n === n0 + 3 && copied3.title === "3 things picked", "Copy all: three copies, and they are what is picked: " + JSON.stringify(copied3));
  await click('[data-ed="delete"]');
  assert.equal(await win.evaluate(() => window.__editor.edit.added.length), n0, "Delete all: the three copies gone in one step");
  await win.evaluate(() => window.__editor.undo()); await draw();
  assert.equal(await win.evaluate(() => window.__editor.edit.added.length), n0 + 3, "and one Undo brings them back");
  await win.evaluate(() => window.__editor.undo()); await draw();
  await win.evaluate(() => { window.__editor.pick(null); }); await draw();

  // The yard again: its edit as it was left.
  await type("#ed-map", "yard");
  await win.waitForFunction(() => window.__editor.map === "yard" && window.__course.index === 10, null, { timeout: 30000 });
  assert.equal(await win.evaluate(() => JSON.stringify(window.__editor.edit)), text2, "the yard's edit is as it was left");

  // Menu: the run again, the yard as it was made; the edit still there for the editor.
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate(() => document.querySelector('[data-ed="menu"]').click())]);
  assert.match(win.url(), /^sologame:\/\/builtin\.runaway\/index\.html(\?)?$/);
  await ready();
  await win.evaluate(() => window.__course.visitYard());
  await win.waitForFunction(() => { let n = 0; window.__course.here().group.traverse((o) => { if (o.userData.given) n++; }); return n > 0; }, null, { timeout: 60000, polling: 500 });
  const run = await win.evaluate(() => {
    const c = window.__course;
    let items = 0, given = 0, shown = 0;
    c.here().group.traverse((o) => { if (o.userData.item) items++; if (o.userData.given) { given++; if (o.visible) shown++; } });
    return { editor: !!window.__editor, editing: document.body.classList.contains("editing"), places: c.places.length, items, given, shown, edit: localStorage.getItem("runaway-edit-yard") };
  });
  assert.equal(run.editor, false); assert.equal(run.editing, false); assert.equal(run.places, 10);
  assert.ok(run.items === 0 && run.given > 0 && run.shown === run.given, "the yard on the run: nothing of the edit, all its own models drawn: " + JSON.stringify({ items: run.items, given: run.given, shown: run.shown }));
  assert.equal(run.edit, text2, "the edit is still kept for the editor");
  // My maps (0.56.0): the menu's page of one's own maps; one run from it to its finish, and its time kept.
  const ownId = fresh.own.id;
  const timesNow = () => win.evaluate(() => JSON.parse(localStorage.getItem("runaway-edit-times") ?? "{}"));
  const fromEditor = await timesNow();
  assert.ok(fromEditor[ownId]?.t > 0, "a run to the finish from the editor's Play was kept too: " + JSON.stringify(fromEditor));
  const myPage = async () => win.evaluate(() => { window.__menu.menu.show("mymaps"); document.querySelector('#menu .rail [data-tab="mymaps"]').click(); return [...document.querySelectorAll("#mymaps .mm-row")].map((r) => ({ id: r.dataset.map, name: r.querySelector("b").textContent, best: r.querySelector("em").textContent, html: r.innerHTML.includes("<b>Works") })); });
  const listed = await myPage();
  const mineRow = listed.find((r) => r.id === ownId);
  assert.ok(mineRow && mineRow.name === "The b Works /b" && !mineRow.html && mineRow.best === "No time yet", "My maps lists it by its name, as plain words; built on since that run, it has no time yet: " + JSON.stringify(listed));
  assert.deepEqual(await win.evaluate(() => [...document.querySelectorAll("#menu .rail button")].map((b) => b.dataset.tab ?? b.dataset.act).filter((k) => ["editor", "mymaps"].includes(k))), ["editor", "mymaps"], "in the rail, after the Map editor");
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate((id) => document.querySelector(`#mymaps [data-map="${id}"] [data-mm="play"]`).click(), ownId)]);
  assert.match(win.url(), new RegExp(`\\?edit&play=${ownId}$`));
  await ready();
  await win.waitForFunction(() => !!window.__editor && !document.querySelector("#myplay")?.hidden, null, { timeout: 60000, polling: 500 });
  await win.waitForTimeout(2000); await draw();
  const myCard = await win.evaluate(() => ({ title: document.querySelector("#myplay b").textContent, best: document.querySelector("#myplay .mp-best").textContent, editor: document.querySelector("#editor").hidden, only: window.__editor.only }));
  assert.deepEqual(myCard, { title: "The b Works /b", best: "No time yet", editor: true, only: true }, "a card for the map, and no editor: " + JSON.stringify(myCard));
  const set0 = await win.evaluate(() => { document.querySelector('#myplay [data-mp="play"]').click(); const p = window.__parkour, r = p.advance(() => ({}), 0.5); return { ...r, hidden: document.querySelector("#myplay").hidden, hud: document.querySelector("#hud-distance").innerText, sub: document.querySelector("#hud-distance").innerText }; });
  assert.ok(set0.hidden && Math.abs(set0.feet[0] + 8) < 0.3 && Math.abs(set0.feet[2] - 8) < 0.3 && /Ready/i.test(set0.hud) && /My maps/i.test(set0.sub), "Play: at its start, the clock waiting: " + JSON.stringify(set0));
  await go({ forward: 1 }, 0.4);
  await place(7, 0.05, 3.5, 0, 0, 0);
  const ranMine = await go({ forward: 1 }, 1.2);
  assert.match(ranMine.banner, /FINISH\s+\d:\d\d\.\d/i, "through its finish: " + ranMine.banner);
  assert.match(ranMine.banner, /first time on it/i);
  const keptTime = (await timesNow())[ownId];
  assert.ok(keptTime && keptTime.t > 0.5 && keptTime.f !== fromEditor[ownId].f, "the time is kept, for the map as it now is: " + JSON.stringify(keptTime));
  // Its ghost (0.64.0): the best run is kept beside the map, for the map as it now is.
  const ghostKept = await win.evaluate((id) => { const g = JSON.parse(localStorage.getItem("runaway-edit-ghost-" + id) ?? "null"); return g && { time: g.tape.time, n: g.tape.places.reduce((a, p) => a + p.length, 0) }; }, ownId);
  assert.ok(ghostKept && Math.abs(ghostKept.time - keptTime.t) < 0.05 && ghostKept.n > 10, "the best run's ghost is kept with it: " + JSON.stringify(ghostKept));
  await win.evaluate(() => { window.__editor.back(); });
  // Run it again: the ghost runs beside you from the start.
  const withGhost = await win.evaluate(() => { document.querySelector('#myplay [data-mp="play"]').click(); const p = window.__parkour; p.advance(() => ({}), 0.5); p.advance(() => ({ forward: 1 }), 0.3); return { shown: window.__course.ghost.root.visible }; });
  assert.ok(withGhost.shown, "run again: your best's ghost runs with you: " + JSON.stringify(withGhost));
  await win.evaluate(() => { window.__editor.back(); });
  const backCard = await win.evaluate(() => ({ shown: !document.querySelector("#myplay").hidden, best: document.querySelector("#myplay .mp-best").textContent, editor: document.querySelector("#editor").hidden }));
  assert.ok(backCard.shown && backCard.editor && backCard.best.startsWith("Best "), "Esc: the card again, with the best: " + JSON.stringify(backCard));
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate(() => document.querySelector('#myplay [data-mp="back"]').click())]);
  await ready();
  const againList = await myPage();
  assert.ok(againList.find((r) => r.id === ownId)?.best.startsWith("Best 0:"), "and My maps shows it: " + JSON.stringify(againList));
  const real = problems.filter((p) => !/ERR_ABORTED/.test(p));
  assert.deepEqual(real, [], "no errors or missing files");
  console.log("runaway edit: ok");
} finally {
  await app.close();
}
