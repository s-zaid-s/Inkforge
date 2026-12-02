import type {
  AuthorId, BranchName, BranchProtectionRule, CanonCharacterEntry,
  ChapterSlug, CollaboratorRole, DomainError, PlotIssueCategory,
  ProposalId, RepoId, Result, ReviewVerdict, TagName,
} from '@inkforge/core';
import type {
  CommitChaptersInput, CreateStoryRepoInput, IInkForgeClient, OpenPlotProposalInput,
} from '@inkforge/ports';

export interface ApiRequest {
  readonly method: string;
  readonly url: string;
  readonly body?: unknown;
}

export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
}

function errorToStatus(error: DomainError): number {
  switch (error.code) {
    case 'VALIDATION_ERROR': return 400;
    case 'UNAUTHORIZED': return 401;
    case 'BRANCH_PROTECTED': return 403;
    case 'NOT_FOUND': return 404;
    case 'CONFLICT':
    case 'MERGE_CONFLICT': return 409;
    case 'CONTINUITY_FAILED': return 422;
    default: return 500;
  }
}

function send<T>(result: Result<T>, status = 200): ApiResponse {
  if (result.ok) return { status, body: result.value };
  return {
    status: errorToStatus(result.error),
    body: { error: { code: result.error.code, message: result.error.message } },
  };
}

export function createInkForgeRouter(client: IInkForgeClient) {
  return async function handle(req: ApiRequest): Promise<ApiResponse> {
    const parsed = new URL(req.url, 'http://localhost');
    const path = parsed.pathname;

    if (req.method === 'GET' && path === '/api/v1/health') {
      return { status: 200, body: { status: 'ok', service: 'inkforge-api' } };
    }
    if (req.method === 'POST' && path === '/api/v1/repos') {
      return send(await client.createRepo(req.body as CreateStoryRepoInput), 201);
    }
    if (req.method === 'GET' && path === '/api/v1/repos') {
      return { status: 200, body: { repos: await client.listRepos() } };
    }

    const collabMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/collaborators$/);
    if (req.method === 'POST' && collabMatch) {
      const b = req.body as { actorId: AuthorId; authorId: AuthorId; displayName: string; role: CollaboratorRole };
      return send(await client.addCollaborator(collabMatch[1] as RepoId, b.actorId, b.authorId, b.displayName, b.role));
    }

    const protMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/protection\/([^/]+)$/);
    if (req.method === 'POST' && protMatch) {
      const b = req.body as { actorId: AuthorId; rule: BranchProtectionRule };
      return send(await client.setBranchProtection(protMatch[1] as RepoId, b.actorId, protMatch[2] as BranchName, b.rule));
    }

    const forkMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/fork$/);
    if (req.method === 'POST' && forkMatch) {
      const b = req.body as { newSlug: string; ownerId: AuthorId; ownerDisplayName: string };
      return send(await client.forkRepo(forkMatch[1] as RepoId, b.newSlug, b.ownerId, b.ownerDisplayName), 201);
    }

    const branchMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/branches$/);
    if (req.method === 'POST' && branchMatch) {
      const b = req.body as { actorId: AuthorId; newBranch: BranchName; fromBranch: BranchName };
      return send(await client.createBranch(branchMatch[1] as RepoId, b.actorId, b.newBranch, b.fromBranch), 201);
    }

    const commitMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/commits$/);
    if (req.method === 'POST' && commitMatch) {
      return send(await client.commitChapters(req.body as CommitChaptersInput), 201);
    }

    const tagMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/tags$/);
    if (req.method === 'POST' && tagMatch) {
      const b = req.body as { actorId: AuthorId; tagName: TagName; branch: BranchName; releaseNotes: string };
      return send(await client.createTag(tagMatch[1] as RepoId, b.actorId, b.tagName, b.branch, b.releaseNotes), 201);
    }

    const blameMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/blame\/([^/]+)$/);
    if (req.method === 'GET' && blameMatch) {
      const branch = (parsed.searchParams.get('branch') ?? 'main') as BranchName;
      return send(await client.blameChapter(blameMatch[1] as RepoId, branch, blameMatch[2] as ChapterSlug));
    }

    const canonMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/canon\/characters$/);
    if (req.method === 'POST' && canonMatch) {
      const b = req.body as { actorId: AuthorId; entry: Omit<CanonCharacterEntry, 'id' | 'repoId' | 'updatedAt'> };
      return send(await client.upsertCanonCharacter(canonMatch[1] as RepoId, b.actorId, b.entry));
    }

    const contMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/continuity$/);
    if (req.method === 'GET' && contMatch) {
      const branch = (parsed.searchParams.get('branch') ?? 'main') as BranchName;
      return send(await client.runContinuityCheck(contMatch[1] as RepoId, branch));
    }

    const propMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/proposals$/);
    if (req.method === 'POST' && propMatch) {
      return send(await client.openPlotProposal(req.body as OpenPlotProposalInput), 201);
    }

    const cmtMatch = path.match(/^\/api\/v1\/proposals\/([^/]+)\/comments$/);
    if (req.method === 'POST' && cmtMatch) {
      const b = req.body as { authorId: AuthorId; chapterSlug: ChapterSlug; paragraphIndex: number; body: string; suggestedReplacement?: string };
      return send(await client.addInlineComment(cmtMatch[1] as ProposalId, b.authorId, b.chapterSlug, b.paragraphIndex, b.body, b.suggestedReplacement), 201);
    }

    const revMatch = path.match(/^\/api\/v1\/proposals\/([^/]+)\/reviews$/);
    if (req.method === 'POST' && revMatch) {
      const b = req.body as { reviewerId: AuthorId; verdict: ReviewVerdict; summary: string };
      return send(await client.submitEditorialReview(revMatch[1] as ProposalId, b.reviewerId, b.verdict, b.summary), 201);
    }

    const mergeMatch = path.match(/^\/api\/v1\/proposals\/([^/]+)\/merge$/);
    if (req.method === 'POST' && mergeMatch) {
      const b = req.body as { mergerId: AuthorId };
      return send(await client.mergePlotProposal(mergeMatch[1] as ProposalId, b.mergerId));
    }

    const issMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/issues$/);
    if (req.method === 'POST' && issMatch) {
      const b = req.body as { authorId: AuthorId; title: string; description: string; category: PlotIssueCategory; milestone?: string };
      return send(await client.createPlotIssue(issMatch[1] as RepoId, b.authorId, b.title, b.description, b.category, b.milestone), 201);
    }
    if (req.method === 'GET' && issMatch) {
      return { status: 200, body: { issues: await client.listIssues(issMatch[1] as RepoId) } };
    }

    const msMatch = path.match(/^\/api\/v1\/repos\/([^/]+)\/manuscript$/);
    if (req.method === 'GET' && msMatch) {
      const branch = (parsed.searchParams.get('branch') ?? 'main') as BranchName;
      return send(await client.compileManuscript(msMatch[1] as RepoId, branch));
    }

    return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Route not found.' } } };
  };
}
