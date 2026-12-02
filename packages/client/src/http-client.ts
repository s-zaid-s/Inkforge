import {
  DomainError, err, ok,
  type AuthorId, type BranchName, type BranchProtectionRule, type CanonCharacterEntry,
  type ChapterSlug, type CollaboratorRole, type CommitHash, type ContinuityReport,
  type PlotIssue, type PlotIssueCategory, type PlotProposal, type ProposalId,
  type RepoId, type Result, type ReviewVerdict, type StoryCommit,
  type StoryRepository, type StoryTag, type TagName,
} from '@inkforge/core';
import type {
  CommitChaptersInput, CompiledManuscript, CreateStoryRepoInput,
  IInkForgeClient, OpenPlotProposalInput, ParagraphBlameLine,
} from '@inkforge/ports';

export interface HttpResponse<T = unknown> {
  readonly status: number;
  readonly body: T;
}

export interface HttpTransport {
  request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<HttpResponse<T>>;
}

interface ErrorEnvelope {
  readonly error?: { readonly code?: DomainError['code']; readonly message?: string };
}

function toResult<T>(res: HttpResponse<T | ErrorEnvelope>): Result<T> {
  if (res.status >= 200 && res.status < 300) return ok(res.body as T);
  const env = res.body as ErrorEnvelope;
  return err(new DomainError(env.error?.code ?? 'VALIDATION_ERROR', env.error?.message ?? 'InkForge API error.'));
}

export class InkForgeHttpClient implements IInkForgeClient {
  constructor(private readonly transport: HttpTransport) {}

  async createRepo(input: CreateStoryRepoInput): Promise<Result<StoryRepository>> {
    return toResult(await this.transport.request('POST', '/api/v1/repos', input));
  }

  async listRepos(): Promise<readonly StoryRepository[]> {
    const res = await this.transport.request<{ repos: readonly StoryRepository[] }>('GET', '/api/v1/repos');
    return res.status === 200 ? res.body.repos : [];
  }

  async addCollaborator(repoId: RepoId, actorId: AuthorId, authorId: AuthorId, displayName: string, role: CollaboratorRole): Promise<Result<StoryRepository>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/collaborators`, { actorId, authorId, displayName, role }));
  }

  async setBranchProtection(repoId: RepoId, actorId: AuthorId, branch: BranchName, rule: BranchProtectionRule): Promise<Result<StoryRepository>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/protection/${branch}`, { actorId, rule }));
  }

  async forkRepo(sourceRepoId: RepoId, newSlug: string, ownerId: AuthorId, ownerDisplayName: string): Promise<Result<StoryRepository>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${sourceRepoId}/fork`, { newSlug, ownerId, ownerDisplayName }));
  }

  async createBranch(repoId: RepoId, actorId: AuthorId, newBranch: BranchName, fromBranch: BranchName): Promise<Result<CommitHash>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/branches`, { actorId, newBranch, fromBranch }));
  }

  async commitChapters(input: CommitChaptersInput): Promise<Result<StoryCommit>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${input.repoId}/commits`, input));
  }

  async createTag(repoId: RepoId, actorId: AuthorId, tagName: TagName, branch: BranchName, releaseNotes: string): Promise<Result<StoryTag>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/tags`, { actorId, tagName, branch, releaseNotes }));
  }

  async blameChapter(repoId: RepoId, branch: BranchName, chapterSlug: ChapterSlug): Promise<Result<readonly ParagraphBlameLine[]>> {
    return toResult(await this.transport.request('GET', `/api/v1/repos/${repoId}/blame/${chapterSlug}?branch=${branch}`));
  }

  async upsertCanonCharacter(repoId: RepoId, actorId: AuthorId, entry: Omit<CanonCharacterEntry, 'id' | 'repoId' | 'updatedAt'>): Promise<Result<CanonCharacterEntry>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/canon/characters`, { actorId, entry }));
  }

  async runContinuityCheck(repoId: RepoId, branch: BranchName): Promise<Result<ContinuityReport>> {
    return toResult(await this.transport.request('GET', `/api/v1/repos/${repoId}/continuity?branch=${branch}`));
  }

  async openPlotProposal(input: OpenPlotProposalInput): Promise<Result<PlotProposal>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${input.repoId}/proposals`, input));
  }

  async addInlineComment(proposalId: ProposalId, authorId: AuthorId, chapterSlug: ChapterSlug, paragraphIndex: number, body: string, suggestedReplacement?: string): Promise<Result<PlotProposal>> {
    return toResult(await this.transport.request('POST', `/api/v1/proposals/${proposalId}/comments`, { authorId, chapterSlug, paragraphIndex, body, suggestedReplacement }));
  }

  async submitEditorialReview(proposalId: ProposalId, reviewerId: AuthorId, verdict: ReviewVerdict, summary: string): Promise<Result<PlotProposal>> {
    return toResult(await this.transport.request('POST', `/api/v1/proposals/${proposalId}/reviews`, { reviewerId, verdict, summary }));
  }

  async mergePlotProposal(proposalId: ProposalId, mergerId: AuthorId): Promise<Result<PlotProposal>> {
    return toResult(await this.transport.request('POST', `/api/v1/proposals/${proposalId}/merge`, { mergerId }));
  }

  async createPlotIssue(repoId: RepoId, authorId: AuthorId, title: string, description: string, category: PlotIssueCategory, milestone?: string): Promise<Result<PlotIssue>> {
    return toResult(await this.transport.request('POST', `/api/v1/repos/${repoId}/issues`, { authorId, title, description, category, milestone }));
  }

  async listIssues(repoId: RepoId): Promise<readonly PlotIssue[]> {
    const res = await this.transport.request<{ issues: readonly PlotIssue[] }>('GET', `/api/v1/repos/${repoId}/issues`);
    return res.status === 200 ? res.body.issues : [];
  }

  async compileManuscript(repoId: RepoId, branch: BranchName): Promise<Result<CompiledManuscript>> {
    return toResult(await this.transport.request('GET', `/api/v1/repos/${repoId}/manuscript?branch=${branch}`));
  }
}
