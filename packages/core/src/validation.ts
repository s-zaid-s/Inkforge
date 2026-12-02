import type { BranchName, ChapterSlug, TagName } from './primitives.js';
import { DomainError, err, ok, type Result } from './result.js';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REF_PATTERN = /^[a-zA-Z0-9._/-]+$/;

export function parseSlug(raw: string, label = 'Slug'): Result<string> {
  const normalized = raw.trim().toLowerCase();
  if (!SLUG_PATTERN.test(normalized)) {
    return err(new DomainError('VALIDATION_ERROR', `${label} must use lowercase letters, numbers, and single hyphens.`));
  }
  return ok(normalized);
}

export function parseChapterSlug(raw: string): Result<ChapterSlug> {
  const res = parseSlug(raw, 'Chapter slug');
  return res.ok ? ok(res.value as ChapterSlug) : res;
}

export function parseBranchName(raw: string): Result<BranchName> {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.includes('..') || !REF_PATTERN.test(trimmed)) {
    return err(new DomainError('VALIDATION_ERROR', `Invalid branch name: "${raw}".`));
  }
  return ok(trimmed as BranchName);
}

export function parseTagName(raw: string): Result<TagName> {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || !REF_PATTERN.test(trimmed)) {
    return err(new DomainError('VALIDATION_ERROR', `Invalid tag name: "${raw}".`));
  }
  return ok(trimmed as TagName);
}

export function requireNonEmpty(raw: string, fieldName: string): Result<string> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return err(new DomainError('VALIDATION_ERROR', `${fieldName} cannot be empty.`));
  }
  return ok(trimmed);
}
