import type {
  AuthorId, ChapterContent, ChapterSlug, CommitHash, IsoTimestamp, RepoId, StoryCommit,
} from '@inkforge/core';
import type { ParagraphBlameLine } from '@inkforge/ports';

export function computeCommitHash(params: {
  readonly repoId: RepoId;
  readonly parentHashes: readonly CommitHash[];
  readonly authorId: AuthorId;
  readonly message: string;
  readonly chapters: Readonly<Record<string, ChapterContent>>;
  readonly createdAt: IsoTimestamp;
}): CommitHash {
  const orderedChapters = Object.keys(params.chapters)
    .sort()
    .map((slug) => params.chapters[slug]);

  const raw = JSON.stringify({
    repoId: params.repoId,
    parentHashes: params.parentHashes,
    authorId: params.authorId,
    message: params.message,
    chapters: orderedChapters,
    createdAt: params.createdAt,
  });

  let lo = 0x811c9dc5;
  let hi = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    lo ^= ch;
    lo = Math.imul(lo, 0x01000193);
    hi ^= ch + (i & 0xff);
    hi = Math.imul(hi, 0x85ebca6b);
  }
  return `${(lo >>> 0).toString(16).padStart(8, '0')}${(hi >>> 0).toString(16).padStart(8, '0')}` as CommitHash;
}

export function findMergeBase(
  commits: ReadonlyMap<CommitHash, StoryCommit>,
  headA: CommitHash,
  headB: CommitHash
): CommitHash | null {
  const seenA = new Set<CommitHash>();
  const queueA: CommitHash[] = [headA];

  while (queueA.length > 0) {
    const hash = queueA.shift()!;
    if (seenA.has(hash)) continue;
    seenA.add(hash);
    const node = commits.get(hash);
    if (node) queueA.push(...node.parentHashes);
  }

  const seenB = new Set<CommitHash>();
  const queueB: CommitHash[] = [headB];
  while (queueB.length > 0) {
    const hash = queueB.shift()!;
    if (seenA.has(hash)) return hash;
    if (seenB.has(hash)) continue;
    seenB.add(hash);
    const node = commits.get(hash);
    if (node) queueB.push(...node.parentHashes);
  }

  return null;
}

export function traceChapterBlame(
  commits: ReadonlyMap<CommitHash, StoryCommit>,
  headHash: CommitHash,
  chapterSlug: ChapterSlug
): readonly ParagraphBlameLine[] {
  const head = commits.get(headHash);
  const currentChapter = head?.chapters[chapterSlug];
  if (!head || !currentChapter) return [];

  const lineage: StoryCommit[] = [];
  const visited = new Set<CommitHash>();
  const stack: CommitHash[] = [headHash];

  while (stack.length > 0) {
    const hash = stack.pop()!;
    if (visited.has(hash)) continue;
    visited.add(hash);
    const commit = commits.get(hash);
    if (!commit) continue;
    lineage.push(commit);
    for (let i = commit.parentHashes.length - 1; i >= 0; i--) {
      stack.push(commit.parentHashes[i]!);
    }
  }

  lineage.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return currentChapter.paragraphs.map((text, paragraphIndex) => {
    let origin = head;
    for (const candidate of lineage) {
      const chap = candidate.chapters[chapterSlug];
      if (!chap) continue;
      if (chap.paragraphs.includes(text)) {
        origin = candidate;
        break;
      }
    }
    return {
      paragraphIndex,
      text,
      authorId: origin.authorId,
      commitHash: origin.hash,
      committedAt: origin.createdAt,
    };
  });
}
