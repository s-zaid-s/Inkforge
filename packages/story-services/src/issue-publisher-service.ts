import {
  DomainError, err, ok,
  type AuthorId, type BranchName, type IssueId, type PlotIssue,
  type PlotIssueCategory, type RepoId, type Result,
} from '@inkforge/core';
import type { CompiledManuscript, IClock, IIdGenerator, IUnitOfWork } from '@inkforge/ports';
import { compileCommitToManuscript } from '@inkforge/publisher-engine';

export class IssueAndPublisherService {
  constructor(
    private readonly uow: IUnitOfWork,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator
  ) {}

  async createPlotIssue(
    repoId: RepoId, authorId: AuthorId, title: string, description: string,
    category: PlotIssueCategory, milestone?: string
  ): Promise<Result<PlotIssue>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));

      const existing = await repos.issues.listByRepo(repoId);
      const issue: PlotIssue = {
        id: this.ids.nextId('iss') as IssueId,
        number: existing.length + 1,
        repoId,
        title: title.trim(),
        description: description.trim(),
        category,
        ...(milestone ? { milestone: milestone.trim() } : {}),
        status: 'OPEN',
        createdBy: authorId,
        createdAt: this.clock.now(),
      };
      await repos.issues.save(issue);
      return ok(issue);
    });
  }

  async compileManuscript(repoId: RepoId, branch: BranchName): Promise<Result<CompiledManuscript>> {
    return this.uow.runInTransaction(async (repos) => {
      const repo = await repos.repos.findById(repoId);
      if (!repo) return err(new DomainError('NOT_FOUND', 'Story repository not found.'));
      const branchRef = await repos.branches.find(repoId, branch);
      if (!branchRef) return err(new DomainError('NOT_FOUND', `Branch "${branch}" not found.`));
      const commit = await repos.commits.findByHash(repoId, branchRef.headCommitHash);
      if (!commit) return err(new DomainError('NOT_FOUND', 'Commit not found.'));
      return ok(compileCommitToManuscript(repo, branch, commit));
    });
  }
}
