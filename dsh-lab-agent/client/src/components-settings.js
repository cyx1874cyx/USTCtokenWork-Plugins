import { useState } from "react";
import { h } from "./h.js";
import { Diagnostics } from "./components-diagnostics.js";
import { MotherUpdates } from "./components-updates.js";

export function PluginSettings({ call }) {
 const [tab, setTab] = useState("diagnostics");
 return h("section", { className: "ib-settings", "data-ibm-plugin-settings": true },
  h("h2", null, "iBM 插件设置"), h("p", null, "查看运行诊断与母插件、浏览器扩展更新。模板管理在文献阅读的模板库中使用。"),
  h("div", { className: "ib-tm-tabs" }, [["diagnostics", "诊断与版本"], ["updates", "母插件更新"]].map(([key, text]) => h("button", { key, className: "ib-tm-tab", "data-active": tab === key, onClick: () => setTab(key) }, text))),
  tab === "updates" ? h(MotherUpdates, { call }) : h(Diagnostics, { call }));
}

export function registerPluginSettings(ctx) {
 ctx.effect(() => ctx.locale.register("ibm-plugin-settings", { zh: { title: "iBM 插件设置" }, en: { title: "iBM plugin settings" } }), "iBM settings labels");
 const t = ctx.locale.bind("ibm-plugin-settings");
 const call = async (method, args) => {
  const payload = args?.request ?? args;
  const result = payload === undefined ? await ctx.remote.lab[method]() : await ctx.remote.lab[method](payload);
  if (!result.ok) throw Error(result.error?.message ?? result.error ?? "请求失败");
  return result.value;
 };
 ctx.slots.inject("settings.section", () => ctx.slots.register({ name: "settings.section", id: "ibm-plugin", order: 110, locale: "ibm-plugin-settings", label: () => t("title"), inject: () => ({ call }) }, PluginSettings));
}