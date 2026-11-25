#!/usr/bin/env node
/**
 * iBM Lab Native Messaging 下载桥（Node.js，零依赖）。
 *
 * 只接受 upload 与 cancel 命令：
 *   - upload：读取 Edge/Chrome 已完成且位于批准下载目录内的文件，上传到本机
 *     iBM Lab 的一次性捕获接口；
 *   - cancel：按同一个一次性令牌跳过/终止仍等待中的捕获任务（批量队列「跳过本篇」）。
 *   - arm-manual：没有桌面捕获任务时，扩展申请一个浏览器主动监听窗口；
 *   - cancel-manual：结束主动监听窗口（令牌作废）。
 * 主动捕获通过插件启动器注入的 loopback 状态文件（origin + 口令）访问本插件，
 * 不使用桌面运行时的固定端口。项目目录由服务端任务决定，扩展和 Native Host
 * 都不能指定目标目录。不得加入通用下载、Office 保存或任意 URL 请求。
 */

"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const BRIDGE_NAME = "com.ibm.lab.capture";

// ── 捕获安全 spec（单点事实源）────────────────────────────────────────────
// 与 browser-extension/ibm-literature-capture/capture-spec.json 保持逐字节一致
// （tests/unit/native-bridge-host.test.mjs 断言）。三个实现（background.js /
// host.py / host.js）从这里取值，避免安全边界各自维护而漂移。
function loadCaptureSpec() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "capture-spec.json"), "utf8"));
  } catch {
    return null; // 找不到时回退默认值；打包流程保证 sibling spec 在资源目录内
  }
}

const _captureSpec = loadCaptureSpec() || {};
const MAX_FILE_BYTES = _captureSpec.maxFileBytes ?? 250 * 1024 * 1024;
const CAPTURE_UPLOAD_PATH = _captureSpec.captureUploadPath ?? "/api/lab-capture-upload";
const CAPTURE_CANCEL_PATH = "/api/lab-capture-cancel";
const CAPTURE_MANUAL_PATH = _captureSpec.manualCapturePath ?? "/api/lab-capture-manual";
const CAPTURE_MANUAL_CANCEL_PATH = _captureSpec.manualCaptureCancelPath ?? "/api/lab-capture-manual/cancel";
const LOOPBACK_HOSTS = new Set(_captureSpec.loopbackHosts ?? ["127.0.0.1", "localhost", "::1"]);
const TASK_ID_RE = new RegExp(_captureSpec.taskIdPattern ?? "^capture-[a-z0-9]+$");

function readFully(buffer) {
  let filled = 0;
  while (filled < buffer.length) {
    const got = fs.readSync(process.stdin.fd, buffer, filled, buffer.length - filled, null);
    if (got <= 0) return false;
    filled += got;
  }
  return true;
}

function readMessage() {
  const frame = Buffer.alloc(4);
  if (!readFully(frame)) return null;
  const payloadLength = frame.readUInt32LE(0);
  if (payloadLength <= 0 || payloadLength > 1024 * 1024) return null;
  const payload = Buffer.alloc(payloadLength);
  if (!readFully(payload)) return null;
  return JSON.parse(payload.toString("utf8"));
}

function writeMessage(value) {
  const data = Buffer.from(JSON.stringify(value), "utf8");
  const frame = Buffer.alloc(4);
  frame.writeUInt32LE(data.length, 0);
  process.stdout.write(frame);
  process.stdout.write(data);
}

function log(message) {
  process.stderr.write(`[${BRIDGE_NAME}] ${message}\n`);
}

function expandEnv(value) {
  return String(value).replace(/%([^%]+)%/g, (_, name) => process.env[name] ?? `%${name}%`);
}

function browserDownloadDirs() {
  const found = [];
  const roots = [
    path.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "User Data"),
    path.join(process.env.LOCALAPPDATA || "", "Microsoft", "Edge", "User Data")
  ];
  for (const root of roots) {
    let entries;
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      try {
        const preferences = JSON.parse(fs.readFileSync(path.join(root, entry.name, "Preferences"), "utf8"));
        const directory = preferences?.download?.default_directory;
        if (directory) found.push(expandEnv(directory));
      } catch { /* 其他 profile 或锁定文件忽略 */ }
    }
  }
  return found;
}

function shellDownloadsDir() {
  try {
    const raw = execFileSync(
      "reg",
      ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "{374DE290-123F-4565-9164-39C4925E467B}"],
      { encoding: "buffer", windowsHide: true, timeout: 5000 }
    );
    const match = new TextDecoder("gbk").decode(raw).match(/REG_(?:EXPAND_)?SZ\s+(.+)$/m);
    if (match) return expandEnv(match[1].trim());
  } catch { /* 注册表不可用时走常见目录 */ }
  return null;
}

function downloadsDirs() {
  const dirs = browserDownloadDirs();
  const shell = shellDownloadsDir();
  if (shell) dirs.push(shell);
  const home = process.env.USERPROFILE || process.env.HOME || "";
  dirs.push(path.join(home, "Downloads"), path.join(home, "下载"), path.join(home, "Desktop"), path.join(home, "桌面"));
  const seen = new Set();
  return dirs.filter((directory) => {
    if (!directory) return false;
    const key = path.resolve(directory).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    try { return fs.statSync(directory).isDirectory(); } catch { return false; }
  });
}

