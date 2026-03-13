import type { GithubTaskDefinition } from "@/lib/tasks";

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

function applyMessageTemplate(template: string, username: string, date: string) {
  return template.replaceAll("{{username}}", username).replaceAll("{{date}}", date);
}

function isLikelyLocalSignature(commit: any) {
  const signature = commit.commit?.verification?.signature ?? "";
  const committerLogin = commit.committer?.login ?? "";
  const committerName = commit.commit?.committer?.name ?? "";

  if (!signature) {
    return false;
  }

  return !/github/i.test(signature) && committerLogin !== "web-flow" && committerName !== "GitHub";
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
  task: GithubTaskDefinition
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

    const commit = await commitResponse.json();
    const commitDate =
      commit.commit?.author?.date?.slice(0, 10) ?? commit.commit?.committer?.date?.slice(0, 10) ?? "";
    const authorLogin = commit.author?.login ?? commit.committer?.login ?? null;
    const email = commit.commit?.author?.email ?? "";
    const message = commit.commit?.message ?? "";
    const changedFiles = Array.isArray(commit.files)
      ? commit.files.map((file: { filename: string }) => file.filename)
      : [];
    const diffText = Array.isArray(commit.files)
      ? commit.files
          .map((file: { filename: string; patch?: string }) => `${file.filename}\n${file.patch ?? ""}`)
          .join("\n")
      : "";

    let isPublicRepo = true;
    if (task.config.requireRepoVisibility === "public") {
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
      ? message.trim() === applyMessageTemplate(task.config.messageTemplate, username, commitDate)
      : task.config.messagePattern
        ? new RegExp(task.config.messagePattern).test(message.trim())
        : true;
    const visibilityValid = task.config.requireRepoVisibility !== "public" || isPublicRepo;
    const codeChangeValid = !task.config.requireCodeChange
      ? true
      : changedFiles.length > 0 &&
        (!task.config.codeChangePattern || new RegExp(task.config.codeChangePattern, "i").test(diffText));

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
      {
        key: "codeChange",
        label: "代码变更",
        passed: codeChangeValid,
        detail: codeChangeValid
          ? `检测到 ${changedFiles.length} 个变更文件。`
          : "没有检测到与 sha256 计算相关的代码变更。",
      },
    ];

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
            changedFiles,
            verifiedAt: new Date().toISOString(),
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
