/**
 * 模型工具注册：核磁任务、预检、完成登记、Mnova 桥与模拟谱。
 *
 * 工具名保持母包现行契约；D1 工具清单中两个从未注册的
 * `lab_nmr_simulation_structure` / `lab_nmr_simulation_run` 在本文件补齐。
 */

import { defineTool } from "@deepseek-ai/dsh-tools";
import { randomUUID } from "node:crypto";
import { resolveToolProjectId } from "dsh-lab-agent/project-context";
import { cleanJson } from "dsh-lab-agent/json-boundary";
import { probeNmrPython, pathInside } from "./preflight.js";
import { assertNmrAnalysisReadyStructure } from "./nmr-intake.js";
import { stagePlan } from "./progress/model.js";

const string = (required = false) => ({ type: "string", ...(required ? { required: true } : {}) });
const boolean = { type: "boolean" };
const number = (required = false) => ({ type: "number", ...(required ? { required: true } : {}) });
const compoundSchema = { type: "object", additionalProperties: false, properties: { name: { type: "string" }, smiles: { type: "string" }, casNumber: { type: "string" }, formula: { type: "string" } } };
const assessmentSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		verdict: { type: "string", enum: ["match", "mismatch", "inconclusive"] },
		confidence: { type: "string", enum: ["high", "medium", "low"] },
		summary: { type: "string" }
	}
};
const journalDataSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		nucleus: { type: "string", enum: ["1H", "13C"] },
		solvent: { type: "string" },
		frequencyMHz: { type: "number" },
		peaks: {
			type: "array",
			required: true,
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					shiftPpm: { type: "number", required: true },
					multiplicity: { type: "string" },
					jHz: { type: "array", items: { type: "number" } },
					integral: { type: "number" },
					label: { type: "string" }
				}
			}
		}
	}
};

export const MNOVA_TOOL_DEFINITIONS = [
	["mnova_status", "检查已安装 Mnova 与桥接模块，不启动分析。", {}],
	["mnova_probe_runtime", "通过正常交互窗口只读检查 NMR 模块与输入文件，不处理或保存谱图。", { input_path: string(true) }],
	["mnova_process_1d", "使用 Mnova 处理一维核磁，保留原始文件。", { input_path: string(true), output_dir: string(), processing_template_path: string() }],
	["mnova_prepare_structure_1d", "同时读取核磁数据和目标结构，在 Mnova 生成本次指认依据与 prepared.mnova。", { input_path: string(true), structure_path: string(true), output_dir: string(), processing_template_path: string(), run_verification: boolean }],
	["mnova_apply_assignments_1d", "根据本次 prepared.mnova 和独立指认计划写入标峰，保存新的 assigned.mnova。", { prepared_mnova_path: string(true), assignment_plan_path: string(true), output_dir: string(), run_verification: boolean, allow_low_confidence: boolean }]
];

function service(ctx) {
	const target = ctx.get?.("labNmrTasks") ?? ctx.labNmrTasks;
	if (!target) throw new Error("核磁任务服务未加载");
	return target;
}

function resolveProject(ctx, args, exec) {
	const target = resolveToolProjectId(ctx, args, exec);
	if (target.error) throw new Error(target.error);
	return target.projectId;
}

function progressOf(ctx) {
	return ctx.get?.("labNmrProgress") ?? ctx.labNmrProgress;
}

function track(fn) {
	try {
		return fn();
	} catch {
		return undefined;
	}
}

