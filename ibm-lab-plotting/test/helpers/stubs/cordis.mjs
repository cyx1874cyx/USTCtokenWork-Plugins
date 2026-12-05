export class Service {
	static init = Symbol.for("ibm-lab.test.cordis.service.init");

	constructor(ctx, name, immediate = false) {
		this.ctx = ctx;
		this.name = name;
		this.immediate = immediate;
	}
}

export default { Service };
