---
name: jakessworld-captions-audio
description: Vertical 2-3 word bold uppercase pop-in caption discipline, speaker color highlights, ElevenLabs fast expressive voice locking, and SFX cue timing.
target: all
priority: 60
---

# @JakessWorld Captions, Voice Locking & SFX Timing

Audio timing and subtitle pop-ins turn good dialogue into hypnotic retention. Structure every beat so `captionChunks.ts` splits cleanly and voice synthesis sounds snappy rather than sleepy.

## 2-3 Word Bold Uppercase Pop-In Captions

MicroDrama 3D Studio's `chunkCaptionWords()` in `src/engine/captionChunks.ts` automatically:
1. Strips inline `<tags>` and accidental `"Name: "` speaker prefixes.
2. Groups dialogue into crisp **2-to-3-word phrases**.
3. Splits 4-word remainders as `2 + 2` (avoiding awkward dangling 1-word tails!) and never truncates with `"..."`.
4. Times each chunk proportionally by character length across the beat duration.

**Writing rules for clean chunks:**
- Aim for **6, 8, 9, 10, 12, or 14 words** per beat—every chunk pops rhythmically at 2-3 words.
- Avoid ultra-long compound words (> 14 characters) or unbroken hyphens/URLs that squeeze the 9:16 safe width.
- Put punchline words near the end of a short beat so the final 2-word caption hits alongside the reaction pose.
- Uppercase styling + thick dark shadow/stroke ensures legibility over both bright scenes and the high-contrast grayscale ending.

## Speaker Color Highlight Palette

When styling speaker badges or highlighted words (in custom overlays, thumbnails, or companion render pipelines), lock these high-contrast colors to the permanent trio:

| Speaker | Highlight Hex / RGB | Role |
|---|---|---|
| **Leo** | `#6eff96` / `[110, 255, 150]` | Emerald straight-man / narrator |
| **Max** | `#73c8ff` / `[115, 200, 255]` | Sky-blue overconfident wingman |
| **Kevin** | `#ffc355` / `[255, 195, 85]` | Amber-gold chaos dimwit |
| **Narrator / Neutral** | `#ffffff` / `[255, 255, 255]` | Crisp white (or `#fde047` yellow pop on stakes/numbers like `MILLION`, `NEVER`, `WRONG`) |

## ElevenLabs Fast Expressive Voice Locking

- **Preferred fast model**: `eleven_flash_v2_5` — lowest latency and crisp rapid-fire pacing ideal for 10-12 beat Shorts.
- **Alternative expressive model**: `eleven_multilingual_v2` — slightly richer comedic inflection and sigh/scoff nuance when latency matters less.
- **1-to-1 Voice Locking**: `src/engine/voiceAssignment.ts` assigns each character a unique voice ID across the entire short so voices never collide or swap between beats.
  - Default ElevenLabs male pool slots: `IKne3meq5aSn9XLyUdCD` (Charlie), `TX3LPaxmHKxFdv7VOQHJ` (Liam), `nPczCjzI2devNBz1zQrb` (Brian).
  - Default ElevenLabs female pool slots: `FGY2WhTYpPnrIDTdsKH5` (Laura), `EXAVITQu4vr4xnSDxMaL` (Sarah), `cgSgspJ2msm6clMCkdW9` (Jessica).
- **Never hardcode API keys** in skills, blueprints, or code. Configure BYOK keys only via environment variables (`ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) or the Studio's API Keys tab.
- Guide vocal energy via `deliveryStyle` (which does NOT appear in captions):
  - Beat 1: `"urgent breathless hook"`
  - Wingman pitch: `"smug fast know-it-all"`
  - Dimwit joy: `"bouncy cheerful oblivious"`
  - Deadpan burn: `"flat exhausted deadpan"`
  - Twist ending: `"dramatic horrified deadpan narrator"`

## SFX Cue Timing Guide (Audio Sweetening & Companion Export)

*Note: MicroDrama 3D Studio's blueprint JSON stores dialogue/camera/ending state (`endingEffect`), while SFX cues below guide companion audio/video editing passes (e.g., Remotion, CapCut, ffmpeg, or future SFX mixers) on the exact beat offsets.*

| Beat Moment | Recommended SFX | Offset | Intent |
|---|---|---|---|
| Beat 1 hook number/rule | `whoosh` or `cash_chime` | `+0.00s` | Grabs ear inside 0.3s |
| Camera whip / `dramatic_zoom` | `whoosh` | `+0.00s` | Sells sudden cut energy |
| Dimwit bad button / prop grab | `button_click` or `boing` | `+0.10s` | Tactile slapstick laugh |
| Deadpan / dumb claim reaction | `pop` | `+0.05s` | Snappy eyebrow/face reveal |
| Sudden alarm / failure reveal | `alarm_buzz` | `+0.00s` | Raises stakes instantly |
| **Final `endingEffect` beat** | **`record_scratch` -> `vine_boom`** | **`0.00s` -> `+0.08s`** | Locks the grayscale shock freeze + polaroid impact |
| Each polaroid card pop-in | subtle `pop` | `+0.06s`, `+0.22s`, `+0.38s` | Syncs audio hit to each card's `appearOffsetSec` |
