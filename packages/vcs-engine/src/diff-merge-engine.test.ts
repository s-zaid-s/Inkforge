import { describe, expect, it } from 'vitest';
import type { AuthorId, ChapterContent, ChapterSlug, IsoTimestamp, RepoId, StoryCommit } from '@inkforge/core';
import { computeCommitHash, traceChapterBlame } from './commit-dag.js';
import { NarrativeDiffMergeEngine } from './diff-merge-engine.js';

describe('NarrativeDiffMergeEngine & Blame', () => {
  const engine = new NarrativeDiffMergeEngine();
  const slug = 'chapter-1' as ChapterSlug;

  const base: Record<string, ChapterContent> = {
    [slug]: {
      slug,
      orderIndex: 0,
      title: 'Chapter 1: The Fog',
      paragraphs: [
        'Rain tapped against the leaded window.',
        'Inspector Finch opened the brass envelope.',
      ],
    },
  };

  it('merges non-overlapping co-author edits cleanly', () => {
    const ours: Record<string, ChapterContent> = {
      [slug]: {
        ...base[slug]!,
        paragraphs: [
          'Cold autumn rain tapped against the leaded window.',
          'Inspector Finch opened the brass envelope.',
        ],
      },
    };
    const theirs: Record<string, ChapterContent> = {
      [slug]: {
        ...base[slug]!,
        paragraphs: [
          'Rain tapped against the leaded window.',
          'Inspector Finch opened the brass envelope with trembling hands.',
        ],
      },
    };

    const result = engine.threeWayMerge(base, ours, theirs);
    expect(result.hasConflicts).toBe(false);
    expect(result.mergedChapters[slug]?.paragraphs).toEqual([
      'Cold autumn rain tapped against the leaded window.',
      'Inspector Finch opened the brass envelope with trembling hands.',
    ]);
  });

  it('flags a merge conflict when two authors rewrite the same paragraph', () => {
    const ours: Record<string, ChapterContent> = {
      [slug]: { ...base[slug]!, paragraphs: ['Draft A', 'Inspector Finch opened the brass envelope.'] },
    };
    const theirs: Record<string, ChapterContent> = {
      [slug]: { ...base[slug]!, paragraphs: ['Draft B', 'Inspector Finch opened the brass envelope.'] },
    };

    const result = engine.threeWayMerge(base, ours, theirs);
    expect(result.hasConflicts).toBe(true);
    expect(result.conflicts[0]?.paragraphIndex).toBe(0);
  });

  it('traces paragraph authorship across commits', () => {
    const repoId = 'repo_1' as RepoId;
    const alice = 'alice' as AuthorId;
    const bob = 'bob' as AuthorId;
    const t1 = '2026-12-01T10:00:00.000Z' as IsoTimestamp;
    const t2 = '2026-12-01T11:00:00.000Z' as IsoTimestamp;

    const h1 = computeCommitHash({ repoId, parentHashes: [], authorId: alice, message: 'p1', chapters: base, createdAt: t1 });
    const c1: StoryCommit = { hash: h1, repoId, parentHashes: [], authorId: alice, message: 'p1', chapters: base, createdAt: t1 };

    const updated: Record<string, ChapterContent> = {
      [slug]: {
        ...base[slug]!,
        paragraphs: [...base[slug]!.paragraphs, 'A third paragraph added by Bob.'],
      },
    };
    const h2 = computeCommitHash({ repoId, parentHashes: [h1], authorId: bob, message: 'p2', chapters: updated, createdAt: t2 });
    const c2: StoryCommit = { hash: h2, repoId, parentHashes: [h1], authorId: bob, message: 'p2', chapters: updated, createdAt: t2 };

    const blame = traceChapterBlame(new Map([[h1, c1], [h2, c2]]), h2, slug);
    expect(blame[0]?.authorId).toBe(alice);
    expect(blame[2]?.authorId).toBe(bob);
  });
});
