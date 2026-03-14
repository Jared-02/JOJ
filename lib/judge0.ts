import type { CodeLanguage } from "@/lib/tasks";

const languageIds: Record<CodeLanguage, number> = {
  c: 50,
  cpp: 54,
  java: 62,
  python: 71,
};

const javaProjectLanguageId = 89;
const javaMemoryLimitKb = 512000;
const javaCompileCommand =
  "/usr/local/openjdk13/bin/javac -J-Xms16m -J-Xmx64m -J-XX:ReservedCodeCacheSize=32m -J-XX:CompressedClassSpaceSize=32m -J-Xss256k -J-XX:+UseSerialGC Main.java";
const javaRunCommand =
  "/usr/local/openjdk13/bin/java -Xms16m -Xmx128m -XX:MaxMetaspaceSize=96m -XX:CompressedClassSpaceSize=32m -XX:ReservedCodeCacheSize=32m -Xss256k -XX:+UseSerialGC Main";

const processingStatuses = new Set([1, 2]);

const crc32Table = (() => {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table[index] = value >>> 0;
  }

  return table;
})();

type Judge0Status = {
  id: number;
  description: string;
};

export type Judge0Submission = {
  token: string;
  status: Judge0Status;
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  message: string | null;
  time: string | null;
  memory: number | null;
};

type WaitForJudge0ResultOptions = {
  maxAttempts?: number;
  intervalMs?: number;
  onStatusChange?: (status: Judge0Status) => void | Promise<void>;
};

type SubmitJudge0Params = {
  sourceCode: string;
  language: CodeLanguage;
  stdin: string;
  expectedOutput?: string;
  timeLimitSeconds: number;
  memoryLimitKb: number;
};

function getJudge0BaseUrl() {
  return (process.env.JUDGE0_API_URL ?? "http://localhost:2358").replace(/\/$/, "");
}

function shouldUsePerProcessLimits() {
  return process.env.JUDGE0_ENABLE_PER_PROCESS_LIMITS !== "false";
}

function computeCrc32(content: Buffer) {
  let crc = 0xffffffff;

  for (const byte of content) {
    crc = crc32Table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function getDosTimestamp(date = new Date()) {
  const year = Math.max(date.getUTCFullYear(), 1980);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);

  return {
    date: ((year - 1980) << 9) | (month << 5) | day,
    time: (hours << 11) | (minutes << 5) | seconds,
  };
}

function createStoredZipBase64(entries: Array<{ name: string; content: string }>) {
  const archiveParts: Buffer[] = [];
  const centralDirectoryParts: Buffer[] = [];
  const { date, time } = getDosTimestamp();
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const content = Buffer.from(entry.content, "utf8");
    const crc32 = computeCrc32(content);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(crc32, 14);
    localHeader.writeUInt32LE(content.length, 18);
    localHeader.writeUInt32LE(content.length, 22);
    localHeader.writeUInt16LE(name.length, 26);
    localHeader.writeUInt16LE(0, 28);

    archiveParts.push(localHeader, name, content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(crc32, 16);
    centralHeader.writeUInt32LE(content.length, 20);
    centralHeader.writeUInt32LE(content.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralDirectoryParts.push(centralHeader, name);
    offset += localHeader.length + name.length + content.length;
  }

  const centralDirectorySize = centralDirectoryParts.reduce((total, part) => total + part.length, 0);
  const endOfCentralDirectory = Buffer.alloc(22);
  endOfCentralDirectory.writeUInt32LE(0x06054b50, 0);
  endOfCentralDirectory.writeUInt16LE(0, 4);
  endOfCentralDirectory.writeUInt16LE(0, 6);
  endOfCentralDirectory.writeUInt16LE(entries.length, 8);
  endOfCentralDirectory.writeUInt16LE(entries.length, 10);
  endOfCentralDirectory.writeUInt32LE(centralDirectorySize, 12);
  endOfCentralDirectory.writeUInt32LE(offset, 16);
  endOfCentralDirectory.writeUInt16LE(0, 20);

  return Buffer.concat([...archiveParts, ...centralDirectoryParts, endOfCentralDirectory]).toString("base64");
}

function buildJavaAdditionalFiles(sourceCode: string) {
  return createStoredZipBase64([
    {
      name: "Main.java",
      content: sourceCode,
    },
    {
      name: "compile",
      content: `#!/bin/bash\nset -e\n${javaCompileCommand}\n`,
    },
    {
      name: "run",
      content: `#!/bin/bash\nset -e\nexec ${javaRunCommand}\n`,
    },
  ]);
}

async function getSubmission(token: string) {
  const response = await fetch(
    `${getJudge0BaseUrl()}/submissions/${token}?base64_encoded=false&fields=token,status,stdout,stderr,compile_output,message,time,memory`,
    {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(`Judge0 polling failed: ${response.status} ${response.statusText}`);
  }

  return (await response.json()) as Judge0Submission;
}

export async function submitJudge0({
  sourceCode,
  language,
  stdin,
  expectedOutput,
  timeLimitSeconds,
  memoryLimitKb,
}: SubmitJudge0Params) {
  const usePerProcessLimits = shouldUsePerProcessLimits();
  const basePayload = {
    stdin,
    ...(expectedOutput === undefined ? {} : { expected_output: expectedOutput }),
    cpu_time_limit: timeLimitSeconds,
    // Keep Java within a common OJ-style 512 MB ceiling while avoiding JVM startup failures.
    memory_limit: language === "java" ? javaMemoryLimitKb : memoryLimitKb,
    ...(usePerProcessLimits
      ? {
          enable_per_process_and_thread_time_limit: true,
          enable_per_process_and_thread_memory_limit: true,
        }
      : {}),
  };
  const payload =
    language === "java"
      ? {
          ...basePayload,
          language_id: javaProjectLanguageId,
          additional_files: buildJavaAdditionalFiles(sourceCode),
        }
      : {
          ...basePayload,
          source_code: sourceCode,
          language_id: languageIds[language],
        };

  const response = await fetch(`${getJudge0BaseUrl()}/submissions?base64_encoded=false&wait=false`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Judge0 submission failed: ${response.status} ${response.statusText}`);
  }

  const responsePayload = (await response.json()) as { token?: string };

  if (!responsePayload.token) {
    throw new Error("Judge0 did not return a submission token");
  }

  return responsePayload.token;
}

export async function waitForJudge0Result(
  token: string,
  { maxAttempts = 90, intervalMs = 1000, onStatusChange }: WaitForJudge0ResultOptions = {}
) {
  let lastStatusId: number | null = null;
  let lastStatusDescription = "Unknown";

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const submission = await getSubmission(token);
    lastStatusDescription = submission.status.description;

    if (submission.status.id !== lastStatusId) {
      lastStatusId = submission.status.id;
      await onStatusChange?.(submission.status);
    }

    if (!processingStatuses.has(submission.status.id)) {
      return submission;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Judge0 timed out while waiting for execution result (last status: ${lastStatusDescription})`);
}
