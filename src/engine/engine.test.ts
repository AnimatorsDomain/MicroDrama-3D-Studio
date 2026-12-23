import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeFallbackDuration,
  ensurePlayableAudioBytes,
  ensureWavBuffer,
  hasMp3Header,
  hasRiffHeader,
  lockBeatTimings,
} from './wavUtils';
import { validateAndNormalizeBlueprint } from './blueprintValidator';
import { runStage4QaPass } from './qaAutoHeal';
import { createDemoBlueprint } from './demoDrama';
import {
  chunkCaptionWords,
  getActiveCaptionChunk,
  stripCaptionTags,
} from './captionChunks';

test('ensureWavBuffer prepends valid 44-byte RIFF PCM header when missing', () => {
  const rawPcm = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(hasRiffHeader(rawPcm), false);

  const wav = ensureWavBuffer(rawPcm);
  assert.equal(wav.byteLength, 44 + rawPcm.byteLength);
  assert.equal(hasRiffHeader(wav), true);

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(4, true), 36 + rawPcm.byteLength);
  assert.equal(view.getUint16(22, true), 1); // 1 channel
  assert.equal(view.getUint32(24, true), 24000); // 24000 Hz
  assert.equal(view.getUint16(34, true), 16); // 16-bit
  assert.equal(view.getUint32(40, true), rawPcm.byteLength);
});

test('ensurePlayableAudioBytes preserves MP3 and RIFF buffers untouched', () => {
  const mp3Id3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x01, 0x02]);
  assert.equal(hasMp3Header(mp3Id3), true);
  assert.equal(ensurePlayableAudioBytes(mp3Id3, 'audio/mpeg').byteLength, mp3Id3.byteLength);

  const mp3Sync = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x00]);
  assert.equal(hasMp3Header(mp3Sync), true);
  assert.equal(ensurePlayableAudioBytes(mp3Sync).byteLength, mp3Sync.byteLength);

  const existingWav = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45, 9, 9,
  ]);
  const out = ensureWavBuffer(existingWav);
  assert.equal(out.byteLength, existingWav.byteLength);
  assert.equal(out[12], 9);
});

test('chunkCaptionWords produces clean 2-3 word chunks without tags or ellipsis', () => {
  assert.equal(
    stripCaptionTags('<gasp> Maya: Wait, why does this slide say Slay History?'),
    'Wait, why does this slide say Slay History?',
  );
  const chunks = chunkCaptionWords('Why does our history deck say Slay History in hot pink?');
  assert.deepEqual(chunks, [
    'Why does our',
    'history deck say',
    'Slay History in',
    'hot pink?',
  ]);
  for (const c of chunks) {
    const count = c.split(/\s+/).length;
    assert.ok(count >= 2 && count <= 3, `Expected 2-3 words, got "${c}"`);
    assert.equal(c.includes('...'), false);
  }
});

test('getActiveCaptionChunk advances across beat timeline and hides during pauses', () => {
  const demo = createDemoBlueprint();
  const beat = { ...demo.beats[0], startTime: 0, endTime: 4.0, transcript: 'Wait why does this happen every Monday?' };
  const early = getActiveCaptionChunk(beat, 0.2, false);
  const late = getActiveCaptionChunk(beat, 3.8, false);
  assert.equal(early, 'Wait why does');
  assert.equal(late, 'every Monday?');
  assert.equal(getActiveCaptionChunk(beat, 2.0, true), '');
});

test('lockBeatTimings sequentially locks start/end with 0.35s dramatic pauses', () => {
  const demo = createDemoBlueprint();
  const { beats, totalDuration } = lockBeatTimings(demo.beats.slice(0, 2), [2.5, 3.0]);
  assert.equal(beats[0].startTime, 0);
  assert.equal(beats[0].endTime, 2.5);
  assert.equal(beats[1].startTime, 2.85);
  assert.equal(beats[1].endTime, 5.85);
  assert.ok(totalDuration >= 6.0);
  assert.ok(computeFallbackDuration('hi') >= 1.8);
});

