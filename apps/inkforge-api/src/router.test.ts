import { describe, expect, it } from 'vitest';
import type { AuthorId, BranchName, ChapterSlug, TagName } from '@inkforge/core';
import { createOfflineInkForgeClient, InkForgeHttpClient, type HttpResponse } from '@inkforge/client';
import { OfflineNetworkGuard } from '@inkforge/storage-offline';
import { createInkForgeRouter } from './router.js';

describe('InkForge REST Router (In-Process Offline)', () => {
  it('enforces branch protection, continuity CI, editorial review, issue resolution, forking, and manuscript compilation', async () => {
    const guard = new OfflineNetworkGuard();
    guard.install();
    try {
      const router = createInkForgeRouter(createOfflineInkForgeClient());
      const client = new InkForgeHttpClient({
        request: async <T>(method: 'GET' | 'POST', path: string, body?: unknown) =>
          (await router({ method, url: path, body })) as HttpResponse<T>,
      });

      const alice = 'author_alice' as AuthorId;
      const bob = 'author_bob' as AuthorId;
      const main = 'main' as BranchName;
      const ch1 = 'chapter-1' as ChapterSlug;
      const ch2 = 'chapter-2' as ChapterSlug;

      const created = await client.createRepo({
        slug: 'the-glass-observatory',
        title: 'The Glass Observatory',
        synopsis: 'A Victorian astronomical mystery in Manchester.',
        genre: 'Mystery',
        visibility: 'PUBLIC',
        license: 'OPEN_CANON',
        ownerId: alice,
        ownerDisplayName: 'Alice',
        forbiddenTerms: ['mobile phone'],
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const repoId = created.value.id;

      await client.addCollaborator(repoId, alice, bob, 'Bob', 'CO_AUTHOR');
      await client.commitChapters({
        repoId,
        branch: main,
        authorId: alice,
        message: 'Draft Chapter 1',
        chapters: [{ slug: ch1, orderIndex: 0, title: 'Chapter 1: The Comet', paragraphs: ['Professor Sterling collapsed beside the brass telescope, dead before midnight.'] }],
      });

      await client.upsertCanonCharacter(repoId, alice, {
        name: 'Professor Sterling',
        aliases: ['Sterling'],
        status: 'DECEASED',
        statusChangedInChapter: ch1,
        summary: 'Chief astronomer found dead in Ch 1.',
      });

      await client.setBranchProtection(repoId, alice, main, {
        requiredEditorApprovals: 1,
        requirePassingContinuityChecks: true,
        blockDirectCommits: true,
      });

      const issue = await client.createPlotIssue(repoId, alice, 'Explain the missing star chart', 'Need a scene showing who took the chart.', 'PLOT_HOLE', 'Act I');
      expect(issue.ok).toBe(true);

      const twistBranch = 'feat-ch2-twist' as BranchName;
      await client.createBranch(repoId, bob, twistBranch, main);
      await client.commitChapters({
        repoId,
        branch: twistBranch,
        authorId: bob,
        message: 'Add Chapter 2 draft',
        chapters: [{ slug: ch2, orderIndex: 1, title: 'Chapter 2: The Vault', paragraphs: ['Professor Sterling smiled and whispered the vault combination.'] }],
      });

      const pr = await client.openPlotProposal({
        repoId,
        title: 'Add Chapter 2 vault scene',
        description: 'Resolves the chart mystery. Fixes #1',
        sourceBranch: twistBranch,
        targetBranch: main,
        authorId: bob,
      });
      expect(pr.ok).toBe(true);
      if (!pr.ok) return;

      await client.submitEditorialReview(pr.value.id, alice, 'APPROVED', 'Great pacing, let us merge.');
      const blockedMerge = await client.mergePlotProposal(pr.value.id, alice);
      expect(blockedMerge.ok).toBe(false);
      if (!blockedMerge.ok) expect(blockedMerge.error.code).toBe('CONTINUITY_FAILED');

      await client.commitChapters({
        repoId,
        branch: twistBranch,
        authorId: bob,
        message: 'Fix continuity: Sterling journal entry instead',
        chapters: [{ slug: ch2, orderIndex: 1, title: 'Chapter 2: The Vault', paragraphs: ['Clara read the final page of Sterling’s leather journal.'] }],
      });

      const merged = await client.mergePlotProposal(pr.value.id, alice);
      expect(merged.ok).toBe(true);

      const issuesAfter = await client.listIssues(repoId);
      expect(issuesAfter[0]?.status).toBe('RESOLVED');

      const blame = await client.blameChapter(repoId, main, ch2);
      expect(blame.ok).toBe(true);
      if (blame.ok) expect(blame.value[0]?.authorId).toBe(bob);

      await client.createTag(repoId, alice, 'v1.0-act-1' as TagName, main, 'Completed Act I');
      const fork = await client.forkRepo(repoId, 'observatory-spinoff', 'charlie' as AuthorId, 'Charlie');
      expect(fork.ok).toBe(true);

      const book = await client.compileManuscript(repoId, main);
      expect(book.ok).toBe(true);
      if (book.ok) expect(book.value.markdown).toContain('Chapter 2: The Vault');
    } finally {
      guard.uninstall();
    }
  });
});
