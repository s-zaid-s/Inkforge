declare const brand: unique symbol;
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type AuthorId = Brand<string, 'AuthorId'>;
export type RepoId = Brand<string, 'RepoId'>;
export type CommitHash = Brand<string, 'CommitHash'>;
export type BranchName = Brand<string, 'BranchName'>;
export type TagName = Brand<string, 'TagName'>;
export type ChapterSlug = Brand<string, 'ChapterSlug'>;
export type ProposalId = Brand<string, 'ProposalId'>;
export type ReviewId = Brand<string, 'ReviewId'>;
export type CommentId = Brand<string, 'CommentId'>;
export type IssueId = Brand<string, 'IssueId'>;
export type CanonEntryId = Brand<string, 'CanonEntryId'>;
export type IsoTimestamp = Brand<string, 'IsoTimestamp'>;

export type CollaboratorRole = 'OWNER' | 'CO_AUTHOR' | 'EDITOR' | 'BETA_READER';
export type RepoVisibility = 'PUBLIC' | 'PRIVATE' | 'INVITE_ONLY';
export type StoryLicense = 'ALL_RIGHTS_RESERVED' | 'CC_BY_SA' | 'OPEN_CANON';