test('validateAndNormalizeBlueprint enforces minimum counts and fills defaults', () => {
  assert.throws(() => validateAndNormalizeBlueprint({ characters: [{}], beats: [{}] }));
  assert.throws(() =>
    validateAndNormalizeBlueprint({ characters: [{}, {}], beats: [] }),
  );

  const valid = validateAndNormalizeBlueprint({
    characters: [
      { id: 'a', name: 'Alice', position: { x: -10, y: 3, z: 0 } },
      { id: 'b', name: 'Bob', voiceName: 'Kore', position: { x: 1, y: 0, z: 0 } },
    ],
    beats: [
      { speakerId: 'a', transcript: 'Alice: Hello there!' },
    ],
  });

  assert.equal(valid.characters.length, 2);
  assert.equal(valid.characters[0].position.y, 0);
  assert.equal(valid.characters[0].position.x, -3.8);
  assert.equal(valid.beats[0].transcript, 'Hello there!');
  assert.notEqual(valid.characters[0].voiceName, valid.characters[1].voiceName);
});

test('runStage4QaPass resolves bounds, character spacing, and raycaster camera LOS', () => {
  const demo = createDemoBlueprint();
  // Force character overlap and out-of-bounds y
  demo.characters[0].position = { x: 0.1, y: 2.0, z: 0.1 };
  demo.characters[1].position = { x: 0.2, y: 0, z: 0.1 };

  // Place a wall occluder directly between beat 0 camera and target head
  const occluder = new THREE.Mesh(
    new THREE.BoxGeometry(3, 3, 0.3),
    new THREE.MeshBasicMaterial(),
  );
  occluder.name = 'test_pillar';
  occluder.position.set(0, 1.5, 1.5);
  occluder.updateMatrixWorld(true);

  const { blueprint, fixes } = runStage4QaPass(demo, [occluder]);
  assert.equal(blueprint.characters[0].position.y, 0);
  const dist = Math.hypot(
    blueprint.characters[0].position.x - blueprint.characters[1].position.x,
    blueprint.characters[0].position.z - blueprint.characters[1].position.z,
  );
  assert.ok(dist >= 1.1, `Expected spacing >= 1.1, got ${dist}`);
  assert.ok(fixes.some((f) => f.category === 'camera_los'));

  occluder.geometry.dispose();
  (occluder.material as THREE.Material).dispose();
});

test('runStage4QaPass ignores back wall behind actors even if matrixWorld was stale', () => {
  const demo = createDemoBlueprint();
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 4.2, 0.25),
    new THREE.MeshBasicMaterial(),
  );
  backWall.name = 'back_wall';
  backWall.position.set(0, 2.1, -5.25);
  // Intentionally omit backWall.updateMatrixWorld(true) to test qaAutoHeal resilience

  const { blueprint, fixes } = runStage4QaPass(demo, [backWall]);
  assert.equal(
    fixes.some((f) => f.category === 'camera_los'),
    false,
    'Back wall behind characters should not pull forward-facing camera inward',
  );
  assert.ok(blueprint.beats[0].camera.startOffset.z >= 3.5);

  backWall.geometry.dispose();
  (backWall.material as THREE.Material).dispose();
});

import {
  buildExportFileName,
  computeMouthOpenAtFrame,
  getBeatStateAtTime,
} from './exportHelpers';

test('buildExportFileName sanitizes custom names and enforces .mp4 extension', () => {
  assert.equal(buildExportFileName('  My Funny Drama.webm ', 'mp4'), 'My-Funny-Drama.mp4');
  assert.equal(buildExportFileName('   ', 'mp4'), 'microdrama-3d.mp4');
  assert.equal(buildExportFileName('decaf_revenge.mp4', 'mp4'), 'decaf_revenge.mp4');
});

test('getBeatStateAtTime and computeMouthOpenAtFrame stay synced with audio frames', () => {
  const demo = createDemoBlueprint();
  const pauseState = getBeatStateAtTime(demo.beats, demo.beats[0].endTime + 0.15);
  assert.equal(pauseState.isInPause, true);

  const sampleRate = 48000;
  const fps = 30;
  const samples = new Float32Array(sampleRate); // 1 second
  // Silence in frame 0 (0..1600), loud wave in frame 1 (1600..3200)
  for (let i = 1600; i < 3200; i++) {
    samples[i] = Math.sin(i * 0.1) * 0.4;
  }
  assert.equal(computeMouthOpenAtFrame(samples, sampleRate, 0, fps), false);
  assert.equal(computeMouthOpenAtFrame(samples, sampleRate, 1, fps), true);
});

import {
  assignCastVoices,
  DEFAULT_ELEVENLABS_POOL,
} from './voiceAssignment';
import {
  buildByokHeaders,
  DEFAULT_BYOK_CONFIG,
  resolveActiveProviderSummary,
} from '../services/byokStore';

