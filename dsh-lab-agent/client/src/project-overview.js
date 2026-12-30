import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { h } from './h.js';
import { OVERVIEW_BANNER } from './overview-banner.js';
import { DiagnosticsUpdatesModal } from './components-diagnostics-updates.js';
import { OVERVIEW_RC_BLINK_MS, shouldBlinkDiagnosticsButton } from './update-channel-state.js';

const ICONS = {
	book: 'M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H4V4Zm9 3a3 3 0 0 1 3-3h5v15h-4a4 4 0 0 0-4 2',
	layers: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
	flask: 'M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
	wave: 'M2 13h4l2-8 3 15 3-17 3 12h5',
	chart: 'M4 3v17h17M7 15l4-5 4 3 5-8',
	pen: 'm4 16 12-12 4 4L8 20l-5 1 1-5ZM13 7l4 4',
	folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
	file: 'M14 3H5v18h14V8l-5-5Zm0 0v6h5',
	plus: 'M12 5v14M5 12h14',
	check: 'm5 12 4 4 10-10',
	pulse: 'M3 12h4l2-5 4 10 2-5h6',
	compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4.2-14.2-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1Z',
	refresh: 'M21 12a9 9 0 1 1-2.64-6.36L21 8m0-5v5h-5'
};

function Svg({ name, size = 18 }) {
	return h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: ICONS[name] }));
}

export const OVERVIEW_TOOLS = [
	{ id: 'literature', plugin: 'literature', title: '文献阅读', desc: '文献检索、精读、PPT 与阅读记录', icon: 'book' },
	{ id: 'knowledge', plugin: 'knowledge', title: 'RAG 知识库', desc: '项目内索引与带来源的问答', icon: 'layers' },
	{ id: 'reagents', plugin: 'reagents', title: '试剂管理', desc: 'Excel 试剂清单检索与选择', icon: 'flask' },
	{ id: 'characterization', plugin: 'nmr', title: '核磁解析', desc: 'Mnova 处理、标峰与模拟谱', icon: 'wave' },
	{ id: 'plotting', plugin: 'plotting', title: '科研绘图', desc: 'Python 科研绘图、AI 局部修改与导出', icon: 'chart' },
	{ id: 'polishing', plugin: 'polishing', title: '论文润色', desc: '润色工作台', icon: 'pen', dev: true }
];

function folderBase(path) {
	const parts = String(path || '').split(/[\\/]+/).filter(Boolean);
	return parts.at(-1) || '课题文件夹';
}

function TreeRow({ level = 0, icon, children, badge, strong }) {
	return h('div', { className: 'ib-overview-tree-row', 'data-level': level },
		h('span', { className: 'ib-overview-tree-icon' }, icon ? h(Svg, { name: icon, size: 15 }) : null),
		h('span', { className: 'ib-overview-tree-label', 'data-strong': strong || undefined }, children),
		badge ? h('span', { className: 'ib-overview-entry-badge' }, badge) : null);
}

