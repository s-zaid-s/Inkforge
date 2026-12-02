import {
  DomainError, err, ok, parseBranchName, parseSlug, parseTagName, requireNonEmpty,
  type AuthorId, type BranchName, type BranchProtectionRule, type ChapterContent,
  type ChapterSlug, type CollaboratorRole, type CommitHash, type IEventBus,
  type RepoId, type Result, type StoryCommit, type StoryRepository,
  type StoryTag, type TagName,
} from '@inkforge/core';
import type {
  CommitChaptersInput, CreateStoryRepoInput, IClock, IIdGenerator,
  IUnitOfWork, ParagraphBlameLine,
} from '@inkforge/ports';
import { computeCommitHash, traceChapterBlame } from '@inkforge/vcs-engine';

const DEFAULT_BRANCH = 'main' as BranchName;

export class RepoVcsService {
  constructor(
    private readonly uow: IUnitOfWork,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator,
    private readonly events: IEventBus
  ) {}

  async createRepo(input: CreateStoryRepoInput): Promise<Result<StoryRepository>> {
    const slugRes = parseSlug(input.slug, 'Story slug');
    if (!slugRes.ok) return slugRes;
    const titleRes = requireNonEmpty(input.title, 'Title');
    if (!titleRes.ok) return titleRes;

    return this.uow.runInTransaction(async (repos) => {
      if (await repos.repos.findBySlug(slugRes.value)) {
        return err(new DomainError('CONFLICT', `Story slug "${slugRes.value}" is already taken.`));
      }

      const now = this.clock.now();
      const repoId = this.ids.nextId('repo') as RepoId;
      const repo: StoryRepository = {
        id: repoId,
        slug: slugRes.value,
        title: titleRes.value,
        synopsis: input.synopsis.trim(),
        genre: input.genre.trim(),
        visibility: input.visibility,
        license: input.license,
        defaultBranch: DEFAULT_BRANCH,
        collaborators: [
          { authorId: input.ownerId, displayName: input.ownerDisplayName.trim(), role: 'OWNER', joinedAt: now },
        ],
        branchProtection: {},
        forbiddenTerms: input.forbiddenTerms ?? [],
        createdAt: now,
      };

      const initialMessage = 'Initial blank manuscript';
      const initialHash = computeCommitHash({
        repoId,
        parentHashes: [],
        authorId: input.ownerId,
        message: initialMessage,
        chapters: {},
        createdAt: now,
      });

      await repos.repos.save(repo);
      await repos.commits.save({
        hash: initialHash,
        repoId,
        parentHashes: [],
        authorId: input.ownerId,
        message: initialMessage,
        chapters: {},
        createdAt: now,
      });
      await repos.branches.save({ repoId, name: DEFAULT_BRANCH, headCommitHash: initialHash, updatedAt: now });
      this.events.publish({ type: 'StoryRepoCreated', repoId, ownerId: input.ownerId, at: now });
      return ok(repo);
    });
  }

  async addCollaborator(
    repoId: RepoId, actorId: AuthorId, authorId: AuthorId, displayName: string, role: CollaboratorRole
  ): Promise<Result<StoryRepository>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const actor = repo.collaborators.find((c) => c.authorId === actorId);
      if (!actor || actor.role !== 'OWNER') {
        return err(new DomainError('UNAUTHORIZED', 'Only the story owner can manage collaborators.'));
      }

