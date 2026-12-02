# InkForge — GitHub for Story Writers (Backend TypeScript Monorepo)

**InkForge** is a backend-only TypeScript monorepo that brings GitHub-style collaborative workflows to fiction authors, scriptwriters, and anthology teams:

- **Story Repositories & Content-Addressable Commit DAG (`@inkforge/vcs-engine`):** Every novel or universe is a repository with branches (`main`, alternate endings, character-arc rewrites), releases/tags, paragraph-level authorship blame, and SHA-hashed chapter snapshots.
- **Paragraph-Level Diff & Three-Way Merge:** Co-authors working on different paragraphs merge seamlessly, while simultaneous rewrites of the exact same paragraph surface explicit `MERGE_CONFLICT` hunks rather than silently overwriting prose.
- **Plot Proposals (Pull Requests) & Inline Editorial Reviews (`@inkforge/review-engine`):** Collaborators open proposals, attach paragraph-level comments and suggested rewrites, enforce branch protection rules (requiring `EDITOR` sign-off), and auto-close linked issues (`Fixes #12`).
- **Canon Bible & Automated Narrative CI Checks (`@inkforge/canon-engine`):** Acts like GitHub Actions for storytelling—automatically catching deceased characters speaking in later non-flashback chapters, anachronistic words, and readability metrics before a proposal can merge.
- **Forking, Open-Canon Spin-Offs & Manuscript Compilation (`@inkforge/publisher-engine`):** Writers fork public universes with attribution, and compile any branch into a complete Markdown manuscript.
- **100% Offline & Deterministic Testing:** Runs completely offline under `OfflineNetworkGuard` with an in-process REST API (`apps/inkforge-api`) and multi-author simulator (`apps/story-simulator`).