export function ProjectOverview({ project, rows = [], onAdd, onRefreshPlugins, installingId, onCreate, onChoose, onOpenFolder, onStartGuide, call }) {
	const [duOpen, setDuOpen] = useState(false);
	const [rcBlink, setRcBlink] = useState(false);
	const [hasRcUpdate, setHasRcUpdate] = useState(false);
	const [checkingTools, setCheckingTools] = useState(false);
	const [toolsCheckNote, setToolsCheckNote] = useState('');
	useEffect(() => {
		if (!call) return undefined;
		let alive = true;
		let timer = 0;
		Promise.resolve(call('mother_update_check'))
			.then(value => {
				if (!alive) return;
				const blink = shouldBlinkDiagnosticsButton(value);
				setHasRcUpdate(blink);
				if (blink) {
					setRcBlink(true);
					timer = setTimeout(() => { if (alive) setRcBlink(false); }, OVERVIEW_RC_BLINK_MS);
				} else {
					setRcBlink(false);
				}
			})
			.catch(() => {});
		return () => {
			alive = false;
			if (timer) clearTimeout(timer);
		};
	}, [call]);
	const enabledCount = rows.filter(row => row.enabled).length;
	const toolRow = tool => rows.find(row => row.id === tool.plugin);
	const checkToolUpdates = async () => {
		if (!onRefreshPlugins || checkingTools) return;
		setCheckingTools(true);
		setToolsCheckNote('');
		try {
			const value = await onRefreshPlugins();
			const list = Array.isArray(value?.plugins) ? value.plugins : [];
			const updates = list.filter(row => row.updateAvailable);
			if (value?.catalogError) setToolsCheckNote('目录检查失败：' + value.catalogError);
			else if (updates.length) setToolsCheckNote(`发现 ${updates.length} 个子插件可更新`);
			else setToolsCheckNote('子插件均已是最新版本');
		} catch (error) {
			setToolsCheckNote('检查失败：' + (error?.message ?? String(error)));
		} finally {
			setCheckingTools(false);
		}
	};
	const versionText = row => {
		if (!row) return '';
		if (row.currentVersion && row.updateAvailable && row.availableVersion) return `v${row.currentVersion} → v${row.availableVersion}`;
		if (row.currentVersion) return `v${row.currentVersion}`;
		if (row.availableVersion) return `v${row.availableVersion}`;
		return '';
	};
	return h('div', { className: 'ib-overview' },
		h('div', { className: 'ib-overview-head' },
			h('div', null,
				h('div', { className: 'ib-wb-breadcrumb' }, '工作台', h('span', null, '/'), '课题概览'),
				h('h1', null, '课题概览'),
				h('p', null, '从一个课题开始，连接你的科研工作。')),
			h('div', { className: 'ib-overview-actions' },
				onStartGuide ? h('button', { type: 'button', className: 'ib-btn', 'data-onboarding-trigger': 'overview', onClick: onStartGuide }, h(Svg, { name: 'compass', size: 16 }), '新手指引') : null,
				h('button', {
					type: 'button',
					className: 'ib-btn ib-overview-diag',
					'data-onboarding-target': 'overview-diag',
					'data-rc-blink': rcBlink ? 'true' : undefined,
					'data-rc-update': hasRcUpdate ? 'true' : undefined,
					disabled: !call,
					onClick: () => { setRcBlink(false); setDuOpen(true); }
				}, h(Svg, { name: 'pulse', size: 16 }), '诊断与更新'),
				h('span', { className: 'ib-overview-project-actions', 'data-onboarding-target': 'overview-project-actions' },
					h('button', { type: 'button', className: 'ib-btn', 'data-primary': true, onClick: onCreate }, h(Svg, { name: 'plus', size: 16 }), '新建课题'),
					h('button', { type: 'button', className: 'ib-btn', onClick: onChoose }, h(Svg, { name: 'folder', size: 16 }), '选择课题')))),
		h('div', { className: 'ib-overview-grid' },
			h('div', { className: 'ib-overview-main' },
				h('img', { className: 'ib-overview-banner', src: OVERVIEW_BANNER, alt: '欢迎使用 iBM Lab：让科研工作，有条不紊', draggable: false }),
				h('section', { className: 'ib-overview-card', 'data-onboarding-target': 'overview-tools' },
					h('div', { className: 'ib-overview-tools-head' },
						h('div', null,
							h('h2', null, '按需扩展你的科研工具'),
							h('p', null, '选择需要的功能，构建自己的科研工作台。')),
						h('div', { className: 'ib-overview-tools-meta' },
							onRefreshPlugins ? h('button', {
								type: 'button',
								className: 'ib-btn ib-overview-refresh',
								disabled: checkingTools,
								title: '重新拉取线上子插件目录，检查可用更新',
								onClick: () => void checkToolUpdates()
							}, h(Svg, { name: 'refresh', size: 14 }), checkingTools ? '检查中…' : '检查更新') : null,
							h('span', { className: 'ib-overview-installed' }, '已安装 ', h('b', null, String(enabledCount))))),
					toolsCheckNote ? h('div', { className: 'ib-overview-tools-note', role: 'status' }, toolsCheckNote) : null,
					h('div', { className: 'ib-overview-tools' }, OVERVIEW_TOOLS.map(tool => {
						const row = toolRow(tool);
						const installed = row?.installed === true;
						const enabled = row?.enabled === true;
						const installing = installingId === tool.plugin;
						const status = tool.dev ? '开发中' : installing ? '添加中' : row?.updateAvailable ? '可更新' : enabled ? '已安装' : installed ? '未启用' : '未安装';
						const version = tool.dev ? '' : versionText(row);
						return h('article', { key: tool.id, className: 'ib-overview-tool', 'data-tool': tool.id, 'data-state': status },
							h('div', { className: 'ib-overview-tool-top' },
								h('span', { className: 'ib-overview-tool-icon' }, h(Svg, { name: tool.icon, size: 21 })),
								h('div', { className: 'ib-overview-tool-copy' },
									h('div', { className: 'ib-overview-tool-title' }, h('h3', null, tool.title), h('span', { className: 'ib-overview-status' }, status)),
									h('p', null, tool.desc))),
							h('div', { className: 'ib-overview-tool-foot' },
								version ? h('span', { className: 'ib-overview-version', 'data-update': row?.updateAvailable ? 'true' : undefined }, version) : h('span', null),
								tool.dev
									? h('button', { type: 'button', className: 'ib-overview-add', disabled: true }, '敬请期待')
									: enabled && !row?.updateAvailable
										? h('button', { type: 'button', className: 'ib-overview-add', disabled: true }, '已添加')
										: h('button', { type: 'button', className: 'ib-overview-add', 'data-add': tool.plugin, disabled: installing, onClick: () => onAdd(row ?? { id: tool.plugin, name: tool.title, installed: false }) }, h(Svg, { name: 'plus', size: 14 }), installing ? '处理中…' : row?.updateAvailable ? '更新到 ' + row.availableVersion : '添加')));
					})))),
			h('aside', { className: 'ib-overview-card ib-overview-org', 'data-onboarding-target': 'overview-org' },
				h('h2', null, '课题如何组织？'),
				h('p', null, '一个课题文件，关联一个资料文件夹。'),
				h('div', { className: 'ib-overview-tree' },
					h('div', { className: 'ib-overview-tree-title' }, '目录示例'),
					h('div', { className: 'ib-overview-tree-row', 'data-level': 0 },
						h('span', { className: 'ib-overview-tree-icon' }, '▾'),
						h('span', { className: 'ib-overview-tree-label', 'data-strong': true }, folderBase(project?.workspacePath) + ' /')),
					h(TreeRow, { level: 1, icon: 'file', strong: true, badge: '课题入口' }, `${project?.name || '课题名称'}.ibmproject`),
					h(TreeRow, { level: 1, icon: 'folder' }, '文献资料 /'),
					h(TreeRow, { level: 1, icon: 'folder' }, '实验数据 /'),
					h(TreeRow, { level: 1, icon: 'folder' }, '分析结果 /'),
					h(TreeRow, { level: 1, icon: 'folder' }, '图表与文稿 /')),
				h('div', { className: 'ib-overview-org-notes' },
					h('div', null, h(Svg, { name: 'file', size: 15 }), h('span', null, h('b', null, '.ibmproject'), ' · 记录课题信息与关联')),
					h('div', null, h(Svg, { name: 'folder', size: 15 }), h('span', null, h('b', null, '所属文件夹'), ' · 集中存放研究资料'))),
				h('div', { className: 'ib-overview-org-tip' }, h(Svg, { name: 'check', size: 16 }), '打开课题文件，即可进入对应的研究空间。'),
				h('button', {
					type: 'button', className: 'ib-btn ib-overview-open-folder',
					disabled: !project?.workspacePath,
					title: project?.workspacePath || '请先打开或新建课题',
					onClick: onOpenFolder
				}, h(Svg, { name: 'folder', size: 16 }), '打开课题文件夹 ↗'))),
		duOpen && call ? h(DiagnosticsUpdatesModal, { call, onClose: () => setDuOpen(false) }) : null);
}

