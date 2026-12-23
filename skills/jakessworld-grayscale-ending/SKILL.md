---
name: jakessworld-grayscale-ending
description: Signature @JakessWorld Rec.709 grayscale freeze-frame ending with radial vignette, micro shake hit, and 2-3 tilted polaroid shocked character cutouts.
target: all
priority: 50
---

# @JakessWorld Grayscale Shock-Collage Ending

Every @JakessWorld comedy Short ends with an unmistakable punctuation mark: the final twist line snaps the entire 3D frame into **high-contrast Rec.709 grayscale**, fires a crisp **micro camera-shake hit**, darkens the edges with a **radial vignette**, and pops **2 to 3 tilted white-bordered polaroid cutouts** of the shocked trio around the vertical edges.

## Visual Specification

1. **Grayscale Conversion (Rec.709 High-Contrast)**
   - Formula: `L = 0.2126 * R + 0.7152 * G + 0.0722 * B`
   - Boost contrast cleanly with **`contrast: 1.38`** (recommended range `1.20` to `1.60`) so bright Roblox shirts/faces separate boldly against shadowed walls while polaroid cutouts stay vivid **full color** on top!
2. **Radial Vignette**
   - **`vignette: 0.66`** (recommended range `0.40` to `0.85`): smooth dark falloff toward the four corners so viewer focus locks onto the center freeze-frame and popping polaroids.
3. **Micro Camera-Shake Hit + Slow Push-In**
   - **`shakePx: 14`** (recommended range `6` to `24`): decaying high-frequency offset burst during the first **~0.20s** of the ending beat, simulating a Vine-boom / record-scratch impact.
   - Pair with a subtle slow push-in zoom so the ending breathes rather than looking like a broken video player.
4. **Tilted White-Bordered Polaroid Reaction Cutouts**
   - Include **2 to 3 cards** (3 cards ideal for the full trio!).
   - Each card uses a square character headshot rendered in **full color** in the specified `expression` (typically `cry`, `mindblown`, `dumb`, or `shocked`), framed in a thick white polaroid border with a thicker bottom chin displaying the character's name.
   - **Elastic pop-in stagger**: offset `appearOffsetSec` across cards so they hit like punchline drums (`0.06`, `0.22`, `0.38` seconds after `triggerBeatIndex` starts).
   - **Playful tilt**: alternate negative/positive `tiltDeg` (`-10` to `+10` degrees; hard range `-18` to `+18`) so the collage feels handmade and kinetic.
   - **Scale**: `0.90` to `1.08` so faces read instantly on phones without covering the central frozen character or bottom captions.

## Edge Slot Layout (Safe Clearance for Captions & Center Subject)

Valid `position` values: `"top_left"` | `"top_right"` | `"mid_left"` | `"mid_right"` | `"bottom_left"` | `"bottom_right"`.

Recommended **3-card vertical 9:16 layout** (keeps the center character clear AND reserves the bottom ~20% caption band clear!):
- Card 1 (victim, e.g. `leo` with `cry`): `"top_left"`, `tiltDeg: -9`, `scale: 1.0`, `appearOffsetSec: 0.06`
- Card 2 (wingman, e.g. `max` with `mindblown`): `"top_right"`, `tiltDeg: 8`, `scale: 0.98`, `appearOffsetSec: 0.22`
- Card 3 (dimwit culprit, e.g. `kevin` with `dumb`): `"mid_right"` (or `"mid_left"` / `"bottom_left"` above caption band), `tiltDeg: -6`, `scale: 0.95`, `appearOffsetSec: 0.38`

> **Caption Clearance Rule**: Avoid placing all cards in `bottom_left` / `bottom_right` simultaneously; prefer `top_left`, `top_right`, and one `mid_*` slot so 2-3 word uppercase captions stay 100% readable along the bottom safe zone.

## Exact `endingEffect` JSON Shape

Attach this optional object at the top level of the `MicroDramaBlueprint` JSON:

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
        "position": "top_left",
        "scale": 1.0,
        "tiltDeg": -9,
        "appearOffsetSec": 0.06
      },
      {
        "characterId": "max",
        "expression": "mindblown",
        "position": "top_right",
        "scale": 0.98,
        "tiltDeg": 8,
        "appearOffsetSec": 0.22
      },
      {
        "characterId": "kevin",
        "expression": "dumb",
        "position": "mid_right",
        "scale": 0.95,
        "tiltDeg": -6,
        "appearOffsetSec": 0.38
      }
    ]
  }
}
```

## Validation Rules

- `triggerBeatIndex` MUST equal the **final beat's index** (`beats.length - 1`) in standard @JakessWorld scripts.
- Every `reactionCards[i].characterId` MUST match an existing `characters[j].id`.
- Every `reactionCards[i].expression` MUST be a valid `ExpressionType` (best choices: `cry`, `mindblown`, `dumb`, `shocked`, `laugh`, `wink`).
- Validator clamps (`blueprintValidator.ts`): `contrast` in `[0.8, 2.2]` (default `1.38`), `vignette` in `[0, 1]` (default `0.65`), `shakePx` in `[0, 32]` (default `12`), `reactionCards` max `6` (expression fallback `shocked`), `scale` in `[0.4, 1.8]` (default `1.0`), `tiltDeg` in `[-35, 35]` (default `0`), and `appearOffsetSec` in `[0, 5]` (default `0`).
