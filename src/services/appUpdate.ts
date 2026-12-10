export const GITHUB_REPO_OWNER = '7u1zFelipe';
export const GITHUB_REPO_NAME = 'anonygym';
export const DEFAULT_APK_ASSET_NAME = 'AnonyGym.apk';
export const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_WEB_LATEST_RELEASE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RAW_LATEST_MANIFEST_URL = `https://raw.githubusercontent.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/master/latest-release.json`;

export interface SemVerTuple {
  major: number;
  minor: number;
  patch: number;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  isDirectApk: boolean;
  releasePageUrl: string;
  publishedAt?: string;
}

export type UpdateCheckResult =
  | { status: 'update-available'; update: AppUpdateInfo }
  | { status: 'up-to-date'; currentVersion: string }
  | {
      status: 'error';
      reason: 'offline' | 'rate-limited' | 'timeout' | 'invalid-response';
      message: string;
    };

export interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

const ALLOWED_HOST_SUFFIXES = ['github.com', 'githubusercontent.com'];

/**
 * Parses stable semantic versions like "1.2.3", "v1.2.3", "V1.2".
 * Rejects prereleases ("-beta", "-rc") and malformed strings.
 */
export function parseSemVer(raw: string | null | undefined): SemVerTuple | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^[vV]/, '');
  if (!cleaned || cleaned.includes('-') || cleaned.includes('+')) return null;

  const match = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] !== undefined ? Number(match[3]) : 0;

  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return { major, minor, patch };
}

/**
 * Compares two SemVer strings numerically.
 * Returns 1 if a > b, -1 if a < b, 0 if equal, or null if either is invalid.
 */
export function compareSemVer(a: string, b: string): -1 | 0 | 1 | null {
  const va = parseSemVer(a);
  const vb = parseSemVer(b);
  if (!va || !vb) return null;

  if (va.major !== vb.major) return va.major > vb.major ? 1 : -1;
  if (va.minor !== vb.minor) return va.minor > vb.minor ? 1 : -1;
  if (va.patch !== vb.patch) return va.patch > vb.patch ? 1 : -1;
  return 0;
}

