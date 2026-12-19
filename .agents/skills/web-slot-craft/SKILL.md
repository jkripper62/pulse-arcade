---
name: web-slot-craft
description: >-
  Production playbook for building commercial white-label web slot and arcade
  platforms (PixiJS v8, Three.js WebGL, Magnific MCP 3D rigged GLB, ElevenLabs
  themed voiceovers & studio SFX, Studio Key-Art sprites, GLSL shaders, iOS
  Safari silent-mode Web Audio, and Cloudflare Workers SPA deployment). Use when
  designing, building, or upgrading web slot games, multi-game arcade lobbies,
  or real-time WebGL/PixiJS game effects, including ROAR RUSH Festival and
  simultaneous multi-board respins.
---

# Commercial Web Slot & Arcade Craft

Use this playbook when building sellable, mobile-first (9:16 portrait + desktop
theatrical backdrop) web slot games and multi-game arcade hubs.

For new bonus slots, read the [To The Moon · Fusion V3 reference and video](../galaxy-blast-art/references/nova-fusion-v3.md) for gameplay, synchronized actor motion and bonus staging. Adapt it to the title. Use the [Classic combo guide](../galaxy-blast-art/references/nova-rates-combo.md) for paid-line timing.

## 1. Visual Engine & Art Pipeline Selection

**Galaxy Blast is the only art direction for all games.** Open [galaxy-blast-art](../galaxy-blast-art/SKILL.md) and its [approved screen](../galaxy-blast-art/references/base-th.png) before any game art work, even when the brief names only a new theme. Match its curved dark outlines, strongly modeled shapes, glossy colors, gold bevels, bright ivory reels and playful 3D effects. Design original subjects for each game. Keep the same linework through all art options, engines, UI and motion unless the user explicitly changes direction.

- **Motion across three layers.** Build quiet ambient motion, elastic impact with curved trails, then a clear reward climax with stars, puffs, colored rays and a coin fountain where appropriate. Target smooth 60 fps motion, keep values readable and respect reduced motion.
- **Default for PG Soft–grade commercial slots (Free, MIT):** Prefer
  **`PixiJS v8`** (WebGPU/WebGL2) + **Studio Key-Art Pre-rendered Sprites** +
  **Custom GLSL Shaders** over hand-coded procedural 3D primitives.
  - **Match animation technique to character locomotion:**
    - Use a subdivided **`PIXI.MeshPlane` (24×16)** only for stationary/anchored
      boss busts (e.g., an altar dragon breathing or lunging in place).
    - For **roaming, swimming, flying, or playful arena characters** (e.g.,
      swimming koi, drifting mascots), NEVER bake them into a static plate and
      wobble it. Generate a **clean character-free environment backdrop** and
      render **real-time articulated actors** (multi-segment kinematic spines,
      curved Bezier silk fins/limbs, cast shadows, autonomous steering, wake
      trails, interactive tap/pointer response, and celebratory leap/breach arcs).
    - Avoid layering crude flat vector props on top of studio-painted plates;
      let studio art handle environment details and keep procedural overlays
      limited to refined lights, particles, wakes, and articulated actors.
  - Render high-pay symbols as glossy, rounded jewel forms with clean dark
    contours and true alpha over light ivory cells in a sculpted gold frame.
  - Apply GPU vertical `BlurFilter` motion blur during fast spin, elastic
    spring-bounce landings, diagonal liquid-gold foil sheen, and a custom GLSL
    screen-space **Shockwave Distortion Filter** on major wins.
- **When using `Three.js` (e.g., 3D racing highways or kinetic stages):**
  - Light the rounded surfaces for broad, clean highlights and deep colored shadows.
    Use selective bloom sparingly so the contour stays visible on a small screen.
  - Never mount duplicate hero characters or hero vehicles inside the wide
    desktop `backdrop` canvas behind a centered 9:16 cabinet.

## 1b. Magnific AAA Asset, 3D GLB & ElevenLabs Voiceover Pipeline

When Magnific MCP is connected, use it to elevate every game to AAA commercial polish:

