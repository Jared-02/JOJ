import { cache } from "react";
import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";

const tasksDirectory = path.join(process.cwd(), "content", "tasks");

export const codeLanguageSchema = z.enum(["c", "cpp", "java", "python"]);

const taskCaseSchema = z.object({
  name: z.string().min(1),
  input: z.string(),
  output: z.string(),
});

const starterCodeSchema = z.object({
  c: z.string().optional(),
  cpp: z.string().optional(),
  java: z.string().optional(),
  python: z.string().optional(),
});

const githubCodeExecutionSchema = z.object({
  requireSingleChangedFile: z.boolean().default(true),
  inferLanguageFromExtension: z.boolean().default(true),
  hashInputTemplate: z.string().min(1),
  expectedOutputTransform: z.enum(["sha256_hex"]).default("sha256_hex"),
  stdin: z.string().default(""),
  timeLimitSeconds: z.number().positive().default(2),
  memoryLimitKb: z.number().int().positive().default(131072),
});

const taskBaseSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  requirements: z.array(z.string()).default([]),
  difficulty: z.enum(["starter", "standard", "challenge"]).default("starter"),
  tags: z.array(z.string()).default([]),
  badgeLabel: z.string().optional(),
  order: z.number().int().default(100),
});

const githubTaskSchema = taskBaseSchema.extend({
  type: z.literal("github_check"),
  inputType: z.literal("github_url").default("github_url"),
  inputPlaceholder: z.string().default("https://github.com/username/repo/commit/abc123"),
  config: z.object({
    requiredSignature: z.boolean().default(true),
    rejectGithubWebSignatures: z.boolean().default(true),
    emailPattern: z.string().min(1),
    messageTemplate: z.string().optional(),
    messagePattern: z.string().optional(),
    requireAuthorMatch: z.boolean().default(true),
    requireRepoVisibility: z.enum(["public", "any"]).default("public"),
    requireCodeChange: z.boolean().default(true),
    codeChangePattern: z.string().optional(),
    codeChangeExecution: githubCodeExecutionSchema.optional(),
  }),
});

const codeTaskSchema = taskBaseSchema.extend({
  type: z.literal("code"),
  inputType: z.literal("source_code").default("source_code"),
  config: z
    .object({
      defaultLanguage: codeLanguageSchema,
      languages: z.array(codeLanguageSchema).min(1),
      starterCode: starterCodeSchema,
      visibleCases: z.array(taskCaseSchema).min(1),
      hiddenCases: z.array(taskCaseSchema).min(1),
      timeLimitSeconds: z.number().positive().default(2),
      memoryLimitKb: z.number().int().positive().default(131072),
    })
    .superRefine((value, ctx) => {
      if (!value.languages.includes(value.defaultLanguage)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "defaultLanguage must also appear in languages",
          path: ["defaultLanguage"],
        });
      }

      for (const language of value.languages) {
        if (!value.starterCode[language]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `starterCode missing for ${language}`,
            path: ["starterCode", language],
          });
        }
      }
    }),
});

export const taskDefinitionSchema = z.discriminatedUnion("type", [
  githubTaskSchema,
  codeTaskSchema,
]);

export type CodeLanguage = z.infer<typeof codeLanguageSchema>;
export type TaskCase = z.infer<typeof taskCaseSchema>;
export type GithubTaskDefinition = z.infer<typeof githubTaskSchema>;
export type CodeTaskDefinition = z.infer<typeof codeTaskSchema>;
export type TaskDefinition = z.infer<typeof taskDefinitionSchema>;

export type PublicTaskSummary = Pick<
  TaskDefinition,
  "id" | "title" | "description" | "type" | "difficulty" | "tags" | "badgeLabel"
>;

export type PublicTaskDetail = PublicTaskSummary & {
  requirements: string[];
  markdown: string;
  inputType: TaskDefinition["inputType"];
  inputPlaceholder?: string;
  code:
    | {
        languages: CodeLanguage[];
        defaultLanguage: CodeLanguage;
        starterCode: Partial<Record<CodeLanguage, string>>;
        visibleCases: TaskCase[];
      }
    | null;
  github:
    | {
        inputPlaceholder: string;
      }
    | null;
};

export const codeLanguageLabels: Record<CodeLanguage, string> = {
  c: "C",
  cpp: "C++17",
  java: "Java 17",
  python: "Python 3",
};

async function readTaskFile(fileName: string) {
  const filePath = path.join(tasksDirectory, fileName);
  const fileContent = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(fileContent);
  return taskDefinitionSchema.parse(parsed);
}

async function readTaskMarkdown(taskId: string) {
  const markdownPath = path.join(tasksDirectory, `${taskId}.md`);

  try {
    return await fs.readFile(markdownPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }

    throw error;
  }
}

export const getAllTasks = cache(async () => {
  const entries = await fs.readdir(tasksDirectory);
  const taskFiles = entries.filter((entry) => entry.endsWith(".json"));
  const tasks = await Promise.all(taskFiles.map((taskFile) => readTaskFile(taskFile)));

  return tasks.sort((left, right) => left.order - right.order || left.title.localeCompare(right.title));
});

export const getTaskById = cache(async (taskId: string) => {
  const allTasks = await getAllTasks();
  return allTasks.find((task) => task.id === taskId) ?? null;
});

export const getTaskMarkdown = cache(async (taskId: string) => readTaskMarkdown(taskId));

export function toPublicTaskSummary(task: TaskDefinition): PublicTaskSummary {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    type: task.type,
    difficulty: task.difficulty,
    tags: task.tags,
    badgeLabel: task.badgeLabel,
  };
}

export async function getPublicTaskDetail(taskId: string): Promise<PublicTaskDetail | null> {
  const task = await getTaskById(taskId);

  if (!task) {
    return null;
  }

  const markdown = await getTaskMarkdown(taskId);

  if (task.type === "github_check") {
    return {
      ...toPublicTaskSummary(task),
      requirements: task.requirements,
      markdown,
      inputType: task.inputType,
      inputPlaceholder: task.inputPlaceholder,
      github: {
        inputPlaceholder: task.inputPlaceholder,
      },
      code: null,
    };
  }

  return {
    ...toPublicTaskSummary(task),
    requirements: task.requirements,
    markdown,
    inputType: task.inputType,
    github: null,
    code: {
      languages: task.config.languages,
      defaultLanguage: task.config.defaultLanguage,
      starterCode: task.config.starterCode,
      visibleCases: task.config.visibleCases,
    },
  };
}