export function registerNmrTools(ctx) {
	ctx.tools.register(defineTool({
		name: "lab_characterization_submit",
		description: "用户在对话中交付 FID/ZIP 与 MOL 等结构文件或 PNG/JPG 等结构图片时先调用：把会话附件安全导入当前课题，自动提取可用元数据并创建核磁任务。结构图片会在分析前由科研助手识别为 SMILES。无需用户先去面板建任务。",
		parameters: {
			projectId: { type: "string" },
			taskId: { type: "string" },
			inputPath: string(true),
			structurePath: { type: "string" },
			title: { type: "string" },
			date: { type: "string" },
			nucleus: { type: "string" },
			deuteratedSolvent: { type: "string" },
			instructions: { type: "string" },
			compound: compoundSchema
		},
		output: {
			schema: { type: "object", additionalProperties: true },
			render(_args, value) {
				if (!value.ok) return [{ type: "text", text: `核磁任务创建失败：${value.error ?? "未知错误"}` }];
				return [{ type: "text", text: `核磁任务 ${value.taskId} 已创建并归入课题；FID 与结构文件已绑定。下一步调用 lab_characterization_preflight。` }];
			}
		},
		timeoutMs: 120000,
		async execute(args, exec) {
			try {
				const projectId = resolveProject(ctx, args, exec);
				if (!args.structurePath) throw new Error("核磁任务必须提供 structurePath（MOL/CDX 等结构文件或 PNG/JPG 等结构图片）");
				const id = args.taskId || `nmr-${randomUUID()}`;
				const result = await service(ctx).submit({ ...args, id, projectId, kind: "nmr", importExternal: true });
				return cleanJson({
					ok: true,
					taskId: result.task.id,
					attempt: result.task.attempt,
					status: result.task.status,
					inputPath: result.task.inputPath,
					structurePath: result.task.structurePath,
					title: result.task.title,
					date: result.task.date,
					nucleus: result.task.nucleus,
					deuteratedSolvent: result.task.deuteratedSolvent,
					compound: result.task.compound,
					prompt: result.prompt
				});
			} catch (error) {
				return { ok: false, error: error.message };
			}
		}
	}));

	ctx.tools.register(defineTool({
		name: "lab_nmr_recognize_structure",
		description: "结构图片识别结果回填：科研助手必须先用 read_image 读取任务结构图片并准确识别出单一化学结构，再调用本工具。工具会校验 SMILES、生成机器可读 .smi 文件、保留原图并更新任务结构；返回 ok=true 后使用返回的 structurePath 继续 preflight 与 Mnova。无法可靠识别时不要猜测，应如实失败。",
		parameters: {
			projectId: { type: "string" },
			taskId: string(true),
			smiles: string(true),
			name: { type: "string" }
		},
		output: {
			schema: { type: "object", additionalProperties: true },
			render(_args, value) {
				if (!value.ok) return [{ type: "text", text: `结构识别结果保存失败：${value.error ?? "未知错误"}` }];
				return [{ type: "text", text: `已保存从图片识别的结构：${value.compound?.name ?? value.title ?? ""}（${value.formula ?? value.compound?.smiles ?? ""}）。机器可读结构：${value.structurePath}；原图片已保留：${value.structureImagePath}。下一步调用 lab_characterization_preflight(taskId) 并使用返回的 structurePath 继续分析。` }];
			}
		},
		timeoutMs: 120000,
		async execute(args, exec) {
			try {
				const projectId = resolveProject(ctx, args, exec);
				const result = await service(ctx).recognizeStructure(args.taskId, projectId, { smiles: args.smiles, name: args.name }, { sessionId: exec?.agent?.session?.id });
				return cleanJson({
					ok: true,
					taskId: result.task.id,
					structurePath: result.task.structurePath,
					structureImagePath: result.task.structureImagePath,
					title: result.task.title,
					formula: result.formula,
					compound: result.task.compound
				});
			} catch (error) {
				return { ok: false, error: error.message };
			}
		}
	}));

	ctx.tools.register(defineTool({
		name: "lab_characterization_preflight",
		description: "核磁任务开始前执行一次：定位同时具备 numpy/scipy/matplotlib/nmrglue 的 Python，读取厂商数据形状与关键采集参数，并核对 Mnova 工作区路径。只读，不修改原始数据。",
		parameters: { projectId: { type: "string" }, taskId: string(true) },
		output: {
			schema: { type: "object", additionalProperties: true },
			render(_args, value) {
				if (!value.ok) return [{ type: "text", text: `核磁环境预检失败：${value.error ?? "未知错误"}` }];
				const p = value.python;
				const meta = value.dataset?.metadata ?? {};
				return [{ type: "text", text: `核磁环境预检通过：${p.version}（${p.source}）\n解释器：${p.executable}\n数据：${value.dataset?.vendor ?? "unknown"} ${JSON.stringify(value.dataset?.dataShape ?? [])}\n结构：${value.structurePath}\n采集参数：${JSON.stringify(meta)}\nMnova 路径：FID ${value.pathAccessibleToMnova ? "可直接访问" : "不可直接访问"}；结构 ${value.structureAccessibleToMnova ? "可直接访问" : "不可直接访问"}` }];
			}
		},
		timeoutMs: 120000,
		async execute(args, exec) {
			let operation;
			try {
				const projectId = resolveProject(ctx, args, exec);
				const task = service(ctx).get(args.taskId, projectId);
				if (task.kind !== "nmr") throw new Error("该任务不是核磁任务");
				assertNmrAnalysisReadyStructure(task.structurePath);
				const progress = progressOf(ctx);
				progress?.associateSession(projectId, exec?.agent?.session?.id, task.id);
				operation = track(() => progress?.begin({
					projectId,
					taskId: task.id,
					kind: "preflight",
					title: "核磁环境预检",
					stages: stagePlan("preflight"),
					attempt: task.attempt
				}));
				const workspace = await ctx.ibmCore.ensureProjectWorkspace(projectId);
				const { selected, attempts } = await probeNmrPython({ inputPath: task.inputPath, signal: exec?.signal });
				if (!selected) {
					track(() => operation && progress?.fail(projectId, operation.id, "未找到同时具备 numpy、scipy、matplotlib、nmrglue 的 Python"));
					return cleanJson({ ok: false, error: "未找到同时具备 numpy、scipy、matplotlib、nmrglue 的 Python", attempts });
				}
				track(() => operation && progress?.advance(projectId, operation.id, "dataset"));
				const mnovaWorkspace = process.env.IBM_LAB_MNOVA_WORKSPACE || null;
				track(() => operation && progress?.advance(projectId, operation.id, "mnova"));
				track(() => operation && progress?.succeed(projectId, operation.id));
				return cleanJson({
					ok: true,
					taskId: task.id,
					projectWorkspace: workspace.path,
					inputPath: task.inputPath,
					structurePath: task.structurePath,
					python: {
						source: selected.candidate.source,
						command: selected.candidate.command,
						executable: selected.value.python,
						version: selected.value.version,
						packages: selected.value.packages
					},
					dataset: { vendor: selected.value.vendor, dataShape: selected.value.data_shape, metadata: selected.value.metadata },
					mnovaWorkspace,
					pathAccessibleToMnova: pathInside(mnovaWorkspace, task.inputPath),
					structureAccessibleToMnova: pathInside(mnovaWorkspace, task.structurePath),
					attempts
				});
			} catch (error) {
				track(() => operation && progressOf(ctx)?.fail(operation.projectId, operation.id, error.message));
				return { ok: false, error: error.message };
			}
		}
	}));

	for (const action of ["update", "complete", "recomplete"]) {
		ctx.tools.register(defineTool({
			name: `lab_characterization_${action}`,
			description: action === "complete"
				? "核磁/Mnova 任务完成后必须调用：验证真实产物并自动归档回填课题条目。必须同时提交结构吻合结论与 high/medium/low 置信度；报告可传 .md，系统自动生成 DOCX。若可可靠读取 Mnova 实测峰表，同时传 journalData 供期刊格式导出。"
				: action === "recomplete"
					? "已完成的核磁产物返工后重新登记：保存旧版产物记录，重算哈希并用新产物和核磁判断更新条目。"
					: "更新核磁任务状态为 running 或 failed；失败必须记录原因。",
			parameters: {
				projectId: { type: "string" },
				taskId: string(true),
				attempt: number(true),
				status: { type: "string" },
				error: { type: "string" },
				spectrumPath: { type: "string" },
				reportPath: { type: "string" },
				nucleus: { type: "string" },
				deuteratedSolvent: { type: "string" },
				date: { type: "string" },
				assessment: assessmentSchema,
				compound: compoundSchema,
				journalData: journalDataSchema
			},
			output: {
				schema: { type: "object", additionalProperties: false, properties: { ok: { type: "boolean", required: true }, error: { type: "string" }, taskId: { type: "string" }, status: { type: "string" } } },
				render(_args, value) {
					if (!value.ok) return [{ type: "text", text: `核磁任务${action === "update" ? "状态更新" : action === "complete" ? "完成登记" : "重新登记"}失败：${value.error ?? "未知错误"}` }];
					return [{ type: "text", text: `核磁任务 ${value.taskId} 已${action === "update" ? `更新为 ${value.status}` : action === "complete" ? "完成并登记产物" : "重新登记产物并保留旧版记录"}。` }];
				}
			},
			timeoutMs: 120000,
			async execute(args, exec) {
				try {
					const projectId = resolveProject(ctx, args, exec);
					const task = await service(ctx)[action](args.taskId, projectId, { ...args, sessionId: exec?.agent?.session?.id });
					progressOf(ctx)?.associateSession(projectId, exec?.agent?.session?.id, task.id);
					return cleanJson({ ok: true, taskId: task.id, status: task.status });
				} catch (error) {
					return { ok: false, error: error.message };
				}
			}
		}));
	}

	for (const [name, description, parameters] of MNOVA_TOOL_DEFINITIONS) {
		ctx.tools.register(defineTool({
			name,
			description: `${description} 需要本机已安装 MestReNova 与具备 mnova_mcp 的 Python。`,
			parameters: { projectId: { type: "string" }, taskId: { type: "string" }, ...parameters },
			timeoutMs: 360000,
			output: {
				schema: { type: "object", additionalProperties: true },
				render(_args, value) {
					if (value?.ok === false) return [{ type: "text", text: `${name} 失败：${value.error ?? "未知错误"}` }];
					return [{ type: "text", text: JSON.stringify(value) }];
				}
			},
			async execute(args, exec) {
				try {
					const projectId = resolveProject(ctx, args, exec);
					const { projectId: _projectId, taskId, ...fields } = args;
					const value = await service(ctx).mnova(projectId, name, fields, {
						signal: exec?.signal,
						taskId,
						sessionId: exec?.agent?.session?.id
					});
					return { ok: true, ...value };
				} catch (error) {
					return { ok: false, error: error.message };
				}
			}
		}));
	}

	ctx.tools.register(defineTool({
		name: "lab_nmr_simulation_structure",
		description: "读取核磁条目的目标结构与可区分原子环境，供科研助手构建带依据的峰模型。纯 JS 结构解析，不需要 Mnova。",
		parameters: { projectId: { type: "string" }, taskId: string(true), jobId: string(true) },
		timeoutMs: 120000,
		output: {
			schema: { type: "object", additionalProperties: true },
			render(_args, value) {
				if (!value.ok) return [{ type: "text", text: `结构环境读取失败：${value.error ?? "未知错误"}` }];
				return [{ type: "text", text: `已读取 ${value.formula ?? "结构"} 的 ${value.environments?.length ?? 0} 个可区分环境；请构建 peakModel 后调用 lab_nmr_simulation_run。` }];
			}
		},
		async execute(args, exec) {
			try {
				const projectId = resolveProject(ctx, args, exec);
				const result = await service(ctx).simulationStructure(projectId, args.taskId, args.jobId);
				return cleanJson({ ok: true, ...result });
			} catch (error) {
				return { ok: false, error: error.message };
			}
		}
	}));

	ctx.tools.register(defineTool({
		name: "lab_nmr_simulation_run",
		description: "用科研助手构建的峰模型生成合成 FID，在 Mnova 标峰并登记模拟谱。峰模型必须包含 provenance、每个峰的 environmentId/ppm/multiplicity/jHz/evidence。",
		parameters: {
			projectId: { type: "string" },
			taskId: string(true),
			jobId: string(true),
			peakModel: { type: "object", additionalProperties: true, required: true }
		},
		timeoutMs: 900000,
		output: {
			schema: { type: "object", additionalProperties: true },
			render(_args, value) {
				if (!value.ok) return [{ type: "text", text: `模拟谱生成失败：${value.error ?? "未知错误"}` }];
				return [{ type: "text", text: `模拟谱已生成：${value.formula ?? ""}，已标峰 ${value.assignmentSummary?.assigned ?? 0} 个环境；产物 ${value.mnovaArtifact?.fileName ?? "已登记"}。` }];
			}
		},
		async execute(args, exec) {
			try {
				const projectId = resolveProject(ctx, args, exec);
				const result = await service(ctx).runSimulation(projectId, args.taskId, args.jobId, args.peakModel);
				return cleanJson({ ok: true, ...result });
			} catch (error) {
				return { ok: false, error: error.message };
			}
		}
	}));
}
