import type { AuthorId, BranchName, ChapterSlug, TagName } from '@inkforge/core';
import { createOfflineInkForgeClient } from '@inkforge/client';
import { ManualClock, OfflineNetworkGuard } from '@inkforge/storage-offline';

export interface NovelSimulationSummary {
  readonly repoSlug: string;
  readonly mergedProposals: number;
  readonly resolvedIssues: number;
  readonly totalWordCount: number;
  readonly forkCount: number;
}

export async function runMultiAuthorNovelSimulation(chapterCount = 6): Promise<NovelSimulationSummary> {
  const guard = new OfflineNetworkGuard();
  guard.install();
  try {
    const clock = new ManualClock('2026-12-02T09:00:00.000Z');
    const client = createOfflineInkForgeClient({ clock });

    const lead = 'author_lead' as AuthorId;
    const coAuthor = 'author_co' as AuthorId;
    const editor = 'author_ed' as AuthorId;
    const main = 'main' as BranchName;

    const repoRes = await client.createRepo({
      slug: 'salford-chronicles',
      title: 'The Salford Quays Chronicles',
      synopsis: 'A multi-author anthology woven along the Manchester Ship Canal.',
      genre: 'Speculative Fiction',
      visibility: 'PUBLIC',
      license: 'CC_BY_SA',
      ownerId: lead,
      ownerDisplayName: 'Eleanor',
      forbiddenTerms: ['lorem ipsum'],
    });
    if (!repoRes.ok) throw repoRes.error;
    const repoId = repoRes.value.id;

    await client.addCollaborator(repoId, lead, coAuthor, 'Tariq', 'CO_AUTHOR');
    await client.addCollaborator(repoId, lead, editor, 'Hannah', 'EDITOR');
    await client.setBranchProtection(repoId, lead, main, {
      requiredEditorApprovals: 1,
      requirePassingContinuityChecks: true,
      blockDirectCommits: true,
    });

    let mergedCount = 0;
    for (let i = 1; i <= chapterCount; i++) {
      clock.advanceMinutes(30);
      const author = i % 2 === 1 ? lead : coAuthor;
      const issue = await client.createPlotIssue(
        repoId,
        editor,
        `Draft and review Chapter ${i}`,
        `Ensure Chapter ${i} advances the canal mystery arc.`,
        'PACING',
        i <= 3 ? 'Act I' : 'Act II'
      );
      if (!issue.ok) throw issue.error;

      const branch = `feat-chapter-${i}` as BranchName;
      await client.createBranch(repoId, author, branch, main);
      await client.commitChapters({
        repoId,
        branch,
        authorId: author,
        message: `Write Chapter ${i}`,
        chapters: [{
          slug: `chapter-${i}` as ChapterSlug,
          orderIndex: i - 1,
          title: `Chapter ${i}: Echoes on the Water`,
          paragraphs: [
            `Morning mist drifted across the iron swing bridge in Chapter ${i}.`,
            'Every lantern along the quay held a coded brass lens.',
          ],
        }],
      });

      const pr = await client.openPlotProposal({
        repoId,
        title: `Publish Chapter ${i}`,
        description: `Adds Chapter ${i}. Fixes #${issue.value.number}`,
        sourceBranch: branch,
        targetBranch: main,
        authorId: author,
      });
      if (!pr.ok) throw pr.error;

      await client.submitEditorialReview(pr.value.id, editor, 'APPROVED', `Chapter ${i} approved by editorial.`);
      const merged = await client.mergePlotProposal(pr.value.id, editor);
      if (!merged.ok) throw merged.error;
      mergedCount += 1;
    }

    await client.createTag(repoId, lead, 'v1.0-anthology' as TagName, main, 'First complete anthology release');
    await client.forkRepo(repoId, 'salford-chronicles-remix', 'author_fan' as AuthorId, 'Samira');

    const issues = await client.listIssues(repoId);
    const manuscript = await client.compileManuscript(repoId, main);
    if (!manuscript.ok) throw manuscript.error;
    const allRepos = await client.listRepos();

    return {
      repoSlug: repoRes.value.slug,
      mergedProposals: mergedCount,
      resolvedIssues: issues.filter((iss) => iss.status === 'RESOLVED').length,
      totalWordCount: manuscript.value.totalWords,
      forkCount: allRepos.filter((r) => r.forkedFromRepoId === repoId).length,
    };
  } finally {
    guard.uninstall();
  }
}
