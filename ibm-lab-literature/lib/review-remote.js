/**
 * iBM Lab 文献综述 — Remote 接口（M00 冻结）。
 *
 * 方法名 review_*；自动委托到插件领域服务 labLiteratureTasks 的同名 camelCase
 * 方法（review_create → reviewCreate）。Remote 与模型工具调用同一领域服务，
 * 不各自维护任务状态。插件停用时 require 抛 feature-unavailable。
 * 新增方法：把名字加入 REVIEW_REMOTE_METHOD_NAMES，并在领域服务实现 camelCase 方法，
 * 同步 client/src/descriptors.js（M00 已批量登记）。
 */

import { cleanJson } from "dsh-lab-agent/json-boundary";

export const REVIEW_REMOTE_METHOD_NAMES = Object.freeze([
	"review_create", "review_get", "review_list", "review_rename", "review_archive", "review_delete",
	"review_bind_session", "review_update_requirements", "review_requirements_history",
	"review_list_models", "review_update_config",
	"review_get_outline", "review_update_outline", "review_plan_work_packages",
	"review_list_work_packages", "review_update_work_package", "review_delete_work_package",
	"review_start", "review_pause", "review_resume", "review_cancel", "review_retry_step", "review_restart",
	"review_start_fulltext",
	"review_link_search", "review_link_paper", "review_list_papers", "review_set_paper_selection",
	"review_refresh_annotations",
	"review_undo_search_round", "review_delete_search_task", "review_export_paper_list",
	"review_get_download_list", "review_add_pending_to_reading", "review_attach_material", "review_upload_material",
	"review_mark_material_unavailable", "review_retry_material_parse",
	"review_get_section_context", "review_read_paper_excerpts", "review_save_evidence", "review_list_evidence", "review_update_evidence",
	"review_record_gap", "review_list_gaps", "review_resolve_gap",
	"review_submit_work_package", "review_save_section_revision", "review_read_section_body",
	"review_list_revisions", "review_get_revision", "review_reject_section", "review_evaluate_style", "review_revise_section_style",
	"review_integrate", "review_events", "review_overview", "review_grouping",
	"review_export", "review_list_exports", "review_download_export",
	"review_save_direction_report", "review_submit_direction_report",
	"review_list_direction_reports", "review_get_direction_report", "review_delete_direction_report",
	"review_get_proposal", "review_save_proposal", "review_synthesize_proposal", "review_export_proposal",
	"review_validate_proposal", "review_attach_proposal_docx",
	"review_list_skeletons", "review_get_skeleton", "review_set_skeleton",
	"review_material_backlog", "review_batch_skip_materials"
]);

export function reviewServiceName(remoteName) {
	return remoteName.replace(/_([a-z])/g, (_, char) => char.toUpperCase());
}

function buildReviewRemoteMethods() {
	const methods = {};
	for (const name of REVIEW_REMOTE_METHOD_NAMES) {
		const serviceName = reviewServiceName(name);
		methods[name] = async function (request) {
			const service = this.require("labLiteratureTasks");
			return cleanJson(await service[serviceName](request ?? {}));
		};
	}
	return methods;
}

export const reviewRemoteMethods = buildReviewRemoteMethods();