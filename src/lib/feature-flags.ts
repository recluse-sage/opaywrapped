/**
 * Non-destructive removals. Flip a flag to true to bring a hidden block back
 * exactly as it was, without digging through git history.
 */
export const FEATURE_FLAGS = {
  /** Landing "Inside the issue" table of contents under the chapter features. */
  landingChapterToc: false,
  /** Summary page "Statement check details" accordion (the check list still appears on the statement-check screen). */
  summaryStatementCheckDetails: false,
} as const;