      const updated: StoryRepository = {
        ...repo,
        collaborators: [
          ...repo.collaborators.filter((c) => c.authorId !== authorId),
          { authorId, displayName: displayName.trim(), role, joinedAt: this.clock.now() },
        ],
      };
      await repos.repos.save(updated);
      return ok(updated);
    });
  }

  async setBranchProtection(
    repoId: RepoId, actorId: AuthorId, branch: BranchName, rule: BranchProtectionRule
  ): Promise<Result<StoryRepository>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const actor = repo.collaborators.find((c) => c.authorId === actorId);
      if (!actor || actor.role !== 'OWNER') {
        return err(new DomainError('UNAUTHORIZED', 'Only the story owner can configure branch protection.'));
      }

      const updated: StoryRepository = {
        ...repo,
        branchProtection: { ...repo.branchProtection, [branch]: rule },
      };
      await repos.repos.save(updated);
      return ok(updated);
    });
  }

  async forkRepo(
    sourceRepoId: RepoId, newSlug: string, ownerId: AuthorId, ownerDisplayName: string
  ): Promise<Result<StoryRepository>> {
    const slugRes = parseSlug(newSlug, 'Fork slug');
    if (!slugRes.ok) return slugRes;

    return this.uow.runInTransaction(async (repos) => {
      const source = await repos.repos.findById(sourceRepoId);
      if (!source) return err(new DomainError('NOT_FOUND', 'Source story repository not found.'));
      if (source.visibility === 'PRIVATE') {
        return err(new DomainError('UNAUTHORIZED', 'Private story repositories cannot be forked.'));
      }
      if (await repos.repos.findBySlug(slugRes.value)) {
        return err(new DomainError('CONFLICT', `Story slug "${slugRes.value}" is already taken.`));
      }

      const defaultRef = await repos.branches.find(sourceRepoId, source.defaultBranch);
      const headCommit = defaultRef ? await repos.commits.findByHash(sourceRepoId, defaultRef.headCommitHash) : null;
      if (!headCommit) return err(new DomainError('NOT_FOUND', 'Default branch commit missing.'));

      const now = this.clock.now();
      const forkedId = this.ids.nextId('repo') as RepoId;
      const forked: StoryRepository = {
        id: forkedId,
        slug: slugRes.value,
        title: `${source.title} (Fork)`,
        synopsis: source.synopsis,
        genre: source.genre,
        visibility: 'PUBLIC',
        license: source.license,
        defaultBranch: DEFAULT_BRANCH,
        forkedFromRepoId: source.id,
        collaborators: [{ authorId: ownerId, displayName: ownerDisplayName.trim(), role: 'OWNER', joinedAt: now }],
        branchProtection: {},
        forbiddenTerms: [...source.forbiddenTerms],
        createdAt: now,
      };

      const forkMessage = `Forked from ${source.slug}@${headCommit.hash}`;
      const forkHash = computeCommitHash({
        repoId: forkedId,
        parentHashes: [],
        authorId: ownerId,
        message: forkMessage,
        chapters: headCommit.chapters,
        createdAt: now,
      });

      await repos.repos.save(forked);
      await repos.commits.save({
        hash: forkHash,
        repoId: forkedId,
        parentHashes: [],
        authorId: ownerId,
        message: forkMessage,
        chapters: headCommit.chapters,
        createdAt: now,
      });
      await repos.branches.save({ repoId: forkedId, name: DEFAULT_BRANCH, headCommitHash: forkHash, updatedAt: now });
      this.events.publish({ type: 'StoryRepoForked', sourceRepoId, forkedRepoId: forkedId, by: ownerId, at: now });
      return ok(forked);
    });
  }

  async createBranch(
    repoId: RepoId, actorId: AuthorId, newBranchRaw: BranchName, fromBranch: BranchName
  ): Promise<Result<CommitHash>> {
    const branchRes = parseBranchName(newBranchRaw);
    if (!branchRes.ok) return branchRes;

    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const member = repo.collaborators.find((c) => c.authorId === actorId);
      if (!member || member.role === 'BETA_READER') {
        return err(new DomainError('UNAUTHORIZED', 'Only authors and editors can create branches.'));
      }
      if (await repos.branches.find(repoId, branchRes.value)) {
        return err(new DomainError('CONFLICT', `Branch "${branchRes.value}" already exists.`));
      }

      const baseRef = await repos.branches.find(repoId, fromBranch);
      if (!baseRef) return err(new DomainError('NOT_FOUND', `Base branch "${fromBranch}" not found.`));

      await repos.branches.save({
        repoId,
        name: branchRes.value,
        headCommitHash: baseRef.headCommitHash,
        updatedAt: this.clock.now(),
      });
      return ok(baseRef.headCommitHash);
    });
  }

  async commitChapters(input: CommitChaptersInput): Promise<Result<StoryCommit>> {
    const messageRes = requireNonEmpty(input.message, 'Commit message');
    if (!messageRes.ok) return messageRes;

    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(input.repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const member = repo.collaborators.find((c) => c.authorId === input.authorId);
      if (!member || member.role === 'BETA_READER') {
        return err(new DomainError('UNAUTHORIZED', 'Beta readers cannot commit chapters directly.'));
      }

      const protection = repo.branchProtection[input.branch];
      if (protection?.blockDirectCommits) {
        return err(
          new DomainError('BRANCH_PROTECTED', `Direct commits to "${input.branch}" are blocked; open a Plot Proposal instead.`)
        );
      }

      const branchRef = await repos.branches.find(input.repoId, input.branch);
      if (!branchRef) return err(new DomainError('NOT_FOUND', `Branch "${input.branch}" not found.`));

      const parent = await repos.commits.findByHash(input.repoId, branchRef.headCommitHash);
      const nextChapters: Record<string, ChapterContent> = { ...(parent?.chapters ?? {}) };
      for (const chapter of input.chapters) {
        nextChapters[chapter.slug] = chapter;
      }

      const now = this.clock.now();
      const hash = computeCommitHash({
        repoId: input.repoId,
        parentHashes: [branchRef.headCommitHash],
        authorId: input.authorId,
        message: messageRes.value,
        chapters: nextChapters,
        createdAt: now,
      });

      const commit: StoryCommit = {
        hash,
        repoId: input.repoId,
        parentHashes: [branchRef.headCommitHash],
        authorId: input.authorId,
        message: messageRes.value,
        chapters: nextChapters,
        createdAt: now,
      };

      await repos.commits.save(commit);
      await repos.branches.save({ ...branchRef, headCommitHash: hash, updatedAt: now });
      this.events.publish({ type: 'CommitPushed', repoId: input.repoId, branch: input.branch, commitHash: hash, authorId: input.authorId, at: now });
      return ok(commit);
    });
  }

  async createTag(
    repoId: RepoId, actorId: AuthorId, tagNameRaw: TagName, branch: BranchName, releaseNotes: string
  ): Promise<Result<StoryTag>> {
    const tagRes = parseTagName(tagNameRaw);
    if (!tagRes.ok) return tagRes;

    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const member = repo.collaborators.find((c) => c.authorId === actorId);
      if (!member || (member.role !== 'OWNER' && member.role !== 'EDITOR')) {
        return err(new DomainError('UNAUTHORIZED', 'Only owners and editors can tag story releases.'));
      }

      const branchRef = await repos.branches.find(repoId, branch);
      if (!branchRef) return err(new DomainError('NOT_FOUND', `Branch "${branch}" not found.`));

      const now = this.clock.now();
      const tag: StoryTag = {
        repoId,
        name: tagRes.value,
        commitHash: branchRef.headCommitHash,
        releaseNotes: releaseNotes.trim(),
        taggedBy: actorId,
        createdAt: now,
      };
      await repos.tags.save(tag);
      this.events.publish({ type: 'StoryTagged', repoId, tag: tagRes.value, commitHash: branchRef.headCommitHash, at: now });
      return ok(tag);
    });
  }

  async blameChapter(
    repoId: RepoId, branch: BranchName, chapterSlug: ChapterSlug
  ): Promise<Result<readonly ParagraphBlameLine[]>> {
    return this.uow.runInTransaction(async (repos) => {
      const branchRef = await repos.branches.find(repoId, branch);
      if (!branchRef) return err(new DomainError('NOT_FOUND', `Branch "${branch}" not found.`));
      const allCommits = await repos.commits.listByRepo(repoId);
      const byHash = new Map<CommitHash, StoryCommit>(allCommits.map((c) => [c.hash, c]));
      return ok(traceChapterBlame(byHash, branchRef.headCommitHash, chapterSlug));
    });
  }
}
