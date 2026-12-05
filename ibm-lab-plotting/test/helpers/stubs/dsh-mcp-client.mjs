export function apply() {
	return undefined;
}

export const Config = {
	"~standard": {
		validate(value) {
			return { value, issues: undefined };
		}
	}
};
