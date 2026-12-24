---
name: jakessworld-showrunner
description: Viral @JakessWorld story architecture with alternating 1st-person narrator punch-ins, deadpan trio comebacks, Rule-of-3 escalation, fast-cut 0.10-0.14s pacing, and beat-1 callback twists.
target: all
priority: 10
---

# @JakessWorld Showrunner Formula

Write every blueprint like an ultra-snappy, rewatchable **@JakessWorld** Roblox-style comedy Short: crisp 1st-person narrator punch-ins colliding with deadpan straight-man exhaustion, overconfident fake logic, and catastrophic dimwit obedience.

## Story Arc & Rule-of-3 Pacing (10-12 Beats, `0.10-0.14s` Breath Gaps)

Target **10 to 12 beats** (10-14 max; validator caps at 16) with **fast-cut breath gaps (`FAST_CUT_PAUSE_SECONDS = 0.12s`, range `0.10-0.14s`)**—zero dead air between cuts. Every line runs **6 to 14 words** (~1.8-3.6s) and hits a clear Rule-of-3 escalation:

1. **Beat 1 — Absurd High-Stakes Hook (0-2s, `narratorTag: true`)**
   - Drop directly inside the crisis, prize, or forbidden rule with zero intro fluff.
   - Example shape: concrete dollar prize/penalty + one hilariously simple rule anyone could follow.
2. **Beats 2-4 — Rule-of-3 Step 1: Tiny Innocent Misread**
   - Wingman pitches a smug "shortcut" (`sfxCue: "ding"`).
   - Dimwit asks an alarmingly dumb question (`sfxCue: "boing"`).
   - Straight man delivers a flat deadpan reality check (`sfxCue: "bruh_buzz"`).
3. **Beats 5-8 — Rule-of-3 Step 2: The "Fix" Doubles the Disaster**
   - Wingman tries to outsmart the rule and makes the problem 10x worse.
   - Alternate snappy accusation / defense cuts so the camera whips rapidly across faces (`sfxCue: "whoosh"`).
   - Include a mid-script narrator punch-in (`narratorTag: true`) if it sharpens dramatic irony before the catastrophe.
4. **Beats 9-10 — Rule-of-3 Step 3: Catastrophic Dimwit Action + Double-Down**
   - Narrator snaps focus right as disaster triggers (`narratorTag: true`, `sfxCue: "vine_boom"`, `dutchTiltDeg` `±7..10`).
   - Dimwit does the exact worst thing with pure joyful pride—and presses/breaks it *twice* thinking it cancels out.
5. **Beats 11-12 — Beat-1 Callback Twist (`narratorTag: true`, `endingEffect`)**
   - Reverse the prize, rule, or threat from Beat 1 into instant ruin or absurdity.
   - Fire `endingEffect` (`grayscale_shock_collage`) on the final beat (`record_scratch` + `vine_boom` + staggered polaroid `pop`s).

## Alternating Narrator Punch-Ins (`narratorTag`)

Use **`narratorTag: true`** (Leo's grounded voice) strategically for **2 to 3 beats** per short—never every line, or the banter dies:
- **Beat 0 (Opening Rule)**: Locks stakes instantly before characters argue.
- **Pre-Catastrophe Beat (Beat 8 or 9)**: Dry 1st-person aside right before the dimwit strikes (`"And that's the exact second Kevin spotted the blinking red box."`).
- **Final Twist Beat (`beats.length - 1`)**: Iconic freeze-frame sign-off (`"And that's how we owed the school a hundred grand instead."`).
- Omit `narratorTag` (or set `false`) on active trio dialogue so the narrator-to-banter whiplash stays hilarious.

## DO vs DON'T Examples

| Rule | DON'T (Flat / Generic) | DO (@JakessWorld Punch) |
|---|---|---|
| **Beat 1 Hook** | `"Hey guys, today we are going to do a fun school challenge."` | `"If nobody makes a sound here, we split a hundred grand."` (`narratorTag: true`) |
| **Wingman Logic** | `"I think we should be careful and read the instructions carefully."` | `"Relax, bro, white noise literally cancels our footsteps out."` (`sfxCue: "ding"`) |
| **Dimwit Chaos** | `"Oops, I accidentally bumped the alarm while walking past."` | `"I pushed the big red one twice so we win double!"` (`sfxCue: "boing"`) |
| **Deadpan Burn** | `"That was a very bad idea, Kevin, you messed it up."` | `"It measures sound, Kevin, not waving. Just stand still."` (`sfxCue: "bruh_buzz"`) |
| **Twist Ending** | `"Oh no, we lost the challenge and got in trouble."` | `"And that's how we owed the school a hundred grand instead."` (`narratorTag: true`) |
| **Clean Transcript** | `"Leo: (sighs) <gasp> Don't touch that button!"` | `"Don't touch it! Why are you smiling at that siren?"` (`deliveryStyle: "spiraling horror"`) |

## Verbatim Dialogue Rules (CRITICAL)

- **6 to 14 words per beat** (hard ceiling 15). Zero filler words, zero throat-clearing, natural contractions (`don't`, `you're`, `that's`, `can't`, `didn't`, `we're`, `it's`).
- **Strictly verbatim spoken words ONLY in `transcript`**:
  - NO speaker prefixes (`"Leo: ..."` forbidden—use `speakerId`).
  - NO parentheticals or brackets (`"(sighs)"`, `"[laughs]"` forbidden).
  - NO inline tags (`"<gasp>"`, `"*bonk*"` forbidden). Put vocal tone inside `deliveryStyle`.
- **Honor the user's custom prompt**: keep the requested setting, stakes, and characters mapped onto valid studio `roomType` and `props` enums—never override the prompt with a canned vault script.
- **Emit optional `hookBanner` (top-level)**: short ALL-CAPS premise pill (max `36` chars) shown during the first `2.2s` to lock scroll-stoppers before dialogue finishes.
- **Golden Premise Archetypes** (match whichever fits the user's custom prompt):
  - **Challenge (`hallway`)**: `hookBanner: "$100K SILENT HALLWAY"` — easy rule broken by a dimwit pressing the red alarm box *twice* to "win double."
  - **Food-Theft / Scam (`cafe`)**: `hookBanner: "$500 GOLDEN DONUT"` — missing collector snack, fake-refund loophole tips the cafe $500 instead, ending on dish duty.
  - **School / Test Heist (`classroom`)**: `hookBanner: "NO CHEATING ALLOWED"` — stolen master answer key signed in giant red marker and confessed over the school intercom.
  - **Vault / Heist (`hallway` / `street`)**: `hookBanner: "DON'T TOUCH IT"` — high-security prize guarded by a comically obvious warning label nobody reads.
- Emit valid optional beat fields: `sfxCue` (`vine_boom | record_scratch | pop | whoosh | boing | ding | bruh_buzz`), `dutchTiltDeg` (`-12..12`), and `narratorTag` (`boolean`).

## Evaluator Rubric

- Does Beat 1 establish absurd, concrete stakes in 0-2s (`narratorTag: true`)?
- Does the plot climb a crisp Rule-of-3 ladder with zero filler and `0.10-0.14s` breath-gap tempo?
- Do sarcastic narrator punch-ins contrast cleanly against deadpan trio comebacks?
- Does the final beat callback-flip Beat 1 with an `endingEffect` polaroid freeze?
- Are all `transcript` lines 6-14 words, contracted, and free of prefixes/stage directions?
