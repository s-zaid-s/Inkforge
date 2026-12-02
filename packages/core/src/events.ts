import type {
  AuthorId, BranchName, CommitHash, IssueId, IsoTimestamp, ProposalId, RepoId, TagName,
} from './primitives.js';

export type DomainEvent =
  | { type: 'StoryRepoCreated'; repoId: RepoId; ownerId: AuthorId; at: IsoTimestamp }
  | { type: 'StoryRepoForked'; sourceRepoId: RepoId; forkedRepoId: RepoId; by: AuthorId; at: IsoTimestamp }
  | { type: 'CommitPushed'; repoId: RepoId; branch: BranchName; commitHash: CommitHash; authorId: AuthorId; at: IsoTimestamp }
  | { type: 'StoryTagged'; repoId: RepoId; tag: TagName; commitHash: CommitHash; at: IsoTimestamp }
  | { type: 'PlotProposalOpened'; proposalId: ProposalId; repoId: RepoId; number: number; at: IsoTimestamp }
  | { type: 'PlotProposalMerged'; proposalId: ProposalId; repoId: RepoId; mergeCommit: CommitHash; at: IsoTimestamp }
  | { type: 'PlotIssueResolved'; issueId: IssueId; repoId: RepoId; number: number; at: IsoTimestamp };

export type DomainEventListener = (event: DomainEvent) => void;

export interface IEventBus {
  publish(event: DomainEvent): void;
  subscribe(listener: DomainEventListener): () => void;
}
