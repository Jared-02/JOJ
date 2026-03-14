import { submitJudge0, waitForJudge0Result, type Judge0Submission } from "@/lib/judge0";
import type { CodeLanguage, GithubTaskDefinition } from "@/lib/tasks";
import { createHash } from "node:crypto";

type GithubCheck = {
  key:
    | "signature"
    | "localSignature"
    | "author"
    | "email"
    | "message"
    | "visibility"
    | "codeChange";
  label: string;
  passed: boolean;
  detail: string;
};

type GithubCommitFile = {
  filename: string;
  patch?: string;
};

type GithubCommitPayload = {
  commit?: {
    author?: {
      email?: string;
      date?: string;
    };
    committer?: {
      date?: string;
      name?: string;
    };
    message?: string;
    verification?: {
      verified?: boolean;
      reason?: string;
      signature?: string;
    };
  };
  author?: {
    login?: string;
  } | null;
  committer?: {
    login?: string;
  } | null;
  files?: GithubCommitFile[];
};

type CodeChangeExecutionProof = {
  executedFile: string;
  executedLanguage: CodeLanguage;
  executionStdout: string | null;
  expectedOutput: string;
};

export type GithubValidationResult = {
  success: boolean;
  details: {
    kind: "github_check";
    checks: GithubCheck[];
    commit?: {
      sha: string;
      url: string;
      repo: string;
      message: string;
    };
  };
  errorMessage?: string;
  proofData?: {
    commitSha: string;
    commitUrl: string;
    repoFullName: string;
    authorLogin: string | null;
    email: string;
    message: string;
    changedFiles: string[];
    verifiedAt: string;
    executedFile?: string;
    executedLanguage?: CodeLanguage;
    executionStdout?: string | null;
    expectedOutput?: string;
  };
};

