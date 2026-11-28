import { useEffect, useState } from "react";
import { h } from "./h.js";
import { normalizePetQuotes } from "../../src/runtime/pet-quotes.js";

// 桌面宠物设置暂不挂载到 iBM 插件设置，保留给宿主插件后续的桌面宠物实现。
export function DesktopPetSettings({ call }) {
 const [state, setState] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
 const [quoteText, setQuoteText] = useState(''), [message, setMessage] = useState('');
 const change = async (input = {}, syncQuotes = false) => {
  setBusy(true); setError(''); setMessage('');
  try {
   const value = await call('desktop_pet', input); setState(value);
   if (syncQuotes) setQuoteText((value.quotes ?? []).join('\n'));
   if (input.quotes) setMessage(`已保存 ${value.quotes.length} 条语录`);
  } catch (reason) { setError(reason.message); } finally { setBusy(false); }
 };
 useEffect(() => { void change({}, true); }, [call]);
 return h('div', { 'data-ibm-pet-settings': true },
  h('h3', null, '科研桌面宠物'),
  h('p', null, '使用 iBM 人像 Logo 显示当前任务阶段。单击头像随机显示语录，拖动头像调整位置。'),
  h('button', { className: 'ib-btn', disabled: busy || !state, onClick: () => void change({ visible: !state.visible }) }, state?.visible ? '隐藏桌面宠物' : '显示桌面宠物'),
  h('div', { className: 'ib-card' },
   h('h3', null, '宠物语录'),
   h('div', { className: 'ib-field' },
    h('label', { htmlFor: 'ibm-pet-quotes' }, '语录内容（每行一条）'),
    h('textarea', { id: 'ibm-pet-quotes', rows: 6, value: quoteText, disabled: busy || !state, placeholder: '在这里添加语录，每行一条', onChange: event => { setQuoteText(event.target.value); setMessage(''); } })),
   h('p', null, '保存后立即生效。空行和重复语录会自动忽略；清空后保存可移除全部语录。'),
   h('button', { className: 'ib-btn', 'data-primary': true, disabled: busy || !state, onClick: () => void change({ quotes: normalizePetQuotes(quoteText.split(/\r\n|\r|\n/)) }, true) }, busy ? '处理中…' : '保存语录'),
   message ? h('p', { role: 'status' }, message) : null),
  error ? h('p', { role: 'alert', className: 'ib-error' }, error) : null,
  h('p', null, '支持微信文献元数据、正文/SI 捕获、文献精读、PPT 制作、合成路线登记、核磁标峰与 Origin 绘图。只显示正在执行的任务；等待开始、等待确认及已结束的任务不显示。'));
}