# SOLID Principles in InkForge

- **SRP:** Commit DAG & three-way merging (`vcs-engine`), continuity CI checks (`canon-engine`), branch protection gates (`review-engine`), manuscript compilation (`publisher-engine`), and focused application services (`RepoVcsService`, `CanonService`, `ProposalService`, `IssueAndPublisherService`) each own one clear responsibility.
- **OCP:** `IDiffMergeEngine`, `IContinuityChecker`, `IUnitOfWork`, and `IInkForgeClient` allow plugging in new continuity rules, semantic diffing, or PostgreSQL storage without modifying story services.
- **LSP:** `createOfflineInkForgeClient()` and `InkForgeHttpClient` honour the exact same `IInkForgeClient` interface.
- **ISP:** Persistence is segregated into 7 focused repository interfaces (`repos`, `commits`, `branches`, `tags`, `proposals`, `issues`, `canon`).
- **DIP:** High-level services depend strictly on `@inkforge/ports` and `@inkforge/core`.