function buildHeaders() {
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (process.env.GITHUB_API_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_API_TOKEN}`;
  }

  return headers;
}

function parseCommitUrl(commitUrl: string) {
  try {
    const parsedUrl = new URL(commitUrl);
    const segments = parsedUrl.pathname.split("/").filter(Boolean);

    if (parsedUrl.hostname !== "github.com" || segments.length < 4 || segments[2] !== "commit") {
      return null;
    }

    const [owner, repo, , sha] = segments;

    if (!owner || !repo || !sha) {
      return null;
    }

    return { owner, repo, sha };
  } catch {
    return null;
  }
}

function applyTemplate(template: string, username: string, date: string) {
  return template.replaceAll("{{username}}", username).replaceAll("{{date}}", date);
}

function isLikelyLocalSignature(commit: GithubCommitPayload) {
  const signature = commit.commit?.verification?.signature ?? "";
  const committerLogin = commit.committer?.login ?? "";
  const committerName = commit.commit?.committer?.name ?? "";

  if (!signature) {
    return false;
  }

  return !/github/i.test(signature) && committerLogin !== "web-flow" && committerName !== "GitHub";
}

function inferLanguageFromFilename(filename: string): CodeLanguage | null {
  const lowerName = filename.toLowerCase();

  if (lowerName.endsWith(".py")) {
    return "python";
  }

  if (lowerName.endsWith(".cpp") || lowerName.endsWith(".cc") || lowerName.endsWith(".cxx")) {
    return "cpp";
  }

  if (lowerName.endsWith(".java")) {
    return "java";
  }

  if (lowerName.endsWith(".c")) {
    return "c";
  }

  return null;
}

function normalizeOutput(value: string | null | undefined) {
  return (value ?? "").replace(/\r\n/g, "\n").trimEnd();
}

async function fetchChangedFileSource(owner: string, repo: string, sha: string, fileName: string) {
  const encodedPath = fileName.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(sha)}`,
    {
      headers: {
        ...buildHeaders(),
        Accept: "application/vnd.github.raw",
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(`无法拉取变更文件 ${fileName}，GitHub 返回 ${response.status} ${response.statusText}`);
  }

  return response.text();
}

function buildExpectedOutput(task: GithubTaskDefinition, username: string, commitDate: string) {
  const executionConfig = task.config.codeChangeExecution;

  if (!executionConfig) {
    return "";
  }

  const hashInput = applyTemplate(executionConfig.hashInputTemplate, username, commitDate);

  switch (executionConfig.expectedOutputTransform) {
    case "sha256_hex":
      return createHash("sha256").update(hashInput).digest("hex");
    default:
      return "";
  }
}

function buildSeedboxDiagnostic(result: Judge0Submission) {
  const rawMessage = result.compile_output ?? result.stderr ?? result.message;
  const detail = normalizeOutput(rawMessage);

  if (!detail) {
    return "";
  }

  return `；${detail.slice(0, 200)}`;
}

async function runCodeChangeExecutionCheck({
  task,
  owner,
  repo,
  sha,
  username,
  commitDate,
  changedFiles,
  onProgress,
}: {
  task: GithubTaskDefinition;
  owner: string;
  repo: string;
  sha: string;
  username: string;
  commitDate: string;
  changedFiles: GithubCommitFile[];
  onProgress?: (message: string) => void | Promise<void>;
}): Promise<{
  check: GithubCheck;
  proof?: CodeChangeExecutionProof;
}> {
  const executionConfig = task.config.codeChangeExecution;

  if (!executionConfig) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: "任务没有配置 seedbox 代码执行校验。",
      },
    };
  }

  if (changedFiles.length === 0) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: "没有检测到任何变更文件。",
      },
    };
  }

  if (executionConfig.requireSingleChangedFile && changedFiles.length !== 1) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: `seedbox 校验要求本次 commit 只修改 1 个文件，当前检测到 ${changedFiles.length} 个。`,
      },
    };
  }

  if (changedFiles.length !== 1) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: "当前代码执行校验只支持单文件提交。",
      },
    };
  }

  if (!executionConfig.inferLanguageFromExtension) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: "当前任务未启用后缀自动推断语言，无法选择 seedbox 运行环境。",
      },
    };
  }

  const [changedFile] = changedFiles;
  const language = inferLanguageFromFilename(changedFile.filename);

  if (!language) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: `无法根据文件后缀识别 ${changedFile.filename} 的运行环境，仅支持 .py、.c、.cpp/.cc/.cxx、.java。`,
      },
    };
  }

  let sourceCode: string;

  try {
    await onProgress?.(`正在拉取变更文件 ${changedFile.filename}...`);
    sourceCode = await fetchChangedFileSource(owner, repo, sha, changedFile.filename);
  } catch (error) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: error instanceof Error ? error.message : "无法拉取变更文件源码。",
      },
    };
  }

  const expectedOutput = buildExpectedOutput(task, username, commitDate);

  try {
    await onProgress?.(`已识别 ${changedFile.filename} 为 ${language}，正在提交到 Judge0 seedbox...`);
    const token = await submitJudge0({
      sourceCode,
      language,
      stdin: executionConfig.stdin,
      timeLimitSeconds: executionConfig.timeLimitSeconds,
      memoryLimitKb: executionConfig.memoryLimitKb,
    });
    const result = await waitForJudge0Result(token, {
      onStatusChange: async (status) => {
        await onProgress?.(`${changedFile.filename}：Judge0 ${status.description}`);
      },
    });

    if (result.status.id !== 3) {
      return {
        check: {
          key: "codeChange",
          label: "代码变更",
          passed: false,
          detail: `已将 ${changedFile.filename} 投递到 seedbox，但执行状态为 ${result.status.description}${buildSeedboxDiagnostic(result)}。`,
        },
      };
    }

    const actualOutput = normalizeOutput(result.stdout);

    if (actualOutput !== expectedOutput) {
      return {
        check: {
          key: "codeChange",
          label: "代码变更",
          passed: false,
          detail: `已执行 ${changedFile.filename}，但标准输出为 ${JSON.stringify(actualOutput || "<empty>")}，预期为 ${expectedOutput}。`,
        },
      };
    }

    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: true,
        detail: `已在 seedbox 执行 ${changedFile.filename}（${language}），输出与预期 SHA256 结果一致。`,
      },
      proof: {
        executedFile: changedFile.filename,
        executedLanguage: language,
        executionStdout: result.stdout,
        expectedOutput,
      },
    };
  } catch (error) {
    return {
      check: {
        key: "codeChange",
        label: "代码变更",
        passed: false,
        detail: error instanceof Error ? error.message : "seedbox 代码执行校验失败。",
      },
    };
  }
}

