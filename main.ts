// Deal Hawk v4 — Black Friday & Cyber Monday Deal Finder entry for black-friday-deal-finder-01 (Node 22, stdlib only).
// The static site lives in app/ (plain HTML, ES modules, and CSS with no build step and no runtime network requests):
// 95 direct-link deals across 6 stores and 13 categories (re-checked 28 Nov 2026) with curated Top Picks,
// evidence-backed deal signals (NEW LOW / STRONG / GOOD / FAIR), Markup Buster list-price verification,
// 12 cross-store comparisons, 26 source-confirmed Cyber Monday deals, multi-store & budget filters, and responsive views.
// This script copies app/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output) and builds dossier.json via the
// unchanged vendored vendor/makefun-frontend.ts library.
//
// Serve locally with `node serve.ts` (http://localhost:8080) or test packaging with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files and directories in app/ or
// 16 MiB of app files: app/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 }),
);
