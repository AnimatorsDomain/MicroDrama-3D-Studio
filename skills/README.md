# @JakessWorld Skills Pack (`skills/`)

This folder steers **MicroDrama 3D Studio**'s AI writing, directing, co-director chat, document analysis, prompt polishing, and rubric evaluation pipeline into the **@JakessWorld** comedy Shorts style: alternating 1st-person narrator punch-ins, Rule-of-3 trio chaos, `0.10–0.14s` fast-cut pacing, subtle dutch-tilt camera whips, 7 procedural comedy SFX cues, active-word semantic captions, and the signature Rec.709 grayscale freeze-frame ending with white flash, radial speedlines, and polaroid quip cutouts.

## Folder Contents

| Path | Target | Priority | Purpose |
|---|---|---:|---|
| `skills/index.json` | — | — | Ordered manifest (`v1.1.0`, sorted ascending `10..60`) |
| `skills/jakessworld-showrunner/SKILL.md` | `all` | 10 | Rule-of-3 escalation, `narratorTag` punch-ins, `0.10–0.14s` breath gaps, DO/DON'T examples |
| `skills/jakessworld-cast/SKILL.md` | `all` | 20 | Permanent trio bible (Leo, Max, Kevin), DO/DON'T dialogue, signature SFX, `y=0` staging |
| `skills/jakessworld-expressions-poses/SKILL.md` | `all` | 30 | All 12 expressions & 11 poses paired with `sfxCue` hits and eye-lock rules |
| `skills/jakessworld-camera-pacing/SKILL.md` | `all` | 40 | Vertical 9:16 shot cadence, `FAST_CUT_PAUSE_SECONDS`, `dutchTiltDeg` (`-12..12`), `z >= 2.4` bounds |
| `skills/jakessworld-grayscale-ending/SKILL.md` | `all` | 50 | White flash, Rec.709 grayscale, speedlines, vignette, polaroid quip `caption` tags & clamps |
| `skills/jakessworld-captions-audio/SKILL.md` | `blueprint` | 60 | Active-word semantic captions, `NARRATOR` pill, ElevenLabs locking, 7 procedural `sfxCue`s |
| `skills/jakessworld-templates/example-blueprint.json` | — | — | Valid 12-beat **challenge** template (`"The $100,000 Silent Hallway Challenge"`, `hallway`, `hookBanner`) |
| `skills/jakessworld-templates/cafe-scam-blueprint.json` | — | — | Valid 11-beat **food-theft/scam** template (`"The $500 Golden Donut Scam"`, `cafe`, `hookBanner`) |
| `skills/jakessworld-templates/classroom-test-blueprint.json` | — | — | Valid 12-beat **school/heist** template (`"Don't Open The Answer Key"`, `classroom`, `hookBanner`) |

## How `server.ts` Loads These Skills

`src/engine/skillsLoader.ts` reads `skills/index.json`, resolves each referenced `SKILL.md` (blocking path traversal outside `skills/`), strips YAML frontmatter, sorts ascending by `priority`, and exposes:

- `loadSkillsForTarget(target, repoRoot?)` — returns the full concatenated markdown for `'blueprint'`, `'codirector'`, or `'evaluator'` (including `target: "all"`), with **zero truncation** via `buildSkillFirstInstruction` in `server.ts` so every AI route puts @JakessWorld rules **first**.
- `listSkillSummaries(repoRoot?)` — powers read-only `GET /api/skills` (including loaded character counts per target).

If `skills/` or any file is missing, `skillsLoader.ts` falls back gracefully to `''` / `[]`.

## Schema Extensions Supported

- **Expressions (12)**: classic (`neutral`, `shocked`, `angry`, `smug`, `sad`, `sweating`) + @JakessWorld (`dumb`, `laugh`, `deadpan`, `mindblown`, `cry`, `wink`).
- **Poses (11)**: classic (`idle`, `hands_on_head`, `pointing`, `holding_phone`, `crossed_arms`, `slumped`) + @JakessWorld (`wave`, `shrug`, `facepalm`, `celebrate`, `think`).
- **Procedural SFX Cues (7, `SfxCueType`)**: `vine_boom`, `record_scratch`, `pop`, `whoosh`, `boing`, `ding`, `bruh_buzz` (synthesized zero-dependency by `src/services/sfxSynth.ts` for live preview and MP4 export, paired with sneaky low-gain comedy BGM that cuts abruptly on the grayscale freeze!).
- **Optional `MicroDramaBlueprint.hookBanner`**: short uppercase hook pill (max `36` chars, e.g. `"$100K SILENT HALLWAY"`, `"$500 GOLDEN DONUT"`, `"NO CHEATING ALLOWED"`) displayed cleanly at the top during the first `2.2s`.
- **Optional `BeatSpec` Polish Fields**: `sfxCue?: SfxCueType`, `dutchTiltDeg?: number` (`-12..12`), `narratorTag?: boolean`.
- **Optional `EndingEffectSpec` + Polaroid `caption`**: `contrast`, `vignette`, `shakePx`, and `reactionCards[].caption` (uppercase 1–2 word quip, max `18` chars, e.g. `"BRO..."`, `"NO WAY"`, `"HUH?!"`).
- **Fast-Cut Breath Gap**: `FAST_CUT_PAUSE_SECONDS = 0.12` (range `0.10–0.14s`) on shorts with `endingEffect`; legacy `DRAMATIC_PAUSE_SECONDS = 0.35` stays default when omitted.

## Customizing the Cast or Style

1. **Swap the trio**: Edit `skills/jakessworld-cast/SKILL.md` (valid `#rrggbb` colors, `hairStyle` enum, unique `voiceName`).
2. **Add a skill**: Create `skills/<name>/SKILL.md` (with YAML frontmatter) and add an entry in `skills/index.json` with ascending numeric `priority` and `target` (`"blueprint"`, `"codirector"`, `"evaluator"`, or `"all"`).
3. **Keep skills crisp & secret-free**: Never paste API keys or tokens into skill files.