function buildFailureMessage(checks: GithubCheck[]) {
  const failedChecks = checks.filter((check) => !check.passed);

  if (failedChecks.length === 0) {
    return undefined;
  }

  return failedChecks.map((check) => `${check.label}: ${check.detail}`).join("；");
}

export async function validateGithubCommit(
  commitUrl: string,
  username: string,
  task: GithubTaskDefinition,
  onProgress?: (message: string) => void | Promise<void>
): Promise<GithubValidationResult> {
  const parsed = parseCommitUrl(commitUrl.trim());

  if (!parsed) {
    return {
      success: false,
      details: {
        kind: "github_check",
        checks: [
          {
            key: "signature",
            label: "提交链接",
            passed: false,
            detail: "请输入标准 GitHub commit URL，例如 https://github.com/name/repo/commit/<sha>",
          },
        ],
      },
      errorMessage: "提交链接格式不正确",
    };
  }

  const { owner, repo, sha } = parsed;
  const commitApiUrl = `https://api.github.com/repos/${owner}/${repo}/commits/${sha}`;

  try {
    await onProgress?.("正在从 GitHub 读取 commit 详情...");
    const commitResponse = await fetch(commitApiUrl, {
      headers: buildHeaders(),
      cache: "no-store",
    });

    if (!commitResponse.ok) {
      return {
        success: false,
        details: {
          kind: "github_check",
          checks: [
            {
              key: "signature",
              label: "GitHub API",
              passed: false,
              detail: `无法读取该 commit，GitHub 返回 ${commitResponse.status} ${commitResponse.statusText}`,
            },
          ],
        },
        errorMessage: "无法从 GitHub 读取 commit 详情",
      };
    }

    const commit = (await commitResponse.json()) as GithubCommitPayload;
    const commitDate =
      commit.commit?.author?.date?.slice(0, 10) ?? commit.commit?.committer?.date?.slice(0, 10) ?? "";
    const authorLogin = commit.author?.login ?? commit.committer?.login ?? null;
    const email = commit.commit?.author?.email ?? "";
    const message = commit.commit?.message ?? "";
    const changedFiles = Array.isArray(commit.files) ? commit.files.filter((file) => Boolean(file.filename)) : [];
    const changedFileNames = changedFiles.map((file) => file.filename);
    const diffText = changedFiles.map((file) => `${file.filename}\n${file.patch ?? ""}`).join("\n");

    let isPublicRepo = true;
    if (task.config.requireRepoVisibility === "public") {
      await onProgress?.("正在检查仓库公开可见性...");
      const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: buildHeaders(),
        cache: "no-store",
      });

      if (repoResponse.ok) {
        const repoPayload = await repoResponse.json();
        isPublicRepo = repoPayload.private !== true;
      } else {
        isPublicRepo = false;
      }
    }

    const signatureValid =
      !task.config.requiredSignature ||
      (commit.commit?.verification?.verified === true && commit.commit?.verification?.reason === "valid");
    const localSignatureValid =
      !task.config.rejectGithubWebSignatures || (signatureValid && isLikelyLocalSignature(commit));
    const authorValid =
      !task.config.requireAuthorMatch ||
      authorLogin === username ||
      commit.author?.login === username ||
      commit.committer?.login === username;
    const emailValid = new RegExp(task.config.emailPattern).test(email);
    const messageValid = task.config.messageTemplate
      ? message.trim() === applyTemplate(task.config.messageTemplate, username, commitDate)
      : task.config.messagePattern
        ? new RegExp(task.config.messagePattern).test(message.trim())
        : true;
    const visibilityValid = task.config.requireRepoVisibility !== "public" || isPublicRepo;

    await onProgress?.("GitHub 元数据校验完成，正在汇总结果...");

    const checks: GithubCheck[] = [
      {
        key: "signature",
        label: "Verified 签名",
        passed: signatureValid,
        detail: signatureValid
          ? "GitHub API 已确认该 commit 为有效签名。"
          : "commit 没有有效的 Verified 签名。",
      },
      {
        key: "localSignature",
        label: "本地签名来源",
        passed: localSignatureValid,
        detail: localSignatureValid
          ? "签名看起来来自本地 key，而不是 GitHub Web Flow。"
          : "签名来源不满足要求，请使用本地 GPG/SSH key 提交。",
      },
      {
        key: "author",
        label: "账号归属",
        passed: authorValid,
        detail: authorValid
          ? `检测到提交归属用户 ${authorLogin ?? username}。`
          : `当前登录用户为 ${username}，但 commit 归属为 ${authorLogin ?? "未知"}。`,
      },
      {
        key: "email",
        label: "隐私邮箱",
        passed: emailValid,
        detail: emailValid ? `author email 为 ${email}。` : `author email ${email || "为空"} 不符合要求。`,
      },
      {
        key: "message",
        label: "提交信息",
        passed: messageValid,
        detail: messageValid
          ? `commit message 为 ${message.trim()}。`
          : `当前 message 为 ${message.trim() || "空"}，未通过模板校验。`,
      },
      {
        key: "visibility",
        label: "仓库可见性",
        passed: visibilityValid,
        detail: visibilityValid ? "仓库为公开可访问状态。" : "仓库不是公开仓库，平台无法公开验证。",
      },
    ];

    let executionProof: CodeChangeExecutionProof | undefined;

    if (task.config.requireCodeChange && checks.every((check) => check.passed)) {
      if (task.config.codeChangeExecution) {
        await onProgress?.("前置规则通过，开始执行 seedbox 代码校验...");
        const executionCheck = await runCodeChangeExecutionCheck({
          task,
          owner,
          repo,
          sha,
          username,
          commitDate,
          changedFiles,
          onProgress,
        });

        checks.push(executionCheck.check);
        executionProof = executionCheck.proof;
      } else {
        const codeChangeValid =
          changedFileNames.length > 0 &&
          (!task.config.codeChangePattern || new RegExp(task.config.codeChangePattern, "i").test(diffText));

        checks.push({
          key: "codeChange",
          label: "代码变更",
          passed: codeChangeValid,
          detail: codeChangeValid
            ? `检测到 ${changedFileNames.length} 个变更文件。`
            : "没有检测到满足要求的代码变更。",
        });
      }
    }

    const success = checks.every((check) => check.passed);

    return {
      success,
      details: {
        kind: "github_check",
        checks,
        commit: {
          sha,
          url: commitUrl,
          repo: `${owner}/${repo}`,
          message,
        },
      },
      errorMessage: buildFailureMessage(checks),
      proofData: success
        ? {
            commitSha: sha,
            commitUrl,
            repoFullName: `${owner}/${repo}`,
            authorLogin,
            email,
            message,
            changedFiles: changedFileNames,
            verifiedAt: new Date().toISOString(),
            executedFile: executionProof?.executedFile,
            executedLanguage: executionProof?.executedLanguage,
            executionStdout: executionProof?.executionStdout,
            expectedOutput: executionProof?.expectedOutput,
          }
        : undefined,
    };
  } catch (error) {
    return {
      success: false,
      details: {
        kind: "github_check",
        checks: [
          {
            key: "signature",
            label: "GitHub API",
            passed: false,
            detail: error instanceof Error ? error.message : "未知错误",
          },
        ],
      },
      errorMessage: error instanceof Error ? error.message : "GitHub 校验失败",
    };
  }
}
