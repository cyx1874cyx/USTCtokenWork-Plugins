import test from "node:test";
import assert from "node:assert/strict";
import { resolveEntryConversation } from "../client/src/project-task-session.js";

test("review submissions create independent conversations, opening the panel resumes the bound one", async () => {
	let created = 0;
	const ctx = { sessions: { create: async () => "new-" + ++created, using: async () => {} } };
	const call = async method => method === "review_get" ? { projectId: "p", sessionId: "original" }
		: { bound: { project: { id: "p" } } };
	const open = freshReview => resolveEntryConversation(ctx, call, { projectId: "p", workspaceId: "ws",
		entry: { kind: "review", reviewId: "r" }, freshReview });
	assert.equal((await open(false)).sessionId, "original");
	assert.equal((await open(true)).sessionId, "new-1");
	assert.equal((await open(true)).sessionId, "new-2");
});
