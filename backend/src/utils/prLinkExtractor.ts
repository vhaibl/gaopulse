/**
 * PR Link Extractor
 * Extracts linked PR references from issue body text
 * Supports common keywords: fixes, closes, resolves, etc.
 */

export interface LinkedPR {
  prNumber: number;
  keyword: string;
  matchedText: string;
}

export interface LinkedIssue {
  issueNumber: number;
  keyword: string;
  matchedText: string;
}

/**
 * Extract linked PR numbers from issue body text
 *
 * Supports patterns like:
 * - Fixes #123
 * - Closes #456
 * - Resolves #789
 * - Fixed #123, #456
 * - fix #123
 * - close owner/repo#123
 *
 * @param body Issue body text (can be null)
 * @returns Array of linked PRs with metadata
 */
export function extractLinkedPRs(body: string | null): LinkedPR[] {
  if (!body) {
    return [];
  }

  const linkedPRs: LinkedPR[] = [];

  // Keywords that indicate a PR/issue link (GitHub/GitLab style)
  // Case-insensitive matching
  const keywords = [
    'close',
    'closes',
    'closed',
    'fix',
    'fixes',
    'fixed',
    'resolve',
    'resolves',
    'resolved',
  ];

  // Build regex pattern:
  // (keyword)\s+(owner/repo)?#(\d+)
  // Matches: "fixes #123" or "closes owner/repo#456"
  const keywordPattern = keywords.join('|');
  const regex = new RegExp(
    `\\b(${keywordPattern})\\s+(?:([\\w-]+/[\\w-]+))?#(\\d+)`,
    'gi'
  );

  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    const keyword = match[1].toLowerCase();
    const prNumber = parseInt(match[3], 10);
    const matchedText = match[0];

    // Avoid duplicates
    const isDuplicate = linkedPRs.some(
      (pr) => pr.prNumber === prNumber && pr.keyword === keyword
    );

    if (!isDuplicate && prNumber > 0) {
      linkedPRs.push({
        prNumber,
        keyword,
        matchedText,
      });
    }
  }

  return linkedPRs;
}

/**
 * Extract linked issue numbers from PR body text
 *
 * This is the standard GitHub/GitCode convention where a PR body contains
 * closing keywords that reference issues it resolves, e.g. "Fixes #123".
 *
 * Supports patterns like:
 * - Fixes #123
 * - Closes #456
 * - Resolves #789
 * - fixed owner/repo#123
 *
 * @param body PR body text (can be null)
 * @returns Array of linked issues with metadata
 */
export function extractLinkedIssues(body: string | null): LinkedIssue[] {
  if (!body) {
    return [];
  }

  const linkedIssues: LinkedIssue[] = [];

  // Keywords that indicate a closing reference (GitHub/GitLab style)
  const keywords = [
    'close',
    'closes',
    'closed',
    'fix',
    'fixes',
    'fixed',
    'resolve',
    'resolves',
    'resolved',
  ];

  const keywordPattern = keywords.join('|');
  const regex = new RegExp(
    `\\b(${keywordPattern})\\s+(?:([\\w-]+/[\\w-]+))?#(\\d+)`,
    'gi'
  );

  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    const keyword = match[1].toLowerCase();
    const issueNumber = parseInt(match[3], 10);
    const matchedText = match[0];

    const isDuplicate = linkedIssues.some(
      (issue) => issue.issueNumber === issueNumber && issue.keyword === keyword
    );

    if (!isDuplicate && issueNumber > 0) {
      linkedIssues.push({
        issueNumber,
        keyword,
        matchedText,
      });
    }
  }

  return linkedIssues;
}

/**
 * Extract all PR/issue numbers from text (without keyword filtering)
 * Matches patterns like #123, owner/repo#456
 *
 * @param text Any text content
 * @returns Array of unique PR/issue numbers
 */
export function extractAllPRReferences(text: string | null): number[] {
  if (!text) {
    return [];
  }

  const numbers = new Set<number>();

  // Match #123 or owner/repo#123
  const regex = /(?:[\w-]+\/[\w-]+)?#(\d+)/g;

  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const number = parseInt(match[1], 10);
    if (number > 0) {
      numbers.add(number);
    }
  }

  return Array.from(numbers).sort((a, b) => a - b);
}

/**
 * Check if a PR is linked with a closing keyword
 *
 * @param body Issue body text
 * @param prNumber PR number to check
 * @returns true if the PR is linked with a closing keyword
 */
export function isPRLinkedWithClosingKeyword(
  body: string | null,
  prNumber: number
): boolean {
  if (!body) {
    return false;
  }

  const linkedPRs = extractLinkedPRs(body);
  return linkedPRs.some((pr) => pr.prNumber === prNumber);
}

/**
 * Format linked PRs as a readable string
 *
 * @param linkedPRs Array of linked PRs
 * @returns Formatted string like "Fixes #123, Closes #456"
 */
export function formatLinkedPRs(linkedPRs: LinkedPR[]): string {
  if (linkedPRs.length === 0) {
    return '';
  }

  const grouped = linkedPRs.reduce((acc, pr) => {
    const key = pr.keyword;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(pr.prNumber);
    return acc;
  }, {} as Record<string, number[]>);

  const parts: string[] = [];

  for (const [keyword, numbers] of Object.entries(grouped)) {
    const capitalizedKeyword = keyword.charAt(0).toUpperCase() + keyword.slice(1);
    const numberList = numbers.map((n) => `#${n}`).join(', ');
    parts.push(`${capitalizedKeyword} ${numberList}`);
  }

  return parts.join('; ');
}

export default {
  extractLinkedPRs,
  extractLinkedIssues,
  extractAllPRReferences,
  isPRLinkedWithClosingKeyword,
  formatLinkedPRs,
};
