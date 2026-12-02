import type {
  BranchName, BranchRef, CanonCharacterEntry, CanonEntryId, CommitHash,
  IssueId, PlotIssue, PlotProposal, ProposalId, RepoId, StoryCommit,
  StoryRepository, StoryTag, TagName,
} from '@inkforge/core';

export interface IStoryRepoRepository {
  findById(id: RepoId): Promise<StoryRepository | null>;
  findBySlug(slug: string): Promise<StoryRepository | null>;
  listAll(): Promise<readonly StoryRepository[]>;
  save(repo: StoryRepository): Promise<void>;
}

export interface ICommitRepository {
  findByHash(repoId: RepoId, hash: CommitHash): Promise<StoryCommit | null>;
  listByRepo(repoId: RepoId): Promise<readonly StoryCommit[]>;
  save(commit: StoryCommit): Promise<void>;
}

export interface IBranchRepository {
  find(repoId: RepoId, name: BranchName): Promise<BranchRef | null>;
  listByRepo(repoId: RepoId): Promise<readonly BranchRef[]>;
  save(branch: BranchRef): Promise<void>;
}

export interface ITagRepository {
  find(repoId: RepoId, name: TagName): Promise<StoryTag | null>;
  listByRepo(repoId: RepoId): Promise<readonly StoryTag[]>;
  save(tag: StoryTag): Promise<void>;
}

export interface IProposalRepository {
  findById(id: ProposalId): Promise<PlotProposal | null>;
  listByRepo(repoId: RepoId): Promise<readonly PlotProposal[]>;
  save(proposal: PlotProposal): Promise<void>;
}

export interface IIssueRepository {
  findById(id: IssueId): Promise<PlotIssue | null>;
  listByRepo(repoId: RepoId): Promise<readonly PlotIssue[]>;
  save(issue: PlotIssue): Promise<void>;
}

export interface ICanonRepository {
  findById(id: CanonEntryId): Promise<CanonCharacterEntry | null>;
  listByRepo(repoId: RepoId): Promise<readonly CanonCharacterEntry[]>;
  save(entry: CanonCharacterEntry): Promise<void>;
}

export interface IRepositoryRegistry {
  readonly repos: IStoryRepoRepository;
  readonly commits: ICommitRepository;
  readonly branches: IBranchRepository;
  readonly tags: ITagRepository;
  readonly proposals: IProposalRepository;
  readonly issues: IIssueRepository;
  readonly canon: ICanonRepository;
}

export interface IUnitOfWork {
  runInTransaction<T>(work: (repos: IRepositoryRegistry) => Promise<T>): Promise<T>;
}
