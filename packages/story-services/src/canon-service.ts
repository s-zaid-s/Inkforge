import {
  DomainError, err, ok,
  type AuthorId, type BranchName, type CanonCharacterEntry, type CanonEntryId,
  type ContinuityReport, type RepoId, type Result,
} from '@inkforge/core';
import type { IClock, IContinuityChecker, IIdGenerator, IUnitOfWork } from '@inkforge/ports';

export class CanonService {
  constructor(
    private readonly uow: IUnitOfWork,
    private readonly continuity: IContinuityChecker,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator
  ) {}

  async upsertCanonCharacter(
    repoId: RepoId,
    actorId: AuthorId,
    entry: Omit<CanonCharacterEntry, 'id' | 'repoId' | 'updatedAt'>
  ): Promise<Result<CanonCharacterEntry>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const member = repo.collaborators.find((c) => c.authorId === actorId);
      if (!member || member.role === 'BETA_READER') {
        return err(new DomainError('UNAUTHORIZED', 'Beta readers cannot edit the Canon Bible.'));
      }

      const existing = (await repos.canon.listByRepo(repoId)).find(
        (c) => c.name.toLowerCase() === entry.name.trim().toLowerCase()
      );
      const saved: CanonCharacterEntry = {
        id: existing?.id ?? (this.ids.nextId('can') as CanonEntryId),
        repoId,
        name: entry.name.trim(),
        aliases: [...entry.aliases],
        status: entry.status,
        ...(entry.statusChangedInChapter ? { statusChangedInChapter: entry.statusChangedInChapter } : {}),
        summary: entry.summary.trim(),
        updatedAt: this.clock.now(),
      };
      await repos.canon.save(saved);
      return ok(saved);
    });
  }

  async runContinuityCheck(repoId: RepoId, branch: BranchName): Promise<Result<ContinuityReport>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const branchRef = await repos.branches.find(repoId, branch);
      if (!branchRef) return err(new DomainError('NOT_FOUND', `Branch "${branch}" not found.`));
      const commit = await repos.commits.findByHash(repoId, branchRef.headCommitHash);
      if (!commit) return err(new DomainError('NOT_FOUND', 'Branch head commit not found.'));

      const canonList = await repos.canon.listByRepo(repoId);
      return ok(this.continuity.evaluate(repo, commit.chapters, canonList));
    });
  }
}
