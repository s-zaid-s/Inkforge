import type {
  BranchRef, CanonCharacterEntry, CanonEntryId, IssueId, PlotIssue,
  PlotProposal, ProposalId, RepoId, StoryCommit, StoryRepository, StoryTag,
} from '@inkforge/core';
import type { IRepositoryRegistry, IUnitOfWork } from '@inkforge/ports';

export class InMemoryStoryStore implements IUnitOfWork {
  private reposMap = new Map<RepoId, StoryRepository>();
  private commitsMap = new Map<string, StoryCommit>();
  private branchesMap = new Map<string, BranchRef>();
  private tagsMap = new Map<string, StoryTag>();
  private proposalsMap = new Map<ProposalId, PlotProposal>();
  private issuesMap = new Map<IssueId, PlotIssue>();
  private canonMap = new Map<CanonEntryId, CanonCharacterEntry>();

  readonly repositories: IRepositoryRegistry = {
    repos: {
      findById: async (id) => this.reposMap.get(id) ?? null,
      findBySlug: async (slug) => [...this.reposMap.values()].find((r) => r.slug === slug) ?? null,
      listAll: async () => [...this.reposMap.values()],
      save: async (repo) => { this.reposMap.set(repo.id, repo); },
    },
    commits: {
      findByHash: async (repoId, hash) => this.commitsMap.get(`${repoId}::${hash}`) ?? null,
      listByRepo: async (repoId) => [...this.commitsMap.values()].filter((c) => c.repoId === repoId),
      save: async (commit) => { this.commitsMap.set(`${commit.repoId}::${commit.hash}`, commit); },
    },
    branches: {
      find: async (repoId, name) => this.branchesMap.get(`${repoId}::${name}`) ?? null,
      listByRepo: async (repoId) => [...this.branchesMap.values()].filter((b) => b.repoId === repoId),
      save: async (branch) => { this.branchesMap.set(`${branch.repoId}::${branch.name}`, branch); },
    },
    tags: {
      find: async (repoId, name) => this.tagsMap.get(`${repoId}::${name}`) ?? null,
      listByRepo: async (repoId) => [...this.tagsMap.values()].filter((t) => t.repoId === repoId),
      save: async (tag) => { this.tagsMap.set(`${tag.repoId}::${tag.name}`, tag); },
    },
    proposals: {
      findById: async (id) => this.proposalsMap.get(id) ?? null,
      listByRepo: async (repoId) => [...this.proposalsMap.values()].filter((p) => p.repoId === repoId),
      save: async (proposal) => { this.proposalsMap.set(proposal.id, proposal); },
    },
    issues: {
      findById: async (id) => this.issuesMap.get(id) ?? null,
      listByRepo: async (repoId) => [...this.issuesMap.values()].filter((i) => i.repoId === repoId),
      save: async (issue) => { this.issuesMap.set(issue.id, issue); },
    },
    canon: {
      findById: async (id) => this.canonMap.get(id) ?? null,
      listByRepo: async (repoId) => [...this.canonMap.values()].filter((c) => c.repoId === repoId),
      save: async (entry) => { this.canonMap.set(entry.id, entry); },
    },
  };

  async runInTransaction<T>(work: (repos: IRepositoryRegistry) => Promise<T>): Promise<T> {
    const snapRepos = new Map(this.reposMap);
    const snapCommits = new Map(this.commitsMap);
    const snapBranches = new Map(this.branchesMap);
    const snapTags = new Map(this.tagsMap);
    const snapProposals = new Map(this.proposalsMap);
    const snapIssues = new Map(this.issuesMap);
    const snapCanon = new Map(this.canonMap);

    try {
      return await work(this.repositories);
    } catch (error) {
      this.reposMap = snapRepos;
      this.commitsMap = snapCommits;
      this.branchesMap = snapBranches;
      this.tagsMap = snapTags;
      this.proposalsMap = snapProposals;
      this.issuesMap = snapIssues;
      this.canonMap = snapCanon;
      throw error;
    }
  }
}
