---
name: jakessworld-grayscale-ending
description: Signature @JakessWorld Rec.709 grayscale freeze-frame ending with 2-frame white flash, radial speedlines, pulsing vignette, shake hit, and polaroid quip caption tags.
target: all
priority: 50
---

# @JakessWorld Grayscale Shock-Collage Ending

Every @JakessWorld comedy Short ends with an unmistakable punctuation slam: on the final twist line (`triggerBeatIndex = beats.length - 1`), the stage fires a **2-frame bright white flash**, converts to **high-contrast Rec.709 grayscale**, blasts **monochrome radial speedlines**, tightens a **pulsing dark vignette**, shakes on impact, and pops **2 to 3 tilted full-color polaroid cutouts** stamped with punchy **1-2 word quip `caption` tags**.

## Visual & Impact Spec

1. **2-Frame White Flash Hit (`elapsed < 0.08s`)**: Brief exposure pop straight off the cut so the freeze feels like a camera shutter slamming shut.
2. **Rec.709 High-Contrast Grayscale**: `L = 0.2126 * R + 0.7152 * G + 0.0722 * B`, **`contrast: 1.38`** (keeps dark walls crisp and shirts bold while full-color polaroids pop over the top).
3. **Monochrome Radial Speedlines + Pulsing Vignette**: Dynamic anime/meme zoom lines radiating from center behind the polaroids; **`vignette: 0.66`** gently pulsing to lock focus onto the final shock expression.
4. **Micro Camera-Shake Hit + Slow Push-In**: **`shakePx: 14`** decaying rapidly across the first **~0.20-0.24s**, synced with `record_scratch` (`+0.00s`) -> `vine_boom` (`+0.06s`).
5. **Tilted Full-Color Polaroids + Quip `caption` Tags**
   - Include **2 to 3 cards** (3 ideal for Leo / Max / Kevin), staggered elastically via `appearOffsetSec`: **`0.06`**, **`0.22`**, **`0.38`** (each auto-paired with a cartoon `pop`!).
   - Alternate tilts (`-9°`, `+8°`, `-6°`) and keep `scale` in `0.92-1.05`.
   - **NEW `caption` field** (optional string, uppercase trimmed, **max 18 chars**): stamps a hilarious **1-2 word quip** in the polaroid chin (falling back to character name when omitted).

## Best Polaroid Quip `caption` Examples (DO vs DON'T)

| Character Role | Best Expression | DO (1-2 Words, ALL CAPS) | DON'T (Too Long / Boring) |
|---|---|---|---|
| **Victim (Leo)** | `cry` / `shocked` | `"BRO..."`, `"OH NO"`, `"MY CASH!"`, `"NOT AGAIN"` | `"I can't believe he did that!"` |
| **Wingman (Max)** | `mindblown` / `sweating` | `"NO WAY"`, `"CAUGHT!"`, `"MY BAD?"`, `"WAIT WHAT"` | `"Max looking surprised"` |
| **Dimwit (Kevin)** | `dumb` / `wink` / `laugh` | `"HUH?!"`, `"WHO, ME?"`, `"YUM!"`, `"WE WON!"` | `"Kevin doesn't understand"` |

## Safe Vertical Edge Layout (Caption Clearance!)

Valid `position` values: `"top_left"` | `"top_right"` | `"mid_left"` | `"mid_right"` | `"bottom_left"` | `"bottom_right"`.

Recommended 3-card layout keeping the center subject **and** bottom 20% caption zone 100% unobstructed:
- Victim (`leo`, `cry`, `"BRO..."`): `"top_left"`, `tiltDeg: -9`, `scale: 1.0`, `appearOffsetSec: 0.06`
- Wingman (`max`, `mindblown`, `"NO WAY"`): `"top_right"`, `tiltDeg: 8`, `scale: 0.98`, `appearOffsetSec: 0.22`
- Dimwit (`kevin`, `dumb`, `"HUH?!"`): `"mid_right"`, `tiltDeg: -6`, `scale: 0.95`, `appearOffsetSec: 0.38`

## Exact `endingEffect` JSON Shape

```json
{
  "endingEffect": {
    "type": "grayscale_shock_collage",
    "triggerBeatIndex": 11,
    "contrast": 1.38,
    "vignette": 0.66,
    "shakePx": 14,
    "reactionCards": [
      {
        "characterId": "leo",
        "expression": "cry",
        "caption": "BRO...",
        "position": "top_left",
        "scale": 1.0,
        "tiltDeg": -9,
        "appearOffsetSec": 0.06
      },
      {
        "characterId": "max",
        "expression": "mindblown",
        "caption": "NO WAY",
        "position": "top_right",
        "scale": 0.98,
        "tiltDeg": 8,
        "appearOffsetSec": 0.22
      },
      {
        "characterId": "kevin",
        "expression": "dumb",
        "caption": "HUH?!",
        "position": "mid_right",
        "scale": 0.95,
        "tiltDeg": -6,
        "appearOffsetSec": 0.38
      }
    ]
  }
}
```

## Ending Audio & Validation Rules

- **Ending SFX stack** (emitted automatically by `buildSfxTimeline` when `endingEffect` is present—avoid duplicating `vine_boom` via `beat.sfxCue` on the final beat!): `record_scratch` at `+0.00s`, `vine_boom` at `+0.06s`, and `pop` at each card's `appearOffsetSec`.
- `triggerBeatIndex` MUST equal `beats.length - 1` in standard @JakessWorld scripts.
- Every `reactionCards[i].characterId` MUST match an existing `characters[j].id`, and `expression` MUST be a valid `ExpressionType`.
- Validator clamps (`blueprintValidator.ts`): `contrast` in `[0.8, 2.2]` (default `1.38`), `vignette` in `[0, 1]` (default `0.65`), `shakePx` in `[0, 32]` (default `12`), `reactionCards` max `6` (expression fallback `shocked`), `scale` in `[0.4, 1.8]` (default `1.0`), `tiltDeg` in `[-35, 35]` (default `0`), `appearOffsetSec` in `[0, 5]` (default `0`), and `caption` trimmed uppercase max `18` chars.