export function normalizeVersion(raw: string | null | undefined): string {
  const parsed = parseSemVer(raw);
  if (!parsed) return '0.0.0';
  return `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

export function getApkFileName(version: string | null | undefined): string {
  const parsed = parseSemVer(version);
  if (!parsed) return 'anonygym-update.apk';
  return `anonygym-${parsed.major}.${parsed.minor}.${parsed.patch}.apk`;
}

export interface DownloadProgressMetrics {
  ratio: number | null;
  percent: number | null;
}

export function calculateDownloadProgress(
  written: number,
  expected: number
): DownloadProgressMetrics {
  if (
    !Number.isFinite(expected) ||
    expected <= 0 ||
    !Number.isFinite(written)
  ) {
    return { ratio: null, percent: null };
  }
  const safeWritten = Math.max(0, written);
  const ratio = Math.min(1, safeWritten / expected);
  return {
    ratio,
    percent: Math.round(ratio * 100),
  };
}

export function formatBytesToMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0,0 MB';
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function formatDownloadProgressText(
  written: number,
  expected: number
): string {
  const writtenStr = formatBytesToMB(written);
  const { percent } = calculateDownloadProgress(written, expected);
  if (percent === null) {
    return `${writtenStr} baixados`;
  }
  return `${writtenStr} de ${formatBytesToMB(expected)} • ${percent}%`;
}

export function isSafeReleaseUrl(rawUrl: string | null | undefined): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_HOST_SUFFIXES.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

export function parseGitHubRelease(
  payload: GitHubReleasePayload | null | undefined,
  currentVersion: string
): UpdateCheckResult {
  const safeCurrent = normalizeVersion(currentVersion);
  if (!payload || typeof payload !== 'object') {
    return {
      status: 'error',
      reason: 'invalid-response',
      message: 'Resposta inválida ao verificar atualizações.',
    };
  }

  if (payload.draft === true || payload.prerelease === true) {
    return { status: 'up-to-date', currentVersion: safeCurrent };
  }

  const latestParsed = parseSemVer(payload.tag_name);
  if (!latestParsed) {
    return {
      status: 'error',
      reason: 'invalid-response',
      message: 'Não foi possível identificar a versão mais recente.',
    };
  }

  const latestVersion = `${latestParsed.major}.${latestParsed.minor}.${latestParsed.patch}`;
  const cmp = compareSemVer(latestVersion, safeCurrent);
  if (cmp === null || cmp <= 0) {
    return { status: 'up-to-date', currentVersion: safeCurrent };
  }

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const apkAsset = assets.find(
    (asset) =>
      typeof asset?.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      isSafeReleaseUrl(asset.browser_download_url)
  );

  const safeHtmlUrl = isSafeReleaseUrl(payload.html_url) ? payload.html_url!.trim() : '';
  const downloadUrl = apkAsset?.browser_download_url?.trim() || safeHtmlUrl;

  if (!downloadUrl) {
    return {
      status: 'error',
      reason: 'invalid-response',
      message: 'Nenhum link seguro de download foi encontrado para esta atualização.',
    };
  }

  return {
    status: 'update-available',
    update: {
      currentVersion: safeCurrent,
      latestVersion,
      tagName: payload.tag_name?.trim() || `v${latestVersion}`,
      releaseTitle: payload.name?.trim() || `AnonyGym v${latestVersion}`,
      releaseNotes:
        typeof payload.body === 'string' ? payload.body.trim() : '',
      downloadUrl,
      isDirectApk: Boolean(apkAsset?.browser_download_url),
      releasePageUrl: safeHtmlUrl || downloadUrl,
      publishedAt: payload.published_at,
    },
  };
}

export function extractTagFromReleaseUrl(rawUrl: string | null | undefined): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  const match = /\/releases\/tag\/([^/?#]+)/i.exec(rawUrl.trim());
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function buildFallbackReleasePayload(tagName: string): GitHubReleasePayload {
  const cleanTag = tagName.trim();
  return {
    tag_name: cleanTag,
    name: `AnonyGym ${cleanTag}`,
    body: '',
    draft: false,
    prerelease: false,
    html_url: `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/tag/${cleanTag}`,
    assets: [
      {
        name: DEFAULT_APK_ASSET_NAME,
        browser_download_url: `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/download/${cleanTag}/${DEFAULT_APK_ASSET_NAME}`,
      },
    ],
  };
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function classifyFetchError(error: unknown): UpdateCheckResult {
  const isAbort =
    error instanceof Error &&
    (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));

  if (isAbort) {
    return {
      status: 'error',
      reason: 'timeout',
      message: 'A verificação demorou demais. Verifique sua conexão e tente novamente.',
    };
  }

  return {
    status: 'error',
    reason: 'offline',
    message: 'Sem conexão com a internet para verificar atualizações.',
  };
}

export async function checkForAppUpdate(
  currentVersion: string,
  options?: {
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    endpointUrl?: string;
    webLatestUrl?: string;
    rawManifestUrl?: string;
  }
): Promise<UpdateCheckResult> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const fetchFn = options?.fetchImpl ?? fetch;
  const safeCurrent = normalizeVersion(currentVersion);

  // Explicit single-endpoint mode (used by custom overrides & direct API tests)
  if (options?.endpointUrl) {
    try {
      const response = await fetchWithTimeout(
        fetchFn,
        options.endpointUrl,
        {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        timeoutMs
      );

      if (response.status === 403 || response.status === 429) {
        return {
          status: 'error',
          reason: 'rate-limited',
          message: 'Muitas verificações em seguida. Tente novamente em alguns minutos.',
        };
      }

      if (response.status === 404) {
        return { status: 'up-to-date', currentVersion: safeCurrent };
      }

      if (!response.ok) {
        return {
          status: 'error',
          reason: 'invalid-response',
          message: 'Não foi possível verificar atualizações agora. Tente novamente mais tarde.',
        };
      }

      const json = (await response.json()) as GitHubReleasePayload;
      return parseGitHubRelease(json, currentVersion);
    } catch (error) {
      return classifyFetchError(error);
    }
  }

  const webLatestUrl = options?.webLatestUrl ?? GITHUB_WEB_LATEST_RELEASE_URL;
  const rawManifestUrl = options?.rawManifestUrl ?? GITHUB_RAW_LATEST_MANIFEST_URL;

  // 1. Query github.com/releases/latest with Accept: application/json (live, zero REST API rate limit)
  let latestTag: string | null = null;
  let webResponseOk = false;

  try {
    const webRes = await fetchWithTimeout(
      fetchFn,
      webLatestUrl,
      {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      timeoutMs
    );

    if (webRes.status === 404) {
      return { status: 'up-to-date', currentVersion: safeCurrent };
    }

    if (webRes.ok) {
      webResponseOk = true;
      // If a full release payload is returned directly (e.g., mocked API response), parse immediately
      try {
        const data = (await webRes.json()) as GitHubReleasePayload;
        if (data && typeof data === 'object') {
          if (Array.isArray(data.assets) || typeof data.html_url === 'string') {
            return parseGitHubRelease(data, currentVersion);
          }
          if (typeof data.tag_name === 'string' && data.tag_name.trim()) {
            latestTag = data.tag_name.trim();
          }
        }
      } catch {
        // Non-JSON HTML response — fall back to final redirected URL
      }

      if (!latestTag) {
        latestTag = extractTagFromReleaseUrl(webRes.url);
      }
    } else if (webRes.status === 403 || webRes.status === 429) {
      // Fall through to raw CDN manifest below instead of failing immediately
      webResponseOk = false;
    }
  } catch (error) {
    // If genuinely offline/timeout on primary check, report clearly
    return classifyFetchError(error);
  }

  // 2. If web endpoint gave a valid live tag, compare SemVer before doing any extra request
  if (latestTag) {
    const parsedLatest = parseSemVer(latestTag);
    if (parsedLatest) {
      const latestVersion = `${parsedLatest.major}.${parsedLatest.minor}.${parsedLatest.patch}`;
      const cmp = compareSemVer(latestVersion, safeCurrent);
      if (cmp !== null && cmp <= 0) {
        return { status: 'up-to-date', currentVersion: safeCurrent };
      }

      // 2a. Try enriching notes & assets from raw CDN manifest (zero API rate limit)
      try {
        const sep = rawManifestUrl.includes('?') ? '&' : '?';
        const rawRes = await fetchWithTimeout(
          fetchFn,
          `${rawManifestUrl}${sep}t=${Date.now()}`,
          { Accept: 'application/json', 'Cache-Control': 'no-cache' },
          Math.min(timeoutMs, 5000)
        );
        if (rawRes.ok) {
          const manifest = (await rawRes.json()) as GitHubReleasePayload;
          if (
            manifest &&
            normalizeVersion(manifest.tag_name) === latestVersion
          ) {
            const parsedManifest = parseGitHubRelease(manifest, currentVersion);
            if (parsedManifest.status === 'update-available') {
              return parsedManifest;
            }
          }
        }
      } catch {
        // Ignore enrichment failure — fallback below still succeeds
      }

      // 2b. Optional best-effort notes enrichment via GitHub REST API (never fails on 403/429)
      try {
        const apiRes = await fetchWithTimeout(
          fetchFn,
          GITHUB_LATEST_RELEASE_URL,
          {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
          },
          Math.min(timeoutMs, 4000)
        );
        if (apiRes.ok) {
          const apiJson = (await apiRes.json()) as GitHubReleasePayload;
          if (
            apiJson &&
            normalizeVersion(apiJson.tag_name) === latestVersion
          ) {
            const parsedApi = parseGitHubRelease(apiJson, currentVersion);
            if (parsedApi.status === 'update-available') {
              return parsedApi;
            }
          }
        }
      } catch {
        // Silently ignore API errors / rate limits
      }

      // 2c. Guaranteed working fallback built directly from the authoritative live tag
      return parseGitHubRelease(buildFallbackReleasePayload(latestTag), currentVersion);
    }
  }

  // 3. Fallback if web endpoint returned a non-200 status (or unrecognized tag): check raw manifest
  try {
    const sep = rawManifestUrl.includes('?') ? '&' : '?';
    const rawRes = await fetchWithTimeout(
      fetchFn,
      `${rawManifestUrl}${sep}t=${Date.now()}`,
      { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      timeoutMs
    );
    if (rawRes.ok) {
      const manifest = (await rawRes.json()) as GitHubReleasePayload;
      return parseGitHubRelease(manifest, currentVersion);
    }
  } catch (error) {
    if (!webResponseOk) {
      return classifyFetchError(error);
    }
  }

  return {
    status: 'error',
    reason: 'invalid-response',
    message: 'Não foi possível verificar atualizações agora. Tente novamente mais tarde.',
  };
}
