import { createElement as h, useCallback, useEffect, useRef, useState } from "react";
import { LitPanel } from "./lit-panel.js";

export function LiteratureProjectPanel(props) {
	const { call, projectId, searchRevision } = props;
	const [snapshot, setSnapshot] = useState(null);
	const [error, setError] = useState("");
	const sequence = useRef(0);
	const refresh = useCallback(async ({ background = false } = {}) => {
		const request = ++sequence.current;
		try {
			const data = await call("literature_workspace", { request: { projectId } });
			if (request === sequence.current) {
				setSnapshot(data);
				setError("");
			}
		} catch (reason) {
			if (request === sequence.current && !background) setError(reason.message ?? String(reason));
		}
	}, [call, projectId]);
	useEffect(() => {
		void refresh();
		return () => { sequence.current++; };
	}, [refresh, searchRevision]);
	if (error) return h("div", { role: "alert", className: "ib-empty" }, error,
		h("button", { className: "ib-btn", onClick: refresh }, "重新读取文献"));
	if (!snapshot) return h("div", { className: "ib-empty", role: "status" }, "正在读取文献…");
	return h(LitPanel, { ...props, ...snapshot, onChanged: refresh });
}
