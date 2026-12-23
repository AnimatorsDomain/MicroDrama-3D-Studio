# @JakessWorld Skills Pack (`skills/`)

This folder turns **MicroDrama 3D Studio**'s AI writing, directing, co-director chat, and rubric evaluation pipeline into the **@JakessWorld** comedy Shorts style: high-stakes hooks, permanent trio banter, rapid 9:16 reaction cuts, expressive Roblox-style faces/poses, and the signature Rec.709 grayscale freeze-frame ending with tilted shocked polaroid reaction cutouts.

## Folder Contents

| Path | Target | Priority | Purpose |
|---|---|---:|---|
| `skills/index.json` | — | — | Ordered manifest listing every active skill (`id`, `title`, `path`, `target`, `priority`, `summary`) |
| `skills/jakessworld-showrunner/SKILL.md` | `all` | 10 | Story arc, 0-2s hook, 6-14 word verbatim dialogue rules, beat-1 callback twist |
| `skills/jakessworld-cast/SKILL.md` | `all` | 20 | Permanent trio bible (Leo, Max, Kevin), valid enums, hex colors, `y=0` staging rules |
| `skills/jakessworld-expressions-poses/SKILL.md` | `all` | 30 | Comedic trigger matrix for all 12 expressions and 11 articulated poses |
| `skills/jakessworld-camera-pacing/SKILL.md` | `all` | 40 | Vertical 9:16 shot cadence, reaction alternation, `z >= 2.4` camera safety bounds |
| `skills/jakessworld-grayscale-ending/SKILL.md` | `all` | 50 | Rec.709 grayscale + vignette + shake + polaroid cutouts & `endingEffect` JSON spec |
| `skills/jakessworld-captions-audio/SKILL.md` | `blueprint` | 60 | 2-3 word pop-in captions, speaker color palette, ElevenLabs voice locking, SFX timing |
| `skills/jakessworld-templates/example-blueprint.json` | — | — | Valid 12-beat reference blueprint matching the full updated `MicroDramaBlueprint` schema |

## How `server.ts` Loads These Skills

`src/engine/skillsLoader.ts` reads `skills/index.json`, resolves each referenced `SKILL.md` file, strips optional YAML frontmatter, sorts entries by ascending `priority` (lower numbers appear first in the prompt), and exposes:

- `loadSkillsForTarget(target, repoRoot?)` — returns the concatenated markdown for `'blueprint'`, `'codirector'`, or `'evaluator'` (including any skill with `target: "all"` or matching array entry).
- `listSkillSummaries(repoRoot?)` — returns the parsed manifest metadata exposed via read-only `GET /api/skills`.

`server.ts` injects those skill blocks into:
- **Stage 1 (`POST /api/blueprint`)**: `loadSkillsForTarget('blueprint')` appended to the blueprint `systemInstruction` (preserving all JSON schema, staging, and camera safety rules).
- **Stage 5 Co-Director Chat (`POST /api/chat`)**: `loadSkillsForTarget('codirector')` guiding prompt tweaks, plot twists, and pose/camera direction.
- **Script Evaluator (`POST /api/evaluate`)**: `loadSkillsForTarget('evaluator')` shaping the hook, pacing, and staging rubric.

If `skills/` or any referenced file is missing, `skillsLoader.ts` degrades gracefully to an empty string so the studio keeps running without crashing.

## Valid Schema Extensions

This pack aligns with the backward-compatible schema extensions in `src/types/drama.ts`:

- **Expressions (12)**: classic (`neutral`, `shocked`, `angry`, `smug`, `sad`, `sweating`) + @JakessWorld (`dumb`, `laugh`, `deadpan`, `mindblown`, `cry`, `wink`).
- **Poses (11)**: classic (`idle`, `hands_on_head`, `pointing`, `holding_phone`, `crossed_arms`, `slumped`) + @JakessWorld (`wave`, `shrug`, `facepalm`, `celebrate`, `think`).
- **Optional `endingEffect`**:
  ```json
  {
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
      }
    ]
  }
  ```

## Customizing the Cast or Style

1. **Swap the permanent trio**: Edit `skills/jakessworld-cast/SKILL.md` (names, valid `#rrggbb` colors, `hairStyle` from `blocky_short | ponytail | spiky | bob`, and unique `voiceName` from `Puck | Kore | Aoede | Fenrir | Charon | Zephyr`).
2. **Add a new skill module**: Create `skills/<your-skill>/SKILL.md` (with optional YAML frontmatter) and add an entry to `skills/index.json` with a numeric `priority` and `target` (`"blueprint"`, `"codirector"`, `"evaluator"`, or `"all"`).
3. **Disable or reorder a skill**: Remove/comment-out its entry from `skills/index.json` or adjust its `priority` (lower = higher prompt precedence).
4. **Keep prompts concise**: Every active skill is injected into LLM system instructions; keep edits tight, actionable, and free of any API keys or secrets.
