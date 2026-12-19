---
description: PULSE ARCADE workspace architecture, Windows CLI, audio, visual, and deploy guardrails.
---

# PULSE ARCADE Workspace Rules

## Required graphics for every game · Galaxy Blast

- **ทุกเกมใช้กราฟิกและลายเส้น NOVA ASCENT แบบ B (Galaxy Blast) เท่านั้น** แม้เปลี่ยนธีมหรือไม่ได้ระบุสไตล์ซ้ำ เว้นแต่ผู้ใช้สั่งเปลี่ยนแนวโดยตรง
- For every new game and every requested game art change, open [galaxy-blast-art](.agents/skills/galaxy-blast-art/SKILL.md) and the [approved visual reference](.agents/skills/galaxy-blast-art/references/base-th.png) first. Apply this to concept art, covers, characters, scenery, symbols, UI, motion and rewards. This direction supersedes older dark casino and photorealistic art defaults.
- Match the smooth dark contours, finer inner lines, plump rounded forms, vivid color, glossy highlights, sculpted gold edges, bold lettering and springy cartoon bursts. Compare a hero, a small icon and a control against the reference at phone size. Keep all proposed variants in this style.
- Give each new theme its own subjects and ornaments. In existing games, keep the cast and rules intact during art changes. Leave unrelated games untouched. NOVA’s rockets, reel count and charge logic belong to that title. For NOVA, use the released `72c4b27` layout with the raised green **SPIN centered** between BUY · − and + · AUTO.