- **Session & Concurrency Discipline:** Call `magnific_start` first to verify plan/credits and concurrency caps (`image: 24`, `video: 8`, `audio: 4`). Batch `creations_wait` with 1–8 IDs (omit `timeoutSeconds`, never re-submit queued/running jobs), and never display internal Magnific creation IDs in user-facing responses.
- **3D Rigged Hero Characters (`models3d_generate` + `Tripo-P1`):**
  - Generate an isolated full-body 3D character turnaround/key-art image first, then run `models3d_generate` (`Tripo-P1`, `rig: true`).
  - **Orientation Gotcha:** Tripo rigged humanoid GLBs export facing **`+X`** by default — apply `root.rotation.y = -Math.PI / 2` in Three.js (`GLTFLoader`) so the hero faces straight toward the `+Z` camera, then animate rigged spine/arm/staff bones procedurally on beat ticks and feature triggers.
- **Theme-Matched ElevenLabs Voiceovers & Studio SFX (`audio_tts` + `audio_sfx_generate`):**
  - Always call `audio_tts_direction` before authoring `audio_tts` scripts. For `eleven_v3`, use short inline `[tag]` cues (`[excited]`, `[shouting]`, `[commanding]`, `[enchanted]`, `[playful]`), `stability: 0.35`, CAPITALS + ellipses for punch (never SSML tags).
  - Cast **one distinct ElevenLabs voice per game** from `audio_voices_list` matching its world (e.g., EDM MC, gritty drift announcer, thunderous dragon guardian, Japanese shrine spirit, midnight Bangkok host).
  - Generate **3 event voiceovers** (signature feature/wild trigger, Free Spins trigger, Major/Grand Win) + **1 signature 3s studio SFX** (`audio_sfx_generate`) per game under `public/assets/<gameId>/`.
  - Play all voiceovers & SFX via `StudioAudioBank` (`src/core/studioAudio.ts`) with **automatic BGM ducking (`duckRatio: 0.34–0.40`)**, exclusive anti-overlap VO channel, and cooldown guards, paired with a floating broadcast callout banner (`src/styles/voiceBanner.css`) and a signature theme VFX burst (laser cones, warp speedlines, flame vortex, lotus petals, sky-lanterns/neon arcs).
- **Audio Asset Verification:** Confirm every MP3 under `public/assets/<gameId>/` is served at `/assets/<gameId>/*.mp3` (absolute path so nested routes and iframes resolve cleanly) and returns HTTP `200 OK` on `vite preview`.
- **Swarm + MCP Delegation Rule:** Native Swarm workers (`swarm{action:"add"}`) do NOT have MCP servers attached. When running `/swarm` on a task that needs Magnific generation, spin up a dedicated coordinator subagent via `define_subagent(EnableMCPTools: true, EnableWriteTools: true)` + `invoke_subagent` so Magnific asset production runs in parallel with the code swarm workers.
- **Media Fact-Check & Long Client Recordings:** iOS strips VoIP/Telegram call audio during Screen Recording (`-91.0 dB` silent AAC tracks) — always check amplitude with `ffmpeg -i <file> -af volumedetect -f null -` first. For long OBS/Google Drive recordings (`gdrive readonly download`), segment active audio into ~4.5-minute mono MP3 chunks (`ffmpeg -vn -ac 1 -ar 16000 -b:a 32k -f segment -segment_time 260`) and listen directly with `read_file` so zero client requirements are missed.
- **Transparent RGBA 3D UI Chrome, Vessels & Treasure Tokens (`images_generate` + `images_remove_background`):**
  - Generate isolated subjects on solid pure black backgrounds; for button plaques and spin gongs, explicitly prompt for a **completely blank smooth center panel** (no baked text, letters, or arrows) so localized TH/EN labels and custom theme icons render crisply on top.
  - For **2D/2.5D storybook/cartoon slots**, generate bright hand-painted 2D illustrations on clean solid white backgrounds before `images_remove_background`; for unified **3-color collection tokens**, generate the secondary colors referencing the first token so all three share an identical chunky silhouette, and strip any outer white-backed glow halo before shipping.
  - Run `images_remove_background` on every sprite to obtain true 4-channel RGBA PNGs (`89 50 4E 47`), normalize neural-matting near-opaque interior alpha (`252–254 -> 255`) while keeping smooth anti-aliased edge ramps, trim excessive transparent padding leaving ~3–4% breathing margin, and resize to crisp web targets (`~512px` vessels, `256×256` tokens & spin medallions, `320×148` horizontal button plaques, `192×192` corner brackets).
  - Visually inspect every final on-disk PNG via `read_file` before wiring, then embed provenance with `impeccable embed-prompt` and verify `0 missing` via `--scan`.

