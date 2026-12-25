import { z } from "zod";

export const QUESTION_TYPES = {
  mcq: "Multiple choice",
  fill: "Fill in the blanks",
  truefalse: "True or false",
  match: "Match the following",
  assertion: "Assertion and reason",
  short: "Short answer",
  long: "Long answer",
  problem: "Problem / numerical",
  case: "Case or passage based",
  program: "Program / code",
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;
const typeKeys = Object.keys(QUESTION_TYPES) as [QuestionType, ...QuestionType[]];

export const BLOOM = {
  K1: "Remember",
  K2: "Understand",
  K3: "Apply",
  K4: "Analyse",
  K5: "Evaluate",
  K6: "Create",
} as const;

const text = z.string().max(20_000);
const short = z.string().max(400);

const questionBase = z.object({
  id: z.string().max(64),
  text,
  type: z.enum(typeKeys).default("short"),
  options: z.array(z.string().max(2000)).max(10).default([]),
  answer: text.default(""),
  bloom: z.string().max(10).default(""),
  co: z.string().max(20).default(""),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
});
export const QuestionSchema = questionBase.extend({
  /** The "OR" half of an either/or question. */
  alt: questionBase.nullable().default(null),
});
export type BaseQuestion = z.infer<typeof questionBase>;
export type Question = z.infer<typeof QuestionSchema>;

export const SectionPatternSchema = z.object({
  name: short,
  instruction: z.string().max(1000).default(""),
  /** How many questions are printed. */
  count: z.number().int().min(1).max(100),
  /** How many of them a student must answer. */
  attempt: z.number().int().min(1).max(100),
  marks: z.number().min(0.5).max(200),
  /** Every question is "a OR b". */
  choice: z.boolean().default(false),
  types: z.array(z.enum(typeKeys)).max(10).default([]),
  bloom: z.array(z.string().max(10)).max(6).default([]),
});
export type SectionPattern = z.infer<typeof SectionPatternSchema>;

export const SectionSchema = SectionPatternSchema.extend({
  id: z.string().max(64),
  questions: z.array(QuestionSchema).max(100).default([]),
});
export type Section = z.infer<typeof SectionSchema>;

export const FormatSchema = z.object({
  id: z.string().max(64),
  name: short.min(1),
  level: z.enum(["school", "college"]),
  description: z.string().max(1000).default(""),
  duration: z.string().max(100).default(""),
  instructions: z.array(z.string().max(500)).max(20).default([]),
  showCO: z.boolean().default(false),
  showBloom: z.boolean().default(false),
  sections: z.array(SectionPatternSchema).min(1).max(20),
  builtin: z.boolean().default(false),
});
export type Format = z.infer<typeof FormatSchema>;

export const PaperSchema = z.object({
  id: z.string().max(64),
  title: short,
  level: z.enum(["school", "college"]).default("college"),
  formatName: short.default(""),
  institution: short.default(""),
  department: short.default(""),
  subject: short.default(""),
  subjectCode: short.default(""),
  classLabel: short.default(""),
  date: short.default(""),
  duration: short.default(""),
  language: short.default("English"),
  difficulty: z.enum(["easy", "balanced", "hard"]).default("balanced"),
  instructions: z.array(z.string().max(500)).max(20).default([]),
  syllabus: z.string().max(50_000).default(""),
  outcomes: z.array(z.string().max(1000)).max(20).default([]),
  notes: z.string().max(10_000).default(""),
  materialIds: z.array(z.string().max(64)).max(50).default([]),
  showCO: z.boolean().default(false),
  showBloom: z.boolean().default(false),
  sections: z.array(SectionSchema).min(1).max(20),
  createdAt: z.string().default(""),
  updatedAt: z.string().default(""),
  /** Goes up by one on every save, so two editors cannot silently overwrite each other. */
  rev: z.number().int().default(0),
});
export type Paper = z.infer<typeof PaperSchema>;
export type PaperSummary = Pick<
  Paper,
  "id" | "title" | "subject" | "classLabel" | "formatName" | "updatedAt" | "level"
> & { marks: number; written: number; needed: number };

export const BankQuestionSchema = questionBase.extend({
  subject: short.default(""),
  topic: short.default(""),
  marks: z.number().default(1),
  createdAt: z.string().default(""),
});
export type BankQuestion = z.infer<typeof BankQuestionSchema>;

export const MATERIAL_KINDS = { syllabus: "Syllabus", notes: "Notes or textbook", past: "Past question paper" } as const;
export type MaterialKind = keyof typeof MATERIAL_KINDS;
export const MaterialSchema = z.object({
  id: z.string(),
  name: short.min(1),
  kind: z.enum(["syllabus", "notes", "past"]).default("notes"),
  subject: short.default(""),
  text: z.string().max(5_000_000),
  createdAt: z.string().default(""),
});
export type Material = z.infer<typeof MaterialSchema>;
export type MaterialSummary = Omit<Material, "text"> & { chars: number };

export const LogoSchema = z.object({
  data: z.string().max(2_000_000).regex(/^data:image\/png;base64,/),
  width: z.number(),
  height: z.number(),
});
export const ProfileSchema = z.object({
  institution: short.default(""),
  department: short.default(""),
  language: short.default("English"),
  logo: LogoSchema.nullable().default(null),
});
export type Profile = z.infer<typeof ProfileSchema>;

/** What the browser may know about AI settings. The key itself never leaves the server. */
export type ProviderState = { hasKey: boolean; keyHint: string; baseUrl: string; model: string };
export type PublicSettings = {
  profile: Profile;
  activeProvider: string;
  providers: Record<string, ProviderState>;
  mcp: { token: string; command: string; args: string[]; env: Record<string, string>; docker: boolean };
  dataDir: string;
  demo: boolean;
};

export const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
