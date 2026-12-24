---
name: jakessworld-captions-audio
description: Active-word semantic 2-3 word pop-in captions, NARRATOR badge, ElevenLabs fast voice locking, and all 7 procedural comedy SFX cues.
target: blueprint
priority: 60
---

# @JakessWorld Captions, Voice Locking & Procedural SFX

Sharp subtitles and sample-accurate comedy SFX sell the punchline on phones whether users watch loud or half-muted.

## 2-3 Word Active-Word Semantic Pop-In Captions

`getActiveCaptionChunkState()` in `src/engine/captionChunks.ts` splits each beat into crisp **2-3 word uppercase chunks** (splitting 4-word tails as `2 + 2`, stripping `<tags>` and speaker prefixes) with a spring bounce (`1.15 -> 1.0` on `chunkAgeSec`), thick dark ink stroke, and **active-word semantic color highlights**:

| Highlight Kind | Color | Example Trigger Words |
|---|---|---|
| `panic` | `#ff4d4d` (red) | `STOP`, `RUN`, `ALARM`, `FIRE`, `NO`, `DEAD`, `RUINED`, `DON'T` |
| `money` | `#4ade80` (lime) | `DOLLARS`, `GRAND`, `CASH`, `MILLION`, `RICH`, `WIN`, `DOUBLE`, `FREE` |
| `emphasis` | `#fde047` (yellow) | `WAIT`, `NEVER`, `ACTUALLY`, `TWICE`, `WORST`, `EXACT`, `STILL` |
| `normal` | `#ffffff` (white) | Connecting words (still bold uppercase with thick dark stroke) |

- When **`narratorTag: true`**, the overlay displays a compact **`NARRATOR`** pill badge above the caption (switching to the character's name pill on direct banter).
- **Writing tip**: target **6, 8, 9, 10, 11, 12, or 14 words** and place a punchy `money`, `panic`, or `emphasis` keyword near the end of the line so the active-word flash lands right on the cut!

## Speaker Color Palette

| Speaker | Highlight Hex / RGB | Role |
|---|---|---|
| **Leo** | `#6eff96` / `[110, 255, 150]` | Emerald straight-man / narrator |
| **Max** | `#73c8ff` / `[115, 200, 255]` | Sky-blue overconfident wingman |
| **Kevin** | `#ffc355` / `[255, 195, 85]` | Amber-gold chaos dimwit |
| **Narrator** | `#ffffff` / `[255, 255, 255]` | Crisp white (`#fde047` pop on emphasis) |

## ElevenLabs Fast Voice Locking & Tight Breath Gaps

- **Default fast model**: `eleven_flash_v2_5` — crisp rapid-fire banter timing.
- **Alternative expressive model**: `eleven_multilingual_v2` — deeper sarcasm/scoff nuance.
- **Fast-cut pacing**: `FAST_CUT_PAUSE_SECONDS = 0.12` (range `0.10-0.14s`) tightens breath gaps automatically on shorts with `endingEffect`!
- **Top `hookBanner` pill** (optional, max `36` chars): bold scroll-stopper banner rendered cleanly above action for the first `2.2s` (e.g., `"$100K SILENT HALLWAY"`, `"$500 GOLDEN DONUT"`, `"NO CHEATING ALLOWED"`).
- **Sneaky Comedy BGM**: `src/services/sfxSynth.ts` layers a quiet playful pizzicato/marimba loop underneath dialogue and **cuts abruptly dead silent** on the grayscale freeze right as `record_scratch` fires!
- **1-to-1 Voice Locking** (`src/engine/voiceAssignment.ts`): keeps every character on a distinct voice (`IKne3meq5aSn9XLyUdCD` Charlie, `TX3LPaxmHKxFdv7VOQHJ` Liam, `nPczCjzI2devNBz1zQrb` Brian; female pool `FGY2WhTYpPnrIDTdsKH5` Laura, `EXAVITQu4vr4xnSDxMaL` Sarah, `cgSgspJ2msm6clMCkdW9` Jessica). Never hardcode API keys—use BYOK env vars or the API Keys tab.

## All 7 Procedural Comedy SFX Cues (`sfxCue`)

Synthesized zero-dependency by `src/services/sfxSynth.ts` for **both** live preview (`LiveSfxPlayer`) and exported MP4 audio (`renderOfflineMix`):

| `sfxCue` | Sound Feel | Best Beat Placement |
|---|---|---|
| `vine_boom` | Iconic deep sub-bass drop (`~1.15s`) | Beat 1 stakes slam, Rule-of-3 horror reveal, `dramatic_zoom` |
| `record_scratch` | Rapid vinyl stop-and-rip (`~0.32s`) | Shock freeze-frame ending (auto-fired by `endingEffect`!) or huge mid-script screech |
| `pop` | Crisp cartoon bubble/polaroid pop (`~0.11s`) | Cheeky reveal, innocent quip, each polaroid cutout pop-in |
| `whoosh` | Fast whip-pan air swoosh (`~0.24s`) | Rapid camera angle changes, escalating wide/OTS cuts |
| `boing` | Playful dimwit spring wobble (`~0.42s`) | Kevin's clueless questions, dumb logic, button press setup |
| `ding` | Bright cheeky bell chime (`~0.45s`) | Max's smug "genius" loophole pitch or fake science flex |
| `bruh_buzz` | Short low error/brass buzz (`~0.28s`) | Leo's exhausted `deadpan` burn or `facepalm` comeback |

## SFX Placement Rules (DO vs DON'T)

- **DO**: Place explicit `sfxCue` on **5-8 key beats** so every beat lands sharply without muddying dialogue, and **leave `sfxCue` omitted on the final `endingEffect` trigger beat** so `buildSfxTimeline` fires the clean `record_scratch` (`+0.00s`) -> `vine_boom` (`+0.06s`) -> staggered polaroid `pop` stack automatically (zero double-boom!).
- **DO**: Note smart auto-cues fill silent gaps (`dramatic_zoom` -> `vine_boom`, `dumb` -> `boing`, `angry` -> `bruh_buzz`, `wink`/`smug` -> `ding`, shot-type switches -> subtle `whoosh`).
- **DON'T**: Stack `vine_boom` on 5+ consecutive beats—save full booms for Beat 1, the Rule-of-3 catastrophe, and the grayscale ending slam so every hit still hits hard!