## 2. Multi-Game Arcade Lobby UX

- **Visual Table First (Zero Text Wall):** On `/` (both `1440×900` desktop and
  `390×844` mobile), lead immediately with a compact header + category filter
  bar + full-bleed **16:9 Game Cover Thumbnail Grid** (4-column desktop,
  2-column mobile) so players see playable covers on the first screen without
  scrolling past prose or a heavy embedded game cabinet.
- **Lazy-Load Heavy Engines:** Code-split each game module (`React.lazy` +
  separate `vendor-three` / `vendor-pixi` chunks) so the lobby opens instantly
  on mobile networks.
- **Lobby BGM + Clean Handoff:** Play an exciting procedural Lobby BGM loop
  armed on first touch, with a live beat-synced equalizer indicator; always stop
  Lobby BGM cleanly when mounting a game module so soundtracks never overlap.
- **Priority Ranking & Game Detail Stage:** Provide compact Top-Hits / High-RTP sorting, an inline `PRIORITY` reorder mode persisted in `localStorage` (`src/core/priority.ts`), and a `SPECS` trigger opening a `GameDetailStage` modal (`MAX WIN`, `VOLATILITY`, `RTP`, `FEATURES`, `< Back To Games`, `Full Screen`, `PLAY NOW`). Always root game tiles in `<article>` with sibling `<button>` actions so interactive buttons are never nested.
- **Distinct Per-Game Reel Geometry & Bespoke Themed Controls:** Give every game a visibly distinct reel cell silhouette, tactile button language (e.g., DJ jog-wheel pads, chamfered carbon rocker switches, notched imperial lacquer seals, Omamori petal porcelain, octagonal chiseled temple slabs, neon-tube plaques), and cohesive cabinet chrome. Keep blurred `box-shadow` bevels strictly achromatic (`rgba(0,0,0,...)` / `rgba(255,255,255,...)`) and telemetry strips flat hairlines to avoid `impeccable detect` `dark-glow` and `nested-cards` findings.

## 2b. Slow-Mo Anticipation & Suspense Pacing

Every playable slot MUST build emotional tension on **2+ landed Scatters** and
**final-reel Major Wins (`BIG`/`MEGA`/`JACKPOT`)**:

- **True Deceleration (Slow-Mo Crawl):** Extend tease reel duration to
  `~1.15s` normal (`~0.42s` turbo) using a cancellable sleep (`<=25ms` abort on
  tap-to-skip). Smoothly **decelerate** reel speed (cubic/power ease-out) while
  **clearing vertical motion blur** so symbols visibly crawl past one by one
  instead of speeding up into an unreadable blur.
- **Spotlight Focus:** Dim non-active columns (`alpha ~0.44–0.50`), frame the
  active tease column with an animated scanning neon/gold border + rising
  sparks, and show a compact pulsing bilingual callout badge.
- **Heartbeat Tension Audio:** Drive an accelerating heartbeat sub-drum +
  pitch-rising synth riser during the tease window, resolving with a sub-bass
  impact chord on a hit or a soft descending exhale on a near-miss.

## 2c. Multi-Character Honest Collection & Fairness Architecture

When building multi-character / 3-pot collection slots (e.g., `GOLDEN TRINITY FORTUNE`, `ADR-0005`):

