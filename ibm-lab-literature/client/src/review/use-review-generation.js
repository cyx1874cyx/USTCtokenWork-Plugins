import { useCallback, useEffect, useState } from "react";
import { documentJob, watchDocumentTurn } from "./review-generation.js";
import { reviewErrorMessage } from "./review-api.js";

function read(key) {
	try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}

function save(key, job) {
	try {
		if (job) sessionStorage.setItem(key, JSON.stringify(job));
		else sessionStorage.removeItem(key);
	} catch { /* Keep tracking in memory. */ }
}

export function useReviewGeneration(projectId, reviewId, sessionList, refreshRef, notify) {
	const key = "ib-review-job:" + JSON.stringify([projectId, reviewId]);
	const [current, set] = useState(null);
	const job = current?.key === key ? current : null;
	useEffect(() => {
		const saved = read(key);
		set(saved?.sessionId && sessionList ? saved : null);
	}, [key, sessionList]);

	useEffect(() => {
		if (!job?.sessionId || !sessionList) return;
		return watchDocumentTurn(sessionList, job.sessionId, async () => {
			await refreshRef.current?.();
			if (read(key)?.id === job.id) save(key, null);
			set(old => old?.id === job.id ? null : old);
		});
	}, [key, job, sessionList, refreshRef]);

	const track = useCallback(async (document, action, run, chat = false) => {
		const next = { ...documentJob(document, action), key, id: crypto.randomUUID() };
		set(next);
		let watching = false;
		try {
			const result = await run();
			if (chat && result?.sessionId && sessionList) {
				watching = true;
				const pending = { ...next, sessionId: result.sessionId };
				save(key, pending);
				set(old => old?.id === next.id ? pending : old);
			}
			return result;
		} catch (error) {
			if (chat) notify(reviewErrorMessage(error));
			throw error;
		} finally {
			if (!watching) {
				await refreshRef.current?.();
				set(old => old?.id === next.id ? null : old);
			}
		}
	}, [key, notify, sessionList, refreshRef]);
	return { job, track };
}
