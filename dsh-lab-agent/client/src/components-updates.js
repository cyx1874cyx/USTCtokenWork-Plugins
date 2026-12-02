import { useEffect, useState } from "react";
import { h } from "./h.js";
import { describeChannelSlot } from "./update-channel-state.js";

export function MotherUpdates({ call }) {
 const [state, setState] = useState(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');
 const [message, setMessage] = useState('');
 const load = async () => {
  setBusy(true); setError('');
  try { setState(await call('mother_update_check')); }
  catch (reason) { setError(reason.message); }
  finally { setBusy(false); }
 };
 useEffect(() => { void load(); }, [call]);
 const apply = async (actions, channel) => {
  setBusy(true); setError(''); setMessage('');
  try {
   const value = await call('mother_update_apply', channel ? { actions, channel } : { actions });
   setMessage(value?.message ?? '更新器已启动。');
   if (!actions.includes('mother')) {
    setTimeout(() => { void load(); }, 3000);
    setTimeout(() => { void load(); }, 9000);
   }
  } catch (reason) { setError(reason.message); }
  finally { setBusy(false); }
 };
 const rcSlot = describeChannelSlot(state, 'rc', busy);
 const previewSlot = describeChannelSlot(state, 'preview', busy);
 const extension = state?.extension;
 const result = state?.result;
 const versionText = value => value ?? '未知';
 return h('div', { 'data-ibm-mother-updates': true },
  h('p', null, '母插件支持 RC（稳定候选）与 Preview（高频预览）双通道并行更新，由独立更新器完成下载校验、停止宿主、安装重启与失败回滚。'),
  error ? h('p', { role: 'alert', className: 'ib-error' }, error) : null,
  message ? h('p', { role: 'status' }, message) : null,
  h('div', { className: 'ib-card' },
   h('h3', null, '母插件 dsh-lab-agent'),
   state ? h('div', null,
    h('div', { className: 'ib-row' }, h('b', null, '当前版本'), h('span', null, versionText(state.currentVersion))),
    h('div', { className: 'ib-row' }, h('b', null, '当前通道'), h('span', null, (state.installedChannel ?? state.channel) === 'preview' ? 'Preview' : 'RC')),
    h('div', { className: 'ib-row' }, h('b', null, '宿主版本'), h('span', null, versionText(state.hostVersion) + (state.hostVersionSource ? '（' + state.hostVersionSource + '）' : ''))),
    h('div', { className: 'ib-row' }, h('b', null, '安装形态'), h('span', null, state.mode === 'desktop' ? '桌面安装版' : 'DSH profile')),
    [rcSlot, previewSlot].map(slot => h('div', { key: slot.channel, style: { marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--ib-line)' } },
     h('div', { className: 'ib-row' }, h('b', null, slot.label), h('span', null, `${slot.versionText}（${slot.badge}）`)),
     slot.action
      ? h('div', { className: 'ib-actions' }, h('button', { className: 'ib-btn', 'data-primary': !slot.action.isSwitch || undefined, disabled: busy, onClick: () => void apply(['mother'], slot.channel) }, busy ? '处理中…' : slot.action.buttonLabel))
      : h('p', null, slot.hint),
     slot.notes ? h('details', null, h('summary', null, '更新说明'), h('pre', null, slot.notes)) : null)),
    state.mode === 'desktop' ? h('p', null, '提示：浏览器扩展仍可在此更新。') : null
   ) : h('p', null, busy ? '检查中…' : '尚未读取更新信息。'),
   h('div', { className: 'ib-actions' }, h('button', { className: 'ib-btn', disabled: busy, onClick: () => void load() }, busy ? '检查中…' : '重新检查'))
  ),
  h('div', { className: 'ib-card' },
   h('h3', null, '浏览器捕获扩展'),
   extension ? h('div', null,
    h('div', { className: 'ib-row' }, h('b', null, '当前版本'), h('span', null, versionText(extension.currentVersion))),
    h('div', { className: 'ib-row' }, h('b', null, '目录版本'), h('span', null, versionText(extension.availableVersion))),
    extension.updateAvailable
     ? h('div', { className: 'ib-actions' }, h('button', { className: 'ib-btn', 'data-primary': true, disabled: busy || !state?.canUpdateExtension, onClick: () => void apply(['extension']) }, busy ? '处理中…' : extension.installed ? '更新扩展' : '安装扩展'))
     : h('p', null, extension.installed ? '扩展已是最新版本。' : '目录没有可安装的扩展。'),
    h('p', null, '扩展以开发者模式加载时，更新后请到 edge://extensions 或 chrome://extensions 重新加载，或重启浏览器。')
   ) : h('p', null, '尚未读取扩展信息。')
  ),
  result ? h('div', { className: 'ib-card' },
   h('h3', null, '上次更新'),
   h('div', { className: 'ib-row' }, h('b', null, '结果'), h('span', null, result.status === 'success' ? '成功' : result.status === 'rolled-back' ? '已回滚' : result.status === 'partial' ? '部分成功' : '失败')),
   h('div', { className: 'ib-row' }, h('b', null, '时间'), h('span', null, result.finishedAt ? new Date(result.finishedAt).toLocaleString() : '未知')),
   h('p', null, result.message ?? ''),
   result.log ? h('small', null, '日志：' + result.log) : null
  ) : null,
  state?.pending ? h('div', { className: 'ib-card' }, h('h3', null, '更新进行中'), h('p', null, '更新器正在处理 ' + (state.pending.fromVersion ?? '') + ' → ' + (state.pending.toVersion ?? '') + '。宿主重启后会自动检查结果。')) : null
 );
}