function insideDirectory(candidate, base) {
  const candidatePath = path.resolve(candidate).toLowerCase();
  const basePath = path.resolve(base).toLowerCase();
  return candidatePath === basePath || candidatePath.startsWith(basePath.endsWith(path.sep) ? basePath : basePath + path.sep);
}

function resolveDownloadPath(downloadPath) {
  if (!downloadPath) return { path: null, error: "empty download path" };
  const normalized = path.normalize(String(downloadPath).replace(/[/\\]/g, path.sep));
  const bases = downloadsDirs();
  const candidates = path.isAbsolute(normalized) ? [normalized] : bases.map((base) => path.join(base, normalized));
  for (const candidate of candidates) {
    const absolute = path.resolve(candidate);
    if (!bases.some((base) => insideDirectory(absolute, base))) continue;
    try {
      if (fs.statSync(absolute).isFile()) return { path: absolute, error: null };
    } catch { /* 文件不存在则继续 */ }
  }
  return { path: null, error: "file is missing or outside approved download directories: " + downloadPath };
}

function validateUploadUrl(value) {
  let url;
  try { url = new URL(String(value || "")); } catch { throw new Error("uploadUrl is invalid"); }
  if (url.protocol !== "http:" || !LOOPBACK_HOSTS.has(normalizeLoopbackHost(url.hostname)) || url.pathname !== CAPTURE_UPLOAD_PATH) {
    throw new Error("uploadUrl is not a loopback iBM capture endpoint");
  }
  if (url.username || url.password || url.hash) throw new Error("uploadUrl contains unauthorized components");
  const keys = [...url.searchParams.keys()];
  if (keys.length !== 1 || keys[0] !== "token" || !url.searchParams.get("token")) {
    throw new Error("uploadUrl must contain exactly one capture token");
  }
  return url;
}

function readResponseBody(response) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    response.on("error", reject);
  });
}

async function upload(uploadUrl, filePath, fileName) {
  const url = validateUploadUrl(uploadUrl);
  const size = fs.statSync(filePath).size;
  if (size < 1 || size > MAX_FILE_BYTES) throw new Error("file size is outside the capture limit");
  const content = fs.readFileSync(filePath);
  const response = await new Promise((resolve, reject) => {
    const request = http.request({
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-File-Name": encodeURIComponent(fileName),
        "X-Capture-Source": "native-bridge",
        "Content-Length": content.length
      }
    }, resolve);
    request.setTimeout(300000, () => request.destroy(new Error("bridge upload timed out")));
    request.on("error", reject);
    request.end(content);
  });
  const body = await readResponseBody(response);
  try { return JSON.parse(body); }
  catch { return { ok: false, error: "server returned non-JSON response: " + body.slice(0, 200) }; }
}

async function cancelCapture(uploadUrl) {
  const url = validateUploadUrl(uploadUrl);
  const cancelUrl = new URL(url.href);
  cancelUrl.pathname = CAPTURE_CANCEL_PATH;
  const response = await new Promise((resolve, reject) => {
    const request = http.request({
      hostname: cancelUrl.hostname,
      port: cancelUrl.port || 80,
      path: cancelUrl.pathname + cancelUrl.search,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Capture-Source": "native-bridge",
        "Content-Length": 0
      }
    }, resolve);
    request.setTimeout(15000, () => request.destroy(new Error("bridge cancel timed out")));
    request.on("error", reject);
    request.end();
  });
  const body = await readResponseBody(response);
  try { return JSON.parse(body); }
  catch { return { ok: false, error: "server returned non-JSON response: " + body.slice(0, 200) }; }
}

function normalizeLoopbackHost(value) {
  const host = String(value || "").toLowerCase();
  return host === "[::1]" ? "::1" : host;
}

/**
 * 插件启动时写入 loopback.json（origin + 一次性进程口令），启动器通过
 * IBM_LAB_CAPTURE_STATE 指向它；主机离线时文件不存在或不可解析。
 */
function readBridgeState() {
  const file = String(process.env.IBM_LAB_CAPTURE_STATE || "").trim();
  if (!file) throw new Error("未找到浏览器捕获桥状态；请重启 iBM Lab 后重试");
  let row;
  try { row = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { throw new Error("浏览器捕获桥状态不可用；请重启 iBM Lab 后重试"); }
  let origin;
  try { origin = new URL(String(row?.origin || "")); } catch { throw new Error("浏览器捕获桥地址无效"); }
  if (origin.protocol !== "http:" || !LOOPBACK_HOSTS.has(normalizeLoopbackHost(origin.hostname))
      || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/") {
    throw new Error("浏览器捕获桥地址必须是本机 loopback");
  }
  const secret = String(row?.secret || "");
  if (!secret) throw new Error("浏览器捕获桥口令缺失；请重启 iBM Lab 后重试");
  return { origin, secret };
}

function postJson(url, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload ?? {}), "utf8");
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Capture-Source": "native-bridge",
        "Content-Length": body.length,
        ...extraHeaders
      }
    }, async (response) => {
      try {
        const raw = await readResponseBody(response);
        try { resolve(JSON.parse(raw)); }
        catch { resolve({ ok: false, error: "server returned non-JSON response: " + raw.slice(0, 200) }); }
      } catch (error) { reject(error); }
    });
    request.setTimeout(15000, () => request.destroy(new Error("bridge request timed out")));
    request.on("error", reject);
    request.end(body);
  });
}

