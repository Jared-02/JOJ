export type GithubCheck = {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type GithubDetails = {
  kind: "github_check";
  checks: GithubCheck[];
  commit?: {
    sha: string;
    url: string;
    repo: string;
    message: string;
  };
};

export type CodeCase = {
  name: string;
  visibility: "visible" | "hidden";
  passed: boolean;
  status: string;
  time: string | null;
  memory: number | null;
};

export type CodeDetails = {
  kind: "code";
  language: string;
  passedCount: number;
  totalCount: number;
  cases: CodeCase[];
  failedCase?: {
    name: string;
    visibility: "visible" | "hidden";
    status: string;
    inputPreview?: string;
    expectedOutput?: string;
    actualOutput?: string | null;
    stderr?: string | null;
    compileOutput?: string | null;
    message?: string | null;
  };
};

export type JudgeResponse = {
  success?: boolean;
  status?: string;
  alreadyCompleted?: boolean;
  details?: GithubDetails | CodeDetails;
  error?: string;
  errorMessage?: string;
  pending?: boolean;
  progressMessage?: string;
  progressLog?: string[];
  submissionId?: string;
  taskId?: string;
};

export type JudgeStreamEvent =
  | {
      type: "progress";
      payload: JudgeResponse;
    }
  | {
      type: "result";
      payload: JudgeResponse;
    };
