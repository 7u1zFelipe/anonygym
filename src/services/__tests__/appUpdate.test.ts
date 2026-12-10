import {
  buildFallbackReleasePayload,
  calculateDownloadProgress,
  checkForAppUpdate,
  compareSemVer,
  extractTagFromReleaseUrl,
  formatBytesToMB,
  formatDownloadProgressText,
  getApkFileName,
  isSafeReleaseUrl,
  parseGitHubRelease,
  parseSemVer,
} from '../appUpdate';

describe('appUpdate service', () => {
  describe('parseSemVer & compareSemVer', () => {
    it('parses standard versions with optional v/V prefix and whitespace', () => {
      expect(parseSemVer('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
      expect(parseSemVer('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
      expect(parseSemVer(' V2.10.0 ')).toEqual({ major: 2, minor: 10, patch: 0 });
      expect(parseSemVer('v1.2')).toEqual({ major: 1, minor: 2, patch: 0 });
    });

    it('rejects malformed versions and prereleases', () => {
      expect(parseSemVer('')).toBeNull();
      expect(parseSemVer('abc')).toBeNull();
      expect(parseSemVer('v1.2.3-beta.1')).toBeNull();
      expect(parseSemVer('v1.2.x')).toBeNull();
      expect(parseSemVer('-1.0.0')).toBeNull();
    });

    it('compares versions numerically (not lexicographically)', () => {
      expect(compareSemVer('1.10.0', '1.2.0')).toBe(1);
      expect(compareSemVer('2.0.0', '1.9.9')).toBe(1);
      expect(compareSemVer('1.2.1', '1.2.0')).toBe(1);
      expect(compareSemVer('v1.2.0', '1.2.0')).toBe(0);
      expect(compareSemVer('1.0.0', '1.0.1')).toBe(-1);
    });
  });

  describe('isSafeReleaseUrl', () => {
    it('accepts valid HTTPS GitHub URLs', () => {
      expect(
        isSafeReleaseUrl('https://github.com/7u1zFelipe/anonygym/releases/download/v1.1.0/AnonyGym.apk')
      ).toBe(true);
      expect(
        isSafeReleaseUrl('https://objects.githubusercontent.com/github-production-release-asset/app.apk')
      ).toBe(true);
    });

    it('rejects non-HTTPS, non-GitHub, or malicious URLs', () => {
      expect(isSafeReleaseUrl('http://github.com/7u1zFelipe/anonygym')).toBe(false);
      expect(isSafeReleaseUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeReleaseUrl('file:///etc/passwd')).toBe(false);
      expect(isSafeReleaseUrl('https://evil.com/AnonyGym.apk')).toBe(false);
      expect(isSafeReleaseUrl('')).toBe(false);
    });
  });

  describe('parseGitHubRelease', () => {
    it('prefers direct .apk asset URL when newer stable release is available', () => {
      const res = parseGitHubRelease(
        {
          tag_name: 'v1.1.0',
          name: 'AnonyGym v1.1.0',
          body: '- Novas animações',
          draft: false,
          prerelease: false,
          html_url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.1.0',
          assets: [
            {
              name: 'checksums.txt',
              browser_download_url: 'https://github.com/7u1zFelipe/anonygym/releases/download/v1.1.0/checksums.txt',
            },
            {
              name: 'AnonyGym.apk',
              browser_download_url: 'https://github.com/7u1zFelipe/anonygym/releases/download/v1.1.0/AnonyGym.apk',
            },
          ],
        },
        '1.0.0'
      );

      expect(res.status).toBe('update-available');
      if (res.status === 'update-available') {
        expect(res.update.latestVersion).toBe('1.1.0');
        expect(res.update.isDirectApk).toBe(true);
        expect(res.update.downloadUrl).toContain('AnonyGym.apk');
      }
    });

    it('falls back to html_url when no .apk asset exists or asset URL is unsafe', () => {
      const res = parseGitHubRelease(
        {
          tag_name: 'v1.2.0',
          html_url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.2.0',
          assets: [
            {
              name: 'AnonyGym.apk',
              browser_download_url: 'http://evil.com/AnonyGym.apk',
            },
          ],
        },
        '1.0.0'
      );

      expect(res.status).toBe('update-available');
      if (res.status === 'update-available') {
        expect(res.update.isDirectApk).toBe(false);
        expect(res.update.downloadUrl).toBe('https://github.com/7u1zFelipe/anonygym/releases/tag/v1.2.0');
      }
    });

    it('ignores drafts and prereleases', () => {
      expect(
        parseGitHubRelease({ tag_name: 'v2.0.0', draft: true }, '1.0.0').status
      ).toBe('up-to-date');
      expect(
        parseGitHubRelease({ tag_name: 'v2.0.0', prerelease: true }, '1.0.0').status
      ).toBe('up-to-date');
    });
  });

  describe('checkForAppUpdate', () => {
    it('returns update-available on HTTP 200 with newer release', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v1.1.0',
          html_url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.1.0',
          assets: [
            {
              name: 'AnonyGym.apk',
              browser_download_url: 'https://github.com/7u1zFelipe/anonygym/releases/download/v1.1.0/AnonyGym.apk',
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const res = await checkForAppUpdate('1.0.0', { fetchImpl: mockFetch });
      expect(res.status).toBe('update-available');
    });

    it('handles 403/429 rate-limit on explicit API endpoint and offline errors without throwing', async () => {
      const rateLimitFetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
      }) as unknown as typeof fetch;
      const resRate = await checkForAppUpdate('1.0.0', {
        fetchImpl: rateLimitFetch,
        endpointUrl: 'https://api.github.com/repos/7u1zFelipe/anonygym/releases/latest',
      });
      expect(resRate.status).toBe('error');
      if (resRate.status === 'error') {
        expect(resRate.reason).toBe('rate-limited');
      }

      const offlineFetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as unknown as typeof fetch;
      const resOffline = await checkForAppUpdate('1.0.0', { fetchImpl: offlineFetch });
      expect(resOffline.status).toBe('error');
      if (resOffline.status === 'error') {
        expect(resOffline.reason).toBe('offline');
      }
    });

    it('succeeds via web release JSON + raw manifest even when api.github.com is rate-limited (403)', async () => {
      const mockFetch = jest.fn(async (url: string) => {
        if (url.includes('github.com/7u1zFelipe/anonygym/releases/latest')) {
          return {
            ok: true,
            status: 200,
            url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.3.3',
            json: async () => ({ id: 999, tag_name: 'v1.3.3' }),
          };
        }
        if (url.includes('raw.githubusercontent.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.3.3',
              name: 'AnonyGym v1.3.3',
              body: '- Correção de limite de API',
              html_url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.3.3',
              assets: [
                {
                  name: 'AnonyGym.apk',
                  browser_download_url:
                    'https://github.com/7u1zFelipe/anonygym/releases/download/v1.3.3/AnonyGym.apk',
                },
              ],
            }),
          };
        }
        return { ok: false, status: 403 };
      }) as unknown as typeof fetch;

      const res = await checkForAppUpdate('1.3.2', { fetchImpl: mockFetch });
      expect(res.status).toBe('update-available');
      if (res.status === 'update-available') {
        expect(res.update.latestVersion).toBe('1.3.3');
        expect(res.update.isDirectApk).toBe(true);
        expect(res.update.releaseNotes).toContain('Correção de limite de API');
      }
      // Should NOT have needed to call api.github.com at all
      expect(mockFetch).not.toHaveBeenCalledWith(
        expect.stringContaining('api.github.com'),
        expect.anything()
      );
    });

    it('still returns update-available with deterministic APK URL if raw manifest is stale and API returns 403', async () => {
      const mockFetch = jest.fn(async (url: string) => {
        if (url.includes('github.com/7u1zFelipe/anonygym/releases/latest')) {
          return {
            ok: true,
            status: 200,
            url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.4.0',
            json: async () => {
              throw new Error('HTML page instead of JSON');
            },
          };
        }
        if (url.includes('raw.githubusercontent.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ tag_name: 'v1.3.3' }), // stale manifest
          };
        }
        // api.github.com rate-limited
        return { ok: false, status: 403 };
      }) as unknown as typeof fetch;

      const res = await checkForAppUpdate('1.3.3', { fetchImpl: mockFetch });
      expect(res.status).toBe('update-available');
      if (res.status === 'update-available') {
        expect(res.update.latestVersion).toBe('1.4.0');
        expect(res.update.isDirectApk).toBe(true);
        expect(res.update.downloadUrl).toBe(
          'https://github.com/7u1zFelipe/anonygym/releases/download/v1.4.0/AnonyGym.apk'
        );
      }
    });

    it('returns up-to-date in 1 request when web tag matches currentVersion', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        url: 'https://github.com/7u1zFelipe/anonygym/releases/tag/v1.3.3',
        json: async () => ({ id: 123, tag_name: 'v1.3.3' }),
      }) as unknown as typeof fetch;

      const res = await checkForAppUpdate('1.3.3', { fetchImpl: mockFetch });
      expect(res).toEqual({ status: 'up-to-date', currentVersion: '1.3.3' });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('extractTagFromReleaseUrl & buildFallbackReleasePayload', () => {
    it('extracts tag from GitHub release redirect URLs', () => {
      expect(
        extractTagFromReleaseUrl('https://github.com/7u1zFelipe/anonygym/releases/tag/v1.3.3')
      ).toBe('v1.3.3');
      expect(
        extractTagFromReleaseUrl('https://github.com/7u1zFelipe/anonygym/releases/tag/v2.0.0?foo=bar')
      ).toBe('v2.0.0');
      expect(extractTagFromReleaseUrl('https://github.com/7u1zFelipe/anonygym')).toBeNull();
    });

    it('builds safe fallback payload with direct APK URL', () => {
      const payload = buildFallbackReleasePayload('v1.3.3');
      const parsed = parseGitHubRelease(payload, '1.3.2');
      expect(parsed.status).toBe('update-available');
      if (parsed.status === 'update-available') {
        expect(parsed.update.isDirectApk).toBe(true);
        expect(parsed.update.downloadUrl).toBe(
          'https://github.com/7u1zFelipe/anonygym/releases/download/v1.3.3/AnonyGym.apk'
        );
      }
    });
  });

  describe('in-app APK download helpers', () => {
    it('builds safe deterministic APK file names from SemVer', () => {
      expect(getApkFileName('v1.3.0')).toBe('anonygym-1.3.0.apk');
      expect(getApkFileName('1.3')).toBe('anonygym-1.3.0.apk');
      expect(getApkFileName('invalid/../evil')).toBe('anonygym-update.apk');
      expect(getApkFileName(null)).toBe('anonygym-update.apk');
    });

    it('calculates progress ratio and clamps edge cases (0, >100%, unknown total)', () => {
      expect(calculateDownloadProgress(0, 1000)).toEqual({ ratio: 0, percent: 0 });
      expect(calculateDownloadProgress(500, 1000)).toEqual({ ratio: 0.5, percent: 50 });
      expect(calculateDownloadProgress(1500, 1000)).toEqual({ ratio: 1, percent: 100 });
      expect(calculateDownloadProgress(-10, 1000)).toEqual({ ratio: 0, percent: 0 });
      expect(calculateDownloadProgress(500, -1)).toEqual({ ratio: null, percent: null });
      expect(calculateDownloadProgress(500, 0)).toEqual({ ratio: null, percent: null });
    });

    it('formats byte counts in PT-BR megabytes and download progress labels', () => {
      expect(formatBytesToMB(0)).toBe('0,0 MB');
      expect(formatBytesToMB(-50)).toBe('0,0 MB');
      expect(formatBytesToMB(1024 * 1024 * 12.5)).toBe('12,5 MB');

      const total = 40 * 1024 * 1024;
      const half = 20 * 1024 * 1024;
      expect(formatDownloadProgressText(half, total)).toBe('20,0 MB de 40,0 MB • 50%');
      expect(formatDownloadProgressText(half, -1)).toBe('20,0 MB baixados');
    });
  });
});