test('assignCastVoices locks unique 1-to-1 voices without collisions across 4 characters', () => {
  const demo = createDemoBlueprint();
  const extraChar = {
    ...demo.characters[0],
    id: 'char_3',
    name: 'Sam',
    voiceName: 'Aoede' as const,
  };
  const fourthChar = {
    ...demo.characters[1],
    id: 'char_4',
    name: 'Devon',
    voiceName: 'Fenrir' as const,
  };
  const cast = [...demo.characters, extraChar, fourthChar];
  const locked = assignCastVoices(cast, 'elevenlabs', DEFAULT_ELEVENLABS_POOL);

  const ids = Object.values(locked).map((v) => v.voiceId);
  assert.equal(ids.length, cast.length);
  assert.equal(new Set(ids).size, cast.length, 'All cast characters must receive distinct voice IDs');
  for (const v of Object.values(locked)) {
    assert.equal(v.provider, 'elevenlabs');
  }
});

test('buildByokHeaders and resolveActiveProviderSummary prioritize explicit BYOK keys', () => {
  const cfg = {
    ...DEFAULT_BYOK_CONFIG,
    openaiKey: 'sk-test-openai',
    elevenLabsKey: 'sk-test-eleven',
    openaiModel: 'gpt-4o' as const,
  };
  const headers = buildByokHeaders(cfg);
  assert.equal(headers['x-openai-key'], 'sk-test-openai');
  assert.equal(headers['x-elevenlabs-key'], 'sk-test-eleven');
  assert.equal(headers['x-gemini-key'], undefined);

  const summary = resolveActiveProviderSummary(cfg, {
    gemini: true,
    openai: false,
    elevenlabs: false,
  });
  assert.equal(summary.scriptReady, true);
  assert.equal(summary.scriptLabel, 'OpenAI (gpt-4o)');
  assert.equal(summary.voiceReady, true);
  assert.equal(summary.voiceLabel, 'ElevenLabs');
});

test('runStage4QaPass pushes closeup camera back out of character faces (>= 2.35m)', () => {
  const demo = createDemoBlueprint();
  demo.beats[2].camera.shotType = 'closeup';
  demo.beats[2].camera.startOffset = { x: 0, y: 1.5, z: 0.9 };
  demo.beats[2].camera.endOffset = { x: 0, y: 1.5, z: 0.8 };

  const { blueprint, fixes } = runStage4QaPass(demo, []);
  const startDist = Math.hypot(
    blueprint.beats[2].camera.startOffset.x,
    blueprint.beats[2].camera.startOffset.z,
  );
  const endDist = Math.hypot(
    blueprint.beats[2].camera.endOffset.x,
    blueprint.beats[2].camera.endOffset.z,
  );
  assert.ok(startDist >= 2.35, `Expected closeup start distance >= 2.35m, got ${startDist}`);
  assert.ok(endDist >= 2.35, `Expected closeup end distance >= 2.35m, got ${endDist}`);
  assert.ok(fixes.some((f) => f.category === 'camera_los'));
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ALL_ENDING_POSITIONS,
  ALL_EXPRESSIONS,
  ALL_POSES,
} from '../types/drama';
import {
  listSkillSummaries,
  loadSkillsForTarget,
  stripFrontmatter,
} from './skillsLoader';

test('validateAndNormalizeBlueprint whitelists all 12 expressions and 11 poses', () => {
  assert.equal(ALL_EXPRESSIONS.length, 12);
  assert.equal(ALL_POSES.length, 11);
  assert.equal(ALL_ENDING_POSITIONS.length, 6);

  const beats = ALL_EXPRESSIONS.map((expression, i) => ({
    speakerId: i % 2 === 0 ? 'leo' : 'kevin',
    transcript: `Line number ${i + 1} with punchy delivery.`,
    expression,
    pose: ALL_POSES[i % ALL_POSES.length],
  }));

  const normalized = validateAndNormalizeBlueprint({
    title: 'Enum Coverage',
    characters: [
      { id: 'leo', name: 'Leo', position: { x: -1.4, y: 0, z: 0 } },
      { id: 'kevin', name: 'Kevin', position: { x: 1.4, y: 0, z: 0 } },
    ],
    beats,
  });

  assert.equal(normalized.beats.length, 12);
  for (let i = 0; i < ALL_EXPRESSIONS.length; i++) {
    assert.equal(normalized.beats[i].expression, ALL_EXPRESSIONS[i]);
    assert.equal(normalized.beats[i].pose, ALL_POSES[i % ALL_POSES.length]);
  }

  // Unknown expression/pose still normalize safely to defaults
  const fallback = validateAndNormalizeBlueprint({
    characters: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ],
    beats: [
      { speakerId: 'a', transcript: 'Test fallback.', expression: 'bogus_face', pose: 'backflip' },
    ],
  });
  assert.equal(fallback.beats[0].expression, 'neutral');
  assert.equal(fallback.beats[0].pose, 'idle');
  assert.equal(fallback.endingEffect, undefined);
});

