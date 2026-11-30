# AGENTS.md

## 项目结构

- `dsh-lab-agent/`：母插件（DSH 主机端插件），ESM，Node >= 20。
- `ibm-lab-literature/`：文献子插件，运行时从 `dsh-lab-agent/*` 导入母包能力；母包是 private 包，不在 npm 上。
- `release/`：发布说明与随包扩展 zip；`*.tgz`、更新目录与校验文件由发布工作流在云端生成，不入库。
- 分支流程：需求开新分支，验收关闭后再合并到 `main`；发布走 USTC GitLab，不在本仓库打 Release。

## 本地校验

```bash
cd dsh-lab-agent
npm install --legacy-peer-deps
npm run check:client
npm run check:setup
npm test
```

```bash
cd ibm-lab-literature
npm install --legacy-peer-deps
npm install --no-save ../dsh-lab-agent
npm run check:client
npm test
```

## 发布

- 推送 tag `v<母插件版本>-tokenworks` 触发 `.github/workflows/release.yml`：Windows 上构建、检查、测试、打包，再发布到科大 GitLab 与 GitHub；`workflow_dispatch` 默认只构建并上传 artifact。
- 更新目录、校验文件与 Release 正文由 `.github/release/build-assets.mjs` 生成，发布说明取自 `release/发布说明.md` 对应版本小节。
- 母包预置载荷（`python/wheels`、`python/vcrt`、`client/assets/*-standalone`）不入库，由发布工作流从上一版本 tgz 恢复，并用 requirements/pnpm lock 指纹校验；指纹变化时必须先重新生成载荷。
- 仓库变量 `SKIP_GITLAB_MOTHER_UPLOAD=true` 时跳过母包上传到科大 GitLab（目录仍保留 ustc 源），用于国内上传带宽不足时先发 GitHub，事后补传。
- 工作流依赖仓库 secrets：`GITLAB_TOKEN`（项目 10060，`api` + `write_repository`）与 `RELEASE_GITHUB_TOKEN`（产物仓库 contents 写权限）。

## Code Review Rules

- 只报告会导致错误、回归、安全问题或数据损坏的缺陷，默认关注 P0/P1，不评论纯风格偏好。
- `client/index.js` 是 `client/src` 的构建产物：源码改动必须同步重建，不能出现两者不一致。
- 跨包契约：`ibm-lab-literature` 引用的 `dsh-lab-agent/*` 导出路径必须仍然存在且签名兼容。
- 更新与发布链路：`src/mother-update/` 的签名校验、SHA256、版本号与 catalog 一致性不能被绕过或削弱。
- 安全：检查 `exec`/`spawn` 的命令拼接注入、zip 解包路径穿越、密钥或令牌泄露、网络请求缺少超时与失败处理。
- 兼容性：保持 ESM 与 Node >= 20；涉及 Windows 路径（盘符、`\`、`.cmd`）的分支不能被破坏。
- 测试：新增行为应有 `node:test` 覆盖；不允许通过删除或跳过测试来让 CI 通过。
- 依赖：不新增运行时依赖，除非现有依赖确实无法完成需求。
