export const COLORS = ["#3dff8a", "#3ad6ff", "#ffd23d", "#ff5fa8", "#ff8a3d", "#a77bff", "#ff4d4d", "#e9f5ee"];

export const logo = () => `<svg viewBox="0 0 360 150" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9ffe8"/><stop offset=".5" stop-color="#3dff8a"/><stop offset="1" stop-color="#12b556"/></linearGradient></defs>
<path d="M62 18H318a16 16 0 0 1 15.4 20.4L308 118a20 20 0 0 1-19 14H42a16 16 0 0 1-15.4-20.4L43 32a20 20 0 0 1 19-14Z" fill="rgba(4,18,10,.72)" stroke="url(#lg)" stroke-width="7" stroke-linejoin="round"/>
<path d="M70 30H306a8 8 0 0 1 7.7 10.2" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/>
<text x="172" y="105" text-anchor="middle" font-family="Poppins,sans-serif" font-weight="900" font-style="italic" font-size="92" letter-spacing="-3" fill="#fff">solo</text>
<circle cx="296" cy="96" r="11" fill="url(#lg)" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>
</svg>`;

export const mascot = () => `<svg viewBox="0 0 230 270" xmlns="http://www.w3.org/2000/svg">
<defs>
<radialGradient id="mb" cx=".36" cy=".26" r=".85"><stop offset="0" stop-color="#d6ffe5"/><stop offset=".22" stop-color="#5dff9d"/><stop offset=".62" stop-color="#17b357"/><stop offset="1" stop-color="#075c2b"/></radialGradient>
<radialGradient id="ml" cx=".4" cy=".25" r=".9"><stop offset="0" stop-color="#7dffb0"/><stop offset=".6" stop-color="#149a4a"/><stop offset="1" stop-color="#064d24"/></radialGradient>
<radialGradient id="me" cx=".42" cy=".34" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".8" stop-color="#e3f6ea"/><stop offset="1" stop-color="#a9cdb7"/></radialGradient>
<radialGradient id="mi" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#03110a"/><stop offset=".62" stop-color="#062615"/><stop offset=".8" stop-color="#1fd96c"/><stop offset="1" stop-color="#0a6b33"/></radialGradient>
<linearGradient id="mh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b352f"/><stop offset="1" stop-color="#0c110e"/></linearGradient>
<clipPath id="mc"><ellipse cx="115" cy="130" rx="41" ry="37"/></clipPath>
<filter id="mg"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
<ellipse cx="115" cy="251" rx="84" ry="13" fill="rgba(61,255,138,.05)" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>
<ellipse cx="115" cy="250" rx="56" ry="8" fill="rgba(0,0,0,.65)"/>
<g fill="#8dffbb" opacity=".55"><circle cx="24" cy="92" r="1.6"/><circle cx="208" cy="64" r="1.8"/><circle cx="216" cy="170" r="1.3"/><circle cx="14" cy="186" r="1.5"/><circle cx="188" cy="24" r="1.2"/><circle cx="46" cy="30" r="1.4"/></g>
<ellipse cx="88" cy="241" rx="22" ry="11" fill="url(#ml)"/><ellipse cx="142" cy="241" rx="22" ry="11" fill="url(#ml)"/>
<path d="M90 70C84 56 78 46 74 36" stroke="#17b357" stroke-width="8" stroke-linecap="round" fill="none"/>
<path d="M140 70C146 56 152 46 156 36" stroke="#17b357" stroke-width="8" stroke-linecap="round" fill="none"/>
<circle cx="73" cy="33" r="14" fill="#3dff8a" opacity=".5" filter="url(#mg)"/><circle cx="157" cy="33" r="14" fill="#3dff8a" opacity=".5" filter="url(#mg)"/>
<circle cx="73" cy="33" r="8.5" fill="#d6ffe5"/><circle cx="157" cy="33" r="8.5" fill="#d6ffe5"/>
<ellipse cx="42" cy="176" rx="14" ry="25" transform="rotate(18 42 176)" fill="url(#ml)"/>
<ellipse cx="188" cy="176" rx="14" ry="25" transform="rotate(-18 188 176)" fill="url(#ml)"/>
<path d="M115 58c52 0 77 46 77 102 0 54-30 86-77 86s-77-32-77-86c0-56 25-102 77-102Z" fill="url(#mb)"/>
<ellipse cx="115" cy="208" rx="40" ry="27" fill="rgba(214,255,229,.16)"/>
<path d="M44 132C40 40 190 40 186 132" fill="none" stroke="url(#mh)" stroke-width="10" stroke-linecap="round"/>
<rect x="30" y="112" width="24" height="48" rx="11" fill="url(#mh)" stroke="#3dff8a" stroke-width="2"/>
<rect x="176" y="112" width="24" height="48" rx="11" fill="url(#mh)" stroke="#3dff8a" stroke-width="2"/>
<path d="M42 160c0 26 18 34 40 36" fill="none" stroke="#141a16" stroke-width="4" stroke-linecap="round"/>
<circle cx="84" cy="196" r="5.5" fill="#141a16" stroke="#3dff8a" stroke-width="1.5"/>
<ellipse cx="115" cy="130" rx="41" ry="37" fill="url(#me)"/>
<g clip-path="url(#mc)">
<circle cx="118" cy="134" r="23" fill="url(#mi)"/>
<circle cx="118" cy="134" r="10" fill="#020a05"/>
<path d="M66 86h100v24L66 104Z" fill="#12a04e"/>
<path d="M66 104l100 6" stroke="#075c2b" stroke-width="4"/>
</g>
<circle cx="128" cy="124" r="6.5" fill="#fff"/><circle cx="109" cy="143" r="3" fill="#fff" opacity=".7"/>
<ellipse cx="115" cy="130" rx="41" ry="37" fill="none" stroke="#075c2b" stroke-opacity=".5" stroke-width="2"/>
<path d="M92 190q24 17 48-3" fill="none" stroke="#053d1d" stroke-width="4.5" stroke-linecap="round"/>
<path d="M124 197l9-3-2 12Z" fill="#fff"/>
<ellipse cx="78" cy="92" rx="11" ry="24" transform="rotate(28 78 92)" fill="#fff" opacity=".3"/>
<ellipse cx="166" cy="206" rx="6" ry="16" transform="rotate(-20 166 206)" fill="#fff" opacity=".1"/>
</svg>`;

const icon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const icons = {
  play: icon('<path d="M7.5 8h9a4.5 4.5 0 0 1 4.4 5.5l-.7 3a2.6 2.6 0 0 1-4.6 1L14.5 16h-5l-1.1 1.5a2.6 2.6 0 0 1-4.6-1l-.7-3A4.5 4.5 0 0 1 7.5 8Z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="15.5" cy="11.5" r=".6" fill="currentColor"/><circle cx="17.5" cy="13.5" r=".6" fill="currentColor"/><path d="M12 8V5.5"/>'),
  layers: icon('<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 17 9 5 9-5"/>'),
  users: icon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.6a5 5 0 0 1 4.6 5"/>'),
  tool: icon('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  help: icon('<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="m10.5 9.5 4 2.5-4 2.5v-5Z"/>'),
  gear: icon('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.8"/>'),
  badge: icon('<path d="M12 3 4.5 6v5.5c0 4.4 3.1 8 7.5 9.5 4.4-1.5 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2.2 2.2L15.2 10"/>'),
  chat: icon('<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5Z"/><path d="M7.5 10h9M7.5 13.5h5.5"/>'),
  refresh: icon('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>'),
};