test('validateAndNormalizeBlueprint and runStage4QaPass normalize and clamp endingEffect cleanly', () => {
  const bp = validateAndNormalizeBlueprint({
    characters: [
      { id: 'leo', name: 'Leo', position: { x: 0, y: 0, z: -0.35 } },
      { id: 'max', name: 'Max', position: { x: 1.45, y: 0, z: 0.1 } },
      { id: 'kevin', name: 'Kevin', position: { x: -1.45, y: 0, z: 0.1 } },
    ],
    beats: [
      { speakerId: 'leo', transcript: 'Do not touch the door.', expression: 'deadpan', pose: 'facepalm' },
      { speakerId: 'kevin', transcript: 'Oops I touched it!', expression: 'laugh', pose: 'celebrate' },
    ],
    endingEffect: {
      type: 'grayscale_shock_collage',
      triggerBeatIndex: 99,
      contrast: 9.5,
      vignette: -0.5,
      shakePx: 120,
      reactionCards: [
        {
          characterId: 'leo',
          expression: 'cry',
          position: 'top_left',
          scale: 3.5,
          tiltDeg: -80,
          appearOffsetSec: -1,
        },
        {
          characterId: 'ghost_not_in_cast',
          expression: 'mindblown',
          position: 'top_right',
          scale: 1,
          tiltDeg: 8,
          appearOffsetSec: 0.2,
        },
        {
          characterId: 'max',
          expression: 'mindblown',
          position: 'invalid_slot',
          scale: 1,
          tiltDeg: 8,
          appearOffsetSec: 0.2,
        },
        {
          characterId: 'kevin',
          expression: 'invalid_expr',
          position: 'mid_right',
          scale: 0.1,
          tiltDeg: 99,
          appearOffsetSec: 99,
        },
      ],
    },
  });

  assert.ok(bp.endingEffect);
  assert.equal(bp.endingEffect.type, 'grayscale_shock_collage');
  assert.equal(bp.endingEffect.triggerBeatIndex, 1);
  assert.equal(bp.endingEffect.contrast, 2.2);
  assert.equal(bp.endingEffect.vignette, 0);
  assert.equal(bp.endingEffect.shakePx, 32);
  assert.equal(bp.endingEffect.reactionCards.length, 2);
  assert.deepEqual(bp.endingEffect.reactionCards[0], {
    characterId: 'leo',
    expression: 'cry',
    position: 'top_left',
    scale: 1.8,
    tiltDeg: -35,
    appearOffsetSec: 0,
  });
  assert.deepEqual(bp.endingEffect.reactionCards[1], {
    characterId: 'kevin',
    expression: 'shocked',
    position: 'mid_right',
    scale: 0.4,
    tiltDeg: 35,
    appearOffsetSec: 5,
  });

  // QA pass also re-clamps tampered endingEffect / invalid beat expression & pose
  bp.beats[0].expression = 'bad' as never;
  bp.beats[0].pose = 'bad' as never;
  bp.endingEffect.triggerBeatIndex = -5;
  const { blueprint: healed } = runStage4QaPass(bp, []);
  assert.equal(healed.beats[0].expression, 'neutral');
  assert.equal(healed.beats[0].pose, 'idle');
  assert.equal(healed.endingEffect?.triggerBeatIndex, 0);
});

