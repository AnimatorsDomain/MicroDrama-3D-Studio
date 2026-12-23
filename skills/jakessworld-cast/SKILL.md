---
name: jakessworld-cast
description: Permanent @JakessWorld 3-character comedy trio bible with locked archetypes, valid drama.ts colors/hairStyle enums, voice slots, and safe y=0 staging geometry.
target: all
priority: 20
---

# @JakessWorld Permanent Comedy Trio Bible

Default to this high-contrast **3-character comedy trio** whenever the user prompt doesn't specify a different cast count. Keep silhouettes, shirt colors, voices, and comic roles immediately readable in a vertical 9:16 frame.

## The Trio

### 1. Leo — The Normal Straight Man (Narrator Voice)
- **id**: `"leo"` | **name**: `"Leo"`
- **Archetype**: Grounded, sharp, sarcastic, slowly losing his mind watching two idiots ruin an easy win. Doubles as the narrator voice for rules in Beat 1 and the twist line in the final beat.
- **Speech pattern**: Crisp, realistic, exasperated. Short rhetorical questions (`"Are you actually serious right now?"`), deadpan pauses, direct rule reminders.
- **Palette & Hair (valid hex + `HairStyle` enum)**:
  - `skinColor`: `"#f1c27d"`
  - `shirtColor`: `"#10b981"` (emerald hoodie green)
  - `pantsColor`: `"#1e293b"` (dark slate)
  - `hairColor`: `"#5c3a21"` (neat brown)
  - `hairStyle`: `"blocky_short"`
- **Voice Slot (`VoiceName`)**: `"Fenrir"` (grounded male narrator/straight-man energy; alternates: `"Puck"` or `"Charon"` if customized, never duplicating cast mates).

### 2. Max — The Slightly Dumb Overconfident Wingman
- **id**: `"max"` | **name**: `"Max"`
- **Archetype**: Thinks he's the smartest guy in the room, quotes fake math/rules with total confidence, and turns every tiny problem into a catastrophe by "fixing" it.
- **Speech pattern**: Cocky certainty, buzzwords used wrong (`"Relax, technically it's free"`), immediate deflection when caught (`"Hey, I said mostly!"`).
- **Palette & Hair (valid hex + `HairStyle` enum)**:
  - `skinColor`: `"#f5cba7"`
  - `shirtColor`: `"#2563eb"` (royal blue jacket/shirt)
  - `pantsColor`: `"#334155"` (charcoal)
  - `hairColor`: `"#18181b"` (jet dark)
  - `hairStyle`: `"blocky_short"` (clean contrast against Leo's emerald/brown and Kevin's spiky orange!)
- **Voice Slot (`VoiceName`)**: `"Charon"` (confident, slightly deeper smug wingman tone).

### 3. Kevin — The Absolute Dimwit (Chaos Gremlin)
- **id**: `"kevin"` | **name**: `"Kevin"`
- **Archetype**: Zero survival instinct, zero reading comprehension, 100% pure joyful enthusiasm. Mishears basic rules and performs the exact catastrophic action with a proud smile.
- **Speech pattern**: Literal, bouncy, proudly oblivious (`"Ooh, shiny!"`, `"Don't worry, I pressed it twice!"`, `"Wait, was that bad?"`).
- **Palette & Hair (valid hex + `HairStyle` enum)**:
  - `skinColor`: `"#e0ac69"`
  - `shirtColor`: `"#f97316"` (bright orange hero tee — pops against blue & emerald!)
  - `pantsColor`: `"#1d4ed8"` (classic bright denim)
  - `hairColor`: `"#facc15"` (bright goofy gold/yellow, or `"#b45309"` warm amber)
  - `hairStyle`: `"spiky"` (distinct goofy chaos silhouette)
- **Voice Slot (`VoiceName`)**: `"Puck"` (high-energy playful gremlin delivery).

## Valid Studio Enums (Never Invent Values Outside These)

- **`VoiceName`**: `"Puck"` | `"Kore"` | `"Aoede"` | `"Fenrir"` | `"Charon"` | `"Zephyr"` (every character MUST have a unique `voiceName`).
- **`HairStyle`**: `"blocky_short"` | `"ponytail"` | `"spiky"` | `"bob"`.
- **`RoomType`**: `"classroom"` | `"hallway"` | `"bedroom"` | `"cafe"` | `"street"`.
- **`PropType`**: `"desk"` | `"locker"` | `"bed"` | `"chair"` | `"table"` | `"door"` | `"phone"` | `"plant"`.
- **`lightingMood`**: `"bright_day"` | `"golden_hour"` | `"moody_night"` | `"neon_dusk"` | `"fluorescent"`.

## Staging & `rotationY` Geometry Rules (CRITICAL)

- Every character stands strictly at **`y = 0`** within **`x ∈ [-2.6, 2.6]`** and **`z ∈ [-2.6, 2.6]`**.
- Minimum pairwise spacing between any two characters: **`>= 1.4` units** (QA auto-heal enforces `1.1`, blueprint target is `>= 1.4` so arms waving/celebrating never clip neighbors).
- Recommended trio arc facing the `+Z` camera:
  - **Kevin** (left): `{ "x": -1.65, "y": 0, "z": 0.25 }`, `rotationY: 0.42`
  - **Leo** (center anchor): `{ "x": 0.0, "y": 0, "z": 0.0 }`, `rotationY: 0.05`
  - **Max** (right): `{ "x": 1.65, "y": 0, "z": 0.25 }`, `rotationY: -0.42`
  - Adjacent distance = `1.67` units; Kevin-to-Max = `3.30` units.
- **`rotationY` sign rule**: Keep all characters between **`-0.9` and `+0.9` rad** so faces always read toward the `+Z` camera:
  - Positive `rotationY` angles character slightly toward viewer's right (`+X`).
  - Negative `rotationY` angles character slightly toward viewer's left (`-X`).
  - `0.0` faces straight into the `+Z` camera lens.
- Keep **4 to 7 room props** tucked near walls/corners (`z ≈ -3.6` or `x ≈ ±3.6`) so center stage and camera sightlines stay 100% clear.

## Adapting Custom Prompts

If the user specifies custom character names (e.g., `"Mia and Noah"` or `"a teacher and two students"`), keep the user's names while mapping them cleanly onto the same **straight-man / overconfident wingman / chaos dimwit** dynamic and distinct color triad (`#10b981`, `#2563eb`, `#f97316`). Use `"Kore"`, `"Aoede"`, or `"Zephyr"` for female cast slots while keeping every voice unique.
