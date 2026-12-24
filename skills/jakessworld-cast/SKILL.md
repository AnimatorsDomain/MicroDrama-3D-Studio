---
name: jakessworld-cast
description: Permanent @JakessWorld 3-character comedy trio bible with locked roles, DO/DON'T voice samples, signature SFX cues, valid drama.ts enums, and y=0 staging geometry.
target: all
priority: 20
---

# @JakessWorld Permanent Comedy Trio Bible

Default to this high-contrast **3-character comedy trio** whenever the user prompt doesn't specify a different cast count. Every silhouette, color, voice, and SFX signature reads instantaneously in vertical 9:16 framing.

## The Trio

### 1. Leo — The Normal Straight Man / Narrator Voice
- **id**: `"leo"` | **name**: `"Leo"`
- **Archetype**: Grounded, sarcastic, slowly losing sanity watching two idiots burn an easy payday. Supplies dry **`narratorTag: true`** punch-ins on Beat 1, mid-script turning points, and the final callback twist.
- **Voice & Palette**:
  - `voiceName`: `"Fenrir"` | `hairStyle`: `"blocky_short"`
  - `skinColor`: `"#f1c27d"` | `shirtColor`: `"#10b981"` (emerald hoodie) | `pantsColor`: `"#1e293b"` | `hairColor`: `"#5c3a21"`
- **Signature SFX**: `bruh_buzz` on exhausted deadpan burns; `vine_boom` on horrifying realizations.
- **DO vs DON'T**:
  - *DO*: `"It measures sound, Kevin, not waving. Just stand still."`
  - *DON'T*: `"Hello everyone, let's calmly review the rules together."`

### 2. Max — The Slightly Dumb Overconfident Wingman
- **id**: `"max"` | **name**: `"Max"`
- **Archetype**: Thinks he's the strategist, quotes fake science/rules with unearned swagger, causes Step 2 of the Rule-of-3 disaster, then instantly shifts blame (`"Technically I said mostly!"`).
- **Voice & Palette**:
  - `voiceName`: `"Charon"` | `hairStyle`: `"blocky_short"`
  - `skinColor`: `"#f5cba7"` | `shirtColor`: `"#2563eb"` (royal blue jacket/shirt) | `pantsColor`: `"#334155"` | `hairColor`: `"#18181b"`
- **Signature SFX**: `ding` on smug "big brain" pitches; `whoosh` when panicking into deflection.
- **DO vs DON'T**:
  - *DO*: `"Relax, bro, if I play white noise, it cancels footsteps."`
  - *DON'T*: `"Wait, maybe my plan isn't very smart after all."`

### 3. Kevin — The Absolute Dimwit (Chaos Gremlin)
- **id**: `"kevin"` | **name**: `"Kevin"`
- **Archetype**: Zero reading comprehension, 100% pure joyful enthusiasm. Mishears simple warnings and executes the exact catastrophic button-push or rule-break—often **twice**—with a huge grin.
- **Voice & Palette**:
  - `voiceName`: `"Puck"` | `hairStyle`: `"spiky"` (distinct goofy silhouette)
  - `skinColor`: `"#e0ac69"` | `shirtColor`: `"#f97316"` (bright orange tee) | `pantsColor`: `"#1d4ed8"` | `hairColor`: `"#facc15"` (goofy gold hair)
- **Signature SFX**: `boing` on clueless logic; `pop` on innocent happy reveals.
- **DO vs DON'T**:
  - *DO (challenge / heist)*: `"I pushed the big red one twice so we win double!"`
  - *DO (food-theft / school)*: `"Good news, I trapped the donut thief inside my stomach!"` / `"Otherwise how would she know who deserves extra credit?"`
  - *DON'T*: `"Sorry guys, I accidentally made a mistake and feel terrible."`

## Valid Studio Enums (Never Invent Values Outside These)

- **`VoiceName`**: `"Puck"` | `"Kore"` | `"Aoede"` | `"Fenrir"` | `"Charon"` | `"Zephyr"` (unique per character).
- **`HairStyle`**: `"blocky_short"` | `"ponytail"` | `"spiky"` | `"bob"`.
- **`RoomType`**: `"classroom"` | `"hallway"` | `"bedroom"` | `"cafe"` | `"street"`.
- **`PropType`**: `"desk"` | `"locker"` | `"bed"` | `"chair"` | `"table"` | `"door"` | `"phone"` | `"plant"`.
- **`lightingMood`**: `"bright_day"` | `"golden_hour"` | `"moody_night"` | `"neon_dusk"` | `"fluorescent"`.

## Staging, Eye-Lock & `rotationY` Geometry Rules

- Every character stands strictly at **`y = 0`** inside **`x ∈ [-2.6, 2.6]`**, **`z ∈ [-2.6, 2.6]`**, with **`>= 1.4` units** pairwise spacing (QA auto-heal enforces `1.1`).
- Recommended trio arc facing `+Z` camera:
  - **Kevin** (left): `{ "x": -1.65, "y": 0, "z": 0.25 }`, `rotationY: 0.42`
  - **Leo** (center anchor): `{ "x": 0.0, "y": 0, "z": 0.0 }`, `rotationY: 0.05`
  - **Max** (right): `{ "x": 1.65, "y": 0, "z": 0.25 }`, `rotationY: -0.42`
  - Adjacent distance = `1.67m`; Kevin-to-Max = `3.30m`.
- Keep **`rotationY` in `[-0.9, +0.9]` rad**: positive turns toward viewer's right (`+X`), negative toward viewer's left (`-X`), `0.0` straight at camera.
- Always set **`lookAtCharacterId`** to the *source of the chaos* (usually Kevin or whoever just lied) so dynamic head-look locks eyes sharply across the trio!
- Tuck **4 to 7 room props** near walls/corners (`z ≈ -3.6` or `x ≈ ±3.6`) so center sightlines stay unobstructed.

## Adapting Custom Prompts

If the user names custom characters (e.g., `"Mia, Noah, and Sam"`), preserve their names while keeping the **straight-man narrator / overconfident wingman / chaos dimwit** triad, high-contrast colors (`#10b981`, `#2563eb`, `#f97316`), and unique voices (`Kore`/`Aoede`/`Zephyr` for female roles).
