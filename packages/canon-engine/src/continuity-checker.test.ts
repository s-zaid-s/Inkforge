import { describe, expect, it } from 'vitest';
import type {
  AuthorId, BranchName, CanonCharacterEntry, CanonEntryId, ChapterContent,
  ChapterSlug, IsoTimestamp, RepoId, StoryRepository,
} from '@inkforge/core';
import { NarrativeContinuityChecker } from './continuity-checker.js';

describe('NarrativeContinuityChecker', () => {
  const checker = new NarrativeContinuityChecker();
  const now = '2026-12-01T10:00:00.000Z' as IsoTimestamp;

  const repo: StoryRepository = {
    id: 'repo_1' as RepoId,
    slug: 'clockwork-abbey',
    title: 'The Clockwork Abbey',
    synopsis: 'Victorian steampunk mystery.',
    genre: 'Historical Mystery',
    visibility: 'PUBLIC',
    license: 'OPEN_CANON',
    defaultBranch: 'main' as BranchName,
    collaborators: [{ authorId: 'a1' as AuthorId, displayName: 'Clara', role: 'OWNER', joinedAt: now }],
    branchProtection: {},
    forbiddenTerms: ['smartphone', 'internet'],
    createdAt: now,
  };

  const lordVane: CanonCharacterEntry = {
    id: 'can_1' as CanonEntryId,
    repoId: repo.id,
    name: 'Lord Vane',
    aliases: ['Vane'],
    status: 'DECEASED',
    statusChangedInChapter: 'ch-1' as ChapterSlug,
    summary: 'Poisoned at the solstice banquet.',
    updatedAt: now,
  };

  it('catches deceased characters speaking in later chapters while permitting flashbacks', () => {
    const chapters: Record<string, ChapterContent> = {
      'ch-1': { slug: 'ch-1' as ChapterSlug, orderIndex: 0, title: 'Ch 1', paragraphs: ['Lord Vane collapsed at midnight.'] },
      'ch-2': { slug: 'ch-2' as ChapterSlug, orderIndex: 1, title: 'Ch 2', paragraphs: ['Lord Vane smiled and whispered the secret code.'] },
    };

    const report = checker.evaluate(repo, chapters, [lordVane]);
    expect(report.passed).toBe(false);
    expect(report.findings[0]?.ruleId).toBe('DECEASED_CHARACTER_ACTIVE');

    const withFlashback: Record<string, ChapterContent> = {
      ...chapters,
      'ch-2': { ...chapters['ch-2']!, isFlashback: true },
    };
    expect(checker.evaluate(repo, withFlashback, [lordVane]).passed).toBe(true);
  });
});
