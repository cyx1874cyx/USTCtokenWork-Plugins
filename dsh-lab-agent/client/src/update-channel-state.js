// 母插件双通道（RC / Preview）前端纯状态推导（无 DOM / React 依赖，便于单元测试）。

export const OVERVIEW_RC_BLINK_MS = 3000;

/**
 * 判断打开「课题概览」时「诊断与更新」按钮是否需要闪烁 3 秒：
 * - RC 通道检测到可安装的母插件新版本时返回 true；
 * - 仅 Preview 通道有新版本（高频静默更新）、已是最新、桌面托管或异常时一律返回 false。
 */
export function shouldBlinkDiagnosticsButton(checkResult) {
	if (!checkResult || typeof checkResult !== "object") return false;
	if (typeof checkResult.rcBlinkEligible === "boolean") return checkResult.rcBlinkEligible;
	const rc = checkResult.channels?.rc;
	if (rc && typeof rc === "object") {
		return Boolean(rc.available && rc.update?.updateAvailable && rc.canUpdate);
	}
	return Boolean(
		checkResult.channel === "rc"
		&& checkResult.update?.updateAvailable === true
		&& checkResult.canUpdateMother === true
	);
}

/**
 * 生成单个母插件更新通道（rc | preview）在「诊断与更新」界面中的展示描述符。
 */
export function describeChannelSlot(updateState, channelKey, updateBusy = false) {
	const isPreview = channelKey === "preview";
	const label = isPreview ? "Preview 通道" : "RC 通道";
	const caption = isPreview ? "高频预览版 · 静默更新不闪烁" : "稳定候选版 · 有更新时闪烁提醒";
	if (!updateState) {
		return {
			channel: channelKey,
			label,
			caption,
			badge: "检查中",
			tone: "idle",
			versionText: "检查中…",
			notes: null,
			action: null,
			hint: updateBusy ? "正在检查更新…" : "尚未读取更新信息。"
		};
	}

	const slot = updateState.channels?.[channelKey]
		?? (updateState.channel === channelKey
			? {
				channel: channelKey,
				available: Boolean(updateState.catalogVersion),
				catalogVersion: updateState.catalogVersion ?? null,
				update: updateState.update ?? null,
				canUpdate: Boolean(updateState.canUpdateMother),
				canSwitch: Boolean(updateState.update?.switchable && updateState.mode !== "desktop"),
				blockedReason: updateState.motherBlockedReason ?? null
			}
			: null);

	if (!slot || !slot.available) {
		return {
			channel: channelKey,
			label,
			caption,
			badge: "暂未发布",
			tone: "idle",
			versionText: "未发布",
			notes: null,
			action: null,
			hint: isPreview ? "当前尚未发布 Preview 预览版本。" : "暂未读取到 RC 通道目录。"
		};
	}

	const evaluated = slot.update;
	const installedOnThisChannel = updateState.installedChannel
		? updateState.installedChannel === channelKey
		: updateState.channel === channelKey;

	if (evaluated?.updateAvailable) {
		if (slot.canUpdate) {
			return {
				channel: channelKey,
				label,
				caption,
				badge: "可更新",
				tone: "warn",
				versionText: slot.catalogVersion ?? evaluated.availableVersion ?? "未知",
				notes: evaluated.notes ?? null,
				action: {
					channel: channelKey,
					version: evaluated.availableVersion,
					buttonLabel: "更新到 " + evaluated.availableVersion,
					isSwitch: !installedOnThisChannel
				},
				hint: null
			};
		}
		return {
			channel: channelKey,
			label,
			caption,
			badge: "需安装包",
			tone: "warn",
			versionText: slot.catalogVersion ?? evaluated.availableVersion ?? "未知",
			notes: evaluated.notes ?? null,
			action: null,
			hint: slot.blockedReason ?? "请使用完整安装包更新。"
		};
	}

	if (evaluated?.reason === "host-incompatible" || evaluated?.hostCompatible === false) {
		return {
			channel: channelKey,
			label,
			caption,
			badge: "宿主不兼容",
			tone: "warn",
			versionText: slot.catalogVersion ?? "未知",
			notes: evaluated?.notes ?? null,
			action: null,
			hint: "当前宿主版本不在该版本兼容范围内。"
		};
	}

	if (evaluated?.reason === "artifact-missing") {
		return {
			channel: channelKey,
			label,
			caption,
			badge: "缺少安装包",
			tone: "warn",
			versionText: slot.catalogVersion ?? "未知",
			notes: evaluated?.notes ?? null,
			action: null,
			hint: "目录没有当前形态可用的安装包。"
		};
	}

	if (slot.canSwitch && !installedOnThisChannel && evaluated?.availableVersion && evaluated.availableVersion !== updateState.currentVersion) {
		return {
			channel: channelKey,
			label,
			caption,
			badge: "可切换",
			tone: "idle",
			versionText: slot.catalogVersion ?? evaluated.availableVersion,
			notes: evaluated.notes ?? null,
			action: {
				channel: channelKey,
				version: evaluated.availableVersion,
				buttonLabel: "切换到 " + evaluated.availableVersion,
				isSwitch: true
			},
			hint: null
		};
	}

	const isCurrentExact = Boolean(updateState.currentVersion && slot.catalogVersion === updateState.currentVersion);
	return {
		channel: channelKey,
		label,
		caption,
		badge: isCurrentExact ? "当前版本" : "已是最新",
		tone: "ok",
		versionText: slot.catalogVersion ?? "未知",
		notes: evaluated?.notes ?? null,
		action: null,
		hint: isCurrentExact ? "当前正在运行此版本。" : "已是该通道最新版本。"
	};
}
