const labels = { outline: "分节大纲", proposal: "申请书", writing: "全文" };

export function documentJob(document, action = "生成") {
	return { document, action, label: "Agent 正在" + action + labels[document] };
}

export function generationState(snapshot, job) {
	const { review, proposalData } = snapshot;
	if (review.editingLabel) return { ...documentJob("writing", "统稿"), label: review.editingLabel };
	if (job) return job;
	if (review.stage === "fulltext") {
		if (["running", "queued"].includes(review.runStatus)) {
			const packages = snapshot.outline?.workPackages ?? [];
			if (packages.some(w => w.changes?.length)) return documentJob("writing", "返修");
			for (const [unit, name] of [["read", "精读文献"], ["write", "分节撰写"]]) {
				const rows = packages.filter(w => w.unit === unit);
				const done = rows.filter(w => w.status === "succeeded").length;
				const failed = rows.filter(w => w.status === "failed").length;
				if (unit === "read" && done + failed === rows.length && packages.some(w => w.unit === "write" && w.status === "running")) continue;
				if (done < rows.length) return { ...documentJob("writing"), label: "Agent 正在" + name + " · " + done + " / " + rows.length
					+ (failed ? " · 失败 " + failed : "") };
			}
			return documentJob("writing");
		}
		return null;
	}
	const state = proposalData?.proposalState ?? review.proposalState;
	if (!review.proposalError && !["failed", "paused", "cancelled"].includes(review.runStatus)
		&& (review.proposalPending || ["synthesizing", "generating", "exporting"].includes(state))) {
		const progressLabel = state === "synthesizing" && review.proposalProgress?.label;
		return progressLabel ? { ...documentJob("proposal"), label: "Agent 正在" + progressLabel } : documentJob("proposal");
	}
	return null;
}

export function showsGeneration(job, view) {
	return !!job && (job.document === view || (job.document === "writing" && view === "preview"));
}

// A document save is not necessarily the end of the turn. For example, the outline
// may be saved before the agent updates all of its research packages.
export function watchDocumentTurn(list, sessionId, finish) {
	let started = false, disposed = false, timer;
	const stop = () => {
		disposed = true;
		clearTimeout(timer);
		unsubscribe();
	};
	const complete = () => {
		if (disposed) return;
		stop();
		finish();
	};
	const observe = () => {
		const running = list.getSnapshot().byId[sessionId]?.running;
		if (running) {
			started = true;
			clearTimeout(timer);
		} else if (started) complete();
	};
	const unsubscribe = list.subscribe(observe);
	// A short turn may already have ended before send() returns.
	timer = setTimeout(complete, 5000);
	observe();
	return stop;
}
