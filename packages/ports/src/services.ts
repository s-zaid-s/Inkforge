import type {
  AuthorId, BranchName, BranchProtectionRule, CanonCharacterEntry,
  ChapterContent, ChapterSlug, CollaboratorRole, CommitHash, ContinuityReport,
  IsoTimestamp, PlotIssue, PlotIssueCategory, PlotProposal, ProposalId, RepoId,
  RepoVisibility, Result, ReviewVerdict, StoryCommit, StoryLicense,
  StoryRepository, StoryTag, TagName,
} from '@inkforge/core';

export interface IClock {
  now(): IsoTimestamp;
}

export interface IIdGenerator {
  nextId(prefix: string): string;
}

export interface INetworkGuard {
  install(): void;
  uninstall(): void;
  isActive(): boolean;
}

export interface ParagraphDiffHunk {
  readonly type: 'EQUAL' | 'ADDED' | 'REMOVED';
  readonly text: string;
}

export interface ChapterDiff {
  readonly chapterSlug: ChapterSlug;
  readonly status: 'ADDED' | 'REMOVED' | 'MODIFIED' | 'UNCHANGED';
  readonly hunks: readonly ParagraphDiffHunk[];
}

export interface MergeConflictHunk {
  readonly chapterSlug: ChapterSlug;
  readonly paragraphIndex: number;
  readonly ours: string;
  readonly theirs: string;
}

export interface ThreeWayMergeResult {
  readonly hasConflicts: boolean;
  readonly mergedChapters: Readonly<Record<string, ChapterContent>>;
  readonly conflicts: readonly MergeConflictHunk[];
}

export interface ParagraphBlameLine {
  readonly paragraphIndex: number;
  readonly text: string;
  readonly authorId: AuthorId;
  readonly commitHash: CommitHash;
  readonly committedAt: IsoTimestamp;
}

export interface IDiffMergeEngine {
  diffChapters(
    base: Readonly<Record<string, ChapterContent>>,
    target: Readonly<Record<string, ChapterContent>>
  ): readonly ChapterDiff[];
  threeWayMerge(
    base: Readonly<Record<string, ChapterContent>>,
    ours: Readonly<Record<string, ChapterContent>>,
    theirs: Readonly<Record<string, ChapterContent>>
  ): ThreeWayMergeResult;
}

export interface IContinuityChecker {
  evaluate(
    repo: StoryRepository,
    chapters: Readonly<Record<string, ChapterContent>>,
    canonCharacters: readonly CanonCharacterEntry[]
  ): ContinuityReport;
}

export interface CreateStoryRepoInput {
  readonly slug: string;
  readonly title: string;
  readonly synopsis: string;
  readonly genre: string;
  readonly visibility: RepoVisibility;
  readonly license: StoryLicense;
  readonly ownerId: AuthorId;
  readonly ownerDisplayName: string;
  readonly forbiddenTerms?: readonly string[];
}

export interface CommitChaptersInput {
  readonly repoId: RepoId;
  readonly branch: BranchName;
  readonly authorId: AuthorId;
  readonly message: string;
  readonly chapters: readonly ChapterContent[];
}

export interface OpenPlotProposalInput {
  readonly repoId: RepoId;
  readonly title: string;
  readonly description: string;
  readonly sourceBranch: BranchName;
  readonly targetBranch: BranchName;
  readonly authorId: AuthorId;
  readonly linkedIssueNumbers?: readonly number[];
}

export interface CompiledManuscript {
  readonly repoId: RepoId;
  readonly title: string;
  readonly branchOrTag: string;
  readonly commitHash: CommitHash;
  readonly totalWords: number;
  readonly estimatedReadingMinutes: number;
  readonly markdown: string;
}

export interface IInkForgeClient {
  createRepo(input: CreateStoryRepoInput): Promise<Result<StoryRepository>>;
  listRepos(): Promise<readonly StoryRepository[]>;
  addCollaborator(repoId: RepoId, actorId: AuthorId, authorId: AuthorId, displayName: string, role: CollaboratorRole): Promise<Result<StoryRepository>>;
  setBranchProtection(repoId: RepoId, actorId: AuthorId, branch: BranchName, rule: BranchProtectionRule): Promise<Result<StoryRepository>>;
  forkRepo(sourceRepoId: RepoId, newSlug: string, ownerId: AuthorId, ownerDisplayName: string): Promise<Result<StoryRepository>>;
  createBranch(repoId: RepoId, actorId: AuthorId, newBranch: BranchName, fromBranch: BranchName): Promise<Result<CommitHash>>;
  commitChapters(input: CommitChaptersInput): Promise<Result<StoryCommit>>;
  createTag(repoId: RepoId, actorId: AuthorId, tagName: TagName, branch: BranchName, releaseNotes: string): Promise<Result<StoryTag>>;
  blameChapter(repoId: RepoId, branch: BranchName, chapterSlug: ChapterSlug): Promise<Result<readonly ParagraphBlameLine[]>>;
  upsertCanonCharacter(repoId: RepoId, actorId: AuthorId, entry: Omit<CanonCharacterEntry, 'id' | 'repoId' | 'updatedAt'>): Promise<Result<CanonCharacterEntry>>;
  runContinuityCheck(repoId: RepoId, branch: BranchName): Promise<Result<ContinuityReport>>;
  openPlotProposal(input: OpenPlotProposalInput): Promise<Result<PlotProposal>>;
  addInlineComment(proposalId: ProposalId, authorId: AuthorId, chapterSlug: ChapterSlug, paragraphIndex: number, body: string, suggestedReplacement?: string): Promise<Result<PlotProposal>>;
  submitEditorialReview(proposalId: ProposalId, reviewerId: AuthorId, verdict: ReviewVerdict, summary: string): Promise<Result<PlotProposal>>;
  mergePlotProposal(proposalId: ProposalId, mergerId: AuthorId): Promise<Result<PlotProposal>>;
  createPlotIssue(repoId: RepoId, authorId: AuthorId, title: string, description: string, category: PlotIssueCategory, milestone?: string): Promise<Result<PlotIssue>>;
  listIssues(repoId: RepoId): Promise<readonly PlotIssue[]>;
  compileManuscript(repoId: RepoId, branch: BranchName): Promise<Result<CompiledManuscript>>;
}
