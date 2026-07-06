export function extractRepoInfo(url: string): {
  provider: 'github' | 'gitcode';
  owner: string;
  repo: string;
} | null {
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(Boolean);
    if (pathParts.length < 2) return null;

    let provider: 'github' | 'gitcode' | null = null;
    if (urlObj.hostname === 'github.com' || urlObj.hostname.endsWith('.github.com')) {
      provider = 'github';
    } else if (urlObj.hostname === 'gitcode.com' || urlObj.hostname === 'gitcode.net' || urlObj.hostname.endsWith('.gitcode.com')) {
      provider = 'gitcode';
    }

    if (!provider) return null;

    return {
      provider,
      owner: pathParts[0],
      repo: pathParts[1].replace(/\.git$/, ''),
    };
  } catch {
    return null;
  }
}
