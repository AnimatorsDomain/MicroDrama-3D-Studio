import fs from 'node:fs';
import path from 'node:path';

export type SkillTarget = 'blueprint' | 'codirector' | 'evaluator';

export interface SkillManifestEntry {
  id: string;
  title: string;
  path: string;
  target: SkillTarget | 'all' | Array<SkillTarget | 'all'>;
  priority?: number;
  summary?: string;
}

export interface SkillSummary {
  id: string;
  title: string;
  path: string;
  target: SkillTarget | 'all' | Array<SkillTarget | 'all'>;
  priority: number;
  summary: string;
  loaded: boolean;
}

const VALID_TARGETS = new Set<string>(['blueprint', 'codirector', 'evaluator', 'all']);

/**
 * Removes a leading YAML frontmatter block (`--- ... ---`) while preserving body markdown.
 */
export function stripFrontmatter(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return normalized.trim();
  }
  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return normalized.trim();
  }
  const afterClose = normalized.indexOf('\n', endIdx + 4);
  if (afterClose === -1) {
    return '';
  }
  return normalized.slice(afterClose + 1).trim();
}

function resolveSafeSkillPath(repoRoot: string, rawRelPath: string): string | null {
  if (!rawRelPath || typeof rawRelPath !== 'string') return null;
  const trimmed = rawRelPath.trim().replace(/\\/g, '/');
  if (!trimmed || path.isAbsolute(trimmed)) return null;

  const skillsDir = path.resolve(repoRoot, 'skills');
  const candidate = trimmed.startsWith('skills/')
    ? path.resolve(repoRoot, trimmed)
    : path.resolve(skillsDir, trimmed);

  if (!candidate.startsWith(skillsDir + path.sep)) {
    return null;
  }
  return candidate;
}

function normalizeTarget(raw: unknown): SkillTarget | 'all' | Array<SkillTarget | 'all'> {
  if (Array.isArray(raw)) {
    const filtered = raw.filter(
      (item): item is SkillTarget | 'all' => typeof item === 'string' && VALID_TARGETS.has(item),
    );
    return filtered.length > 0 ? filtered : 'all';
  }
  if (typeof raw === 'string' && VALID_TARGETS.has(raw)) {
    return raw as SkillTarget | 'all';
  }
  return 'all';
}

function targetMatches(
  entryTarget: SkillSummary['target'],
  requested: SkillTarget,
): boolean {
  if (Array.isArray(entryTarget)) {
    return entryTarget.includes('all') || entryTarget.includes(requested);
  }
  return entryTarget === 'all' || entryTarget === requested;
}

function readManifestEntries(repoRoot: string): SkillManifestEntry[] {
  const indexPath = path.resolve(repoRoot, 'skills', 'index.json');
  try {
    if (!fs.existsSync(indexPath)) return [];
    const raw = fs.readFileSync(indexPath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { skills?: unknown }).skills)
        ? (parsed as { skills: unknown[] }).skills
        : [];

    return list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `skill_${idx + 1}`,
        title:
          typeof item.title === 'string' && item.title.trim()
            ? item.title.trim()
            : typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `Skill ${idx + 1}`,
        path: typeof item.path === 'string' ? item.path.trim() : '',
        target: normalizeTarget(item.target),
        priority:
          typeof item.priority === 'number' && Number.isFinite(item.priority)
            ? item.priority
            : 100 + idx,
        summary: typeof item.summary === 'string' ? item.summary.trim() : '',
      }))
      .filter((entry) => Boolean(entry.path))
      .sort((a, b) => {
        const diff = (a.priority ?? 100) - (b.priority ?? 100);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });
  } catch {
    return [];
  }
}

/**
 * Returns ordered skill metadata summaries from `skills/index.json` without crashing if absent.
 */
export function listSkillSummaries(repoRoot: string = process.cwd()): SkillSummary[] {
  const entries = readManifestEntries(repoRoot);
  return entries.map((entry) => {
    const absPath = resolveSafeSkillPath(repoRoot, entry.path);
    let loaded = false;
    if (absPath) {
      try {
        loaded = fs.statSync(absPath).isFile();
      } catch {
        loaded = false;
      }
    }
    return {
      id: entry.id,
      title: entry.title,
      path: entry.path,
      target: entry.target,
      priority: entry.priority ?? 100,
      summary: entry.summary ?? '',
      loaded,
    };
  });
}

/**
 * Reads, strips YAML frontmatter from, and concatenates all skills matching `target`.
 * Returns an empty string gracefully when `skills/` or matching files are missing.
 */
export function loadSkillsForTarget(
  target: SkillTarget,
  repoRoot: string = process.cwd(),
): string {
  const entries = readManifestEntries(repoRoot);
  if (entries.length === 0) return '';

  const sections: string[] = [];
  for (const entry of entries) {
    if (!targetMatches(entry.target, target)) continue;
    const absPath = resolveSafeSkillPath(repoRoot, entry.path);
    if (!absPath) continue;
    try {
      const content = fs.readFileSync(absPath, 'utf8');
      const body = stripFrontmatter(content);
      if (!body) continue;
      sections.push(`## ${entry.title}\n${body}`);
    } catch {
      // Skip unreadable or missing individual skill files gracefully.
    }
  }

  return sections.join('\n\n---\n\n');
}
