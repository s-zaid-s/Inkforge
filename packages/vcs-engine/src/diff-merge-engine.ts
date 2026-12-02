import type { ChapterContent, ChapterSlug } from '@inkforge/core';
import type {
  ChapterDiff, IDiffMergeEngine, MergeConflictHunk, ParagraphDiffHunk, ThreeWayMergeResult,
} from '@inkforge/ports';

export class NarrativeDiffMergeEngine implements IDiffMergeEngine {
  diffChapters(
    base: Readonly<Record<string, ChapterContent>>,
    target: Readonly<Record<string, ChapterContent>>
  ): readonly ChapterDiff[] {
    const slugs = [...new Set([...Object.keys(base), ...Object.keys(target)])].sort();
    const diffs: ChapterDiff[] = [];

    for (const slug of slugs) {
      const before = base[slug];
      const after = target[slug];
      const typedSlug = slug as ChapterSlug;

      if (!before && after) {
        diffs.push({
          chapterSlug: typedSlug,
          status: 'ADDED',
          hunks: after.paragraphs.map((text) => ({ type: 'ADDED', text })),
        });
      } else if (before && !after) {
        diffs.push({
          chapterSlug: typedSlug,
          status: 'REMOVED',
          hunks: before.paragraphs.map((text) => ({ type: 'REMOVED', text })),
        });
      } else if (before && after) {
        const hunks = computeParagraphHunks(before.paragraphs, after.paragraphs);
        const modified = before.title !== after.title || hunks.some((h) => h.type !== 'EQUAL');
        diffs.push({
          chapterSlug: typedSlug,
          status: modified ? 'MODIFIED' : 'UNCHANGED',
          hunks,
        });
      }
    }

    return diffs;
  }

  threeWayMerge(
    base: Readonly<Record<string, ChapterContent>>,
    ours: Readonly<Record<string, ChapterContent>>,
    theirs: Readonly<Record<string, ChapterContent>>
  ): ThreeWayMergeResult {
    const slugs = [...new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])].sort();
    const mergedChapters: Record<string, ChapterContent> = {};
    const conflicts: MergeConflictHunk[] = [];

    for (const slug of slugs) {
      const ancestor = base[slug];
      const oursChap = ours[slug];
      const theirsChap = theirs[slug];

      if (!oursChap && !theirsChap) continue;
      if (!oursChap && theirsChap) {
        mergedChapters[slug] = theirsChap;
        continue;
      }
      if (oursChap && !theirsChap) {
        mergedChapters[slug] = oursChap;
        continue;
      }

      const left = oursChap!;
      const right = theirsChap!;
      const baseParas = ancestor?.paragraphs ?? [];
      const length = Math.max(baseParas.length, left.paragraphs.length, right.paragraphs.length);
      const combined: string[] = [];

      for (let i = 0; i < length; i++) {
        const b = baseParas[i];
        const l = left.paragraphs[i];
        const r = right.paragraphs[i];

        if (l === r) {
          if (l !== undefined) combined.push(l);
        } else if (l === b) {
          if (r !== undefined) combined.push(r);
        } else if (r === b) {
          if (l !== undefined) combined.push(l);
        } else {
          conflicts.push({
            chapterSlug: slug as ChapterSlug,
            paragraphIndex: i,
            ours: l ?? '',
            theirs: r ?? '',
          });
          combined.push(l ?? r ?? '');
        }
      }

      mergedChapters[slug] = {
        slug: left.slug,
        orderIndex: right.orderIndex,
        title: right.title !== ancestor?.title ? right.title : left.title,
        ...(right.isFlashback ?? left.isFlashback ? { isFlashback: true } : {}),
        paragraphs: combined,
      };
    }

    return {
      hasConflicts: conflicts.length > 0,
      mergedChapters,
      conflicts,
    };
  }
}

function computeParagraphHunks(base: readonly string[], target: readonly string[]): readonly ParagraphDiffHunk[] {
  const m = base.length;
  const n = target.length;
  const table: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (base[i] === target[j]) {
        table[i]![j] = 1 + (table[i + 1]?.[j + 1] ?? 0);
      } else {
        table[i]![j] = Math.max(table[i + 1]?.[j] ?? 0, table[i]?.[j + 1] ?? 0);
      }
    }
  }

  const hunks: ParagraphDiffHunk[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (base[i] === target[j]) {
      hunks.push({ type: 'EQUAL', text: base[i]! });
      i++;
      j++;
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      hunks.push({ type: 'REMOVED', text: base[i]! });
      i++;
    } else {
      hunks.push({ type: 'ADDED', text: target[j]! });
      j++;
    }
  }

  while (i < m) hunks.push({ type: 'REMOVED', text: base[i++]! });
  while (j < n) hunks.push({ type: 'ADDED', text: target[j++]! });

  return hunks;
}
