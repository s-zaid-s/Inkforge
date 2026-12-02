import {
  DomainError, err, ok,
  type ContinuityReport, type PlotProposal, type Result, type StoryRepository,
} from '@inkforge/core';

export function evaluatePlotProposalMergeGate(
  repo: StoryRepository,
  proposal: PlotProposal,
  continuityReport: ContinuityReport
): Result<void> {
  if (proposal.status !== 'OPEN') {
    return err(new DomainError('CONFLICT', `Plot proposal #${proposal.number} is already ${proposal.status}.`));
  }

  const unresolved = proposal.inlineComments.filter((c) => !c.resolved);
  if (unresolved.length > 0) {
    return err(
      new DomainError('BRANCH_PROTECTED', `${unresolved.length} inline editorial comment(s) remain unresolved.`)
    );
  }

  const rule = repo.branchProtection[proposal.targetBranch];
  if (!rule) return ok(undefined);

  if (rule.requirePassingContinuityChecks && !continuityReport.passed) {
    return err(
      new DomainError(
        'CONTINUITY_FAILED',
        `Cannot merge into "${proposal.targetBranch}": ${continuityReport.findings.length} continuity error(s) found.`
      )
    );
  }

  const roleByAuthor = new Map(repo.collaborators.map((c) => [c.authorId, c.role]));
  const latestByReviewer = new Map<string, PlotProposal['reviews'][number]>();
  for (const review of proposal.reviews) {
    latestByReviewer.set(review.reviewerId, review);
  }

  for (const review of latestByReviewer.values()) {
    if (review.verdict === 'CHANGES_REQUESTED') {
      return err(new DomainError('BRANCH_PROTECTED', `Reviewer ${review.reviewerId} requested changes before merge.`));
    }
  }

  let editorApprovals = 0;
  for (const review of latestByReviewer.values()) {
    if (review.verdict !== 'APPROVED') continue;
    const role = roleByAuthor.get(review.reviewerId);
    if (role === 'EDITOR' || role === 'OWNER') {
      editorApprovals += 1;
    }
  }

  if (editorApprovals < rule.requiredEditorApprovals) {
    return err(
      new DomainError(
        'BRANCH_PROTECTED',
        `Requires ${rule.requiredEditorApprovals} editor/owner approval(s), currently has ${editorApprovals}.`
      )
    );
  }

  return ok(undefined);
}

export function extractLinkedIssueNumbers(text: string): readonly number[] {
  const matches = text.matchAll(/(?:fixes|closes|resolves)\s+#(\d+)/gi);
  const numbers = new Set<number>();
  for (const match of matches) {
    const value = Number(match[1]);
    if (Number.isInteger(value) && value > 0) numbers.add(value);
  }
  return [...numbers].sort((a, b) => a - b);
}
