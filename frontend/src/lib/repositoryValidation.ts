import { ValidationResult } from './validation';

export function validateUrl(url: string): ValidationResult {
  if (!url) {
    return { isValid: false, error: 'Repository URL is required' };
  }

  try {
    const urlObj = new URL(url);
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return { isValid: false, error: 'URL must use HTTP or HTTPS protocol' };
    }

    if (!['github.com', 'gitcode.com'].some(domain => urlObj.hostname.includes(domain))) {
      return { isValid: false, error: 'URL must be from GitHub or GitCode' };
    }
  } catch {
    return { isValid: false, error: 'Invalid URL format' };
  }

  return { isValid: true };
}

export function validateToken(token: string): ValidationResult {
  if (!token) {
    return { isValid: false, error: 'Access token is required' };
  }

  if (token.length < 10) {
    return { isValid: false, error: 'Access token appears to be too short' };
  }

  return { isValid: true };
}

export function validateDisplayName(name: string): ValidationResult {
  if (!name) {
    return { isValid: false, error: 'Display name is required' };
  }

  if (name.length > 255) {
    return { isValid: false, error: 'Display name must be less than 255 characters' };
  }

  return { isValid: true };
}

export function extractRepoInfo(url: string): {
  provider: 'github' | 'gitcode' | null;
  owner: string;
  repo: string;
} | null {
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(Boolean);

    if (pathParts.length < 2) {
      return null;
    }

    const provider = urlObj.hostname.includes('github.com')
      ? 'github'
      : urlObj.hostname.includes('gitcode.com')
      ? 'gitcode'
      : null;

    if (!provider) {
      return null;
    }

    return {
      provider,
      owner: pathParts[0],
      repo: pathParts[1].replace(/\.git$/, ''),
    };
  } catch {
    return null;
  }
}
