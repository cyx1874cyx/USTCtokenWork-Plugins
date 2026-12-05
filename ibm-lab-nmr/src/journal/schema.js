import { z } from "zod";

/** 已登记的峰表条目；格式化前只保留真实登记值。 */
export const journalPeakSchema = z.object({
	shiftPpm: z.number().finite().min(-50).max(400),
	multiplicity: z.string().trim().min(1).max(24).optional(),
	jHz: z.array(z.number().finite().min(0).max(1000)).max(4).optional(),
	integral: z.number().finite().positive().max(1000).optional(),
	label: z.string().trim().min(1).max(80).optional()
});

export const journalDataSchema = z.object({
	nucleus: z.enum(["1H", "13C"]).optional(),
	solvent: z.string().trim().min(1).max(80).optional(),
	frequencyMHz: z.number().finite().min(1).max(2000).optional(),
	peaks: z.array(journalPeakSchema).min(1).max(500),
	source: z.enum(["measured", "simulation", "manual"]).default("measured"),
	updatedAt: z.string().trim().min(1)
});
