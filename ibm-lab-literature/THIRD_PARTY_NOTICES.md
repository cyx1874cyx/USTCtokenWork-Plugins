# 第三方组件声明

本包（`@ibm-lab/literature`）以 MIT 许可发布，许可证全文见 `LICENSE`。以下第三方组件随本包分发，其许可证适用于对应文件。

| 组件 | 版本 | 许可证 | 位置 | 许可证全文 |
| --- | --- | --- | --- | --- |
| PDF.js（pdfjs-dist） | 5.4.624 | Apache-2.0 | `client/index.js`（阅读器内置主线程与 worker 代码） | `LICENSE.pdfjs` |

说明：

- PDF.js 版权归 Mozilla Foundation，项目主页 <https://github.com/mozilla/pdf.js>；`client/index.js` 内亦保留其文件头许可证声明。
- 客户端 bundle 中的 React、ReactDOM、`@deepseek-ai/dsh-client-ui-primitives` 与 `dsh-lab-agent/client-sdk` 由宿主或母插件提供，不随本包分发。
- 服务端代码仅使用 Node.js 内置模块与母插件公开导出面，不携带其它第三方源码。
