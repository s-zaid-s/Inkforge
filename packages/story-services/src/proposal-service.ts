import {
  DomainError, err, ok,
  type AuthorId, type ChapterSlug, type CommentId, type CommitHash,
  type IEventBus, type PlotProposal, type ProposalId, type Result,
  type ReviewId, type ReviewVerdict, type StoryCommit,
} from '@inkforge/core';
import type {
  IClock, IContinuityChecker, IDiffMergeEngine, IIdGenerator,
  IUnitOfWork, OpenPlotProposalInput,
} from '@inkforge/ports';
import { computeCommitHash, findMergeBase } from '@inkforge/vcs-engine';
import { evaluatePlotProposalMergeGate, extractLinkedIssueNumbers } from '@inkforge/review-engine';

export class ProposalService {
  constructor(
    private readonly uow: IUnitOfWork,
    private readonly diffMerge: IDiffMergeEngine,
    private readonly continuity: IContinuityChecker,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator,
    private readonly events: IEventBus
  ) {}

  async openPlotProposal(input: OpenPlotProposalInput): Promise<Result<PlotProposal>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(input.repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      if (input.sourceBranch === input.targetBranch) {
        return err(new DomainError('VALIDATION_ERROR', 'Source and target branches must differ.'));
      }

      const [src, tgt] = await Promise.all([
        repos.branches.find(input.repoId, input.sourceBranch),
        repos.branches.find(input.repoId, input.targetBranch),
      ]);
      if (!src || !tgt) return err(new DomainError('NOT_FOUND', 'Source and target branches must exist.'));

      const existing = await repos.proposals.listByRepo(input.repoId);
      const nextNum = existing.length + 1;
      const autoLinked = extractLinkedIssueNumbers(input.description);
      const linked = [...new Set([...(input.linkedIssueNumbers ?? []), ...autoLinked])];

      const now = this.clock.now();
      const proposal: PlotProposal = {
        id: this.ids.nextId('pr') as ProposalId,
        number: nextNum,
        repoId: input.repoId,
        title: input.title.trim(),
        description: input.description.trim(),
        sourceBranch: input.sourceBranch,
        targetBranch: input.targetBranch,
        authorId: input.authorId,
        linkedIssueNumbers: linked,
        reviews: [],
        inlineComments: [],
        status: 'OPEN',
        createdAt: now,
      };
      await repos.proposals.save(proposal);
      this.events.publish({ type: 'PlotProposalOpened', proposalId: proposal.id, repoId: input.repoId, number: nextNum, at: now });
      return ok(proposal);
    });
  }

  async addInlineComment(
    proposalId: ProposalId, authorId: AuthorId, chapterSlug: ChapterSlug,
    paragraphIndex: number, body: string, suggestedReplacement?: string
  ): Promise<Result<PlotProposal>> {
    return this.uow.runInTransaction(async (repos) => {
      const proposal = await repos.proposals.findById(proposalId);
      if (!proposal) return err(new DomainError('NOT_FOUND', 'Plot proposal not found.'));

      const updated: PlotProposal = {
        ...proposal,
        inlineComments: [
          ...proposal.inlineComments,
          {
            id: this.ids.nextId('cmt') as CommentId,
            authorId,
            chapterSlug,
            paragraphIndex,
            body: body.trim(),
            ...(suggestedReplacement ? { suggestedReplacement } : {}),
            resolved: false,
            createdAt: this.clock.now(),
          },
        ],
      };
      await repos.proposals.save(updated);
      return ok(updated);
    });
  }

  async submitEditorialReview(
    proposalId: ProposalId, reviewerId: AuthorId, verdict: ReviewVerdict, summary: string
  ): Promise<Result<PlotProposal>> {
    return this.uow.runInTransaction(async (repos) => {
      const proposal = await repos.proposals.findById(proposalId);
      if (!proposal) return err(new DomainError('NOT_FOUND', 'Plot proposal not found.'));
      if (proposal.status !== 'OPEN') return err(new DomainError('CONFLICT', 'Proposal is already closed.'));

      const updated: PlotProposal = {
        ...proposal,
        reviews: [
          ...proposal.reviews,
          {
            id: this.ids.nextId('rev') as ReviewId,
            reviewerId,
            verdict,
            summary: summary.trim(),
            submittedAt: this.clock.now(),
          },
        ],
      };
      await repos.proposals.save(updated);
      return ok(updated);
    });
  }

  async mergePlotProposal(proposalId: ProposalId, mergerId: AuthorId): Promise<Result<PlotProposal>> {
    return this.uow.runInTransaction(async (repos) => {
      const proposal = await repos.proposals.findById(proposalId);
      if (!proposal) return err(new DomainError('NOT_FOUND', 'Plot proposal not found.'));

      const repo = await repos.repos.findById(proposal.repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));

      const merger = repo.collaborators.find((c) => c.authorId === mergerId);
      if (!merger || merger.role === 'BETA_READER') {
        return err(new DomainError('UNAUTHORIZED', 'Not permitted to merge plot proposals.'));
      }

      const [srcRef, tgtRef] = await Promise.all([
        repos.branches.find(repo.id, proposal.sourceBranch),
        repos.branches.find(repo.id, proposal.targetBranch),
      ]);
      if (!srcRef || !tgtRef) return err(new DomainError('NOT_FOUND', 'Branch ref missing.'));

      const allCommits = await repos.commits.listByRepo(repo.id);
      const commitMap = new Map<CommitHash, StoryCommit>(allCommits.map((c) => [c.hash, c]));
      const srcCommit = commitMap.get(srcRef.headCommitHash)!;
      const tgtCommit = commitMap.get(tgtRef.headCommitHash)!;
      const baseHash = findMergeBase(commitMap, tgtCommit.hash, srcCommit.hash);
      const baseChapters = baseHash ? (commitMap.get(baseHash)?.chapters ?? {}) : {};

      const mergeResult = this.diffMerge.threeWayMerge(baseChapters, tgtCommit.chapters, srcCommit.chapters);
      if (mergeResult.hasConflicts) {
        return err(
          new DomainError('MERGE_CONFLICT', `Detected ${mergeResult.conflicts.length} paragraph merge conflict(s).`, {
            conflicts: mergeResult.conflicts,
          })
        );
      }

      const canonList = await repos.canon.listByRepo(repo.id);
      const continuityReport = this.continuity.evaluate(repo, mergeResult.mergedChapters, canonList);
      const gate = evaluatePlotProposalMergeGate(repo, proposal, continuityReport);
      if (!gate.ok) return gate;

      const now = this.clock.now();
      const mergeMessage = `Merge Plot Proposal #${proposal.number}: ${proposal.title}`;
      const mergeHash = computeCommitHash({
        repoId: repo.id,
        parentHashes: [tgtCommit.hash, srcCommit.hash],
        authorId: mergerId,
        message: mergeMessage,
        chapters: mergeResult.mergedChapters,
        createdAt: now,
      });

      await repos.commits.save({
        hash: mergeHash,
        repoId: repo.id,
        parentHashes: [tgtCommit.hash, srcCommit.hash],
        authorId: mergerId,
        message: mergeMessage,
        chapters: mergeResult.mergedChapters,
        createdAt: now,
      });
      await repos.branches.save({ ...tgtRef, headCommitHash: mergeHash, updatedAt: now });

      if (proposal.linkedIssueNumbers.length > 0) {
        const repoIssues = await repos.issues.listByRepo(repo.id);
        for (const issue of repoIssues) {
          if (proposal.linkedIssueNumbers.includes(issue.number) && issue.status === 'OPEN') {
            await repos.issues.save({ ...issue, status: 'RESOLVED', resolvedAt: now });
            this.events.publish({ type: 'PlotIssueResolved', issueId: issue.id, repoId: repo.id, number: issue.number, at: now });
          }
        }
      }

      const merged: PlotProposal = {
        ...proposal,
        status: 'MERGED',
        mergedCommitHash: mergeHash,
        closedAt: now,
      };
      await repos.proposals.save(merged);
      this.events.publish({ type: 'PlotProposalMerged', proposalId: proposal.id, repoId: repo.id, mergeCommit: mergeHash, at: now });
      return ok(merged);
    });
  }
}
