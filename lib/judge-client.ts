"use client";

import type { JudgeResponse, JudgeStreamEvent } from "@/lib/judge-types";

type JudgeRequestPayload = {
  taskId: string;
  submitData?: string;
  sourceCode?: string;
  language?: string;
};

type SubmitJudgeRequestOptions = {
  onUpdate: (update: JudgeResponse) => void;
};

function appendProgressLog(previous: JudgeResponse | null, next: JudgeResponse) {
  const message = next.progressMessage?.trim();
  const priorLog = previous?.progressLog ?? [];

  if (!message || priorLog[priorLog.length - 1] === message) {
    return priorLog;
  }

  return [...priorLog, message].slice(-8);
}

function mergeJudgeResponse(previous: JudgeResponse | null, next: JudgeResponse) {
  const progressLog = appendProgressLog(previous, next);

  return {
    ...previous,
    ...next,
    details: next.details ?? previous?.details,
    progressLog,
  } satisfies JudgeResponse;
}

async function consumeNdjsonStream(
  response: Response,
  onUpdate: (update: JudgeResponse) => void
): Promise<JudgeResponse> {
  if (!response.body) {
    throw new Error("Judge stream is unavailable");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let latestResult: JudgeResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }

      const event = JSON.parse(line) as JudgeStreamEvent;
      latestResult = mergeJudgeResponse(latestResult, event.payload);
      onUpdate(latestResult);
    }

    if (done) {
      break;
    }
  }

  if (buffer.trim()) {
    const event = JSON.parse(buffer) as JudgeStreamEvent;
    latestResult = mergeJudgeResponse(latestResult, event.payload);
    onUpdate(latestResult);
  }

  if (!latestResult) {
    throw new Error("Judge stream ended without a result");
  }

  return latestResult;
}

export async function submitJudgeRequest(
  payload: JudgeRequestPayload,
  { onUpdate }: SubmitJudgeRequestOptions
) {
  const response = await fetch("/api/judge", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson, application/json",
      "X-Judge-Stream": "1",
    },
    body: JSON.stringify(payload),
  });
  const contentType = response.headers.get("Content-Type") ?? "";

  if (contentType.includes("application/x-ndjson")) {
    return consumeNdjsonStream(response, onUpdate);
  }

  const result = (await response.json()) as JudgeResponse;
  const mergedResult = mergeJudgeResponse(null, result);
  onUpdate(mergedResult);
  return mergedResult;
}
