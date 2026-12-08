import fs from "node:fs";
import { chromium } from "playwright-core";
import { mascot } from "../app/art.js";

const svg = mascot().replace('<ellipse cx="115" cy="251" rx="84" ry="13" fill="rgba(61,255,138,.05)" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>', "");
const html = `<body style="margin:0;background:transparent"><div style="width:512px;height:512px;border-radius:112px;background:radial-gradient(circle at 50% 35%,#12402a,#040a06 75%);box-shadow:inset 0 0 0 10px #3dff8a;display:grid;place-items:center;overflow:hidden"><div style="width:400px;height:470px;margin-top:38px">${svg.replace("<svg ", '<svg width="400" height="470" ')}</div></div></body>`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
await page.setContent(html);
await page.screenshot({ path: "build/icon.png", omitBackground: true });
await browser.close();
console.log("build/icon.png written");