export function CreateProjectModal({ onClose, onCreate }) {
	const [name, setName] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const submit = async event => {
		event.preventDefault();
		if (!name.trim() || busy) return;
		setBusy(true); setError('');
		try {
			const project = await onCreate(name.trim());
			if (project) onClose();
		} catch (reason) { setError(reason.message); }
		finally { setBusy(false); }
	};
	const modal = h('div', { className: 'ib-overview-modal', role: 'presentation', onClick: event => { if (event.target === event.currentTarget && !busy) onClose(); } },
		h('form', { className: 'ib-overview-modal-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': '新建课题', onSubmit: submit },
			h('h2', null, '新建课题'),
			h('p', null, '输入课题名称，选择保存位置后创建；每个课题使用独立文件夹。'),
			h('input', { autoFocus: true, value: name, maxLength: 120, disabled: busy, placeholder: '输入课题名称', onChange: event => setName(event.target.value) }),
			error ? h('div', { className: 'ib-error', role: 'alert' }, error) : null,
			h('div', { className: 'ib-overview-modal-actions' },
				h('button', { type: 'button', className: 'ib-btn', disabled: busy, onClick: onClose }, '取消'),
				h('button', { type: 'submit', className: 'ib-btn', 'data-primary': true, disabled: busy || !name.trim() }, busy ? '正在创建…' : '选择保存位置并创建…'))));
	return typeof document !== 'undefined' && document.body ? createPortal(modal, document.body) : modal;
}