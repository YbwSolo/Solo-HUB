// Runaway from the hub: its card opens it in its own window, it loads with no errors or missing files, the run
// starts in the first place, the arms and knife load, a scripted run moves the runner on, the arms can be
// drawn on, the tattoo studio opens and a finish goes onto the knife.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-run-"));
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
  const card = await page.waitForSelector('.card[data-key="builtin:runaway"]');
  assert.match(await card.textContent(), /Runaway/);
  const [win] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  const problems = [];
  win.on("pageerror", (e) => problems.push("error: " + String(e.message || e)));
  win.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  win.on("requestfailed", (r) => problems.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  assert.match(win.url(), /^sologame:\/\/builtin\.runaway\/index\.html/);
  win.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
  await win.waitForFunction(() => !!window.__parkour && !!window.__course, null, { timeout: 60000, polling: 500 }).catch((e) => { console.log(problems); throw e; });
  assert.equal(await win.title(), "Runaway");
  // A new player makes their runner before anything else: the creator is up, there is no menu to play from,
  // and Done keeps the runner (the ped, dressed) and gives the menu back.
  await win.waitForFunction(() => document.body.classList.contains("making") && !!document.querySelector("#runner-done"), null, { timeout: 60000, polling: 500 });
  assert.equal(await win.evaluate(() => !!document.querySelector("#menu .rail")?.offsetParent), false, "no menu until the runner is made");
  await win.evaluate(() => { document.querySelector('#runner-page [data-part="clothes"]').click(); document.querySelector('#runner-page [data-dye="top:11538480"]').click(); document.querySelector("#runner-done").click(); });
  const made = await win.evaluate(() => { const p = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))); return { making: document.body.classList.contains("making"), made: p.made, figure: p.runner.figure, top: p.runner.wear.top, dye: p.runner.dye.top }; });
  assert.deepEqual(made, { making: false, made: true, figure: "ped", top: "hoodie", dye: 11538480 }, "Done keeps the runner and gives the menu back");
  // An outfit: saved, changed for a surprise, and worn again from its chip.
  const fit = await win.evaluate(() => {
    const q = (sel) => document.querySelector("#runner-page " + sel), look = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))).runner;
    document.querySelector('#menu .rail [data-tab="runner"]').click(); q('[data-part="clothes"]').click(); q('[data-outfit="save"]').click();
    const saved = { chips: document.querySelectorAll("#runner-page .fit").length, lit: !!q(".fit.on"), save: !!q('[data-outfit="save"]') };
    q('[data-wear="top:tee"]').click(); q('[data-dye="top:2060287"]').click();
    const changed = { top: look().wear.top, lit: !!q(".fit.on"), save: !!q('[data-outfit="save"]') };
    q('[data-outfit="random"]').click(); const any = look();
    q('[data-outfit="0"]').click();
    return { saved, changed, random: !!any.wear.top && !!any.wear.legs && !!any.wear.feet, back: { top: look().wear.top, dye: look().dye.top, lit: !!q(".fit.on") }, kept: JSON.parse(localStorage.getItem("runaway-outfits")).length };
  });
  assert.deepEqual(fit, { saved: { chips: 1, lit: true, save: false }, changed: { top: "tee", lit: false, save: true }, random: true, back: { top: "hoodie", dye: 11538480, lit: true }, kept: 1 }, "an outfit is saved, and worn again from its chip");
  // Step the game by hand from here: the test machine draws slowly, and the loop would starve the loading.
  await win.evaluate(() => window.__parkour.advance(() => null, 0));
  await win.waitForFunction(() => window.__parkour.arms.loaded, null, { timeout: 60000, polling: 500 });
  assert.ok((await win.evaluate(() => window.__parkour.arms.clipNames)).includes("idle"), "the knife's clips are cut");
  // An outfit's code: copied, something else put on, the code pasted back; and a thing that is not a code is refused.
  const coded = await win.evaluate(() => {
    const q = (sel) => document.querySelector("#runner-page " + sel), look = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))).runner;
    const type = (v) => { const i = q("#fit-code"); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); };
    q('[data-outfit="copy"]').click(); const code = q("#fit-code").value;
    q('[data-wear="top:tee"]').click(); q('[data-dye="top:2060287"]').click();
    type("not a code"); q('[data-outfit="paste"]').click(); const refused = look().wear.top === "tee";
    type(code); q('[data-outfit="paste"]').click();
    return { ours: code.startsWith("RW1."), refused, top: look().wear.top, dye: look().dye.top };
  });
  assert.deepEqual(coded, { ours: true, refused: true, top: "hoodie", dye: 11538480 }, "an outfit goes into a code and comes back out of it");
  // Design it opens the clothes studio on the piece, and Done leaves it.
  await win.evaluate(() => document.querySelector('#runner-page [data-design="top"]').click());
  await win.waitForFunction(() => !document.querySelector("#studio").hidden && document.querySelector("#studio").dataset.kind === "cloth", null, { timeout: 60000, polling: 500 }).catch((e) => { console.log(problems); throw new Error("Design it did not open the clothes studio"); });
  await win.evaluate(() => document.querySelector("#st-done").click());
  await win.waitForFunction(() => document.querySelector("#studio").hidden, null, { timeout: 30000, polling: 500 });
  // The clothes studio is in the menu's rail too, with the map editor: it opens on the top worn, and its own switch
  // goes from one piece worn to another.
  // (From 0.75.0 the menu is five tabs along the top, each with its pages: Play, Maps, Runner, Records, Settings.)
  const rail = await win.evaluate(() => ({ groups: [...document.querySelectorAll("#menu .rail .groups button")].map((b) => b.dataset.group), subs: [...document.querySelectorAll("#menu .rail .subs button")].map((b) => `${b.dataset.g}:${b.dataset.tab ?? b.dataset.act}`) }));
  assert.deepEqual(rail, { groups: ["play", "maps", "you", "records", "game"], subs: ["play:race", "play:places", "play:modes", "maps:editor", "maps:mymaps", "maps:community", "you:runner", "you:loadout", "you:cases", "you:unlocks", "you:studio", "you:clothes", "records:records", "records:board", "game:settings", "game:how"] }, "the five tabs and their pages: " + JSON.stringify(rail));
  // The front page is the lobby: you on a pad, the mode card, Play; Modes opens the cards, and Maps its first page.
  const lobby = await win.evaluate(() => { const q = (s) => document.querySelector(s); window.__menu.menu.show("home"); const was = { tab: window.__menu.menu.tab, me: !!q('#lobby-tags [data-slot="0"]'), mode: q("#lobby-mode b")?.textContent, play: q('.go-dock [data-act="play"]')?.hidden === false };
    q('[data-race="modes"]').click(); const cards = [...document.querySelectorAll("#lobby-modes [data-pick]")].map((b) => b.dataset.pick); q('#lobby-modes [data-race="modes"]').click();
    q('[data-group="maps"]').click(); const maps = window.__menu.menu.tab; window.__menu.menu.show("home"); return { ...was, cards, maps, shut: q("#lobby-modes").hidden }; });
  assert.deepEqual(lobby, { tab: "race", me: true, mode: "The run", play: true, cards: ["run", "surf", "mymaps", "race", "tag", "surfrace", "ownrace"], maps: "mymaps", shut: true }, "the lobby: " + JSON.stringify(lobby));
  await win.evaluate(() => { window.__menu.menu.show("home"); document.querySelector('#menu .rail [data-act="clothes"]').click(); });
  await win.waitForFunction(() => !document.querySelector("#studio").hidden && document.querySelector("#studio").dataset.kind === "cloth", null, { timeout: 60000, polling: 500 });
  const pieces = await win.evaluate(() => ({ title: document.querySelector(".st-title b").textContent, list: [...document.querySelectorAll("#st-piece button")].map((b) => [b.dataset.piece, b.classList.contains("on")]), shown: !document.querySelector("#st-piece").hidden }));
  assert.ok(/^Clothes studio: /.test(pieces.title) && pieces.shown && pieces.list.length >= 2 && pieces.list[0][0] === "top" && pieces.list[0][1] === true, "from the rail: the top is on the stand, the other pieces worn beside it: " + JSON.stringify(pieces));
  await win.evaluate(() => document.querySelector('#st-piece button:not(.on)').click());
  await win.waitForFunction((was) => document.querySelector(".st-title b").textContent !== was && document.querySelector("#st-piece button.on")?.dataset.piece !== "top", pieces.title, { timeout: 30000, polling: 300 });
  await win.evaluate(() => document.querySelector("#st-done").click());
  await win.waitForFunction(() => document.querySelector("#studio").hidden, null, { timeout: 30000, polling: 500 });
  // Your own body: there when you look down, not drawn when you look ahead.
  const own = await win.evaluate(() => { const p = window.__parkour; p.view.pitch = -1; p.advance(() => ({}), 0.1); const down = p.body.root.visible; p.view.pitch = 0; p.advance(() => ({}), 0.1); return { down, ahead: p.body.root.visible }; });
  assert.deepEqual(own, { down: true, ahead: false }, "your own body is under you when you look down");
  // Your shadow is cast by a figure that is never seen: up the sun's line from you, a long way off.
  const shade = await win.evaluate(() => { const p = window.__parkour, s = p.shadow.root; return { there: s.visible, far: s.position.length() > 50, up: s.position.y > 10 }; });
  assert.deepEqual(shade, { there: true, far: true, up: true }, "your shadow's caster stands far up the sun's line");
  const before = await win.evaluate(() => window.__parkour.mover.feet.z);
  await win.evaluate(() => window.__parkour.advance(() => ({ forward: 1, sprint: true }), 2));
  const after = await win.evaluate(() => window.__parkour.mover.feet.z);
  assert.ok(before - after > 10, `the runner runs (${(before - after).toFixed(1)} m in 2 s)`);
  // The skin can be drawn on: a dab of the brush over the right forearm leaves ink, and wiping it clears it.
  const inked = await win.evaluate(() => {
    const p = window.__parkour.arms.paint, at = p.focus.right.clone();
    p.beginStroke();
    for (const n of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) p.stamp(at, { x: n[0], y: n[1], z: n[2] }, { colour: [20, 30, 40], radius: p.forearm * 0.4, opacity: 1, hardness: 0.8, erase: false, glow: false });
    p.endStroke();
    const was = p.painted;
    p.clearPaint();
    return [was, p.painted];
  });
  assert.deepEqual(inked, [true, false], "the brush inks the arm and the ink can be cleared");
  // Earning: a new player is level 0; a piece not yet earned is tried on, not kept, and says what it takes; so is Jooka.
  const earn = await win.evaluate(() => {
    const q = (sel) => document.querySelector("#runner-page " + sel), look = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))).runner;
    document.querySelector('#menu .rail [data-tab="runner"]').click(); q('[data-part="clothes"]').click();
    const level = document.querySelector("#level b")?.textContent, locked = q('[data-wear="top:puffer"]').classList.contains("locked"), free = !q('[data-wear="top:tee"]').classList.contains("locked");
    q('[data-wear="top:puffer"]').click();
    const tried = { top: look().wear.top, note: q(".lock-note")?.textContent ?? "" };
    q('[data-part="body"]').click(); q('[data-who="jooka"]').click();
    const jooka = { who: look().who, note: q(".lock-note")?.textContent ?? "" };
    return { level, locked, free, tried, jooka, camo: document.querySelectorAll("#camos button.locked").length > 50 && !document.querySelector('#camos button[data-key=""]').classList.contains("locked") };
  });
  assert.deepEqual(earn, { level: "Level 0", locked: true, free: true, tried: { top: "hoodie", note: "Puffer: Level 19 to wear it" }, jooka: { who: "", note: "Jooka, the rarest runner: Level 20 and gold on every place (0 of 9)" }, camo: true }, "what is not earned is not kept, and says what it takes");
  // The Unlocks page lists where the points come from and every level; a place shows its feats.
  const pages = await win.evaluate(() => {
    document.querySelector('#menu .rail [data-tab="unlocks"]').click();
    const rows = document.querySelectorAll("#ladder div").length, cells = document.querySelectorAll("#ledger div").length, next = document.querySelectorAll("#ladder div.next").length;
    document.querySelector('#menu .rail [data-tab="places"]').click();
    const feats = [...document.querySelectorAll("#pv-feats span b")].map((b) => b.textContent.replace(/^\S+\s/, ""));
    document.querySelector('#menu .rail [data-tab="runner"]').click();
    return { rows, cells, next, feats: feats.slice(0, 2) };
  });
  // (Thirteen lines in the ledger: two from surfing since 0.41.0, one from tag since 0.42.0, one from challenges since 0.43.0.)
  assert.deepEqual(pages, { rows: 31, cells: 13, next: 1, feats: ["Clean", "Every diamond"] }, "the Unlocks page and a place's feats are there");
  // Once he is the player's, Jooka can be chosen, and he is far faster on the same ground; then back to the runner.
  const fast = await win.evaluate(() => {
    const q = (sel) => document.querySelector("#runner-page " + sel), look = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))).runner, p = window.__parkour;
    const sprint = () => { window.__course.enter(0); p.mover.vel.set(0, 0, 0); return p.advance(() => ({ forward: 1, sprint: true }), 2.2).speed; };
    const plain = sprint();
    p.earned.own(["runner:jooka"]); q('[data-who="jooka"]').click();
    const who = look().who, quick = sprint();
    q('[data-who=""]').click();
    return { who, plain: Math.round(plain * 10) / 10, quicker: quick > plain + 3.5, back: look().who, again: Math.abs(sprint() - plain) < 0.3 };
  });
  assert.deepEqual({ who: fast.who, quicker: fast.quicker, back: fast.back, again: fast.again }, { who: "jooka", quicker: true, back: "", again: true }, `Jooka is far faster than the runner (${fast.plain} m/s) and only he is`);
  // The tattoo studio opens on the arms, and a finish goes onto the knife.
  // Titles on the Unlocks page: every one is listed, a new player holds none of them and wears none.
  const titles = await win.evaluate(() => { window.__menu.menu.show("unlocks"); const b = [...document.querySelectorAll("#titles button")]; return { all: b.length, locked: b.filter((x) => x.disabled).length, on: b.filter((x) => x.classList.contains("on")).map((x) => x.dataset.title), worn: !!document.querySelector("#level .ttl") }; });
  assert.deepEqual(titles, { all: 26, locked: 25, on: [""], worn: false }, "twenty-five titles and none, all still to earn for a new player");
  // Emotes on the Runner page's Moves part: the first is everybody's and is on, the other three take a level;
  // one not yet earned is shown on the stage and not kept, and "None" is kept.
  const emotes = await win.evaluate(() => {
    window.__menu.menu.show("runner"); document.querySelector('#runner-page [data-part="moves"]').click();
    const all = () => [...document.querySelectorAll("#runner-page [data-emote]")], kept = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /prefs/.test(k)))).runner.emote;
    const first = { all: all().length, locked: all().filter((x) => x.classList.contains("locked")).map((x) => x.dataset.emote), on: all().filter((x) => x.classList.contains("on")).map((x) => x.dataset.emote) };
    document.querySelector('#runner-page [data-emote="bow"]').click();
    const tried = { shown: window.__runner().figure.cheering, kept: kept() ?? "armsup", said: /Level \d+/.test(document.querySelector("#runner-page .lock-note")?.textContent ?? "") };
    document.querySelector('#runner-page [data-emote=""]').click();
    const none = kept();
    document.querySelector('#runner-page [data-emote="armsup"]').click();
    return { ...first, tried, none, back: kept(), playing: window.__runner().figure.cheering };
  });
  assert.deepEqual(emotes, { all: 5, locked: ["point", "shrug", "bow"], on: ["armsup"], tried: { shown: true, kept: "armsup", said: true }, none: "", back: "armsup", playing: true }, "four emotes and none: one is everybody's, three take a level, and one not earned is only shown");
  // The challenges on the front page: three for today, one for the week, none done by a new player, and the
  // book that counts them is kept.
  const chal = await win.evaluate(() => { window.__menu.menu.show("home"); const q = (sel) => [...document.querySelectorAll("#challenges " + sel)]; const book = JSON.parse(localStorage.getItem("runaway-challenges") || "null"); return { day: q(".day").length, week: q(".week").length, done: q(".done").length, kinds: new Set(q(".day b").map((b) => b.textContent)).size, worth: q("em").every((e) => /^\+\d+$/.test(e.textContent)), book: !!book && Number.isInteger(book.day?.id) && Number.isInteger(book.week?.id) && book.points === 0, friend: q(".friend").length, apart: q(".kicker.friends").length === 1 && /optional/i.test(q(".kicker.friends")[0].textContent) && q(".kicker.friends")[0].compareDocumentPosition(q(".week")[0]) === Node.DOCUMENT_POSITION_PRECEDING, kept: book?.friend?.id === book?.day?.id && book?.friend?.done === false }; });
  assert.deepEqual(chal, { day: 3, week: 1, done: 0, kinds: 3, worth: true, book: true, friend: 1, apart: true, kept: true }, "three challenges for today and one for the week, one more with friends shown apart as optional, none done, and their book is kept");
  assert.equal(await win.evaluate(() => window.__menu.open()), true, "the studio opens");
  assert.equal(await win.evaluate(() => { const s = window.__menu.studio; const open = s.open; s.close(); return open && !s.open; }), true, "and closes");
  await win.evaluate(() => window.__parkour.arms.setFinish({ metal: 1, polish: 1, tint: 0xffffff, coat: 0, pearl: 1, glow: 0x2ad8ff, glowPower: 2, glowOn: "inlay", pulse: true }));
  await win.evaluate(() => window.__parkour.advance(() => ({ forward: 1 }), 0.2));
  await win.screenshot({ path: "test/shots/runaway-window.png" });
  // As with the other window games, a request the page itself let go of (ERR_ABORTED) is not a missing file.
  const real = problems.filter((p) => !/ERR_ABORTED/.test(p));
  assert.deepEqual(real, [], "no errors or missing files");
  console.log("runaway: ok");
} finally {
  await app.close();
}
