import { cp, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { verifyArtifactFile } from "./catalog.js";

/** Download an artifact from HTTPS, file:// or a local path, then verify size and SHA-256. */
export async function downloadArtifact(artifact, target, { log = () => {}, onProgress = () => {} } = {}) {
	await mkdir(dirname(target), { recursive: true });
	if (/^https:\/\//i.test(artifact.url)) {
		const response = await fetch(artifact.url, { signal: AbortSignal.timeout(30 * 60 * 1000), redirect: "follow" });
		if (!response.ok) throw new Error("下载失败：HTTP " + response.status);
		if (!response.body) throw new Error("下载响应没有内容");
		if (response.url && !/^https:\/\//i.test(response.url)) throw new Error("下载被重定向到非 HTTPS 地址");
		const total = Number(response.headers.get("content-length")) || artifact.size;
		let received = 0;
		const stream = Readable.fromWeb(response.body);
		stream.on("data", chunk => {
			received += chunk.length;
			onProgress(received, total);
			if (total > 0 && received % (5 * 1024 * 1024) < chunk.length) log("下载进度 " + Math.min(100, Math.round(received / total * 100)) + "%");
		});
		await pipeline(stream, createWriteStream(target));
	} else if (/^file:\/\//i.test(artifact.url)) {
		await cp(fileURLToPath(artifact.url), target);
	} else {
		await cp(artifact.url, target);
	}
	await verifyArtifactFile(target, artifact);
	onProgress(artifact.size, artifact.size);
	return target;
}