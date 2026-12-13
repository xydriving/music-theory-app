import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEFAULT_EXTERNAL_TOOLS } from '../data/curriculum';
import { downloadReminderIcs } from '../lib/icsExport';
import { exportProgressJson } from '../lib/storage';
import type { AppProgressData, NotationMode, VoiceRange } from '../types';

export const ToolsAndSettingsPage: React.FC = () => {
  const {
    data,
    todayStr,
    syncConfig,
    syncStatus,
    syncError,
    updateSettings,
    addExternalLog,
    deleteExternalLog,
    addCustomTool,
    deleteCustomTool,
    importProgress,
    updateSyncConfig,
    triggerSyncNow,
    showToast,
  } = useAppStore();

  // External log form
  const [extTool, setExtTool] = useState('EarMaster');
  const [extMinutes, setExtMinutes] = useState(10);
  const [extAcc, setExtAcc] = useState('');
  const [extNote, setExtNote] = useState('');

  // Custom tool form
  const [newToolName, setNewToolName] = useState('');
  const [newToolUrl, setNewToolUrl] = useState('');
  const [newToolDesc, setNewToolDesc] = useState('');

  // Gist Sync local inputs
  const [tokenInput, setTokenInput] = useState(syncConfig.token);
  const [gistIdInput, setGistIdInput] = useState(syncConfig.gistId);
  const [showToken, setShowToken] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allTools = useMemo(
    () => [...DEFAULT_EXTERNAL_TOOLS, ...data.customTools],
    [data.customTools]
  );

  const handleExternalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (extMinutes <= 0) return;
    addExternalLog({
      date: todayStr,
      toolName: extTool,
      minutes: extMinutes,
      accuracy: extAcc ? Math.min(100, Math.max(0, Number(extAcc))) : undefined,
      note: extNote.trim() || '专项练习完成',
    });
    setExtAcc('');
    setExtNote('');
  };

  const handleAddTool = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newToolName.trim() || !newToolUrl.trim()) return;
    const url = /^https?:\/\//i.test(newToolUrl.trim())
      ? newToolUrl.trim()
      : `https://${newToolUrl.trim()}`;
    addCustomTool({
      name: newToolName.trim(),
      url,
      description: newToolDesc.trim() || '自定义音乐练习工具',
      stageHint: '自定义',
    });
    setNewToolName('');
    setNewToolUrl('');
    setNewToolDesc('');
  };

  const handleSyncConnect = async () => {
    const cleanToken = tokenInput.trim();
    if (!cleanToken) {
      showToast('请先粘贴 GitHub Personal Access Token（需勾选 gist 权限）');
      return;
    }
    updateSyncConfig({ token: cleanToken, gistId: gistIdInput.trim() });
    const ok = await triggerSyncNow(cleanToken, gistIdInput.trim());
    if (ok) {
      showToast('云端私有 Gist 同步成功！Windows 与 Android 进度已互通');
    } else {
      showToast('同步失败，请检查 Token 权限或网络');
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppProgressData;
        if (!parsed.settings || !parsed.dailyLogs) {
          showToast('备份文件格式无效');
          return;
        }
        importProgress(parsed, true);
      } catch {
        showToast('读取 JSON 备份失败');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTestNotification = async () => {
    if (typeof Notification === 'undefined') {
      showToast('当前浏览器不支持网页通知，建议使用上方日历 (.ics) 提醒');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('🎹 乐理轻练提醒测试', {
        body: `每晚 ${data.settings.eveningReminderTime}，15 分钟视唱练耳轻松打卡！`,
      });
      showToast('已发送测试通知！关掉网页后仍推荐配合日历 (.ics) 提醒');
    } else {
      showToast('通知权限未开启，建议使用日历 (.ics) 提醒');
    }
  };

  return (
    <div className="space-y-6 animate-pop">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">外部工具联动与双端设置</h2>
        <p className="text-xs text-slate-500">
          联动 EarMaster 等外部专业软件 · 管理 19:00 提醒与 Windows ↔ Android 云同步
        </p>
      </div>

      {/* 1. External Tools Hub + Quick Logger */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">🚀 外部工具外派与联合打卡</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {allTools.map((tool) => (
            <div
              key={tool.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-800">{tool.name}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    {tool.stageHint}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">{tool.description}</p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <a
                  href={tool.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-bold text-sky-600 hover:border-sky-300 hover:bg-sky-50"
                >
                  打开工具 <ExternalLink className="h-3.5 w-3.5" />
                </a>
                {tool.isCustom && (
                  <button
                    type="button"
                    onClick={() => deleteCustomTool(tool.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Record External Practice */}
        <form
          onSubmit={handleExternalSubmit}
          className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4 space-y-3"
        >
          <div className="text-xs font-extrabold text-emerald-900">
            在 EarMaster / 外部工具练完了？记一笔自动计入今日打卡：
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <select
              value={extTool}
              onChange={(e) => setExtTool(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
            >
              {allTools.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
              <option value="实体钢琴视唱">实体钢琴/电钢练习</option>
            </select>
            <input
              type="number"
              min={1}
              max={120}
              value={extMinutes}
              onChange={(e) => setExtMinutes(Number(e.target.value))}
              placeholder="时长(分钟)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={0}
              max={100}
              value={extAcc}
              onChange={(e) => setExtAcc(e.target.value)}
              placeholder="正确率 % (选填)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={extNote}
              onChange={(e) => setExtNote(e.target.value)}
              placeholder="备注（如：音程第2关）"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="btn-tactile rounded-xl bg-emerald-500 border-b-2 border-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
          >
            记录外练并打卡
          </button>
        </form>

        {/* Recent External Practice History */}
        {data.externalLogs.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-500">最近外练记录</div>
            {data.externalLogs.slice(0, 6).map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700">{l.date}</span>
                  <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-emerald-700 border border-slate-200">
                    {l.toolName}
                  </span>
                  <span className="text-slate-600">{l.minutes} 分钟</span>
                  {l.accuracy !== undefined && (
                    <span className="text-sky-600 font-semibold">正确率 {l.accuracy}%</span>
                  )}
                  <span className="text-slate-400">{l.note}</span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteExternalLog(l.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Add Custom Tool */}
        <form onSubmit={handleAddTool} className="grid gap-2 pt-2 border-t border-slate-100 sm:grid-cols-4">
          <input
            type="text"
            value={newToolName}
            onChange={(e) => setNewToolName(e.target.value)}
            placeholder="自定义工具名"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newToolUrl}
            onChange={(e) => setNewToolUrl(e.target.value)}
            placeholder="网址 (https://...)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newToolDesc}
            onChange={(e) => setNewToolDesc(e.target.value)}
            placeholder="简短说明"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" /> 添加外链
          </button>
        </form>
      </section>

      {/* 2. Plan & Reminder Settings */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <Bell className="h-4.5 w-4.5 text-emerald-500" />
          学习计划与提醒设置
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">计划开始日期（Day 1）</span>
            <input
              type="date"
              value={data.settings.startDate}
              onChange={(e) => updateSettings({ startDate: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">每日轻松目标时长</span>
            <select
              value={data.settings.dailyGoalMinutes}
              onChange={(e) =>
                updateSettings({
                  dailyGoalMinutes: Number(e.target.value) as 10 | 15 | 20 | 30,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
            >
              <option value={10}>10 分钟（极简保底）</option>
              <option value={15}>15 分钟（推荐 · 贵在坚持）</option>
              <option value={20}>20 分钟（稳步进阶）</option>
              <option value={30}>30 分钟（深度练习）</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">默认视唱人声音区</span>
            <select
              value={data.settings.voiceRange}
              onChange={(e) => updateSettings({ voiceRange: e.target.value as VoiceRange })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
            >
              <option value="male">男声（默认 · C3 低八度舒适区）</option>
              <option value="female">女声（C4 标准区）</option>
              <option value="auto">任意八度自适应</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">默认记谱显示</span>
            <select
              value={data.settings.notationMode}
              onChange={(e) => updateSettings({ notationMode: e.target.value as NotationMode })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
            >
              <option value="dual">简谱 + 五线谱双对照（推荐）</option>
              <option value="staff">仅五线谱</option>
              <option value="jianpu">仅简谱</option>
            </select>
          </label>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>🌙 晚间主提醒（默认 19:00）</span>
              <input
                type="checkbox"
                checked={data.settings.eveningReminderEnabled}
                onChange={(e) => updateSettings({ eveningReminderEnabled: e.target.checked })}
                className="rounded text-emerald-500"
              />
            </label>
            <input
              type="time"
              value={data.settings.eveningReminderTime}
              onChange={(e) => updateSettings({ eveningReminderTime: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold"
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>🌅 晨间 5 分钟辅助提醒（可选）</span>
              <input
                type="checkbox"
                checked={data.settings.morningReminderEnabled}
                onChange={(e) => updateSettings({ morningReminderEnabled: e.target.checked })}
                className="rounded text-emerald-500"
              />
            </label>
            <input
              type="time"
              value={data.settings.morningReminderTime}
              onChange={(e) => updateSettings({ morningReminderTime: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              downloadReminderIcs(data.settings);
              showToast('已下载每日提醒日历 (.ics)，用手机或 Windows 日历打开即可导入');
            }}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500 border-b-4 border-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-600"
          >
            <CalendarPlus className="h-4 w-4" />
            导出每日提醒日历 (.ics)
          </button>
          <button
            type="button"
            onClick={() => void handleTestNotification()}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            测试浏览器通知
          </button>
        </div>
      </section>

      {/* 3. Windows <-> Android GitHub Private Gist Sync */}
      <section className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Cloud className="h-4.5 w-4.5 text-sky-500" />
            Windows ↔ Android 云同步（GitHub 私有 Gist）
          </h3>
          {syncConfig.lastSyncedAt && (
            <span className="text-[11px] font-medium text-emerald-600">
              上次同步：{new Date(syncConfig.lastSyncedAt).toLocaleString('zh-CN')}
            </span>
          )}
        </div>

        <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3.5 text-xs text-sky-900 space-y-1 leading-relaxed">
          <div>
            <strong>3 步实现双端免费自动同步：</strong>
          </div>
          <div>
            1. 打开{' '}
            <a
              href="https://github.com/settings/tokens/new?scopes=gist&description=MusicTheoryAppSync"
              target="_blank"
              rel="noreferrer"
              className="underline font-bold text-sky-700"
            >
              GitHub Token 生成页
            </a>
            ，仅勾选 <code>gist</code> 权限并生成 Token。
          </div>
          <div>2. 将 Token 粘贴下方点击“连接并立即同步”，App 会自动创建你的专属私密云端存档。</div>
          <div>
            3. 在 Android 手机打开同一网址并粘贴同一个 Token，App 会<strong>自动发现云端存档</strong>并智能合并进度（Token 仅存在本机，绝不上传）。
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 text-xs">
            <label className="font-bold text-slate-700">GitHub Personal Access Token (仅需 gist 权限)</label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <label className="font-bold text-slate-700">私密 Gist ID（留空会自动创建/自动发现）</label>
            <input
              type="text"
              value={gistIdInput}
              onChange={(e) => setGistIdInput(e.target.value)}
              placeholder="自动填充，无需手动填写"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={syncConfig.autoSync}
              onChange={(e) => updateSyncConfig({ autoSync: e.target.checked })}
              className="rounded text-emerald-500"
            />
            练习后自动云端同步
          </label>

          <button
            type="button"
            disabled={syncStatus === 'syncing'}
            onClick={() => void handleSyncConnect()}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl bg-sky-500 border-b-4 border-sky-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-sky-600 disabled:opacity-50"
          >
            {syncStatus === 'syncing' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {syncStatus === 'syncing' ? '同步中...' : '连接并立即同步'}
          </button>
        </div>

        {syncError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
            {syncError}
          </div>
        )}
      </section>

      {/* 4. Android PWA Install Tip & Local JSON Backup */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Smartphone className="h-4 w-4 text-emerald-500" />
            Android 手机安装为桌面独立 App
          </h3>
          <ol className="list-decimal pl-4 text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <li>用 Android Chrome / Edge 打开本应用的 GitHub Pages HTTPS 网址。</li>
            <li>点右上角菜单 <strong>⋮</strong> → 选择「<strong>添加到主屏幕 / 安装应用</strong>」。</li>
            <li>安装后桌面会出现独立图标，全屏启动、离线可用，麦克风视唱校准也能流畅运行！</li>
          </ol>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">💾 本地 JSON 备份与恢复</h3>
          <p className="text-xs text-slate-500">
            即使不开启云同步，也可以随时导出完整进度 JSON 文件并在另一台设备合并导入。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                exportProgressJson(data);
                showToast('已导出本地进度备份 JSON');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> 导出 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" /> 合并导入备份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileImport}
              className="hidden"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
