/**
 * Repository URL Parser Utility
 * Extracts owner and repository name from GitHub and GitCode URLs
 */

export interface RepositoryInfo {
  owner: string;
  repo: string;
  displayName: string;
  platform: 'github' | 'gitcode';
  url: string;
}

export interface ParseRepositoryUrlOptions {
  /**
   * If true, throws an error for invalid URLs
   * If false, returns null for invalid URLs
   * @default false
   */
  throwOnInvalid?: boolean;
}

/**
 * Parses a GitHub or GitCode repository URL and extracts owner/repo information
 *
 * Supported URL formats:
 * - https://github.com/{owner}/{repo}
 * - https://github.com/{owner}/{repo}.git
 * - https://github.com/{owner}/{repo}/...
 * - git@github.com:{owner}/{repo}.git
 * - https://gitcode.com/{owner}/{repo}
 * - https://gitcode.com/{owner}/{repo}.git
 * - https://gitcode.com/{owner}/{repo}/...
 * - git@gitcode.com:{owner}/{repo}.git
 *
 * @param url - The repository URL to parse
 * @param options - Parsing options
 * @returns Repository information or null if invalid
 * @throws Error if URL is invalid and throwOnInvalid is true
 */
export function parseRepositoryUrl(
  url: string,
  options: ParseRepositoryUrlOptions = {}
): RepositoryInfo | null {
  const { throwOnInvalid = false } = options;

  if (!url || typeof url !== 'string') {
    if (throwOnInvalid) {
      throw new Error('URL must be a non-empty string');
    }
    return null;
  }

  const trimmedUrl = url.trim();

  // GitHub patterns
  const githubHttpsPattern = /^https?:\/\/github\.com\/([^\/]+)\/([^\/\.]+)/i;
  const githubSshPattern = /^git@github\.com:([^\/]+)\/([^\/\.]+)/i;

  // GitCode patterns
  const gitcodeHttpsPattern = /^https?:\/\/gitcode\.com\/([^\/]+)\/([^\/\.]+)/i;
  const gitcodeSshPattern = /^git@gitcode\.com:([^\/]+)\/([^\/\.]+)/i;

  let match: RegExpMatchArray | null = null;
  let platform: 'github' | 'gitcode' | null = null;

  // Try GitHub patterns
  match = trimmedUrl.match(githubHttpsPattern) || trimmedUrl.match(githubSshPattern);
  if (match) {
    platform = 'github';
  }

  // Try GitCode patterns if no GitHub match
  if (!match) {
    match = trimmedUrl.match(gitcodeHttpsPattern) || trimmedUrl.match(gitcodeSshPattern);
    if (match) {
      platform = 'gitcode';
    }
  }

  if (!match || !platform) {
    if (throwOnInvalid) {
      throw new Error(`Invalid repository URL: ${trimmedUrl}`);
    }
    return null;
  }

  const owner = match[1];
  const repo = match[2].replace(/\.git$/, ''); // Remove .git suffix if present

  if (!owner || !repo) {
    if (throwOnInvalid) {
      throw new Error(`Could not extract owner/repo from URL: ${trimmedUrl}`);
    }
    return null;
  }

  return {
    owner,
    repo,
    displayName: `${owner}/${repo}`,
    platform,
    url: trimmedUrl,
  };
}

/**
 * Generates a display name from repository information
 * @param owner - Repository owner
 * @param repo - Repository name
 * @returns Formatted display name
 */
export function generateDisplayName(owner: string, repo: string): string {
  return `${owner}/${repo}`;
}

/**
 * Checks if a URL is a valid GitHub repository URL
 * @param url - The URL to check
 * @returns True if the URL is a valid GitHub repository URL
 */
export function isGitHubUrl(url: string): boolean {
  const result = parseRepositoryUrl(url);
  return result?.platform === 'github';
}

/**
 * Checks if a URL is a valid GitCode repository URL
 * @param url - The URL to check
 * @returns True if the URL is a valid GitCode repository URL
 */
export function isGitCodeUrl(url: string): boolean {
  const result = parseRepositoryUrl(url);
  return result?.platform === 'gitcode';
}
