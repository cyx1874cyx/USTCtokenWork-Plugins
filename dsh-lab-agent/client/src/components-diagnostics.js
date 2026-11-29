import { useEffect, useState } from "react";
import { h } from "./h.js";

const PROVIDERS = { core: "课题与记忆", runtime: "科研运行时", documents: "文档与模板", literature: "文献工作流", design: "实验设计", analysis: "科研分析", experimentTemplates: "实验计划模板", scientificDesktop: "科研浏览器与文件操作" };
const SPECIALIZED = ["capabilities", "runtime_environment", "convert_available"];
// 诊断项集中登记：新增检查只需追加 method 与 label，结果会自动进入报告与“其他检查”。
export const CHECKS = [
 { method: "capabilities", label: "服务状态" },
 { method: "runtime_environment", label: "运行环境" },
 { method: "convert_available", label: "文档转换" },
 { method: "desktop_status", label: "桌面集成" },
 { method: "versions_list", label: "版本登记" }
];

export function diagnosticStatus(method, result) {
 if (!result?.ok) return "失败";
 if (method === "desktop_status") return result.value?.available === true ? "可用" : "未启用";
 return "正常";
}

export async function runDiagnostics(call) {
 const methods = CHECKS.map(row => row.method);
 const results = await Promise.allSettled(methods.map(method => call(method)));
 return {
  checkedAt: new Date().toISOString(),
  checks: Object.fromEntries(results.map((result, i) => [methods[i], result.status === "fulfilled" ? { ok: true, value: result.value } : { ok: false, error: result.reason?.message ?? String(result.reason) }]))
 };
}

export function Diagnostics({ call }) {
 const [report, setReport] = useState(null);
 const [busy, setBusy] = useState(false);
 const refresh = async () => {
  setBusy(true);
  try { setReport(await runDiagnostics(call)); }
  finally { setBusy(false); }
 };
 useEffect(() => { void refresh(); }, [call]);
 const checks = report?.checks;
 const runtime = checks?.runtime_environment?.value;
 const exportReport = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = `ibm-plugin-diagnostics-${Date.now()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
 };
 return h("div", { "data-ibm-diagnostics": true },
  h("p", null, "检查已启用的服务与本机运行环境。单项失败不影响其余检查；报告包含软件版本和本机路径。"),
  h("div", { className: "ib-actions" }, h("button", { className: "ib-btn", disabled: busy, onClick: refresh }, busy ? "检查中…" : "重新检查"), h("button", { className: "ib-btn", disabled: busy || !report, onClick: exportReport }, "导出插件诊断")),
  report ? h("small", null, `检查时间：${new Date(report.checkedAt).toLocaleString()}`) : null,
  checks?.capabilities?.ok ? h("div", { className: "ib-card" }, h("h3", null, "服务状态"), Object.entries(PROVIDERS).map(([key, label]) => h("div", { className: "ib-row", key }, h("b", null, label), h("span", null, checks.capabilities.value[key] ? "已启用" : "未启用")))) : null,
  runtime ? h("div", { className: "ib-card" }, h("h3", null, "运行环境"), ["python", "node", "soffice"].map(key => h("div", { key, className: "ib-settings-runtime" }, h("b", null, key === "soffice" ? "Office PDF 渲染（LibreOffice）" : key === "python" ? "Python" : "Node.js"), h("span", null, runtime[key]?.available ? `可用 ${runtime[key].version ?? ""}` : "不可用"), h("small", null, runtime[key]?.command || runtime[key]?.hint || "未找到可执行文件"))), ...(runtime.warnings ?? []).map((text, i) => h("p", { key: i }, text))) : null,
  checks?.convert_available?.ok ? h("div", { className: "ib-card" }, h("h3", null, "文档转换"), h("span", null, checks.convert_available.value.available ? "MarkItDown 可用" : "MarkItDown 不可用")) : null,
  CHECKS.filter(row => !SPECIALIZED.includes(row.method) && checks?.[row.method]).map(row => {
   const result = checks[row.method];
   const status = diagnosticStatus(row.method, result);
   return h("div", { className: "ib-card", key: row.method },
    h("div", { className: "ib-row" }, h("b", null, row.label), h("span", null, status)),
    result.ok ? h("details", null, h("summary", null, "查看详情"), h("pre", null, JSON.stringify(result.value, null, 2))) : h("p", { role: "alert", className: "ib-error" }, result.error));
  }),
  Object.entries(checks ?? {}).filter(([, row]) => !row.ok).map(([key, row]) => h("div", { className: "ib-error", key, role: "alert" }, `${key}：${row.error}`)),
  report ? h("details", { "data-ibm-diagnostics-report": true }, h("summary", null, "查看诊断详情与版本登记"), h("pre", null, JSON.stringify(report, null, 2))) : null);
}