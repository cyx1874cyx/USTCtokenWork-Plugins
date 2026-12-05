/**
 * @ibm-lab/nmr 客户端入口（D1 骨架）。
 *
 * D1 不注册任何前端模块，只保证单文件 bundle 契约成立：
 *   `window.__ModuleLoader__.load({ id: "@ibm-lab/nmr", ... })`
 * 并导出 apply / inject。
 *
 * D2 起：
 *   - 通过 `dsh-lab-agent/client-sdk` 复用 h / injectStyle / registerProjectPanel；
 *   - 以 override:true 接管 panel id=characterization（核磁解析）；
 *   - 结构预览复用母包 client-sdk 的 ketcherRenderSmiles，不深引用母包实现。
 */

export const inject = [];

export function apply(_ctx) {
	// D2: 注册「核磁解析」面板（override:true）与样式。
}
