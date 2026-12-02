import type {
  AuthorId, BranchName, CanonEntryId, ChapterSlug, CollaboratorRole, CommentId,
  CommitHash, IssueId, IsoTimestamp, ProposalId, RepoId, RepoVisibility,
  ReviewId, StoryLicense, TagName,
} from './primitives.js';

export interface Collaborator {
  readonly authorId: AuthorId;
  readonly displayName: string;
  readonly role: CollaboratorRole;
  readonly joinedAt: IsoTimestamp;
}

export interface BranchProtectionRule {
  readonly requiredEditorApprovals: number;
  readonly requirePassingContinuityChecks: boolean;
  readonly blockDirectCommits: boolean;
}

export interface StoryRepository {
  readonly id: RepoId;
  readonly slug: string;
  readonly title: string;
  readonly synopsis: string;
  readonly genre: string;
  readonly visibility: RepoVisibility;
  readonly license: StoryLicense;
  readonly defaultBranch: BranchName;
  readonly forkedFromRepoId?: RepoId;
  readonly collaborators: readonly Collaborator[];
  readonly branchProtection: Readonly<Record<string, BranchProtectionRule>>;
  readonly forbiddenTerms: readonly string[];
  readonly createdAt: IsoTimestamp;
}

export interface ChapterContent {
  readonly slug: ChapterSlug;
  readonly orderIndex: number;
  readonly title: string;
  readonly isFlashback?: boolean;
  readonly paragraphs: readonly string[];
}

export interface StoryCommit {
  readonly hash: CommitHash;
  readonly repoId: RepoId;
  readonly parentHashes: readonly CommitHash[];
  readonly authorId: AuthorId;
  readonly message: string;
  readonly chapters: Readonly<Record<string, ChapterContent>>;
  readonly createdAt: IsoTimestamp;
}

export interface BranchRef {
  readonly repoId: RepoId;
  readonly name: BranchName;
  readonly headCommitHash: CommitHash;
  readonly updatedAt: IsoTimestamp;
}

export interface StoryTag {
  readonly repoId: RepoId;
  readonly name: TagName;
  readonly commitHash: CommitHash;
  readonly releaseNotes: string;
  readonly taggedBy: AuthorId;
  readonly createdAt: IsoTimestamp;
}

export type ProposalStatus = 'OPEN' | 'MERGED' | 'CLOSED';
export type ReviewVerdict = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED';

export interface InlineEditorialComment {
  readonly id: CommentId;
  readonly authorId: AuthorId;
  readonly chapterSlug: ChapterSlug;
  readonly paragraphIndex: number;
  readonly body: string;
  readonly suggestedReplacement?: string;
  readonly resolved: boolean;
  readonly createdAt: IsoTimestamp;
}

export interface EditorialReview {
  readonly id: ReviewId;
  readonly reviewerId: AuthorId;
  readonly verdict: ReviewVerdict;
  readonly summary: string;
  readonly submittedAt: IsoTimestamp;
}

export interface PlotProposal {
  readonly id: ProposalId;
  readonly number: number;
  readonly repoId: RepoId;
  readonly title: string;
  readonly description: string;
  readonly sourceBranch: BranchName;
  readonly targetBranch: BranchName;
  readonly authorId: AuthorId;
  readonly linkedIssueNumbers: readonly number[];
  readonly reviews: readonly EditorialReview[];
  readonly inlineComments: readonly InlineEditorialComment[];
  readonly status: ProposalStatus;
  readonly mergedCommitHash?: CommitHash;
  readonly createdAt: IsoTimestamp;
  readonly closedAt?: IsoTimestamp;
}

export type PlotIssueStatus = 'OPEN' | 'RESOLVED';
export type PlotIssueCategory = 'PLOT_HOLE' | 'CONTINUITY_ERROR' | 'PACING' | 'CHARACTER_ARC' | 'RESEARCH';

export interface PlotIssue {
  readonly id: IssueId;
  readonly number: number;
  readonly repoId: RepoId;
  readonly title: string;
  readonly description: string;
  readonly category: PlotIssueCategory;
  readonly milestone?: string;
  readonly assigneeId?: AuthorId;
  readonly status: PlotIssueStatus;
  readonly createdBy: AuthorId;
  readonly createdAt: IsoTimestamp;
  readonly resolvedAt?: IsoTimestamp;
}

export type CharacterLifeStatus = 'ALIVE' | 'DECEASED' | 'MISSING';

export interface CanonCharacterEntry {
  readonly id: CanonEntryId;
  readonly repoId: RepoId;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly status: CharacterLifeStatus;
  readonly statusChangedInChapter?: ChapterSlug;
  readonly summary: string;
  readonly updatedAt: IsoTimestamp;
}

export interface ContinuityFinding {
  readonly ruleId: string;
  readonly severity: 'ERROR' | 'WARNING';
  readonly chapterSlug: ChapterSlug;
  readonly paragraphIndex: number;
  readonly message: string;
}

export interface ContinuityReport {
  readonly passed: boolean;
  readonly totalWordCount: number;
  readonly estimatedReadingMinutes: number;
  readonly findings: readonly ContinuityFinding[];
}