- **Per-Bet Vault Isolation:** Persist independent character vaults keyed by `betLevel` (`vaultsByBet[betLevel]`) so switching stakes never leaks low-bet grind into high-bet triggers, and switching back restores exact prior progress.
- **Honest progress and carryover.** Pair color with shape. Keep exact `current / target` counts accessible in the HUD or a tap-through character view. Derive visual fill from the same snapshot. Preserve surplus and untriggered characters. Never change RNG based on loss history.
- **Atomic Scenarios & Crash Recovery:** Explicitly support and separate `Base Win` vs `Collection Delta` across all 7 cases (`CASE 01` No-Win+Collect through `CASE 07` Dual/Triple Synergy Bonus), enforce `idempotencyKey` replay guards, and persist active Free Spins / pending rewards so browser refresh resumes cleanly.
- **Speed Invariance:** Support Normal, Turbo, and tap-to-Skip timelines (`AnimationController`) without ever altering server-resolved payouts, carryover, or vault state.
- **Treasure collections.** Use `StudioVaultShrine` for large eager-loaded portraits. Where physical treasure fits the theme, preserve the game-specific transparent 3D vessel, depth-sorted token sprites, front lip, overflow and fountain. Check maximum fill against the moving face.
- **Energy collections.** Give each character a distinct silhouette and motion signature. Use a low chest socket with growing fins, an orbit or a themed equivalent. Anchor incoming fragments to its live bounding box, limit the arc below the face, show the release, then settle to the true carryover. Keep the exact count in the character details and accessible text. Retain the default renderer for other games.
- **Character direction.** Keep head, eyes, hair, shoulders and hands on independent timelines where supported. Use anticipation, release and recovery poses. Anchor VFX to animated joints and seek to the same normalized cue in turbo. Check reduced motion and the static fallback. Preserve the editable art source, atlas and reproducible build steps.
- **Preview checks.** Exercise empty, partially filled, near-full (`Shift+F`), simultaneous release and reset. Verify wallet, history and saved per-bet counts remain unchanged during Director previews. Check masks on mobile and desktop during the animation. Black sprite-sheet backgrounds need real transparency or a fitted mask in isolated compositing layers.

## 2d. Bespoke Per-Game UX/UI Chrome & Pre-Game Splash Loader

- **Zero Cross-Game UI Reuse:** Give each slot game its own sculpted 3D spin centerpiece (`ui-spin-*.png`), theme-carved action plaques (`ui-btn-*.png`), mirrored 4-corner frame ornaments (`ui-corner-*.png`), bespoke solid calligraphic SVG icon module (never shared thin wireframe icons), and custom multiplier/meter bar matching the game's material palette.
- **Clean Player Stage:** Keep developer/engine tags (`PIXIJS v8`, `96.7% sample`, `130 BPM / 25 LINES`) off the live stage sky and inside the Paytable/Info modal. Verify desktop floating cue bars keep clear horizontal separation from the cabinet (`>= 48px`) and verify both **TH and EN** labels sit single-line without wrapping/clipping at `1440×900` and `390×844`.
- **Themed Pre-Game Splash Loader (`GameSplashLoader`):** Register every live game in `GAME_SPLASH_THEMES` (`src/core/visual/GameSplashLoader.tsx`) with verified disk paths for its full-bleed backdrop (`opacity: 1`, localized bottom scrim `< 0.78` alpha), themed emblem, TH/EN feature highlights, and `preloadUrls`. Render `GameSplashFallback` as the `<Suspense>` fallback and mount `GameSplashLoader` non-blockingly over the route (parallel `new Image()` preload blended with ~`1250ms` `rAF` ramp, `450ms` under `prefers-reduced-motion`, tap-to-skip at `>= 55%`, auto-dismiss at `100%`) while updating `document.title` dynamically per game.

## 2e. Perceived-Growth 3-Pot & Manual Hold & Win (`ADR-0006`)

