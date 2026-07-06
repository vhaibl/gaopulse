import { describe, it, expect } from 'vitest';
import {
  parseRepositoryUrl,
  generateDisplayName,
  isGitHubUrl,
  isGitCodeUrl,
} from './repositoryUrlParser';

describe('parseRepositoryUrl', () => {
  describe('GitHub URLs', () => {
    it('should parse HTTPS GitHub URL', () => {
      const result = parseRepositoryUrl('https://github.com/facebook/react');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'https://github.com/facebook/react',
      });
    });

    it('should parse HTTPS GitHub URL with .git suffix', () => {
      const result = parseRepositoryUrl('https://github.com/facebook/react.git');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'https://github.com/facebook/react.git',
      });
    });

    it('should parse HTTPS GitHub URL with trailing path', () => {
      const result = parseRepositoryUrl('https://github.com/facebook/react/issues/123');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'https://github.com/facebook/react/issues/123',
      });
    });

    it('should parse SSH GitHub URL', () => {
      const result = parseRepositoryUrl('git@github.com:facebook/react.git');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'git@github.com:facebook/react.git',
      });
    });

    it('should parse HTTP GitHub URL (not HTTPS)', () => {
      const result = parseRepositoryUrl('http://github.com/facebook/react');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'http://github.com/facebook/react',
      });
    });

    it('should handle GitHub URLs with dashes and underscores', () => {
      const result = parseRepositoryUrl('https://github.com/my-org_name/my-repo_name');
      expect(result).toEqual({
        owner: 'my-org_name',
        repo: 'my-repo_name',
        displayName: 'my-org_name/my-repo_name',
        platform: 'github',
        url: 'https://github.com/my-org_name/my-repo_name',
      });
    });
  });

  describe('GitCode URLs', () => {
    it('should parse HTTPS GitCode URL', () => {
      const result = parseRepositoryUrl('https://gitcode.com/owner/repository');
      expect(result).toEqual({
        owner: 'owner',
        repo: 'repository',
        displayName: 'owner/repository',
        platform: 'gitcode',
        url: 'https://gitcode.com/owner/repository',
      });
    });

    it('should parse HTTPS GitCode URL with .git suffix', () => {
      const result = parseRepositoryUrl('https://gitcode.com/owner/repository.git');
      expect(result).toEqual({
        owner: 'owner',
        repo: 'repository',
        displayName: 'owner/repository',
        platform: 'gitcode',
        url: 'https://gitcode.com/owner/repository.git',
      });
    });

    it('should parse HTTPS GitCode URL with trailing path', () => {
      const result = parseRepositoryUrl('https://gitcode.com/owner/repository/pulls/42');
      expect(result).toEqual({
        owner: 'owner',
        repo: 'repository',
        displayName: 'owner/repository',
        platform: 'gitcode',
        url: 'https://gitcode.com/owner/repository/pulls/42',
      });
    });

    it('should parse SSH GitCode URL', () => {
      const result = parseRepositoryUrl('git@gitcode.com:owner/repository.git');
      expect(result).toEqual({
        owner: 'owner',
        repo: 'repository',
        displayName: 'owner/repository',
        platform: 'gitcode',
        url: 'git@gitcode.com:owner/repository.git',
      });
    });

    it('should parse HTTP GitCode URL (not HTTPS)', () => {
      const result = parseRepositoryUrl('http://gitcode.com/owner/repository');
      expect(result).toEqual({
        owner: 'owner',
        repo: 'repository',
        displayName: 'owner/repository',
        platform: 'gitcode',
        url: 'http://gitcode.com/owner/repository',
      });
    });
  });

  describe('Invalid URLs', () => {
    it('should return null for invalid URL by default', () => {
      const result = parseRepositoryUrl('https://gitlab.com/owner/repo');
      expect(result).toBeNull();
    });

    it('should throw error for invalid URL when throwOnInvalid is true', () => {
      expect(() => {
        parseRepositoryUrl('https://gitlab.com/owner/repo', { throwOnInvalid: true });
      }).toThrow('Invalid repository URL');
    });

    it('should return null for empty string', () => {
      const result = parseRepositoryUrl('');
      expect(result).toBeNull();
    });

    it('should throw error for empty string when throwOnInvalid is true', () => {
      expect(() => {
        parseRepositoryUrl('', { throwOnInvalid: true });
      }).toThrow('URL must be a non-empty string');
    });

    it('should return null for non-string input', () => {
      const result = parseRepositoryUrl(null as any);
      expect(result).toBeNull();
    });

    it('should return null for URL without owner/repo', () => {
      const result = parseRepositoryUrl('https://github.com/');
      expect(result).toBeNull();
    });

    it('should return null for malformed URL', () => {
      const result = parseRepositoryUrl('not a url at all');
      expect(result).toBeNull();
    });
  });

  describe('Edge cases', () => {
    it('should handle URLs with whitespace', () => {
      const result = parseRepositoryUrl('  https://github.com/facebook/react  ');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'https://github.com/facebook/react',
      });
    });

    it('should handle case-insensitive domain matching', () => {
      const result = parseRepositoryUrl('https://GitHub.COM/facebook/react');
      expect(result).toEqual({
        owner: 'facebook',
        repo: 'react',
        displayName: 'facebook/react',
        platform: 'github',
        url: 'https://GitHub.COM/facebook/react',
      });
    });
  });
});

describe('generateDisplayName', () => {
  it('should generate display name from owner and repo', () => {
    const displayName = generateDisplayName('facebook', 'react');
    expect(displayName).toBe('facebook/react');
  });

  it('should handle special characters', () => {
    const displayName = generateDisplayName('my-org_name', 'my-repo_name');
    expect(displayName).toBe('my-org_name/my-repo_name');
  });
});

describe('isGitHubUrl', () => {
  it('should return true for GitHub URLs', () => {
    expect(isGitHubUrl('https://github.com/facebook/react')).toBe(true);
    expect(isGitHubUrl('git@github.com:facebook/react.git')).toBe(true);
  });

  it('should return false for GitCode URLs', () => {
    expect(isGitHubUrl('https://gitcode.com/owner/repo')).toBe(false);
  });

  it('should return false for invalid URLs', () => {
    expect(isGitHubUrl('https://gitlab.com/owner/repo')).toBe(false);
    expect(isGitHubUrl('')).toBe(false);
  });
});

describe('isGitCodeUrl', () => {
  it('should return true for GitCode URLs', () => {
    expect(isGitCodeUrl('https://gitcode.com/owner/repo')).toBe(true);
    expect(isGitCodeUrl('git@gitcode.com:owner/repo.git')).toBe(true);
  });

  it('should return false for GitHub URLs', () => {
    expect(isGitCodeUrl('https://github.com/facebook/react')).toBe(false);
  });

  it('should return false for invalid URLs', () => {
    expect(isGitCodeUrl('https://gitlab.com/owner/repo')).toBe(false);
    expect(isGitCodeUrl('')).toBe(false);
  });
});
