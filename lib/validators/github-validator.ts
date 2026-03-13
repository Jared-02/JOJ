interface ValidationResult {
  success: boolean;
  details: {
    signatureValid: boolean;
    emailValid: boolean;
    messageValid: boolean;
    codeChangeValid: boolean;
  };
  errorMessage?: string;
  proofData?: {
    commitSha: string;
    commitUrl: string;
    author: string;
    email: string;
    message: string;
    verifiedAt: string;
  };
}

export async function validateGithubCommit(
  commitUrl: string,
  username: string
): Promise<ValidationResult> {
  const urlPattern = /github\.com\/([^\/]+)\/([^\/]+)\/commit\/([a-f0-9]+)/;
  const match = commitUrl.match(urlPattern);

  if (!match) {
    return {
      success: false,
      details: {
        signatureValid: false,
        emailValid: false,
        messageValid: false,
        codeChangeValid: false,
      },
      errorMessage: "Invalid GitHub commit URL format",
    };
  }

  const [, owner, repo, sha] = match;
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/commits/${sha}`;

  try {
    const response = await fetch(apiUrl, {
      headers: {
        Authorization: `token ${process.env.GITHUB_API_TOKEN}`,
        Accept: "application/vnd.github.v3+json",
      },
    });

    if (!response.ok) {
      return {
        success: false,
        details: {
          signatureValid: false,
          emailValid: false,
          messageValid: false,
          codeChangeValid: false,
        },
        errorMessage: `Failed to fetch commit: ${response.statusText}`,
      };
    }

    const commit = await response.json();

    const signatureValid =
      commit.verification?.verified === true &&
      commit.verification?.reason === "valid";

    const email = commit.commit?.author?.email || "";
    const emailValid = /@users\.noreply\.github\.com$/.test(email);

    const message = commit.commit?.message || "";
    const messagePattern = /SHA256\("\d{4}-\d{2}-\d{2}-.+"\)/;
    const messageValid = messagePattern.test(message);

    const codeChangeValid = commit.files && commit.files.length > 0;

    const success =
      signatureValid && emailValid && messageValid && codeChangeValid;

    return {
      success,
      details: {
        signatureValid,
        emailValid,
        messageValid,
        codeChangeValid,
      },
      errorMessage: success ? undefined : "Validation failed",
      proofData: {
        commitSha: sha,
        commitUrl,
        author: commit.commit?.author?.name || "",
        email,
        message,
        verifiedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    return {
      success: false,
      details: {
        signatureValid: false,
        emailValid: false,
        messageValid: false,
        codeChangeValid: false,
      },
      errorMessage: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}
