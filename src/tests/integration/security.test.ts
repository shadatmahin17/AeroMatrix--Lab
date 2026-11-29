import { describe, expect, it } from 'vitest';
import {
  neutralizeCsvCell,
  sanitizeDownloadFilename,
  sanitizeSafeImageUrl,
  sanitizeStoragePath,
  sanitizeStorageSegment,
  sanitizeTrustedSupabaseStorageUrl,
} from '../../lib/security';
import { toCsv } from '../../lib/files';

describe('Security sanitization helpers', () => {
  it('strips path traversal and unsafe chars from storage segments and paths', () => {
    expect(sanitizeStorageSegment('../../etc/passwd')).toBe('etc_passwd');
    expect(sanitizeStorageSegment('user-123_abc')).toBe('user-123_abc');
    expect(sanitizeStoragePath('owner123/../../secrets/file.glb')).toBe('owner123/secrets/file.glb');
    expect(sanitizeStoragePath('..\\.\\bad')).toBe('bad');
  });

  it('rejects untrusted schemes and payloads for image URLs', () => {
    expect(sanitizeSafeImageUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeSafeImageUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(sanitizeSafeImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(sanitizeSafeImageUrl('https://cdn.example.com/avatar.jpg')).toBe('https://cdn.example.com/avatar.jpg');
  });

  it('sanitizes download filenames against directory traversal and control chars', () => {
    expect(sanitizeDownloadFilename('../../evil\r\nname?.glb', 'fallback.glb')).toBe('evil__name_.glb');
    expect(sanitizeDownloadFilename('..', 'fallback.glb')).toBe('fallback.glb');
    expect(sanitizeDownloadFilename('F-22_Raptor.glb')).toBe('F-22_Raptor.glb');
  });

  it('neutralizes CSV formula injection while preserving valid signed numbers', () => {
    expect(neutralizeCsvCell('=CMD|"/C calc"!A0')).toBe('\'=CMD|"/C calc"!A0');
    expect(neutralizeCsvCell('+SUM(1,2)')).toBe('\'+SUM(1,2)');
    expect(neutralizeCsvCell('-1+1')).toBe('\'-1+1');
    expect(neutralizeCsvCell('@HYPERLINK("https://evil.test")')).toBe('\'@HYPERLINK("https://evil.test")');
    expect(neutralizeCsvCell('\t=1+1')).toBe('\'\t=1+1');
    expect(neutralizeCsvCell('-5.0')).toBe('-5.0');
    expect(neutralizeCsvCell('+12.5')).toBe('+12.5');

    const csv = toCsv([{ name: '=cmd()', alpha: -5.0, cl: 0.42 }]);
    expect(csv).toContain("'=cmd()");
    expect(csv).toContain(',-5,0.42');
  });

  it('rejects non-Supabase or non-storage URLs cleanly', () => {
    expect(sanitizeTrustedSupabaseStorageUrl('https://evil.example/payload.glb', 'models')).toBe('');
    expect(sanitizeTrustedSupabaseStorageUrl('javascript:alert(1)', 'models')).toBe('');
  });
});
