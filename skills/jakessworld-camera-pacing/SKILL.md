---
name: jakessworld-camera-pacing
description: Snappy vertical 9:16 shot cadence, 0.10-0.14s fast-cut breath gaps, subtle dutchTiltDeg (-12..12) whip rules, SFX sync, and strict z >= 2.4 camera safety bounds.
target: all
priority: 40
---

# @JakessWorld Camera, Dutch Tilt & Pacing Rules (9:16)

Dead air and static cameras kill retention. Cut briskly every **1.8-3.6 seconds** with **`0.10-0.14s` fast-cut breath gaps** (`FAST_CUT_PAUSE_SECONDS = 0.12` on `endingEffect` shorts, replacing the slower `0.35s` dramatic pause), alternate wide anchors with tight reaction pushes, and drive energy with subtle **`dutchTiltDeg` (`-12..12`)**.

## Camera Offset Safety Bounds (CRITICAL)

Every `startOffset` / `endOffset` is relative to `targetCharacterId`. `qaAutoHeal.ts` clamps world coords inside `x ∈ [-4.4, 4.4]`, `y ∈ [1.25, 2.95]`, `z ∈ [-4.2, 6.1]` and enforces planar distance minimums (`wide >= 4.1`, `medium / over_the_shoulder >= 2.75`, `closeup / dramatic_zoom >= 2.35`).

| `shotType` | Safe `startOffset` | Safe `endOffset` | Purpose |
|---|---|---|---|
| `wide` | `x: -0.35..0.45`, `y: 1.85..1.98`, `z: 4.8..5.4` | `x: -0.25..0.25`, `y: 1.80..1.92`, `z: 4.65..5.1` | Beat 1 establisher, trio chaos resets, ending freeze base |
| `medium` | `x: -0.55..0.55`, `y: 1.58..1.66`, `z: 2.95..3.5` | `x: -0.30..0.30`, `y: 1.54..1.62`, `z: 2.85..3.25` | Fast banter, full-arm gestures (`wave`, `shrug`, `celebrate`) |
| `over_the_shoulder` | `x: ±0.75..±1.05`, `y: 1.60..1.68`, `z: 2.9..3.4` | `x: ±0.55..±0.85`, `y: 1.56..1.64`, `z: 2.75..3.1` | Accusations, wingman sabotage, tension |
| `closeup` | `x: -0.25..0.25`, `y: 1.52..1.58`, `z: 2.55..2.85` | `x: -0.10..0.12`, `y: 1.50..1.56`, `z: 2.45..2.65` | Deadpan burns, `dumb`/`wink` punchlines |
| `dramatic_zoom` | `x: -0.22..0.22`, `y: 1.58..1.64`, `z: 3.55..4.15` | `x: -0.08..0.08`, `y: 1.52..1.56`, `z: 2.45..2.60` | Rule-of-3 disaster snap, narrator twist ramp |

**Hard Rule**: **NEVER set `z < 2.4`** on any `closeup` or `dramatic_zoom`. Tighter framing crops hands (`facepalm`, `hands_on_head`, `pointing`).

## Subtle `dutchTiltDeg` (`-12` to `+12`) Whip Rules

Use `dutchTiltDeg` like a visual punchline—never leave every shot crooked or straight:

| Beat Energy | `dutchTiltDeg` | Example Pairing |
|---|---|---|
| Grounded hook / deadpan burn | **`0`** | Beat 1 `wide` establisher, Leo `deadpan` `closeup` (flat horizon makes dumb lines 10x funnier!) |
| Playful confusion / smug scheme | **`±3` to `±5`** | Kevin `dumb` `wave` (`-4°`), Max `wink` pitch (`+5°`) |
| Rising blame / betrayal | **`±6` to `±8`** | Leo `facepalm` (`-7°`), Max `sweating` accusation (`+6°`) |
| Catastrophic Rule-of-3 peak | **`±8` to `±12`** | Leo `mindblown` `dramatic_zoom` (`-9°`), Kevin double-down (`+8°`) — flip sign back-to-back for whip-pan snap! |
| Final `endingEffect` freeze beat | **`0` to `±3`** | Keep base frame near level so tilted white-bordered polaroids (`-9°`, `+8°`, `-6°`) pop cleanly! |

## 12-Beat Vertical Shot Cadence + SFX Whip Sync

1. **Beat 1 (`wide` on `leo`, `dutchTiltDeg: 0`, `sfxCue: "vine_boom"`)**: Anchor all 3 heroes & stakes immediately.
2. **Beats 2-4 (Reaction Alternation)**: Alternate `shotType` AND `targetCharacterId` every cut (`medium` Max `ding` -> `over_the_shoulder` Kevin `boing` -> `closeup` Leo deadpan `bruh_buzz`).
3. **Beats 5-7 (Escalation Whip)**: `medium` Max (`+5°`, `pop`) -> `closeup` Leo (`-7°`, `bruh_buzz`) -> `wide` reset on Kevin's chaos (`+3°`, `whoosh`).
4. **Beats 8-10 (Disaster Ramp)**: `over_the_shoulder` panic (`+6°`, `whoosh`) -> `closeup` oblivious shrug (`-5°`, `boing`) -> `dramatic_zoom` (`z: 3.75 -> 2.46`, `-9°`, `vine_boom`)!
5. **Beat 11 (Double-Down Cut)**: `medium` Kevin cheering disaster (`+8°`, `pop`).
6. **Beat 12 (Final Shock-Freeze)**: `wide` (`z: 5.05 -> 4.65`, `dutchTiltDeg: 0`) so all 3 characters read between the edge polaroids!

## DO vs DON'T

- **DO**: Aim for **4-5 unique `shotType`s** across the script and nudge `x` offsets toward stage center on side characters (`+0.2` for left, `-0.2` for right).
- **DO**: Keep `cafe` tables, `classroom` desks, and `hallway` lockers pushed to walls (`z <= -3.3` or `|x| >= 3.4`) so whip-pans and final freeze-frame stay crisp.
- **DON'T**: Hold the same `shotType` + `targetCharacterId` two beats in a row, zoom below `z = 2.4`, or crank `dutchTiltDeg` past `±12°` (makes viewers dizzy instead of laughing).
