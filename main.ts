// Hearthledger hand-in program (Node 22, standard library only).
//
// The site itself is the app/ folder beside this file: plain static files
// a browser opens at app/index.html, with no build step and no network
// requests. This program copies app/ and screenshots/ into the output
// directory and writes dossier.json there — the summary the judge reads,
// produced by the vendored make.fun library so the scorer can rebuild it
// byte for byte. vendor/makefun-frontend.ts must stay exactly as the kit
// shipped it.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-frontend.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function copyInto(from, to) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyInto(join(repoRoot, "app"), join(outputDir, "app"));

const shotsFrom = join(repoRoot, "screenshots");
const shotsTo = join(outputDir, "screenshots");
mkdirSync(shotsTo, { recursive: true });
if (existsSync(shotsFrom)) cpSync(shotsFrom, shotsTo, { recursive: true });

// Caps mirror the gate's: at most 4 screenshots of 256 KiB, at most 993
// entries and 16 MiB under app/, and a 160 KiB dossier text.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