## Start a session
- For an existing Pulse Arcade checkout, confirm the intended repo and branch, then run `git pull --no-edit origin main` before work. Inspect `git status --short` and preserve concurrent changes, especially Neon Drift. Never discard local files to resolve a pull.
- Read the workspace and checkout `AGENTS.md`, `.agents/skills/web-slot-craft/SKILL.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `src/core/{contracts,catalog,anticipation,studioAudio}.ts`, `src/App.tsx`, `src/styles/{anticipation,voiceBanner}.css`, and `src/games/aetherland/audio/iosUnlock.ts` before editing. Resolve project paths from the checkout.
- Keep gameplay, visual assets and demos scoped to the requested title. Inspect shared component changes for effects on other games. Stage explicit paths and verify the staged diff. Treat a source push and a public deployment as separate actions.

## Shell & Tooling (Windows PowerShell)
- Always invoke `npm.cmd` and `npx.cmd` (never bare `npm` or `npx`, as `.ps1` shims are blocked by execution policy).
- Use `;` (not `&&`/`||`) in Windows PowerShell 5.1 commands.

## Platform & Game Module Invariants
- Preserve strict `GameModule`, async `OutcomeProvider`, and async `WalletProvider` boundaries (`src/core/contracts.ts`); never couple RNG or wallet mutations directly inside UI components.
- Follow canonical terminology in `GLOSSARY.md` and confirmed product scope in `PRODUCT.md`.
- Lazy-load every game module route in `src/App.tsx` and keep heavy engines split in `vite.config.ts` (`vendor-three`, `vendor-pixi`).
- Keep `/` (`ArcadeHub.tsx`) visual-first: immediate 16:9 game cover grid above the fold on desktop (`4-col`) and mobile (`2-col`) with clean `lobbyAudio` handoff on game launch.
- Keep Lobby Priority ordering (`src/core/priority.ts`) and `GameDetailStage` (`src/hub/GameDetailStage.tsx`) compact above the fold, using `<article>` card roots with sibling `<button>` controls (never nested `<button>` elements).
- Give each game original controls, ornaments and solid theme icons drawn in the shared Galaxy Blast style. Keep controls appropriate to the genre. Reel layouts, spin buttons and game-specific bonus rules apply only to slots. For slots, use a distinct reel silhouette, sculpted meters and custom raised spin and action buttons. Prefer `PixiJS v8` with studio sprites and GLSL shaders where appropriate. Keep technical details inside Info and off the player stage.
- For three-guardian games use `StudioVaultShrine` with large portraits and theme-specific collection art. Preserve existing vessel games. For a visual charge display, keep faces clear at every stage, map animation to actual per-bet progress, and expose exact counts in the details view and to screen readers. Keep `Shift+F` synchronized without mutating saved progress.
- Wrap every `/play/:slug` route with a themed full-bleed `GameSplashLoader` + `GameSplashFallback` (`src/core/visual/GameSplashLoader.tsx`) showing that game's backdrop artwork and real asset-preload progress (`0% → 100%`), and update `document.title` dynamically per active game.
- For persistent multi-character/collection slots, enforce per-bet vault isolation (`vaultsByBet[betLevel]`), honest fixed-threshold progress with surplus carryover & selective reset, `idempotencyKey` replay protection, and zero loss-chasing RNG (`docs/adr/0005-per-bet-honest-guardian-collection.md`).
- For 3-pot perceived-growth Hold & Win titles (`docs/adr/0006-three-pot-perceived-growth-hold-and-win.md`, e.g. `BEANSTALK FORTUNE`), keep them separate from `ADR-0005` titles: use single-silhouette 3-color tokens, unmistakable 3-stage visual evolution (`Form 1→2→3`, no raw `X/Y` counters on stage), per-fly-up random trigger with simultaneous 1/2/3-pot bursts + safety pity ceiling + transparent Paytable disclosure, **Manual-First Hold & Win** (`autoBonus = false` by default, slow-mo suspense on final respin / 12–14 of 15 cells), and zero loss-chasing RNG.
- Target smooth 60 fps motion across a living background, playful spring recoil and a full-screen reward climax with themed bursts and studio audio. Support reduced motion and keep trial Spine runtimes out of public builds.
- For roaming/swimming arena characters, use real-time articulated actors over a clean character-free environment plate (reserve `MeshPlane` warping for anchored boss busts only).
- Wire every built-in slot game with slow-mo anticipation (`src/core/anticipation.ts` + `src/styles/anticipation.css`): decelerating reel crawl, non-active column dimming, bilingual tease banner, `cancellableSleep` tap-skip, and accelerating heartbeat tension riser on 2+ Scatters and major final-reel wins.
- Wire every built-in slot game with theme-matched studio voiceovers & SFX via `StudioAudioBank` (`src/core/studioAudio.ts`, with automatic BGM ducking and anti-overlap voice channel) plus a floating broadcast callout banner (`src/styles/voiceBanner.css`) and signature theme VFX bursts on features, Free Spins, and Major/Grand wins.
- Wire every Web Audio engine through `src/games/aetherland/audio/iosUnlock.ts` so sound works on iPhone even with the physical Silent Switch enabled and recovers from iOS `'interrupted'` states.
- Include a discreet `DIRECTOR` (`Shift+D`) sales trigger panel in every playable game module.

## New demo slots · NOVA ASCENT reference

- For future bonus slots, read the [To The Moon · Fusion V3 playbook and motion clip](.agents/skills/galaxy-blast-art/references/nova-fusion-v3.md). Adapt the actors and ornaments to the new theme. Keep the visible sequence of launch, flight, contact, value change and sound. Copy NOVA mechanics only when the brief calls for them.
- Use the [Classic centered combo guide](.agents/skills/galaxy-blast-art/references/nova-rates-combo.md) for paid-line presentation. Its 147.22% sample belongs to Classic. Keep the Game Math Simulator on the admin Preview and preserve production rates during presentation changes.
- Show a [centered bouncing combo](.agents/skills/galaxy-blast-art/references/combo.png) on each paid beat. Lead with the line count, follow with the cumulative gold payout, and sync the symbols, beam and sound. Keep taps available. Skip and reduced motion reveal the same final total. Adapt the artwork to each game and preserve the actual award.

## To The Moon · NOVA ASCENT Fusion V3

- Keep the public title **To The Moon**, the blue moon artwork from `725c963`, the internal ID `nova-ascent`, the existing route and all saved keys. The player's “free spins” here mean the Fusion Hold & Win sequence.
- In `fusionTiming.ts`, keep bonus durations at `1.25 × 1.20 = 1.50` of original Fusion V3. The 20% extension over `725c963` covers launch through TOTAL WIN. Normal intro is 4,800 ms, respin 1,020 ms, first ECHO contact 1,140 ms and first PRISM contact 1,560 ms. The receipt, number lock and 3D finale use only the 1.20 stretch. Preserve base speed, Turbo ratios, tap skip, reduced motion, one payout and unmodified odds.

- For `/play/nova-ascent`, keep the Three.js + React Three Fiber fleet in `src/games/nova-ascent/`. Each ship has no flame at level 1 (0–1 matching crystals), increasing thrust at levels 2–9 and one burst on reaching level 10. Sustain full thrust at 10+. Preserve the three wing forms and exact per-bet counts in Info. Keep both engine previews independent of credits and saves.
- For new NOVA rounds follow `fusion.ts` and `fusionSession.ts`. Roll independently per crystal from 1% to 3% at 10+, resetting only launched colors. Preserve pending Classic and V2 sessions. VORTEX opens 1–3 boards. Manual Hold & Win starts with 3 respins, 4 with ECHO. New locks refill only that board. Each full board awards GRAND once. Exclude WHEEL and SUPER.
- Open with the active fleet, winged medal and actual board count. Fly the large green ECHO to each live respin digit at entry and refill, then purple PRISM to each boosted coin. Reveal ×2/×3/×4 and the amount on nose contact. Use articulated ships, curved banks, jets and stars. Start timing on the first rendered frame. Preserve awards through Turbo, skip, reduced motion and reload.
- Follow the [approved 3D flyover and impact clip](.agents/skills/galaxy-blast-art/references/to-the-moon-impact.mp4) from `d2fe347` for similar features in future games. Use the same articulated model throughout. Keep the actor in front of numbers, bank toward the camera, accelerate into contact, then recoil to reveal the award. Sync target compression, ring, sound and value change. Adapt the actors and rewards to the new game.
- Follow the To The Moon section in `.agents/skills/web-slot-craft/SKILL.md` for animation and QA. Verify the running browser loaded the approved game bundle before handing over a preview or reporting a deployment. Protect unfinished rounds when refreshing stale tabs.

## ROAR RUSH · 2.5D Festival

- Keep `/play/roar-rush` (PLS-015) a separate, lazy-loaded demo. Read the [Festival playbook and mobile references](.agents/skills/galaxy-blast-art/references/roar-rush-festival.md) before changing the lions, their choreography or the bonus. Use the current **To The Moon Fusion V3** math with the ROAR RUSH save key and receipt identity. Keep the two games' progress separate.
- Keep purple, red and green on drums in that order. Show their roles in Thai and English. Grow each lion from a plain cub to a crowned, caped level 10. Track each tossed bell with the eyes, catch it with the jaw, chew, swallow and then reveal the new level. MAX raises the chance and never guarantees activation.
- Preserve the red gate's extra four seconds of pearl choreography. One SPIN rolls gold coins across every live board. Green strikes eligible respin counters, then purple strikes awarded coins automatically. Plant the paw, play the hit and change the value together. Refill only the board that landed a coin. Preserve saved results through skip, Turbo, reduced motion and reload. Keep DIRECTOR local to development.

## Visual Quality, Provenance & Release
- Keep `impeccable detect --json` at 0 findings across all routes and `impeccable first-viewport` passing on desktop (`1440×900`) and mobile (`390×844`): never use colored blurred `box-shadow` (including `inset` — triggers `dark-glow`), `repeating-linear-gradient`/`repeating-conic-gradient` (`repeating-stripes-gradient`), `clip-path: polygon()` with `> 8` vertices (`organic-clip-path`), opaque washes `>= 0.85` alpha over backdrops (`buried-raster`), or unlayered button overlays (keep `<img>`/`<svg>` shells at `z-index: 0; pointer-events: none` below `z-index: 2` labels to prevent `text-occlusion`); use pure neutral `rgba(0,0,0,...)`/`rgba(255,255,255,...)` bevels and keep telemetry strips flat hairlines (`nested-cards`).
- Embed provenance prompts on every shipping raster under `public/assets/` using `impeccable embed-prompt "<path>" --prompt "<text>"` and verify 0 missing via `--scan`.
- Never commit `node_modules/`, `dist/`, `.wrangler/`, or runtime `.impeccable/{review,mocks,questions,build}/` folders; keep `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/adr/`, `.impeccable/{config.json,design.json,surfaces/}`, and `wrangler.jsonc` tracked.
- Before a push or deployment, run `git pull --no-edit origin main` again, then `npx.cmd tsc --noEmit`, `npx.cmd vitest run`, `npm.cmd run build`, and `npx.cmd impeccable detect --json`. Require passing checks and zero findings. When non-distributable local evaluation files exist in the working tree (e.g., Spine runtime), build and deploy public releases from a clean temporary `git worktree` at `main` and verify zero evaluation runtime files enter `dist/`.
- Always use GitHub account `jkripper62` (`https://github.com/jkripper62/pulse-arcade`, git identity `jkripper62 <319331284+jkripper62@users.noreply.github.com>`, `gh` CLI authenticated as `jkripper62`) for all commits, branches, PRs, and pushes.

## Session handoff · Cosmic Laser Vault
- The December 2026 art and gameplay preview lives in the local Pulse Arcade checkout under `game slot edm tomorrowland`. The documentation-only update does not include the local game code. Review `git status` before continuing. Leave Neon Drift independent.
- The user prefers expressive 2.5D motion, clear faces and growing winged cores. Exact counts live in Star Squad. On the local build, use `/play/cosmic-vault` and `DIRECTOR → CORE CHARGE` to inspect growth, `SUPERNOVA SHOW` for the team and `VAULT BREACH` for the diamond. Inspect `src/games/cosmic-vault/` and `tools/cosmic-vault/` where present.
- Preserve the original artwork and separate the local Spine evaluation from public builds. Check the [Spine runtime terms](https://esotericsoftware.com/spine-runtimes-license) before distributing a build containing that runtime. Do not assume a trial grants release rights.

### Suggested skills
Use the Skill tool for `web-slot-craft` when working on Pulse Arcade. For character animation, Pixi rendering or playtesting, use `game-asset-animation`, `pixijs-2d-runtime` or `game-playtest` respectively when available.