async function armManual({ kind = "pdf", expiresInMs, projectId } = {}) {
  if (kind !== "pdf") throw new Error("主动捕获只支持 PDF");
  const { origin, secret } = readBridgeState();
  const target = new URL(CAPTURE_MANUAL_PATH, origin);
  return postJson(target, {
    kind: "pdf",
    ...(Number.isFinite(expiresInMs) && expiresInMs > 0 ? { expiresInMs } : {}),
    ...(projectId ? { projectId: String(projectId) } : {})
  }, { "X-Capture-Bridge-Secret": secret });
}

async function cancelManual({ uploadUrl } = {}) {
  const { origin, secret } = readBridgeState();
  const validated = validateUploadUrl(uploadUrl);
  const target = new URL(CAPTURE_MANUAL_CANCEL_PATH, origin);
  return postJson(target, { uploadUrl: validated.href }, { "X-Capture-Bridge-Secret": secret });
}

async function main() {
  let message;
  try { message = readMessage(); }
  catch (error) {
    writeMessage({ ok: false, error: "malformed bridge message: " + error.message });
    return;
  }
  if (!message) {
    writeMessage({ ok: false, error: "empty message" });
    return;
  }
  if (!["upload", "cancel", "arm-manual", "cancel-manual"].includes(message.cmd)) {
    writeMessage({ ok: false, error: "unsupported command: download bridge accepts upload, cancel, arm-manual or cancel-manual" });
    return;
  }

  if (message.cmd === "arm-manual") {
    try {
      const response = await armManual(message);
      writeMessage(response?.ok === true ? response : { ok: false, error: String(response?.error || "主动捕获被拒绝") });
    } catch (error) {
      writeMessage({ ok: false, error: String(error.message || error) });
    }
    return;
  }
  if (message.cmd === "cancel-manual") {
    try {
      const response = await cancelManual({ uploadUrl: message.uploadUrl });
      writeMessage(response?.ok === true ? response : { ok: false, error: String(response?.error || "主动捕获取消失败") });
    } catch (error) {
      writeMessage({ ok: false, error: String(error.message || error) });
    }
    return;
  }

  const taskId = String(message.taskId || "");
  const uploadUrl = String(message.uploadUrl || "");
  if (message.cmd === "cancel") {
    if (!TASK_ID_RE.test(taskId)) {
      writeMessage({ ok: false, error: "invalid taskId" });
      return;
    }
    try { validateUploadUrl(uploadUrl); }
    catch (error) {
      writeMessage({ ok: false, taskId, error: error.message });
      return;
    }
    try {
      const response = await cancelCapture(uploadUrl);
      const ok = Boolean(response.ok);
      writeMessage({ ok, taskId, response, error: ok ? null : String(response.error || "cancel rejected") });
    } catch (error) {
      writeMessage({ ok: false, taskId, error: String(error.message || error) });
    }
    return;
  }
  const downloadPath = String(message.downloadPath || message.relativePath || "");
  const fileName = String(message.fileName || "") || path.basename(downloadPath.replace(/\\/g, "/"));
  if (!TASK_ID_RE.test(taskId)) {
    writeMessage({ ok: false, error: "invalid taskId" });
    return;
  }
  try { validateUploadUrl(uploadUrl); }
  catch (error) {
    writeMessage({ ok: false, taskId, error: error.message });
    return;
  }
  const resolved = resolveDownloadPath(downloadPath);
  if (resolved.error) {
    writeMessage({ ok: false, taskId, error: resolved.error });
    return;
  }
  try {
    const response = await upload(uploadUrl, resolved.path, fileName);
    const ok = Boolean(response.ok);
    writeMessage({ ok, taskId, response, error: ok ? null : String(response.error || "upload rejected") });
  } catch (error) {
    writeMessage({ ok: false, taskId, error: String(error.message || error) });
  }
}

module.exports = {
  BRIDGE_NAME,
  MAX_FILE_BYTES,
  CAPTURE_UPLOAD_PATH,
  CAPTURE_CANCEL_PATH,
  CAPTURE_MANUAL_PATH,
  CAPTURE_MANUAL_CANCEL_PATH,
  downloadsDirs,
  resolveDownloadPath,
  insideDirectory,
  expandEnv,
  validateUploadUrl,
  readMessage,
  writeMessage,
  upload,
  cancelCapture,
  armManual,
  cancelManual,
  main
};

if (require.main === module) {
  main().catch((error) => {
    log(String(error.message || error));
    writeMessage({ ok: false, error: String(error.message || error) });
  });
}