test('createDemoBlueprint builds Leo/Max/Kevin trio using all new expressions, poses, and endingEffect', () => {
  const demo = createDemoBlueprint();
  assert.deepEqual(
    demo.characters.map((c) => c.id),
    ['leo', 'max', 'kevin'],
  );
  assert.ok(demo.beats.length >= 11 && demo.beats.length <= 12);

  const usedExpr = new Set(demo.beats.map((b) => b.expression));
  const usedPoses = new Set(demo.beats.map((b) => b.pose));
  for (const e of ['dumb', 'laugh', 'deadpan', 'mindblown', 'cry', 'wink'] as const) {
    assert.ok(usedExpr.has(e), `Expected demo blueprint to use expression "${e}"`);
  }
  for (const p of ['wave', 'shrug', 'facepalm', 'celebrate', 'think'] as const) {
    assert.ok(usedPoses.has(p), `Expected demo blueprint to use pose "${p}"`);
  }

  assert.ok(demo.endingEffect);
  assert.equal(demo.endingEffect.type, 'grayscale_shock_collage');
  assert.equal(demo.endingEffect.triggerBeatIndex, demo.beats.length - 1);
  assert.equal(demo.endingEffect.reactionCards.length, 3);

  // Confirm round-trip through validator preserves everything cleanly
  const roundTripped = validateAndNormalizeBlueprint(demo);
  assert.equal(roundTripped.endingEffect?.reactionCards.length, 3);
});

test('skillsLoader strips frontmatter, sorts by priority, filters targets, and falls back gracefully', () => {
  assert.equal(
    stripFrontmatter('---\nname: demo\ndescription: test\n---\n\n# Rule\nKeep it snappy.'),
    '# Rule\nKeep it snappy.',
  );

  // Missing directory must gracefully return empty list / empty string
  const missingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-missing-'));
  try {
    assert.deepEqual(listSkillSummaries(missingRoot), []);
    assert.equal(loadSkillsForTarget('blueprint', missingRoot), '');
  } finally {
    fs.rmSync(missingRoot, { recursive: true, force: true });
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-loader-'));
  try {
    const skillsDir = path.join(tmpRoot, 'skills');
    fs.mkdirSync(path.join(skillsDir, 'alpha'), { recursive: true });
    fs.mkdirSync(path.join(skillsDir, 'beta'), { recursive: true });
    fs.mkdirSync(path.join(skillsDir, 'gamma'), { recursive: true });

    fs.writeFileSync(
      path.join(skillsDir, 'alpha', 'SKILL.md'),
      '---\nid: alpha\n---\nAlpha body rule.',
      'utf8',
    );
    fs.writeFileSync(
      path.join(skillsDir, 'beta', 'SKILL.md'),
      'Beta shared rule.',
      'utf8',
    );
    fs.writeFileSync(
      path.join(skillsDir, 'gamma', 'SKILL.md'),
      'Gamma evaluator rule.',
      'utf8',
    );
    fs.writeFileSync(
      path.join(skillsDir, 'index.json'),
      JSON.stringify({
        skills: [
          {
            id: 'beta',
            title: 'Beta',
            path: 'skills/beta/SKILL.md',
            target: 'all',
            priority: 20,
            summary: 'Shared',
          },
          {
            id: 'alpha',
            title: 'Alpha',
            path: 'alpha/SKILL.md',
            target: 'blueprint',
            priority: 10,
            summary: 'Blueprint only',
          },
          {
            id: 'gamma',
            title: 'Gamma',
            path: 'skills/gamma/SKILL.md',
            target: ['evaluator', 'codirector'],
            priority: 5,
            summary: 'Eval + chat',
          },
          {
            id: 'escape',
            title: 'Escape',
            path: '../../etc/passwd',
            target: 'all',
            priority: 1,
            summary: 'Should be blocked',
          },
        ],
      }),
      'utf8',
    );

    const summaries = listSkillSummaries(tmpRoot);
    assert.deepEqual(
      summaries.map((s) => s.id),
      ['escape', 'gamma', 'alpha', 'beta'],
    );
    assert.equal(summaries[0].loaded, false);
    assert.equal(summaries[1].loaded, true);

    const bpText = loadSkillsForTarget('blueprint', tmpRoot);
    assert.ok(bpText.indexOf('## Alpha') >= 0);
    assert.ok(bpText.indexOf('## Beta') > bpText.indexOf('## Alpha'));
    assert.equal(bpText.includes('Gamma'), false);
    assert.equal(bpText.includes('id: alpha'), false);
    assert.equal(bpText.includes('root:x:'), false);

    const evalText = loadSkillsForTarget('evaluator', tmpRoot);
    assert.ok(evalText.indexOf('## Gamma') >= 0);
    assert.ok(evalText.indexOf('## Beta') > evalText.indexOf('## Gamma'));
    assert.equal(evalText.includes('Alpha'), false);

    const chatText = loadSkillsForTarget('codirector', tmpRoot);
    assert.ok(chatText.includes('Gamma evaluator rule.'));
    assert.ok(chatText.includes('Beta shared rule.'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});


