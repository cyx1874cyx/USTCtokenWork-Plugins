// 词元工坊宿主下的工作台账户入口：与宿主侧栏左下角的账户行保持一致，
// 数据同样来自 remote.oidcAccounts 与校园网探测。
import { useEffect, useState } from 'react';
import { h } from './h.js';
import { enterNormalMode } from './mode.js';
import { Menu, MenuItemButton } from '@deepseek-ai/dsh-client-ui-primitives';

const PROFILE_ID = 'ustc';
const PLATFORM_URL = 'https://llm.ustc.edu.cn';
const CAMPUS_CHECK_URL = 'https://id.ustc.edu.cn/doc/claude/netcheck';
const IWAN_URL = 'https://mail.ustc.edu.cn/notice/iwan/';
const ORGANIZATION = '中国科学技术大学';

const CAMPUS = {
 campus: { color: 'var(--dsw-alias-state-success-primary)', label: '校园网' },
 'off-campus': { color: 'var(--dsw-alias-state-warn-primary)', label: '非校园网' },
 unknown: { color: 'var(--dsw-alias-label-tertiary)', label: '网络检测中' },
};

function useCampusNetwork() {
 const [state, setState] = useState('unknown');
 useEffect(() => {
  let alive = true, timer;
  const poll = () => {
   fetch(CAMPUS_CHECK_URL, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then(response => response.ok ? response.json() : null)
    .then(body => body?.campus === 1 ? 'campus' : body?.campus === 0 ? 'off-campus' : 'unknown', () => 'unknown')
    .then(next => {
     if (!alive) return;
     setState(next);
     timer = setTimeout(poll, next === 'campus' ? 300_000 : 30_000);
    });
  };
  void poll();
  return () => { alive = false; clearTimeout(timer); };
 }, []);
 return state;
}

// 宿主把「设置」做成了 settings.open 快捷命令；桌面端键盘由 Electron 原生接管，
// 合成键盘事件不会触发，因此直接调用宿主快捷键注册表的 invoke（与菜单项同一入口）。
function invokeSettings(ctx) {
 try {
  const registry = ctx?.get?.('shortcuts')?.registry;
  if (typeof registry?.invoke === 'function') {
   registry.invoke('settings.open', { region: 'page', modal: null, target: null });
   return;
  }
 } catch { /* Older host: fall back to the keyboard entry. */ }
 try {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', code: 'Comma', ctrlKey: true, bubbles: true, cancelable: true }));
 } catch { /* No other entry exists. */ }
}

function openHostSettings(ctx) {
 enterNormalMode();
 invokeSettings(ctx);
}

// 普通模式的账户弹窗由 tokenworks-bootstrap 提供 accountMenuEntries 扩展点，
// 指南、用量等条目经它渲染在姓名行与「设置」之间；这里取同一份注册表。
function useAccountMenuEntries(ctx) {
 const [entries, setEntries] = useState([]);
 useEffect(() => {
  let alive = true, timer, off = () => {};
  const find = () => {
   if (!alive) return;
   let service = null;
   try { service = ctx?.get?.('accountMenuEntries') ?? null; } catch { /* Host without the extension point. */ }
   if (!service) { timer = setTimeout(find, 1000); return; }
   const update = () => { if (alive) setEntries(service.list()); };
   update();
   off = service.subscribe(update);
  };
  find();
  return () => { alive = false; clearTimeout(timer); off(); };
 }, [ctx]);
 return entries;
}

function useAccountName(accounts) {
 const [name, setName] = useState('');
 useEffect(() => {
  if (!accounts?.status) return;
  let alive = true, timer;
  // 登录刚完成时姓名可能还没到：先每 2 秒取一次，拿到后改为每 15 秒。
  const read = () => {
   Promise.resolve(accounts.status(PROFILE_ID))
    .then(result => result?.ok === true ? result.value : null, () => null)
    .then(status => {
     if (!alive) return;
     const value = String(status?.userName ?? '').trim();
     setName(value);
     timer = setTimeout(read, value ? 15_000 : 2_000);
    });
  };
  void read();
  return () => { alive = false; clearTimeout(timer); };
 }, [accounts]);
 return name;
}

function CampusDot({ state }) {
 return h('span', { 'aria-hidden': true, style: { display: 'inline-block', flex: 'none', width: 7, height: 7, borderRadius: '50%', background: CAMPUS[state].color } });
}

function Chevron() {
 return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true },
  h('path', { d: 'M8 10l4-4 4 4M8 14l4 4 4-4' }));
}

