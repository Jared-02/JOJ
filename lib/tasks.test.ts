import { getAllTasks, getPublicTaskDetail, getTaskById } from "@/lib/tasks";
import { describe, expect, it } from "vitest";

describe("task loader", () => {
  it("loads all configured tasks from the filesystem", async () => {
    const tasks = await getAllTasks();

    expect(tasks.length).toBeGreaterThanOrEqual(2);
    expect(tasks.map((task) => task.id)).toEqual(
      expect.arrayContaining(["github-verified-commit-01", "sum-two-integers-01"])
    );
  });

  it("returns a public code task shape without hidden cases", async () => {
    const task = await getTaskById("sum-two-integers-01");
    const publicTask = await getPublicTaskDetail("sum-two-integers-01");

    expect(task?.type).toBe("code");
    expect(publicTask?.type).toBe("code");
    expect(publicTask?.code?.visibleCases).toHaveLength(2);
    expect(publicTask?.code).not.toHaveProperty("hiddenCases");
  });
});