When building high-volatility 3-pot Hold & Win titles (e.g., `BEANSTALK FORTUNE`, *Rising Rockets* / *Bao Zhu Zhao Fu* / *Huff N' Even More Puff* style):

- **3-Stage Visual Growth & Smooth 60fps 2.5D Motion:** Replace plain `2/15` counters on the live stage with unmistakable physical height/form evolution (`Form 1 → Form 2 → Form 3`, e.g., Sprout → Vine Cottage → Golden Cloud Castle) driven by continuous 60fps PixiJS v8 motion (2nd-order damped-spring `"ดุ๊งๆ"` bounce, Bezier flying tokens, crossfade morphs, gentle sinusoidal sway — never stop-motion).
- **High-Volatility Economy Calibration:** Split ~96.5% total RTP into **~25–28% Base Game** (~28–32% small rhythm hits + **~50–60% spins landing ≥1 colored token** to keep top characters lively) and **~68–72% Hold & Win + Jackpots** (`MINI / MINOR / MAJOR / SUPER / GRAND`), verified across **200,000–1,000,000 Monte Carlo spins** alongside Buy Pass (`80×` / `200×`) return audits.
- **Manual-First 15-Cell (`5×3`) Hold & Win:** ALWAYS initialize bonus rounds with `autoBonus = false` (player presses SPIN for each respin; optional OFF-by-default Auto toggle). Lock coins permanently, reset remaining respins to `3` (or `4` with Extra-Life pot) on any new coin, fire slow-mo suspense frames + rising timpani heartbeat on `respinsLeft === 1` or `lockedCount >= 12`, support stackable 1/2/3-pot modifiers (Boost `×2/×3`, 4-Respin Reset, Collector vacuum + Prize Wheel), and award `GRAND` when all `15/15` cells fill.
- **Interactive Canvas2D Prize Wheel Polish:** Spin manually onto the math-resolved `wedgeIndex` with smooth cubic-out deceleration and spring-deflecting wooden pointer ticks. Draw the center hub (`SKY` / crest) **after** `ctx.restore()` so hub text stays upright, and constrain wedge labels with `maxWidth` cleanly outside `hubR`. Keep jackpot pill gradients free of purple/violet (`ai-color-palette`) and `>= 4.5:1` WCAG contrast.

## To The Moon · NOVA ASCENT Fusion V3 and crystal-powered exhaust

Use the Three.js + React Three Fiber fleet in `src/games/nova-ascent/` and the centered green SPIN from the approved Galaxy Blast build (`72c4b27`). In other games, adapt visible growth to their own theme and rules.

- **Keep the identity stable.** The player sees To The Moon, the cyan logo and blue lunar sky from `725c963`. Keep `nova-ascent` in the route, IDs and persistence keys. In player feedback “free spins” refers to Fusion Hold & Win.
- **Use the shared bonus clock.** The customer requested another 20% duration on top of the previous 25%. `fusionTiming.ts` supplies `BONUS_TIME = 1.25 × 1.20 = 1.50` for the launch, intro, respins, passes, collection, counter and audio. The receipt, number lock and 3D reward particles previously ran at 1× and use `BONUS_STRETCH = 1.20`. Never multiply an already scaled hit deadline again. Keep base play and reduced-motion timings unchanged.
- **Verify the whole sequence.** Check normal/Turbo intro 4,800/2,475 ms and respin 1,020/390 ms. In normal play ECHO touches three counters at 1,140/1,680/2,220 ms. PRISM first hits at 1,560 ms. Turbo flights take 52% of normal. Use the pass's rate through impact even if Turbo changes. Verify that the collection stars, TOTAL WIN, final audio, receipt and coin rain finish at the new pace. Dismiss and check base play resumes at 1×.

- **Drive each ship independently.** In `director.ts`, use `engineCharge` on the per-bet streak for Prism (purple), Vortex (red) and Echo (green). At 0–1 matching crystals, level 1 has no flame. Each crystal from 2 through 9 raises thrust. Burst once on reaching 10, then hold full power between spins. Keep the three wing forms at 0–3, 4–9 and 10+.
- **Make thrust visible.** In `World.tsx`, `ships.ts` and `particles.ts`, lift the hull, open the wings and widen the flame. At LV 5, show a short orange-gold tip. At MAX, flare a white core into colored spikes at the pad. Pair the spring recoil with a rising chime in `sound.ts` and stars in `comic.ts`. Taper the jet on takeoff. Keep each silhouette clear of its neighbors, jackpots and labels. Preserve static differences with reduced motion.
- **Keep outcomes separate.** Reconcile with the authoritative snapshot after collection, skip, reload or bet changes. Show active ships at full thrust during the bonus, then restore saved values. Only the game engine decides resets. Keep counting beyond 10 and show the exact streak in Info. MAX does not guarantee a bonus.
- **Use the production rules from `8eab7ad`.** Read `fusion.ts`, `fusionSession.ts` and [Fusion V3](../galaxy-blast-art/references/nova-fusion-v3.md). Each matching crystal has an independent 1–3% chance. VORTEX determines board count. ECHO replenishes active counters on entry and new locks. PRISM multiplies previously locked cash. Restore legacy rounds and per-bet reserves before switching. Keep Classic sample rates and V2 guarantees out of new rounds.
- **Stage each earned effect.** Reveal the actual board count with the fleet and winged medal. Send the green model to each eligible counter before the purple model dives into each awarded coin. Use nose contact for the digit bounce, sound and payout change. Verify three-board targeting, slow first render, Turbo, skip, reduced motion, audio cancellation and one settlement. Keep simulation tools on the separate admin Preview.
- **Match [the approved impact clip](../galaxy-blast-art/references/to-the-moon-impact.mp4) from `d2fe347`.** Keep the full 3D actor in the foreground across chained hits. Stop briefly after contact, then recoil. ECHO compresses the counter and pops the refill digit. PRISM stamps the multiplier on the coin and moves it to the rim. Test nose alignment and rebound in `prismMotion.test.ts` at both speeds.
- **Verify in an isolated demo.** Use `DIRECTOR → Engines · 1 / 5 / 10` to compare three levels. Toggle `Shift+F` or `DIRECTOR → Full power` and check that previews leave credits and saves intact. Test 0–1, consecutive arrivals through 9 → 10 → 11, turbo, takeoff and bonus exit. Verify restored values after a bet switch and reload on mobile and desktop.
- **Rehearse line wins in development.** Use `DIRECTOR → Combo · 4 Lines` to verify the beam, sound and centered bouncing total. At bet 10 the four steps show 3.6, 8.8, 14 and 25.2. Skip and reduced motion must reveal the same total. This rehearsal uses the paytable without changing the wallet, stored progress or next result.
- **Check the version players see.** Compare the browser’s loaded `NovaAscent-*.js` with the approved build. An existing tab can still run the previous bundle. Confirm any pending round can resume before refreshing it. For an authorized release, verify the live route and bundle contents against the tested files, then check the rendered jets. Use the current build hash in the shared link when helpful. Verify the GitHub branch separately.

## ROAR RUSH · 2.5D Festival and simultaneous Hold & Win

Use the [Festival reference](../galaxy-blast-art/references/roar-rush-festival.md) for ROAR RUSH, bell catches, tiered costumes, drum choreography and shared-board respins. The public route is `/play/roar-rush`. Keep the Three.js lion rig and canvas layers over the mobile DOM. Match each sound and reveal to the physical paw strike.

- Use `FusionSession(wallet, 'roar-rush')` with the To The Moon Fusion V3 rules. Keep the per-bet progress, pending round and receipt namespace distinct. Keep rehearsal controls in development.
- Reveal the starting coins on entry. Each subsequent SPIN advances one saved frame on all live boards together. Green refills eligible counters, then purple multiplies selected coins. Both run automatically from that frame. Keep payout and history idempotent after interrupted, skipped and resumed turns.
- Verify the mobile base, four extra seconds inside the pearl gate, gold spins in empty sockets, tap and reload during a multi-board turn, sound unlock and a single final credit. Compare a To The Moon save before and after the test.

## 3. Canvas VFX & Shader Anti-Defect Checklist

- **Additive 2D Canvas Glows / Fireworks:** Always use **same-hue zero-alpha**
  outer radial gradient stops (`rgba(r, g, b, 0)` — never `rgba(0, 0, 0, 0)`,
  which creates black rings under `globalCompositeOperation = 'lighter'`) and
  set `mixBlendMode: 'screen'` on the `<canvas>`. Scale spark/flash radii
  proportionally to `Math.min(width, height)`.
- **PixiJS v8 Custom GLSL Filters:** Compute `uInputSize`/`uOutputFrame` UV
  normalization inside the vertex shader and pass `out vec2 vNormUv` to the
  fragment shader to prevent cross-stage uniform precision compile errors across
  WebGL1 and WebGL2.
- **Asset Provenance:** Embed generation prompts into every shipping raster via
  `impeccable embed-prompt "<file>" --prompt "<prompt>"` (explicit `--prompt`
  flag required) and verify zero missing rasters with `--scan`.

## 4. iOS Safari / iPhone Web Audio Unlock (Silent-Mode Proof)

Pure Web Audio API on iOS defaults to `AVAudioSessionCategoryAmbient` (muted if
the physical iPhone Silent Switch is ON) and adds an `'interrupted'` state.
Every game/lobby audio engine MUST:

1. Synchronously set `navigator.audioSession.type = 'playback'` (guarded in
   `try/catch` for Safari 17+).
2. Synchronously play a valid 0.05s silent PCM WAV data URI via a non-muted
   singleton `<audio playsinline>` element inside the active user gesture
   (switches iOS 15/16/WKWebView/iOS Chrome into playback category).
3. Synchronously play a 1-sample silent `AudioBufferSourceNode` into
   `ctx.destination` and call `ctx.resume()` **before** any `await`.
4. Check `ctx.state !== 'running'` (covering both `'suspended'` and iOS
   `'interrupted'`), attach `statechange` + capture-phase
   `touchstart`/`touchend`/`pointerdown`/`click` + `visibilitychange`/`pageshow`
   recovery listeners, and resync lookahead `nextStepTime` after resume so beats
   never burst.

## 5. Commercial White-Label & Verification Gate

- For client demos, confirm the destination, artwork rights and runtime licenses before release. Keep evaluation-only dependencies out of public bundles. Verify the deployed page, game cues and asset loading. Keep demo deployments isolated from concurrent production work when the user requests a separate preview.
- **Clean Worktree Releases:** When concurrent local evaluation files exist in the checkout (such as an unlicensed Spine runtime evaluation), stage and commit only the target feature hunks, then run the final `tsc`, `vitest`, `vite build`, and `npm.cmd run deploy` from a temporary `git worktree` at `main` (confirming zero evaluation runtime files in `dist/`) before removing the temporary worktree.
- Run the full pre-push and pre-deployment checks in `AGENTS.md`. Check the staged file list against the user's scope before committing.

- Keep RNG math and balances behind async `OutcomeProvider` and
  `WalletProvider` interfaces (client demo out of the box, RGS-ready for B2B).
  For high-volatility multi-way (`1,024 Ways`), cascade-wild, or `6×5`
  Pay-Anywhere (`8+` matching + `×2–×500` persistent Free Spins Multiplier Orbs)
  math, calibrate symbol/orb/scatter weights and verify long-run RTP, hit rate,
  and Buy-Feature average return over **80,000–200,000+ Monte Carlo spins**
  before shipping.
- Ship a discreet `DIRECTOR` (`Shift+D`) sales panel in every game with
  deterministic triggers for combos, feature wilds, free spins, top jackpots,
  and an instant Grand Pyro/Show button for live client demos.
- For static Cloudflare Workers hosting (`0` D1 `rows_read`), configure
  `wrangler.jsonc` with `"assets": { "directory": "./dist", "not_found_handling": "single-page-application" }`
  and `"observability": { "enabled": true, "traces": { "enabled": true } }`.
- Before shipping any game or lobby change, verify visually on live rendered
  `1440×900` desktop and `390×844` mobile screenshots (idle + mid-win action)
  with 0 console/WebGL/shader errors.
