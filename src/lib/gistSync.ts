import type { AppProgressData, DailyLog, MistakeStat } from '../types';

export const SYNC_FILENAME = 'music-theory-app-sync.json';
const GIST_DESCRIPTION = '乐理轻练 (Music Theory App) 跨设备学习进度私密同步存档';

/**
 * Deterministic, lossless merge between local and remote progress data
 * so practicing on Android in the morning and Windows at night never overwrites each other.
 */
export function mergeProgressData(local: AppProgressData, remote: AppProgressData): AppProgressData {
  // 1. Settings: pick whichever payload was modified more recently
  const settings = remote.updatedAt > local.updatedAt ? { ...local.settings, ...remote.settings } : { ...remote.settings, ...local.settings };

  // 2. Daily logs: union by date; for same date, union tasks & keep max counters
  const dailyLogs: Record<string, DailyLog> = { ...local.dailyLogs };
  for (const [date, rLog] of Object.entries(remote.dailyLogs || {})) {
    const lLog = dailyLogs[date];
    if (!lLog) {
      dailyLogs[date] = rLog;
    } else {
      const taskSet = new Set([...lLog.completedTaskIds, ...rLog.completedTaskIds]);
      dailyLogs[date] = {
        date,
        completedTaskIds: Array.from(taskSet),
        minutes: Math.max(lLog.minutes, rLog.minutes),
        earCorrect: Math.max(lLog.earCorrect, rLog.earCorrect),
        earTotal: Math.max(lLog.earTotal, rLog.earTotal),
        sightPassed: Math.max(lLog.sightPassed, rLog.sightPassed),
        isRestDay: lLog.updatedAt >= rLog.updatedAt ? lLog.isRestDay : rLog.isRestDay,
        updatedAt: Math.max(lLog.updatedAt, rLog.updatedAt),
      };
    }
  }

  // 3. Mistake stats: keep max correct/wrong counters & latest timestamp
  const mistakeStats: Record<string, MistakeStat> = { ...local.mistakeStats };
  for (const [key, rStat] of Object.entries(remote.mistakeStats || {})) {
    const lStat = mistakeStats[key];
    if (!lStat) {
      mistakeStats[key] = rStat;
    } else {
      mistakeStats[key] = {
        ...lStat,
        correct: Math.max(lStat.correct, rStat.correct),
        wrong: Math.max(lStat.wrong, rStat.wrong),
        lastSeen: Math.max(lStat.lastSeen, rStat.lastSeen),
      };
    }
  }

  // 4. Deduplicate list collections by id
  const dedupeById = <T extends { id: string }>(a: T[] = [], b: T[] = []): T[] => {
    const map = new Map<string, T>();
    for (const item of [...a, ...b]) {
      map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  const externalLogs = dedupeById(local.externalLogs, remote.externalLogs).sort(
    (x, y) => y.createdAt - x.createdAt
  );
  const customAnchors = dedupeById(local.customAnchors, remote.customAnchors);
  const customTools = dedupeById(local.customTools, remote.customTools);
  const masteredCardIds = Array.from(new Set([...(local.masteredCardIds || []), ...(remote.masteredCardIds || [])]));
  const passedMelodyIds = Array.from(new Set([...(local.passedMelodyIds || []), ...(remote.passedMelodyIds || [])]));

  return {
    version: Math.max(local.version, remote.version),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt, Date.now()),
    settings,
    dailyLogs,
    mistakeStats,
    externalLogs,
    customAnchors,
    customTools,
    masteredCardIds,
    passedMelodyIds,
  };
}

interface GitHubGistResponse {
  id: string;
  files?: Record<string, { content?: string; raw_url?: string }>;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

/**
 * Automatically finds the dedicated private Gist on a new device using only the user's Token.
 */
export async function findExistingSyncGist(token: string): Promise<string | null> {
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`GitHub 鉴权失败 (HTTP ${res.status})，请检查 Token 是否勾选 gist 权限`);
  }
  const gists = (await res.json()) as GitHubGistResponse[];
  const found = gists.find((g) => g.files && Boolean(g.files[SYNC_FILENAME]));
  return found ? found.id : null;
}

export async function pullFromGist(token: string, gistId: string): Promise<AppProgressData | null> {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`拉取云端存档失败 (HTTP ${res.status})`);
  }
  const gist = (await res.json()) as GitHubGistResponse;
  const content = gist.files?.[SYNC_FILENAME]?.content;
  if (!content) return null;
  return JSON.parse(content) as AppProgressData;
}

export async function pushToGist(
  token: string,
  data: AppProgressData,
  gistId?: string
): Promise<string> {
  const payload = {
    description: GIST_DESCRIPTION,
    public: false,
    files: {
      [SYNC_FILENAME]: {
        content: JSON.stringify(data, null, 2),
      },
    },
  };

  const url = gistId ? `https://api.github.com/gists/${gistId}` : 'https://api.github.com/gists';
  const method = gistId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`上传云端存档失败 (HTTP ${res.status})`);
  }
  const saved = (await res.json()) as GitHubGistResponse;
  return saved.id;
}

export async function syncWithGitHubGist(
  token: string,
  existingGistId: string,
  localData: AppProgressData
): Promise<{ gistId: string; merged: AppProgressData }> {
  let gistId = existingGistId.trim();
  if (!gistId) {
    const discovered = await findExistingSyncGist(token);
    if (discovered) gistId = discovered;
  }

  let merged = localData;
  if (gistId) {
    const remote = await pullFromGist(token, gistId);
    if (remote) {
      merged = mergeProgressData(localData, remote);
    }
  }

  const savedId = await pushToGist(token, merged, gistId || undefined);
  return { gistId: savedId, merged };
}
