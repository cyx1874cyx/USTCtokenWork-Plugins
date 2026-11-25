/** 读取文件为 base64（不带 data: 前缀），与母包上传接口的编码约定一致。 */
export function fileToBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error(`无法读取文件：${file?.name ?? "未命名"}`));
		reader.onload = () => {
			const value = String(reader.result ?? "");
			const comma = value.indexOf(",");
			if (comma < 0) reject(new Error(`无法编码文件：${file?.name ?? "未命名"}`));
			else resolve(value.slice(comma + 1));
		};
		reader.readAsDataURL(file);
	});
}

