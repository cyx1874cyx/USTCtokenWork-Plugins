import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fileToBase64, h, useProjectViewValue } from "dsh-lab-agent/client-sdk";
import {
	REAGENT_KIND_LABELS,
	reagentFavoriteKey,
	loadFavoriteReagentIds,
	saveFavoriteReagentIds,
	toggleFavoriteId,
	formatReagentClipboardText,
	formatSourceTime
} from "./reagents-helpers.js";

function pickWorkbookFile() {
	return new Promise(resolve => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
		input.style.display = "none";
		let settled = false;
		const finish = file => {
			if (settled) return;
			settled = true;
			input.remove();
			resolve(file ?? null);
		};
		input.addEventListener("change", () => finish(input.files?.[0]));
		input.addEventListener("cancel", () => finish(null));
		document.body.appendChild(input);
		input.click();
	});
}

async function writeClipboard(text) {
	if (navigator?.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
		return;
	}
	const textarea = document.createElement("textarea");
	textarea.value = text;
	textarea.setAttribute("readonly", "");
	textarea.style.position = "fixed";
	textarea.style.opacity = "0";
	document.body.appendChild(textarea);
	textarea.select();
	document.execCommand("copy");
	textarea.remove();
}

export function ReagentPanel({ call, project }) {
	const projectId = project?.id || "_lab";
	const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
	const [kind, setKind] = useProjectViewValue("_lab", "reagents-kind", "all");
	const [location, setLocation] = useState("");
	const [status, setStatus] = useState("all");
	const [onlyFavorites, setOnlyFavorites] = useState(false);
	const [favorites, setFavorites] = useState(() => loadFavoriteReagentIds(projectId));
	const [offset, setOffset] = useState(0);
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [revision, setRevision] = useState(0);
	const [selected, setSelected] = useState(null);
	const [copiedId, setCopiedId] = useState("");
	const force = useRef(false);
	const copyTimer = useRef(0);

	useEffect(() => {
		setFavorites(loadFavoriteReagentIds(projectId));
	}, [projectId]);

	useEffect(() => () => {
		if (copyTimer.current) clearTimeout(copyTimer.current);
	}, []);

	const favoriteIdsKey = onlyFavorites ? [...favorites].sort().join("\n") : "";

	useEffect(() => {
		let active = true;
		let sequence = 0;
		const load = async () => {
			const id = ++sequence;
			setLoading(true);
			const refresh = force.current;
			force.current = false;
			try {
				const request = { query, kind, location, status, offset, limit: 50, refresh };
				if (onlyFavorites) request.ids = [...favorites];
				const result = await call("reagents_search", { request });
				if (active && id === sequence) {
					setData(result);
					setError("");
				}
			} catch (reason) {
				if (active && id === sequence) setError(reason?.message || String(reason));
			} finally {
				if (active && id === sequence) setLoading(false);
			}
		};
		const initial = setTimeout(load, 180);
		const timer = setInterval(load, 20000);
		return () => {
			active = false;
			clearTimeout(initial);
			clearInterval(timer);
		};
	}, [call, query, kind, location, status, offset, onlyFavorites, favoriteIdsKey, revision]);

	useEffect(() => {
		if (!selected) return undefined;
		const onEscape = event => { if (event.key === "Escape") setSelected(null); };
		document.addEventListener("keydown", onEscape);
		return () => document.removeEventListener("keydown", onEscape);
	}, [selected]);

	const refresh = () => {
		force.current = true;
		setRevision(old => old + 1);
	};

	const chooseSourceViaPicker = async id => {
		const file = await pickWorkbookFile();
		if (!file) return { cancelled: true };
		const hostPath = globalThis.__DSH_HOST_PATHS__?.pathFor?.(file) ?? null;
		if (hostPath) {
			return call("reagents_choose_source", { request: { id, path: hostPath } });
		}
		const contentBase64 = await fileToBase64(file);
		return call("reagents_choose_source", { request: { id, fileName: file.name, contentBase64 } });
	};

	const sourceAction = async (method, id) => {
		setBusy(true);
		setError("");
		try {
			let result;
			if (method === "reagents_choose_source") {
				if (typeof globalThis.__DSH_HOST_PATHS__?.pathFor === "function") {
					result = await chooseSourceViaPicker(id);
				} else {
					try {
						result = await call(method, { request: { id } });
					} catch {
						result = await chooseSourceViaPicker(id);
					}
				}
			} else {
				result = await call(method, { request: { id } });
			}
			if (method === "reagents_choose_source" && !result?.cancelled) {
				setOffset(0);
				refresh();
			}
		} catch (reason) {
			setError(reason?.message || String(reason));
		} finally {
			setBusy(false);
		}
	};

	const handleToggleFavorite = id => {
		setFavorites(current => {
			const next = toggleFavoriteId(current, id);
			saveFavoriteReagentIds(projectId, next);
			return next;
		});
	};

	const handleCopy = async row => {
		const text = formatReagentClipboardText(row);
		if (!text) return;
		try {
			await writeClipboard(text);
			setCopiedId(row.id);
			if (copyTimer.current) clearTimeout(copyTimer.current);
			copyTimer.current = setTimeout(() => setCopiedId(""), 1800);
		} catch {
			setError("复制到剪贴板失败，请手动在详情弹窗中复制。");
		}
	};

	const sources = data?.sources || Object.entries(REAGENT_KIND_LABELS).map(([id, label]) => ({ id, label, configured: false, count: 0 }));
	const configuredCount = sources.filter(source => source.configured).length;
	const warnings = sources.filter(source => source.error);
	const visibleRecords = data?.records || [];
	const visibleTotal = data?.total || 0;

	return h("section", { className: "ib-reagents", "aria-label": "试剂管理" },
		h("div", { className: "ib-reagent-search" },
			h("label", { className: "ib-reagent-search-label", htmlFor: "ib-reagent-query" }, "检索清单"),
			h("div", { className: "ib-reagent-search-line" },
				h("input", {
					id: "ib-reagent-query",
					type: "search",
					value: query,
					placeholder: "名称、CAS、货号、品牌或存放位置",
					onChange: event => { setQuery(event.target.value); setOffset(0); }
				}),
				h("button", { className: "ib-act", disabled: busy || loading, onClick: refresh }, loading ? "同步中…" : "刷新清单"))),
		h("div", { className: "ib-reagent-filters" },
			h("div", { className: "ib-reagent-kinds", role: "group", "aria-label": "清单类型" },
				[["all", "全部"], ...Object.entries(REAGENT_KIND_LABELS)].map(([id, label]) =>
					h("button", {
						key: id,
						className: "ib-act",
						"aria-pressed": kind === id,
						onClick: () => { setKind(id); setLocation(""); setOffset(0); }
					}, label, h("span", null, String(data?.counts?.[id] ?? 0)))),
				h("button", {
					type: "button",
					className: "ib-act ib-reagent-fav-filter",
					"aria-pressed": onlyFavorites,
					onClick: () => { setOnlyFavorites(old => !old); setOffset(0); }
				}, onlyFavorites ? "★ 仅看收藏" : "☆ 课题收藏", h("span", null, String(favorites.size)))),
			h("label", null,
				h("span", null, "存放位置"),
				h("select", {
					"aria-label": "存放位置",
					value: location,
					onChange: event => { setLocation(event.target.value); setOffset(0); }
				}, h("option", { value: "" }, "全部位置"), (data?.locations || []).map(value => h("option", { value, key: value }, value)))),
			h("label", null,
				h("span", null, "清单标记"),
				h("select", {
					"aria-label": "清单标记",
					value: status,
					onChange: event => { setStatus(event.target.value); setOffset(0); }
				},
					h("option", { value: "all" }, "全部标记"),
					h("option", { value: "unmarked" }, "未标记用完"),
					h("option", { value: "used" }, "已标记用完")))),
		error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
		warnings.map(source => h("div", { className: "ib-reagent-source-warning", role: "status", key: source.id },
			`${source.label}：${source.error}${source.stale ? "，当前显示上次读取的数据。" : "。"}`)),
		h("details", { className: "ib-reagent-sources", open: !loading && configuredCount === 0 ? true : undefined },
			h("summary", null, "数据来源", h("span", null, `${configuredCount} 份清单 · 保存 Excel 后自动同步`)),
			sources.map(source => h("div", { className: "ib-reagent-source", key: source.id },
				h("div", null,
					h("b", null, source.label),
					h("span", { title: source.path }, source.fileName || "尚未关联清单"),
					h("small", null, source.configured
						? `${source.count} 条${source.modifiedAt ? ` · 文件更新 ${formatSourceTime(source.modifiedAt)}` : ""}`
						: "选择本机 Excel（.xlsx）文件"),
					(source.warnings || []).map(text => h("small", { key: text }, text))),
				h("div", null,
					h("button", { className: "ib-act", disabled: busy || !source.configured, onClick: () => void sourceAction("reagents_open_source", source.id) }, "打开清单"),
					h("button", { className: "ib-act", disabled: busy, onClick: () => void sourceAction("reagents_choose_source", source.id) }, source.configured ? "更换清单" : "关联清单"))))),
		h("div", { className: "ib-reagent-results-head", role: "status" },
			h("b", null, loading ? "正在检索…" : `找到 ${visibleTotal} 条${onlyFavorites ? "（已筛选收藏）" : ""}`),
			h("span", null, data?.checkedAt ? `最近同步 ${formatSourceTime(data.checkedAt)} · 数量与用完标记按原表显示` : "数量与用完标记按原表显示")),
		h("div", { className: "ib-reagent-results", "aria-busy": loading },
			visibleRecords.map(row => {
				const favKey = reagentFavoriteKey(row);
				const starred = favorites.has(favKey);
				const copied = copiedId === row.id;
				return h("article", { className: "ib-reagent-row", key: row.id, "data-reagent-id": row.id },
					h("div", { className: "ib-reagent-main" },
						h("div", { className: "ib-reagent-title-line" },
							h("button", {
								type: "button",
								className: "ib-reagent-star",
								"aria-pressed": starred,
								title: starred ? "取消本课题收藏" : "收藏到本课题常用试剂",
								onClick: () => handleToggleFavorite(favKey)
							}, starred ? "★" : "☆"),
							h("button", { className: "ib-reagent-name", onClick: () => setSelected(row) }, row.name)),
						h("div", { className: "ib-reagent-identifiers" },
							row.cas ? h("span", { className: row.casAsDate ? "ib-reagent-cas-warn" : undefined, title: row.casAsDate ? "Excel 将该 CAS 号按日期存储，建议在原表中设为文本格式" : undefined },
								(row.casAsDate ? "⚠ CAS 原表为日期：" : "CAS ") + row.cas) : null,
							row.catalogNumber ? h("span", null, "货号 " + row.catalogNumber) : null),
						h("small", null, `${REAGENT_KIND_LABELS[row.kind] || row.kind} · ${row.sheet} · 第 ${row.row} 行`)),
					h("div", { className: "ib-reagent-spec" },
						h("span", null, row.spec || "规格未填写"),
						h("small", null, row.brand || "品牌未填写")),
					h("div", { className: "ib-reagent-place" },
						h("small", null, "存放位置"),
						h("span", null, row.location)),
					h("div", { className: "ib-reagent-stock" },
						h("span", null, row.quantity ? `${row.quantity}${row.unit && !String(row.quantity).includes(row.unit) ? " " + row.unit : ""}` : "数量未填写"),
						row.used ? h("small", { "data-used": true }, "已标记用完") : null),
					h("div", { className: "ib-reagent-row-actions" },
						h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
						h("button", { className: "ib-act", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.name} 详情` }, "详情")));
			})),
		!loading && !visibleRecords.length ? h("div", { className: "ib-lit-empty" },
			configuredCount === 0
				? "请先在上方「数据来源」中关联本机 Excel（.xlsx）试剂清单。"
				: onlyFavorites
					? "当前筛选条件下没有收藏的试剂条目，可点击条目左侧 ☆ 收藏常用试剂。"
					: "没有匹配的条目，试试其他名称、CAS 或货号。") : null,
		data?.total > data?.limit ? h("div", { className: "ib-reagent-pagination" },
			h("span", null, `${data.offset + 1}–${Math.min(data.offset + data.limit, data.total)} / ${data.total}`),
			h("button", { className: "ib-act", disabled: loading || data.offset === 0, onClick: () => setOffset(Math.max(0, data.offset - data.limit)) }, "上一页"),
			h("button", { className: "ib-act", disabled: loading || data.offset + data.limit >= data.total, onClick: () => setOffset(data.offset + data.limit) }, "下一页")) : null,
		selected ? createPortal(
			h("div", { className: "ib-overlay ib-reagent-modal", onClick: event => { if (event.target === event.currentTarget) setSelected(null); } },
				h("section", { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "试剂条目详情" },
					h("header", null,
						h("h2", null, selected.name),
						h("button", { className: "ib-act", autoFocus: true, onClick: () => setSelected(null) }, "关闭")),
					h("p", null, `${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
					h("dl", null,
						h("div", null, h("dt", null, "存放位置"), h("dd", null, selected.location)),
						(selected.fields || []).map((field, index) =>
							h("div", { key: index },
								h("dt", null, field.label),
								h("dd", null, field.value, field.note ? h("small", null, field.note) : null)))),
					h("footer", null,
						h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制试剂信息"),
						h("button", { className: "ib-act", disabled: busy, onClick: () => void sourceAction("reagents_open_source", selected.sourceId) }, "打开原始清单")))),
			document.body) : null);
}
