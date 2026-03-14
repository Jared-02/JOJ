import { getAllTasks, getPublicTaskDetail, getTaskById } from "@/lib/tasks";
import { describe, expect, it } from "vitest";

describe("task loader", () => {
  it("loads all configured tasks from the filesystem", async () => {
    const tasks = await getAllTasks();

    expect(tasks.length).toBeGreaterThanOrEqual(1);
    expect(tasks.map((task) => task.id)).toEqual(expect.arrayContaining(["github-verified-commit-01"]));
  });

  it("returns null for a removed task", async () => {
    const task = await getTaskById("sum-two-integers-01");
    const publicTask = await getPublicTaskDetail("sum-two-integers-01");

    expect(task).toBeNull();
    expect(publicTask).toBeNull();
  });
});
