---
name: jakessworld-expressions-poses
description: Comedy trigger guide for all 12 @JakessWorld expressions and 11 poses paired with exact SFX cues, narratorTag hits, and dynamic eye-lock rules.
target: all
priority: 30
---

# @JakessWorld Expressions & Poses Guide

MicroDrama 3D Studio supports **12 expressions** and **11 articulated poses**, plus beat-cut squash-and-stretch anticipation pops, micro shake jitter on `angry`/`shocked`/`mindblown`, and dynamic `lookAtCharacterId` head-look. Pick bold pairs that stay hilarious **even on mute**.

## All 12 Expressions (`ExpressionType`)

| Expression | Visual Signal | Best Comedy Trigger | Default `sfxCue` |
|---|---|---|---|
| `neutral` | Calm baseline face | Setup only (max 1 beat per short) | `whoosh` |
| `shocked` | Wide eyes, tight gasp | Sudden rule break, siren, instant betrayal | `vine_boom` |
| `angry` | Slanted furious brows (micro-shake) | Straight man snapping after warning twice | `bruh_buzz` |
| `smug` | Half-lidded smirk | Max pitching a terrible "genius" loophole | `ding` |
| `sad` | Droopy brows, frown | Instant regret as the prize evaporates | `bruh_buzz` |
| `sweating` | Nervous eyes + sweat drop | Caught red-handed or realizing the lie broke | `pop` |
| `dumb` *(new)* | Crossed/uneven googly eyes, derpy tongue | Kevin mishearing basic rules with pure bliss | `boing` |
| `laugh` *(new)* | Happy `^ ^` eyes, wide D-mouth grin | Dimwit celebrating catastrophic ruin | `pop` |
| `deadpan` *(new)* | Flat tired eyelids, straight line | Leo absorbing the dumbest sentence alive | `bruh_buzz` |
| `mindblown` *(new)* | Spiral/ring pupils, sky-high brows (shake) | Catastrophic Rule-of-3 twist reveal | `vine_boom` |
| `cry` *(new)* | Squeezed `> <` eyes, cyan waterfall tears | Total meltdown on final lost challenge | `vine_boom` |
| `wink` *(new)* | Open eye + playful `<` wink, cheeky grin | Wingman/dimwit flexing right after disaster | `ding` |

## All 11 Poses (`PoseType`)

| Pose | Silhouette | Best Comedy Trigger |
|---|---|---|
| `idle` | Arms relaxed down | Quick reset only—never two beats straight |
| `hands_on_head` | Hands framing head outward (eyes clear) | Meltdown, disbelief, shock-freeze despair |
| `pointing` | Accusatory arm extended | Blaming a friend, warning off a forbidden button |
| `holding_phone` | Phone held near chest | Checking rules, flexing a fake "pro tip" |
| `crossed_arms` | Skeptical closed posture | Deadpan burn, smug dismissal |
| `slumped` | Defeated heavy shoulders | Total surrender before the twist callback |
| `wave` *(new)* | Right arm raised waving outward | Cheerful oblivious greeting mid-crisis |
| `shrug` *(new)* | Both arms flared out + cheeky tilt | `"Wasn't me!"` or clueless innocence |
| `facepalm` *(new)* | Right hand cleanly at forehead | Straight-man suffering post-confession |
| `celebrate` *(new)* | Both arms flung high & wide | Cheering right after destroying the $100K prize |
| `think` *(new)* | Right hand near chin, tilted head | Hatching a catastrophically dumb "loophole" |

## High-Impact Pairing Matrix (DO vs DON'T)

- **Beat 1 Hook (`narratorTag: true`)**: `pointing` + `shocked` + `vine_boom` *(DON'T use `idle` + `neutral`)*.
- **Wingman Pitch (scam / loophole)**: `think` + `smug` + `ding` -> follow with `holding_phone` + `wink` + `pop`.
- **Dimwit Obedience (food-theft / test heist)**: `wave` + `dumb` + `boing` -> escalate to `celebrate` + `laugh` + `pop`.
- **Straight-Man Meltdown**: `crossed_arms` + `deadpan` + `bruh_buzz` -> `facepalm` + `angry` + `bruh_buzz` -> `hands_on_head` + `mindblown` + `vine_boom`.
- **Final Twist (`endingEffect`)**: Victim `slumped` + `cry` — stage **freezes solid** at `triggerBeatIndex` while full-color polaroids (`cry`/`mindblown`/`dumb`) pop in!

## Anti-Flatness & Eye-Lock Rules

- Never repeat the exact same `(expression, pose)` back-to-back for the same speaker.
- Use **at least 3 of the 6 new expressions** and **2 of the 5 new poses** in every trio script.
- Point `lookAtCharacterId` directly at whoever caused the mess so victims visibly snap their heads toward the dimwit during disaster reactions.
- Lip-sync mouth animation runs automatically on speaking beats; save peak extreme faces (`cry`, `mindblown`, `dumb`, `shocked`) for the `endingEffect` polaroid cutouts so the freeze-frame hits maximum shock contrast.
