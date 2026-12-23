---
name: jakessworld-expressions-poses
description: Comedy trigger guide for all 12 @JakessWorld expressions and 11 poses so every beat lands visually with zero flat neutral/idle streaks.
target: all
priority: 30
---

# @JakessWorld Expressions & Poses Guide

MicroDrama 3D Studio supports **12 expressions** (6 classic + 6 @JakessWorld comedy decals) and **11 articulated poses** (6 classic + 5 @JakessWorld comedy poses). Pick high-contrast pairs that tell the joke **even with the sound muted**.

## All 12 Expressions (`ExpressionType`)

| Expression | Visual Signal | Best Comedy Trigger |
|---|---|---|
| `neutral` | Calm baseline face | Rarely—only a quick setup beat before contrast hits (max 1 beat per short) |
| `shocked` | Wide eyes, tight gasp | Sudden rule break, unexpected reveal, alarm going off |
| `angry` | Slanted furious brows | Straight man snapping after warning someone twice |
| `smug` | Half-lidded smirk | Max pitching a terrible "genius" loophole |
| `sad` | Droopy brows, frown | Instant regret right after losing the prize |
| `sweating` | Nervous eyes + sweat drop | Caught red-handed, realizing the lie won't hold |
| `dumb` *(new)* | Crossed/uneven googly eyes, derpy tongue | Kevin mishearing instructions or doing something catastrophically stupid with joy |
| `laugh` *(new)* | Happy `^ ^` eyes, wide D-mouth grin | Gleeful bad decision, petty betrayal, laughing while chaos burns behind them |
| `deadpan` *(new)* | Flat tired horizontal eyelids, straight line | Leo reacting to the dumbest sentence ever spoken |
| `mindblown` *(new)* | Giant spiral/ring pupils, ultra-high brows | Catastrophic twist, absurd math reveal, betrayal payoff |
| `cry` *(new)* | Squeezed `> <` eyes, cyan waterfall tears | Total meltdown when the prize/goal is permanently ruined |
| `wink` *(new)* | Open eye + playful `<` wink, cheeky grin | Dimwit or wingman casually flexing after ruining everything |

## All 11 Poses (`PoseType`)

| Pose | Silhouette | Best Comedy Trigger |
|---|---|---|
| `idle` | Arms relaxed down | Quick reset only—never use twice in a row |
| `hands_on_head` | Both hands framing head outward | Full panic, disbelief, freeze-frame despair (keep clear of eyes!) |
| `pointing` | Accusatory arm extended | Blaming a friend, warning away from a forbidden object |
| `holding_phone` | Phone held near chest | Checking a message, flexing a fake viral tip, reading rules |
| `crossed_arms` | Skeptical closed posture | Calling bluff, smug dismissal, refusing to help |
| `slumped` | Defeated heavy shoulders | Accepting total defeat right before the final twist |
| `wave` *(new)* | Right arm raised high waving outward | Cheerful greeting during total disaster, oblivious "hi!" energy |
| `shrug` *(new)* | Both arms flared out + cheeky tilt | `"Hey, wasn't me!"`, innocent deflection after disaster |
| `facepalm` *(new)* | Right hand cleanly at forehead | Straight-man suffering directly after a dimwit confession |
| `celebrate` *(new)* | Both arms flung high & wide | Dimwit cheering right after destroying the $10M challenge |
| `think` *(new)* | Right hand raised near chin, tilted head | Overconfident wingman hatching a terrible "big brain" plan |

## Comedy Pairing Cheat Sheet

- **Hook / Rules (Beat 1)**: Leo `pointing` + `shocked` (or `sweating`) — immediate urgency.
- **"Genius" Bad Plan**: Max `think` + `smug` -> next beat `pointing` + `wink`.
- **Dimwit Obedience**: Kevin `wave` + `dumb` -> catastrophe -> `celebrate` + `laugh`.
- **Straight-Man Breakdown**: Leo `crossed_arms` + `deadpan` -> `facepalm` + `angry` -> `hands_on_head` + `cry`.
- **Total Twist Reveal**: Victim `hands_on_head` + `mindblown` or `cry`; culprit `shrug` + `wink` or `dumb`.

## Anti-Flatness & Lip-Sync Rules

- Never repeat the **exact same** `(expression, pose)` combo on consecutive beats for the same speaker.
- Avoid `neutral` + `idle` together on comedy beats—push contrast (`deadpan` + `crossed_arms` is 10x funnier than `neutral` + `idle`).
- At least **3 of the 6 new @JakessWorld expressions** (`dumb`, `laugh`, `deadpan`, `mindblown`, `cry`, `wink`) and **2 of the 5 new poses** (`wave`, `shrug`, `facepalm`, `celebrate`, `think`) should appear in every trio comedy blueprint.
- During active dialogue lines, the renderer animates lip-sync mouth movement automatically; on the final `endingEffect` beat, use extreme reaction expressions (`cry`, `mindblown`, `dumb`, `shocked`) in `reactionCards` so the frozen white-bordered polaroids hit maximum comic impact.
