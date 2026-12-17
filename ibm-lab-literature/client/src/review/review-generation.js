const labels = { outline: "分节大纲", proposal: "申请书", writing: "全文" };

export function documentJob(document, action = "生成") {
	return { document, action, label: "Agent 正在" + action + labels[document] };
}

export function generationState(snapshot, job) {
	if (job) return job;
	const { review, proposalData } = snapshot;
	if (review.stage === "fulltext") {
		if (["running", "queued"].includes(review.runStatus)) return documentJob("writing");
		return null;
	}
	const state = proposalData?.proposalState ?? review.proposalState;
	if (!review.proposalError && !["failed", "paused", "cancelled"].includes(review.runStatus)
		&& (review.proposalPending || ["synthesizing", "generating", "exporting"].includes(state)))
		return documentJob("proposal");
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
