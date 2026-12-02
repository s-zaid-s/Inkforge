import type { IsoTimestamp } from '@inkforge/core';
import type { IClock, IIdGenerator, IInkForgeClient } from '@inkforge/ports';
import { NarrativeDiffMergeEngine } from '@inkforge/vcs-engine';
import { NarrativeContinuityChecker } from '@inkforge/canon-engine';
import { InMemoryStoryStore } from '@inkforge/storage-offline';
import {
  CanonService, IssueAndPublisherService, ProposalService, RepoVcsService, SynchronousEventBus,
} from '@inkforge/story-services';

export interface OfflineInkForgeDependencies {
  readonly clock?: IClock;
  readonly ids?: IIdGenerator;
  readonly store?: InMemoryStoryStore;
}

export function createOfflineInkForgeClient(deps: OfflineInkForgeDependencies = {}): IInkForgeClient {
  let seq = 0;
  const clock: IClock = deps.clock ?? { now: () => new Date().toISOString() as IsoTimestamp };
  const ids: IIdGenerator = deps.ids ?? { nextId: (prefix) => `${prefix}_${++seq}` };
  const store = deps.store ?? new InMemoryStoryStore();
  const events = new SynchronousEventBus();

  const vcs = new RepoVcsService(store, clock, ids, events);
  const canon = new CanonService(store, new NarrativeContinuityChecker(), clock, ids);
  const proposals = new ProposalService(
    store,
    new NarrativeDiffMergeEngine(),
    new NarrativeContinuityChecker(),
    clock,
    ids,
    events
  );
  const issuesAndPublisher = new IssueAndPublisherService(store, clock, ids);

  return {
    createRepo: (input) => vcs.createRepo(input),
    listRepos: () => store.repositories.repos.listAll(),
    addCollaborator: (repoId, actorId, authorId, name, role) => vcs.addCollaborator(repoId, actorId, authorId, name, role),
    setBranchProtection: (repoId, actorId, branch, rule) => vcs.setBranchProtection(repoId, actorId, branch, rule),
    forkRepo: (srcId, slug, ownerId, name) => vcs.forkRepo(srcId, slug, ownerId, name),
    createBranch: (repoId, actorId, newB, fromB) => vcs.createBranch(repoId, actorId, newB, fromB),
    commitChapters: (input) => vcs.commitChapters(input),
    createTag: (repoId, actorId, tag, branch, notes) => vcs.createTag(repoId, actorId, tag, branch, notes),
    blameChapter: (repoId, branch, slug) => vcs.blameChapter(repoId, branch, slug),
    upsertCanonCharacter: (repoId, actorId, entry) => canon.upsertCanonCharacter(repoId, actorId, entry),
    runContinuityCheck: (repoId, branch) => canon.runContinuityCheck(repoId, branch),
    openPlotProposal: (input) => proposals.openPlotProposal(input),
    addInlineComment: (pId, aId, slug, idx, body, rep) => proposals.addInlineComment(pId, aId, slug, idx, body, rep),
    submitEditorialReview: (pId, rId, verdict, sum) => proposals.submitEditorialReview(pId, rId, verdict, sum),
    mergePlotProposal: (pId, mId) => proposals.mergePlotProposal(pId, mId),
    createPlotIssue: (repoId, aId, title, desc, cat, ms) => issuesAndPublisher.createPlotIssue(repoId, aId, title, desc, cat, ms),
    listIssues: (repoId) => store.repositories.issues.listByRepo(repoId),
    compileManuscript: (repoId, branch) => issuesAndPublisher.compileManuscript(repoId, branch),
  };
}
