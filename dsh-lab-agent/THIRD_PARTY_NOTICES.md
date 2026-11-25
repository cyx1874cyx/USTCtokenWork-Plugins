# 第三方组件声明

本包（`dsh-lab-agent`）以 MIT 许可发布，许可证全文见 `LICENSE`。以下第三方组件随本包分发，其许可证适用于对应文件。

| 组件 | 版本 | 许可证 | 位置 | 许可证全文 |
| --- | --- | --- | --- | --- |
| nature-skills | 随包快照 | Apache-2.0 | `vendor/nature-skills/` | `vendor/nature-skills/LICENSE` |
| PDF.js（pdfjs-dist） | 随包快照 | Apache-2.0 | `client/assets/pdf-viewer-standalone/`、`lib/rag/pdf.mjs`、`lib/rag/pdf.worker.mjs` | `lib/rag/LICENSE.pdfjs` |
| DSH-RAG core | 0.2.1 | MIT | `lib/rag/core.mjs` | `lib/rag/LICENSE.dsh-rag` |
| fflate | 0.8.3 | MIT | `lib/rag/` | `lib/rag/LICENSE.fflate` |
| geometry | 随包快照 | MIT | `lib/rag/geometry.cjs` | `lib/rag/LICENSE.geometry` |
| Microsoft Visual C++ 运行库 | 14.44.35112 | Microsoft 可再发行代码条款 | `python/vcrt/x64/` | `python/vcrt/README.txt` |

说明：

- nature-skills 来自 <https://github.com/Yuan1z0825/nature-skills>，按 Apache-2.0 整体随包分发；其内部技能（含 nature-downloader、nature-paper-to-patent、nature-academic-search 等）均处于该仓库同一许可证之下。
- PDF.js 版权归 Mozilla Foundation，项目主页 <https://github.com/mozilla/pdf.js>。
- 运行时依赖（`fast-xml-parser`、`js-yaml`、`jszip`、`zod`）由包管理器安装，不并入本包源码；其许可证随各自安装目录提供。
- 客户端 bundle 中的 React、ReactDOM 与 `@deepseek-ai/*` 由宿主提供，不随本包分发。

Windows x64 的 Python 离线依赖随 python/wheels/win-AMD64-cp312/ 分发。每个 wheel 保留原发行包的元数据、许可和第三方声明。
