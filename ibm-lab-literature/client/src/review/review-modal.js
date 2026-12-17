import { useLayoutEffect, useRef } from "react";
import { h } from "dsh-lab-agent/client-sdk";

// Use the browser top layer so the project header and the assistant are inert too.
export function ReviewModal({ close, children, ...props }) {
	const ref = useRef(null);
	useLayoutEffect(() => {
		const dialog = ref.current;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	return h("dialog", { ...props, ref, className: "ib-rw-modal",
		onCancel: event => { event.preventDefault(); close(); } }, children);
}
