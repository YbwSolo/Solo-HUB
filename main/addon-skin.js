const SWAPS = [
  ["--bg: #121110; --bg2: #1b1917; --bg3: #24211e; --line: #34302b; --fg: #ece6dc; --muted: #9d958a; --dim: #6f685f;", "--bg: #060a07; --bg2: #0b110d; --bg3: #111a14; --line: #1f2e24; --fg: #f2f7f3; --muted: #8b978f; --dim: #59645d;"],
  ["--accent: #e2552f; --accent2: #f07a4f;", "--accent: #19d166; --accent2: #3dff8a;"],
  ["button.act.primary { background: var(--accent); border-color: var(--accent); color: #fff; }", "button.act.primary { background: var(--accent); border-color: var(--accent); color: #03130a; font-weight: 700; }"],
  ["#3a2a22, #1a1411", "#123d22, #06140c"],
  ["#4a3328", "#1d5a35"],
  ["linear-gradient(180deg, #1d1a17, var(--bg))", "linear-gradient(180deg, #0d1711, var(--bg))"],
  [
    "* { box-sizing: border-box; }",
    '* { box-sizing: border-box; } .card { border-color: rgba(61,255,138,.4) !important; border-radius: 14px !important; } .call:has([data-act="openRelayGuide"]), .call:has([data-act="editRelayNow"]), .call:has([data-act="useInviteRelay"]), [data-act="openRelayGuide"], [data-act="editRelay"], [data-act="editRelayNow"] { display: none !important; }',
  ],
  ["<b>Co-op</b>", "<b>Online</b>"],
  ["One player hosts, the others join with the invite link. Everyone needs this extension.", "One of you hosts and the rest join from Solo Hub."],
  ["function relayBlocks(session) {", "function relayBlocks(session) { return [];"],
];

export function skinAddon(code) {
  let out = code.split("rgba(226,85,47,").join("rgba(61,255,138,");
  let applied = 0;
  for (const [from, to] of SWAPS) {
    if (!out.includes(from)) continue;
    out = out.replace(from, () => to);
    applied += 1;
  }
  return { code: out, applied, total: SWAPS.length };
}
