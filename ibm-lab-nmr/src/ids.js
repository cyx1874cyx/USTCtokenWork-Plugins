/**
 * 课题/条目 ID 契约（与母包 dsh-lab-agent/goal-profile 的 PROFILE_ID_RE 保持一致）。
 *
 * 子插件不能深引母包内部文件；这里冻结一份同值正则，并由测试校验其行为。
 * 若母包调整 ID 规则，需要在 A3/A4 同步更新本文件。
 */
export const PROFILE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
