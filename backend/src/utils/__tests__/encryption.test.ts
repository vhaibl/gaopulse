import { encryptToken, decryptToken } from '../encryption';

describe('Token Encryption', () => {
  const originalEnv = process.env.ENCRYPTION_KEY;
  const testKey = '12345678901234567890123456789012'; // 32 characters

  beforeEach(() => {
    process.env.ENCRYPTION_KEY = testKey;
  });

  afterEach(() => {
    process.env.ENCRYPTION_KEY = originalEnv;
  });

  describe('encryptToken', () => {
    it('should encrypt a token successfully', () => {
      const token = 'ghp_testtoken123456789';
      const encrypted = encryptToken(token);

      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe('string');
      expect(encrypted).toContain(':'); // Should have IV:data format
      expect(encrypted).not.toBe(token); // Should be different from original
    });

    it('should produce different encrypted values for the same token', () => {
      const token = 'ghp_testtoken123456789';
      const encrypted1 = encryptToken(token);
      const encrypted2 = encryptToken(token);

      expect(encrypted1).not.toBe(encrypted2); // Different IVs
    });

    it('should throw error if ENCRYPTION_KEY is not set', () => {
      delete process.env.ENCRYPTION_KEY;

      expect(() => encryptToken('test')).toThrow('ENCRYPTION_KEY environment variable is not set');
    });

    it('should throw error if ENCRYPTION_KEY is not 32 characters', () => {
      process.env.ENCRYPTION_KEY = 'tooshort';

      expect(() => encryptToken('test')).toThrow('ENCRYPTION_KEY must be exactly 32 characters');
    });
  });

  describe('decryptToken', () => {
    it('should decrypt a token successfully', () => {
      const originalToken = 'ghp_testtoken123456789';
      const encrypted = encryptToken(originalToken);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(originalToken);
    });

    it('should handle special characters in tokens', () => {
      const originalToken = 'token_with-special.chars!@#$%^&*()';
      const encrypted = encryptToken(originalToken);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(originalToken);
    });

    it('should handle long tokens', () => {
      const originalToken = 'ghp_' + 'a'.repeat(100);
      const encrypted = encryptToken(originalToken);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(originalToken);
    });

    it('should throw error if ENCRYPTION_KEY is not set', () => {
      const encrypted = encryptToken('test');
      delete process.env.ENCRYPTION_KEY;

      expect(() => decryptToken(encrypted)).toThrow('ENCRYPTION_KEY environment variable is not set');
    });

    it('should throw error if ENCRYPTION_KEY is wrong length', () => {
      const encrypted = encryptToken('test');
      process.env.ENCRYPTION_KEY = 'wrongkey';

      expect(() => decryptToken(encrypted)).toThrow('ENCRYPTION_KEY must be exactly 32 characters');
    });

    it('should throw error for invalid encrypted token format', () => {
      expect(() => decryptToken('invalid_format')).toThrow('Invalid encrypted token format');
      expect(() => decryptToken('no_colon_separator')).toThrow('Invalid encrypted token format');
    });

    it('should throw error for tampered encrypted data', () => {
      const encrypted = encryptToken('test');
      const tampered = encrypted.replace(/.$/, 'x'); // Change last character

      expect(() => decryptToken(tampered)).toThrow();
    });
  });

  describe('Encryption/Decryption roundtrip', () => {
    it('should handle GitHub tokens', () => {
      const token = 'ghp_1234567890abcdefghijklmnopqrstuvwxyz';
      const encrypted = encryptToken(token);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(token);
    });

    it('should handle GitCode tokens', () => {
      const token = 'gitcode_token_abcdefghijklmnopqrstuvwxyz123456';
      const encrypted = encryptToken(token);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(token);
    });

    it('should handle empty strings', () => {
      const token = '';
      const encrypted = encryptToken(token);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(token);
    });
  });
});
