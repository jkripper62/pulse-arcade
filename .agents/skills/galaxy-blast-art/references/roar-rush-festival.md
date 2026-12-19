# ROAR RUSH · 2.5D Festival

Use this guide when working on the lion festival or adapting its character and reward timing. The game is a PULSE ARCADE demo with virtual credits. Its public route is `/play/roar-rush` and catalog code is `PLS-015`. The production UI comes from `src/games/roar-rush/`. Keep other titles' cast, layout and rules separate.

## Phone references

| [Base game](roar-rush-base.png) | [Pearl dance](roar-rush-gate.png) | [Gold spin](roar-rush-boards.png) |
| --- | --- | --- |
| ![Three cubs above the reels](roar-rush-base.png) | ![Crowned lions dancing in front of the red gate](roar-rush-gate.png) | ![Three active boards with gold coins in motion](roar-rush-boards.png) |

These 390 × 844 captures show the player build. The visible balances and awards illustrate a demo round. Read live values from the round in progress.

## Draw the festival

- Keep the Galaxy Blast rounded forms and clear, bright local colors. The setting is a sunlit turquoise river valley, mountains, lanterns, blossoms and vermilion temple roofs. Use light on the fur and polished edges. Reserve the strongest gold for the bells, ornaments, awards and controls.
- In `public/assets/roar-rush/`, use `sky.png` as the environment, `logo.png` as the title, `lions.png` and `heads.png` for the trio, `icons.png` for symbols, and `kit.png` for drum and coin parts. The 16:9 lobby tile lives at `public/assets/thumbnails/roar-rush.jpg`. Keep the faces readable under the two top badges.
- Keep the embroidered drums, live level and power labels, ivory 5 × 3 reels, red deck, jade SPIN at center, and local Nova Kanit type with room above Thai vowels. Keep the combo bounce synchronized with the real payout. Each power label opens an explanation in the selected language.

## Articulate the cast

`LionTheatre.tsx` coordinates a single WebGL2 canvas with an aura canvas behind it and bells in front. `festivalRig.ts`, `festivalMesh.ts`, `regalia.ts` and `festivalFX.ts` drive the Three.js layers. Keep the sprite fallback available when the renderer cannot start.

1. Offset breathing, blinks, gaze, paw weight, mane sway, ribbons and tail between the three lions. Follow each bell from its reel into a rising arc. Lean toward it, open the jaw, catch, chew, swallow and spring back to the drum. In `motion.ts` the bite and gulp cues are at 1.18 and 1.48 on the 1.79 catch timeline.
2. Size and costume both communicate progress. Level 1 is a small unadorned cub, 2 adds a knot, 3 a bell, 4 trailing ribbons, 5 a decorated brow and collar, 6 beadwork, 7 wing ornaments, 8 a short cape and 9 a long embroidered cape. At 10, show the largest lion with a royal crown, flowing cape and full aura. Keep eyes and mouth clear. In the bonus, distinguish active performers from waiting cubs.
3. Use a crouch, lift, curved banking approach, outstretched paw, planted contact, recoil and return. Follow the actual DOM target while a board opens. The actor passes in front of digits during the strike. Recoil to leave the new value unobstructed. Synchronize target compression, burst, sound, counter and award with the paw.

## Preserve the bonus sequence

Use **To The Moon Fusion V3** from `src/games/nova-ascent/fusion.ts` and `fusionSession.ts`. A bell carries its amount into the bonus. Each matching bell rolls separately at 1–3% with progress saved per stake. Only activated colors reset. Keep the visible warning **MAX ไม่การันตีโบนัส**. A bonus purchase preserves the collected bells.

| Position | Live label | Effect |
| --- | --- | --- |
| Left · purple | ตัวคูณเหรียญ | Multiply eligible locked cash coins by ×2, ×3 or ×4, subject to the 500× stake cap per coin. |
| Center · red | คูณกระดาน | Open 1–3 boards. Reveal the actual count. Each board then plays independently. |
| Right · green | เพิ่มรีสปิน | Start and refill at four respins instead of three. A new lock refills its own board only. |

- In `useFestival.ts` and `gateTiming.ts`, the normal launch takes 1,020 ms. The 5,890 ms gate sequence includes the extra 4,000 ms of pearl choreography on the closed red doors. Keep the four drum accents, dancing active lions, lanterns, collision and board-count reveal. Preserve the shorter Turbo and reduced-motion paths.
- Open the starting coins automatically. Each subsequent SPIN advances **one saved turn across all live boards**. Render turning gold paw coins in the empty sockets via `GoldSpin.tsx`. Preserve locked cells and stop finished boards. Inactive cells and individual impacts require no additional tap.
- In `reveal.ts`, apply green contacts first and purple contacts second. Only play passes awarded by the current frame. Normal respin duration is 1,020 ms. First contacts are at 1,140 ms and 1,560 ms respectively from the start of each pass. Keep prior amounts and subtotals visible until contact. Award GRAND once per full 15-cell board. Tally all boards and settle the round once.
- In `sound.ts`, crossfade `procession` to `fireworks`. Pair drum accents and the brass clash with the gate. Use `landing` for red, `jade` for green and `gold2`, `gold3` or `gold4` for purple. Duck music for strikes and announcements. Preserve the iOS audio unlock, mute and background handling.

## Verification

- Use `FusionSession(wallet, 'roar-rush')` and `pulse_roar_rush_fusion_v3`. The arcade demo wallet is shared. Keep receipts scoped by game, round and operation, and leave To The Moon saves unchanged. Resume the stored outcome after a reload. Resolve an old per-coin bookmark only for a matching partial turn.
- In development, use Shift+D and Shift+F to check the trio and compare levels 1, 5 and 10. Check solo colors, mixed powers and three full boards. Keep the rehearsal separate from actual demo progress. Verify that production hides the controls and shortcuts.
- Run the Festival cast, Fusion and reveal tests. Check the live catalog tile, direct route, Thai and English rules, muted play, touch on narrow screens and a desktop viewport. Buy the triple demo pass in a fresh test profile. Expect three starting coins on each board, four turns and one cursor step for one spin. Reload, resume and confirm a single debit, payout and history entry. Inspect the production bundle on the deployed route.
