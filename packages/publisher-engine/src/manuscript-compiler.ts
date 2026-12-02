import type { StoryCommit, StoryRepository } from '@inkforge/core';
import type { CompiledManuscript } from '@inkforge/ports';
import { countWords } from '@inkforge/canon-engine';

export function compileCommitToManuscript(
  repo: StoryRepository,
  branchOrTag: string,
  commit: StoryCommit
): CompiledManuscript {
  const ordered = Object.values(commit.chapters).sort((a, b) => a.orderIndex - b.orderIndex);
  let totalWords = 0;
  const lines: string[] = [
    `# ${repo.title}`,
    `_${repo.synopsis}_`,
    '',
    '---',
    '',
  ];

  for (const chapter of ordered) {
    lines.push(`## ${chapter.title}`, '');
    for (const paragraph of chapter.paragraphs) {
      totalWords += countWords(paragraph);
      lines.push(paragraph, '');
    }
  }

  return {
    repoId: repo.id,
    title: repo.title,
    branchOrTag,
    commitHash: commit.hash,
    totalWords,
    estimatedReadingMinutes: Math.max(1, Math.ceil(totalWords / 230)),
    markdown: lines.join('
').trim(),
  };
}
