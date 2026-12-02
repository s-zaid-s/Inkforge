import type {
  CanonCharacterEntry, ChapterContent, ContinuityFinding, ContinuityReport, StoryRepository,
} from '@inkforge/core';
import type { IContinuityChecker } from '@inkforge/ports';

const ACTIVE_VERBS = ['said', 'whispered', 'shouted', 'walked', 'drew', 'replied', 'smiled', 'laughed'];

export class NarrativeContinuityChecker implements IContinuityChecker {
  evaluate(
    repo: StoryRepository,
    chapters: Readonly<Record<string, ChapterContent>>,
    canonCharacters: readonly CanonCharacterEntry[]
  ): ContinuityReport {
    const ordered = Object.values(chapters).sort((a, b) => a.orderIndex - b.orderIndex);
    const orderLookup = new Map(ordered.map((c) => [c.slug, c.orderIndex]));
    const findings: ContinuityFinding[] = [];
    let totalWordCount = 0;

    for (const chapter of ordered) {
      for (let idx = 0; idx < chapter.paragraphs.length; idx++) {
        const paragraph = chapter.paragraphs[idx]!;
        const lower = paragraph.toLowerCase();
        totalWordCount += countWords(paragraph);

        for (const term of repo.forbiddenTerms) {
          const clean = term.trim().toLowerCase();
          if (clean && lower.includes(clean)) {
            findings.push({
              ruleId: 'ANACHRONISM_FORBIDDEN_TERM',
              severity: 'ERROR',
              chapterSlug: chapter.slug,
              paragraphIndex: idx,
              message: `Forbidden or anachronistic term "${term}" appears in ${chapter.title}.`,
            });
          }
        }

        if (chapter.isFlashback) continue;

        for (const entry of canonCharacters) {
          if (entry.status !== 'DECEASED') continue;
          const deathChapterOrder = entry.statusChangedInChapter
            ? (orderLookup.get(entry.statusChangedInChapter) ?? -1)
            : -1;
          if (chapter.orderIndex <= deathChapterOrder) continue;

          const aliases = [entry.name, ...entry.aliases].map((n) => n.toLowerCase());
          const hasName = aliases.some((alias) => lower.includes(alias));
          const hasAction = ACTIVE_VERBS.some((verb) => lower.includes(verb));

          if (hasName && hasAction) {
            findings.push({
              ruleId: 'DECEASED_CHARACTER_ACTIVE',
              severity: 'ERROR',
              chapterSlug: chapter.slug,
              paragraphIndex: idx,
              message: `"${entry.name}" is marked DECEASED but appears active in ${chapter.title}.`,
            });
          }
        }
      }
    }

    return {
      passed: !findings.some((f) => f.severity === 'ERROR'),
      totalWordCount,
      estimatedReadingMinutes: Math.max(1, Math.ceil(totalWordCount / 230)),
      findings,
    };
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