function MenuIcon({ d }) {
 return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true, style: { flex: 'none' } }, h('path', { d }));
}

const ICONS = {
 settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
 platform: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
 logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4',
};

export function WorkbenchAccount({ ctx }) {
 const [accounts, setAccounts] = useState(null);
 const [open, setOpen] = useState(false);
 const menuEntries = useAccountMenuEntries(ctx);
 useEffect(() => {
  let alive = true, timer;
  // 宿主账户服务在启动阶段注册，可能晚于首次渲染。
  const find = () => {
   if (!alive) return;
   let service = null;
   try { service = ctx?.get?.('remote.oidcAccounts') ?? null; } catch { /* Host without OIDC. */ }
   if (service) { setAccounts(service); return; }
   timer = setTimeout(find, 1000);
  };
  find();
  return () => { alive = false; clearTimeout(timer); };
 }, [ctx]);
 const activeAccounts = accounts;
 const name = useAccountName(activeAccounts);
 const network = useCampusNetwork();
 const hover = 'var(--dsw-alias-interactive-bg-hover)';
 const onEnter = event => { event.currentTarget.style.background = hover; };
 const onLeave = event => { if (!open) event.currentTarget.style.background = 'transparent'; };
 const closeMenu = () => setOpen(false);
 const networkLabel = CAMPUS[network].label;

 const trigger = h('button', {
  type: 'button', className: 'ib-wb-account-trigger', 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-label': '账户',
  'data-ibm-account-trigger': name ? 'signed-in' : 'signed-out',
  onClick: () => setOpen(value => !value), onMouseEnter: onEnter, onMouseLeave: onLeave,
  style: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', boxSizing: 'border-box', padding: '6px 8px',
   border: 0, borderRadius: 8, cursor: 'pointer', font: 'inherit', textAlign: 'left',
   background: open ? hover : 'transparent', color: 'var(--dsw-alias-label-primary)' },
 },
  h('span', { className: 'ib-wb-account-icon', 'aria-hidden': true, style: { display: 'none', color: 'var(--dsw-alias-label-tertiary)' } }, h(MenuIcon, { d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' })),
  h('span', { className: 'ib-wb-account-copy', style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 } },
   h('span', { style: { fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, name || ORGANIZATION),
   h('span', { role: 'status', style: { display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', whiteSpace: 'nowrap' } },
    name && h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, `${ORGANIZATION} ·`),
    h(CampusDot, { state: network }), h('span', null, networkLabel))),
  h('span', { className: 'ib-wb-account-chevron', style: { color: 'var(--dsw-alias-label-tertiary)', display: 'flex' } }, h(Chevron)));

 return h('div', { 'data-ibm-account': name ? 'signed-in' : 'signed-out', style: { position: 'relative', width: '100%', marginTop: 4 } },
  h(Menu, {
   open, anchor: trigger, onClose: closeMenu, side: 'top', align: 'start', portal: true, minWidthFromAnchor: true,
   className: 'tokenworks-account-anchor', listClassName: 'tokenworks-account-menu',
   items: [{ type: 'label', id: 'ibm-workbench-account-name', text: name ? `${name} · ${ORGANIZATION}` : ORGANIZATION }],
  },
   ...menuEntries.filter(entry => typeof entry?.Component === 'function').map(entry => h(entry.Component, { key: entry.id, closeMenu })),
   h(MenuItemButton, { key: 'settings', icon: h(MenuIcon, { d: ICONS.settings }), onSelect: () => { closeMenu(); openHostSettings(ctx); } }, '设置'),
   h(MenuItemButton, { key: 'platform', icon: h(MenuIcon, { d: ICONS.platform }),
    onSelect: () => { closeMenu(); window.open(PLATFORM_URL, '_blank', 'noopener,noreferrer'); } }, '大模型公共服务平台'),
   h(MenuItemButton, { key: 'logout', icon: h(MenuIcon, { d: ICONS.logout }), separatorBefore: true,
    onSelect: () => { closeMenu(); Promise.resolve(activeAccounts?.logout(PROFILE_ID)).catch(() => {}); } }, '退出登录')),
  network === 'off-campus' && h('a', {
   className: 'ib-wb-account-hint', href: IWAN_URL, target: '_blank', rel: 'noopener noreferrer',
   style: { display: 'block', padding: '0 8px 4px', fontSize: 12, color: CAMPUS['off-campus'].color, textDecoration: 'underline', textUnderlineOffset: 2,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  }, '请连接 iWAN 校园网隧道'));
}
