export function createUserMessage(message) {
	return { ...message, type: "user" };
}
