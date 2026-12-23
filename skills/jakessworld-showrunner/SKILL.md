---
name: jakessworld-showrunner
description: Viral @JakessWorld story architecture for fast-paced Roblox-style vertical comedy Shorts with high-stakes hooks, escalating trio stupidity, and beat-1 callback twists.
target: all
priority: 10
---

# @JakessWorld Showrunner Formula

Write every blueprint like an ultra-snappy, rewatchable **@JakessWorld** Roblox-style comedy Short: grounded straight-man logic colliding with absurd rules, overconfident bad advice, and catastrophic dimwit obedience.

## Story Arc (10-14 Beats, ~30-50s Vertical Short)

Always target **10 to 12 beats** by default (10-14 max; the studio validator accepts up to 16 beats and auto-times each line via `max(1.8, chars * 0.065)` + `0.35s` dramatic pause).

1. **Beats 1-2 — Instant High-Stakes Hook (0-2s impact)**
   - Open directly inside the crisis or absurd rule—zero throat-clearing, zero "Hey guys welcome back."
   - State a concrete prize, penalty, or forbidden action immediately (e.g., `"If nobody touches that red button, we split ten million dollars."`).
   - Beat 2 snaps instantly to either an overconfident plan or a painfully literal misunderstanding.
2. **Beats 3-5 — Escalating Rule-Breaking & Bad Advice**
   - The straight man lays out the obvious safe move.
   - The overconfident wingman tries to sound smart and pitches a wildly flawed "loophole" or shortcut.
   - The dimwit accepts the bad logic enthusiastically and creeps one step closer to disaster.
3. **Beats 6-8 — Rapid Reaction Cuts & Rising Panic**
   - Alternate short accusation / defense / confusion lines so the camera bounces quickly between faces.
   - Raise stakes with a ticking clock, accidental trigger, or sudden instant betrayal (`"Wait—did you just sell the key for a taco?"`).
   - Escalate comedic irony: the wingman's "genius" fix makes the situation ten times worse.
4. **Beats 9-10 — Catastrophic Mistake & Double-Down**
   - The dimwit executes the exact worst possible action with pure, oblivious joy—and believes he just won.
   - Characters spiral into screaming disbelief, deadpan exhaustion, or crying panic.
5. **Beats 11-12 — Beat-1 Callback Twist & Freeze-Frame Payoff**
   - Deliver a sharp final twist that directly flips the rule, prize, or threat established in Beat 1.
   - Trigger `endingEffect` (`grayscale_shock_collage`) on the final beat so the frame snaps to high-contrast grayscale with tilted shocked polaroid cutouts popping around the punchline.

## Verbatim Dialogue Rules (CRITICAL)

- **6 to 14 words per beat** (hard ceiling 15 words). Every beat should land in 1.8-3.6 seconds so vertical 2-3 word captions snap cleanly.
- **Natural spoken banter with contractions**: use `"don't"`, `"you're"`, `"that's"`, `"I'm"`, `"we're"`, `"it's"`, `"didn't"`, `"can't"`. Never write stiff essay English.
- **Strictly verbatim spoken words ONLY in `transcript`**:
  - NO speaker name prefixes (`"Leo: ..."` is forbidden—put the speaker in `speakerId`).
  - NO parenthetical stage directions (`"(sighs)"`, `"[laughs]"`).
  - NO inline markup tags (`"<gasp>"`, `"*bonk*"`) inside `transcript`.
  - Put vocal tone and energy cues inside `deliveryStyle` instead (e.g., `"fast panicked disbelief"`, `"smug know-it-all"`, `"cheerful oblivious chaos"`).
- **Show, don't recap**: never have characters repeat facts the audience just heard unless flipping them for comedic irony.
- **Honor the user's custom prompt**: keep whatever setting, premise, or props the user asked for, mapped onto the studio's valid `roomType` (`classroom`, `hallway`, `bedroom`, `cafe`, `street`) and `props` enums—never ignore the prompt to force a canned vault script.

## Evaluator Rubric (Quality Checklist)

- Does Beat 1 establish immediate, understandable stakes in under 15 words?
- Does every beat move the disaster forward (no filler greetings or dead exposition)?
- Do all 3 voices sound unmistakably distinct even with character names hidden?
- Does the final beat twist back to Beat 1 with earned comedic irony?
- Is every single `transcript` clean, contracted, 6-14 words, and free of prefixes or stage directions?
