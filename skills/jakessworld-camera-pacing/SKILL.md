---
name: jakessworld-camera-pacing
description: Snappy vertical 9:16 shot cadence, reaction cut alternation, dramatic zooms, and strict camera offset safety bounds matching MicroDrama 3D Studio.
target: all
priority: 40
---

# @JakessWorld Camera & Pacing Rules (9:16 Vertical)

Comedy dies when the camera sits still. Cut briskly every 1.8-3.6 seconds, alternate wide anchors with tight reaction pushes, and obey every offset safety bound so hands, torsos, and room edges stay cleanly framed.

## Camera Offset Safety Bounds (CRITICAL)

Every `camera.startOffset` and `camera.endOffset` is **relative to `targetCharacterId`**. The studio's `qaAutoHeal.ts` clamps cameras inside `x ∈ [-4.4, 4.4]`, `y ∈ [1.25, 2.95]`, `z ∈ [-4.2, 6.1]` and enforces planar distance minimums (`wide >= 4.1`, `medium / over_the_shoulder >= 2.75`, `closeup / dramatic_zoom >= 2.35`).

| `shotType` | Safe `startOffset` Range | Safe `endOffset` Range | Purpose |
|---|---|---|---|
| `wide` | `x: -0.35..+0.45`, `y: 1.85..1.98`, `z: +4.8..+5.4` | `x: -0.25..+0.25`, `y: 1.80..1.92`, `z: +4.65..+5.1` | Beat 1 trio establisher, chaos group shots, final shock-freeze base frame |
| `medium` | `x: -0.55..+0.55`, `y: 1.58..1.66`, `z: +2.95..+3.5` | `x: -0.30..+0.30`, `y: 1.54..1.62`, `z: +2.85..+3.25` | Fast banter, `shrug` / `celebrate` / `wave` full-arm gestures |
| `over_the_shoulder` | `x: ±0.75..±1.05`, `y: 1.60..1.68`, `z: +2.9..+3.4` | `x: ±0.55..±0.85`, `y: 1.56..1.64`, `z: +2.75..+3.1` | Accusation, betrayal setup, tension between two characters |
| `closeup` | `x: -0.25..+0.25`, `y: 1.52..1.58`, `z: +2.55..+2.85` | `x: -0.10..+0.12`, `y: 1.50..1.56`, `z: +2.45..+2.65` | Deadpan, `dumb`, `wink`, `smug` reaction punchlines |
| `dramatic_zoom` | `x: -0.22..+0.22`, `y: 1.58..1.64`, `z: +3.55..+4.15` | `x: -0.08..+0.08`, `y: 1.52..1.56`, `z: +2.45..+2.60` | Escalating disaster, twist reveal, punch-in shock hit |

**Hard Rule**: **NEVER set `z < 2.4`** on any `closeup` or `dramatic_zoom` (start or end). Tighter values crop out expressive arms/hands (`hands_on_head`, `facepalm`, `pointing`) and break Roblox-style vertical framing.

## Signature 12-Beat Vertical Shot Cadence

1. **Beat 1 (`wide`)**: Target center character (`leo`) so all 3 characters, silhouettes, and room stakes read immediately in frame 1.
2. **Beats 2-4 (Reaction Alternation)**: Never hold the exact same `shotType` + `targetCharacterId` across two consecutive beats. Cut `closeup` / `medium` (`max`) -> `over_the_shoulder` (`kevin`) -> `closeup` (`leo` deadpan!).
3. **Beats 5-7 (Escalation Push)**: Mix one `wide` reset (showing everyone's spatial chaos together) with crisp `medium` gesture beats for `wave`, `think`, and `celebrate`.
4. **Beats 8-10 (Whip / Dramatic Zooms)**: Use `dramatic_zoom` pulling rapidly from `z ≈ 3.7` to `z ≈ 2.45` on the exact catastrophic confession and the straight-man meltdown.
5. **Beat 11 (Pre-Twist Beat)**: Tight `closeup` or `over_the_shoulder` reaction right before the rug pull.
6. **Beat 12 (Final Shock-Freeze Beat)**: `wide` (framing the entire stunned trio!) or `dramatic_zoom` holding steady (`z: 4.9 -> 4.65` for `wide`, or `z: 3.4 -> 2.75` for `dramatic_zoom` — leave edge space!) so the `grayscale_shock_collage` polaroid cutouts pop cleanly around the vertical edges without burying the characters.

## Camera Polish Checklist

- Keep camera always in the **`+Z` front hemisphere** (`z > 0`) facing characters whose `rotationY` is in `[-0.9, +0.9]`.
- For `x` offsets on left/right side characters, nudge slightly toward stage center (`x: 0.15..0.3` for left char, `x: -0.15..-0.3` for right char) so the shot doesn't clip near side walls (`±4.4`).
- Make `startOffset` and `endOffset` noticeably different (gentle drift on `wide`/`medium`, aggressive push on `dramatic_zoom`) so every shot feels alive even at 30/60 FPS.
- Remember the evaluator scores shot variety: aim to use **at least 4 of the 5 `shotType` values** (`wide`, `medium`, `closeup`, `over_the_shoulder`, `dramatic_zoom`) in every blueprint.
