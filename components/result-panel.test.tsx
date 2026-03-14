import React from "react";
import { ResultPanel } from "@/components/result-panel";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("ResultPanel", () => {
  it("renders github checks", () => {
    render(
      <ResultPanel
        result={{
          success: false,
          status: "WA",
          errorMessage: "账号归属不正确",
          details: {
            kind: "github_check",
            checks: [
              {
                key: "author",
                label: "账号归属",
                passed: false,
                detail: "当前登录用户与 commit 作者不匹配。",
              },
            ],
          },
        }}
      />
    );

    expect(screen.getByText("账号归属")).toBeInTheDocument();
    expect(screen.getByText("FAIL")).toBeInTheDocument();
  });

  it("renders code case summaries", () => {
    render(
      <ResultPanel
        result={{
          success: false,
          status: "WA",
          details: {
            kind: "code",
            language: "python",
            passedCount: 1,
            totalCount: 3,
            cases: [
              {
                name: "sample-1",
                visibility: "visible",
                passed: true,
                status: "Accepted",
                time: "0.01",
                memory: 1200,
              },
            ],
            failedCase: {
              name: "hidden-1",
              visibility: "hidden",
              status: "Wrong Answer",
              actualOutput: "4\n",
            },
          },
        }}
      />
    );

    expect(screen.getByText(/通过 1 \/ 3 个测试点/)).toBeInTheDocument();
    expect(screen.getByText(/首个失败测试点/)).toBeInTheDocument();
  });

  it("renders pending judge progress", () => {
    render(
      <ResultPanel
        result={{
          pending: true,
          status: "RUNNING",
          progressMessage: "样例 sample-1：Judge0 Processing",
          progressLog: ["已提交到 Judge0", "样例 sample-1：Judge0 Processing"],
          details: {
            kind: "code",
            language: "python",
            passedCount: 0,
            totalCount: 3,
            cases: [],
          },
        }}
      />
    );

    expect(screen.getByText("Judging...")).toBeInTheDocument();
    expect(screen.getAllByText("样例 sample-1：Judge0 Processing")).toHaveLength(2);
    expect(screen.getByLabelText("Judging in progress")).toBeInTheDocument();
  });
});
