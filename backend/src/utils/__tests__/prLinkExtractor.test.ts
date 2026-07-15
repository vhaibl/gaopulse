import {
  extractLinkedPRs,
  extractLinkedIssues,
  extractAllPRReferences,
  isPRLinkedWithClosingKeyword,
  formatLinkedPRs,
} from '../prLinkExtractor';

describe('prLinkExtractor', () => {
  describe('extractLinkedPRs', () => {
    it('should extract PR with "fixes" keyword', () => {
      const body = 'This PR fixes #123';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        prNumber: 123,
        keyword: 'fixes',
        matchedText: 'fixes #123',
      });
    });

    it('should extract PR with "closes" keyword', () => {
      const body = 'Closes #456';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        prNumber: 456,
        keyword: 'closes',
        matchedText: 'Closes #456',
      });
    });

    it('should extract PR with "resolves" keyword', () => {
      const body = 'Resolves #789';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        prNumber: 789,
        keyword: 'resolves',
        matchedText: 'Resolves #789',
      });
    });

    it('should extract multiple PRs', () => {
      const body = 'Fixes #123, closes #456, and resolves #789';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(3);
      expect(result.map((r) => r.prNumber)).toEqual([123, 456, 789]);
    });

    it('should handle case-insensitive keywords', () => {
      const body = 'FIXES #100, Closes #200, resolves #300';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(3);
      expect(result[0].keyword).toBe('fixes');
      expect(result[1].keyword).toBe('closes');
      expect(result[2].keyword).toBe('resolves');
    });

    it('should handle past tense keywords', () => {
      const body = 'Fixed #111, closed #222, resolved #333';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(3);
      expect(result.map((r) => r.keyword)).toEqual(['fixed', 'closed', 'resolved']);
    });

    it('should handle owner/repo#number format', () => {
      const body = 'Fixes owner/repo#999';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(1);
      expect(result[0].prNumber).toBe(999);
    });

    it('should avoid duplicates', () => {
      const body = 'Fixes #123, fixes #123';
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(1);
    });

    it('should return empty array for null body', () => {
      const result = extractLinkedPRs(null);
      expect(result).toEqual([]);
    });

    it('should return empty array for empty string', () => {
      const result = extractLinkedPRs('');
      expect(result).toEqual([]);
    });

    it('should return empty array when no keywords found', () => {
      const body = 'This is just a regular comment about #123';
      const result = extractLinkedPRs(body);

      expect(result).toEqual([]);
    });

    it('should handle multiline text', () => {
      const body = `
        This PR does several things:
        - Fixes #100
        - Closes #200

        Also resolves #300
      `;
      const result = extractLinkedPRs(body);

      expect(result).toHaveLength(3);
    });
  });

  describe('extractLinkedIssues', () => {
    it('should extract issue with "fixes" keyword from PR body', () => {
      const body = 'This PR fixes #123';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        issueNumber: 123,
        keyword: 'fixes',
        matchedText: 'fixes #123',
      });
    });

    it('should extract issue with "closes" keyword from PR body', () => {
      const body = 'Closes #456';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        issueNumber: 456,
        keyword: 'closes',
        matchedText: 'Closes #456',
      });
    });

    it('should extract multiple issues from PR body', () => {
      const body = 'Fixes #123, closes #456, and resolves #789';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(3);
      expect(result.map((r) => r.issueNumber)).toEqual([123, 456, 789]);
    });

    it('should handle case-insensitive keywords', () => {
      const body = 'FIXES #100, Closes #200, resolves #300';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(3);
      expect(result[0].keyword).toBe('fixes');
      expect(result[1].keyword).toBe('closes');
      expect(result[2].keyword).toBe('resolves');
    });

    it('should handle past tense keywords', () => {
      const body = 'Fixed #111, closed #222, resolved #333';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(3);
      expect(result.map((r) => r.keyword)).toEqual(['fixed', 'closed', 'resolved']);
    });

    it('should handle owner/repo#number format', () => {
      const body = 'Fixes owner/repo#999';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(1);
      expect(result[0].issueNumber).toBe(999);
    });

    it('should avoid duplicates', () => {
      const body = 'Fixes #123, fixes #123';
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(1);
    });

    it('should return empty array for null body', () => {
      const result = extractLinkedIssues(null);
      expect(result).toEqual([]);
    });

    it('should return empty array for empty string', () => {
      const result = extractLinkedIssues('');
      expect(result).toEqual([]);
    });

    it('should return empty array when no closing keywords found', () => {
      const body = 'This PR is related to #123 but does not close it';
      const result = extractLinkedIssues(body);

      expect(result).toEqual([]);
    });

    it('should handle multiline PR body', () => {
      const body = `
        ## Summary
        This PR addresses several issues:
        - Fixes #100
        - Closes #200

        Also resolves #300 as a side effect.
      `;
      const result = extractLinkedIssues(body);

      expect(result).toHaveLength(3);
      expect(result.map((r) => r.issueNumber)).toEqual([100, 200, 300]);
    });
  });

  describe('extractAllPRReferences', () => {
    it('should extract all PR references without keywords', () => {
      const text = 'See #123, #456, and #789';
      const result = extractAllPRReferences(text);

      expect(result).toEqual([123, 456, 789]);
    });

    it('should extract owner/repo#number format', () => {
      const text = 'Related to owner/repo#999';
      const result = extractAllPRReferences(text);

      expect(result).toEqual([999]);
    });

    it('should handle duplicates by returning unique numbers', () => {
      const text = 'See #123, #456, and #123 again';
      const result = extractAllPRReferences(text);

      expect(result).toEqual([123, 456]);
    });

    it('should return sorted array', () => {
      const text = '#500, #100, #300';
      const result = extractAllPRReferences(text);

      expect(result).toEqual([100, 300, 500]);
    });

    it('should return empty array for null', () => {
      const result = extractAllPRReferences(null);
      expect(result).toEqual([]);
    });
  });

  describe('isPRLinkedWithClosingKeyword', () => {
    it('should return true if PR is linked with closing keyword', () => {
      const body = 'Fixes #123';
      const result = isPRLinkedWithClosingKeyword(body, 123);

      expect(result).toBe(true);
    });

    it('should return false if PR number does not match', () => {
      const body = 'Fixes #123';
      const result = isPRLinkedWithClosingKeyword(body, 456);

      expect(result).toBe(false);
    });

    it('should return false if no closing keyword found', () => {
      const body = 'See #123 for details';
      const result = isPRLinkedWithClosingKeyword(body, 123);

      expect(result).toBe(false);
    });

    it('should return false for null body', () => {
      const result = isPRLinkedWithClosingKeyword(null, 123);
      expect(result).toBe(false);
    });
  });

  describe('formatLinkedPRs', () => {
    it('should format single linked PR', () => {
      const linkedPRs = [
        { prNumber: 123, keyword: 'fixes', matchedText: 'fixes #123' },
      ];
      const result = formatLinkedPRs(linkedPRs);

      expect(result).toBe('Fixes #123');
    });

    it('should format multiple PRs with same keyword', () => {
      const linkedPRs = [
        { prNumber: 123, keyword: 'fixes', matchedText: 'fixes #123' },
        { prNumber: 456, keyword: 'fixes', matchedText: 'fixes #456' },
      ];
      const result = formatLinkedPRs(linkedPRs);

      expect(result).toBe('Fixes #123, #456');
    });

    it('should format PRs with different keywords', () => {
      const linkedPRs = [
        { prNumber: 123, keyword: 'fixes', matchedText: 'fixes #123' },
        { prNumber: 456, keyword: 'closes', matchedText: 'closes #456' },
      ];
      const result = formatLinkedPRs(linkedPRs);

      expect(result).toContain('Fixes #123');
      expect(result).toContain('Closes #456');
    });

    it('should return empty string for empty array', () => {
      const result = formatLinkedPRs([]);
      expect(result).toBe('');
    });
  });
});
