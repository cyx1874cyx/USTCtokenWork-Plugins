// 「课题概览」开始页的横幅是一整张图片：里面的三个胶囊只是画面元素，不可点击。
const BANNER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="230" viewBox="0 0 1040 230">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1fcf7"/><stop offset=".55" stop-color="#e3f8ef"/><stop offset="1" stop-color="#d5f2e6"/></linearGradient>
<linearGradient id="folder" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fe0c4"/><stop offset="1" stop-color="#14b8a6"/></linearGradient>
<linearGradient id="lid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b7f0df"/><stop offset="1" stop-color="#5fd3b4"/></linearGradient>
<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#0e766e" flood-opacity=".16"/></filter>
</defs>
<rect width="1040" height="230" rx="16" fill="url(#bg)"/>
<circle cx="986" cy="18" r="92" fill="#ffffff" opacity=".32"/>
<circle cx="640" cy="210" r="70" fill="#ffffff" opacity=".22"/>
<rect x="40" y="37" width="4" height="22" rx="2" fill="#0f766e"/>
<text x="54" y="55" font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif" font-size="15" font-weight="600" fill="#0f766e">欢迎使用 iBM Lab</text>
<text x="40" y="113" font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif" font-size="34" font-weight="700" fill="#0b3b33">让科研工作，有条不紊</text>
<text x="40" y="145" font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif" font-size="15" fill="#4b6b62">以课题为中心，统一组织研究资料与核心记忆，按需添加科研工具。</text>
<g font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif" font-size="14" fill="#173f37">
<g filter="url(#shadow)"><rect x="40" y="166" width="110" height="36" rx="18" fill="#ffffff" opacity=".92"/></g>
<rect x="54" y="175" width="18" height="14" rx="2" fill="none" stroke="#0f766e" stroke-width="1.5"/><path d="M54 178h7l2 2h9" fill="none" stroke="#0f766e" stroke-width="1.5"/>
<text x="80" y="189" font-weight="500">课题空间</text>
<g filter="url(#shadow)"><rect x="162" y="166" width="110" height="36" rx="18" fill="#ffffff" opacity=".92"/></g>
<path d="M174 181l9-4 9 4-9 4-9-4Zm0 6l9 4 9-4M174 193l9 4 9-4" fill="none" stroke="#0f766e" stroke-width="1.5" stroke-linejoin="round"/>
<text x="202" y="189" font-weight="500">核心记忆</text>
<g filter="url(#shadow)"><rect x="284" y="166" width="110" height="36" rx="18" fill="#ffffff" opacity=".92"/></g>
<path d="M300 176h4v4h-4zM300 186h4v4h-4zM310 176h4v4h-4zM310 181h4v4h-4zM305 181h4v4h-4z" fill="#0f766e"/>
<text x="324" y="189" font-weight="500">按需扩展</text>
</g>
<g transform="translate(690 46)" filter="url(#shadow)">
<path d="M4 34h54a8 8 0 0 1 8 8v66a10 10 0 0 1-10 10H10a10 10 0 0 1-10-10V34a8 8 0 0 1 8-8Z" fill="url(#folder)"/>
<path d="M4 34h50a8 8 0 0 1 8 8v10H4Z" fill="#0e9f8d" opacity=".45"/>
<path d="M14 52h142a10 10 0 0 1 10 10v42a12 12 0 0 1-12 12H14a12 12 0 0 1-12-12V62a10 10 0 0 1 12-10Z" fill="url(#lid)"/>
<path d="M60 74h32l-2 10h12l-26 26 6-18H66Z" fill="#ffffff" opacity=".96"/>
<path d="M75 74v-10h6v10" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
<path d="M73 92h12M72 100h14" stroke="#0f766e" stroke-width="2" stroke-linecap="round" opacity=".55"/>
</g>
<g fill="none" stroke="#3fbfa5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
<path d="M860 92c20 0 24-20 44-20h18"/>
<path d="M860 116h80"/>
<path d="M860 140c20 0 24 20 44 20h18"/>
</g>
<g font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif">
<g filter="url(#shadow)"><rect x="922" y="48" width="86" height="52" rx="10" fill="#ffffff"/></g>
<rect x="936" y="62" width="30" height="3" rx="1.5" fill="#8adcc7"/><rect x="936" y="70" width="54" height="3" rx="1.5" fill="#c6ede2"/><rect x="936" y="78" width="44" height="3" rx="1.5" fill="#c6ede2"/><rect x="936" y="86" width="50" height="3" rx="1.5" fill="#c6ede2"/>
<g filter="url(#shadow)"><rect x="922" y="112" width="86" height="52" rx="10" fill="#ffffff"/></g>
<path d="M942 148l10-12 8 7 6-9 8 14" fill="none" stroke="#14b8a6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
<g filter="url(#shadow)"><rect x="922" y="176" width="86" height="34" rx="10" fill="#ffffff"/></g>
<rect x="938" y="190" width="6" height="10" rx="2" fill="#14b8a6"/><rect x="950" y="185" width="6" height="15" rx="2" fill="#5fd3b4"/><rect x="962" y="181" width="6" height="19" rx="2" fill="#14b8a6"/><rect x="974" y="188" width="6" height="12" rx="2" fill="#8adcc7"/>
</g>
</svg>`;

export const OVERVIEW_BANNER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(BANNER_SVG)}`;