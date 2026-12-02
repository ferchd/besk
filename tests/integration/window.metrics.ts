import assert from "node:assert/strict";
import { cpus, release, totalmem } from "node:os";
import { writeFileSync } from "node:fs";
import { Window } from "../../src/typescript/index.ts";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const baselineRss = process.memoryUsage().rss;
const start = performance.now();
const window = Window.Create({ title: "Besk metrics", width: 640, height: 480 }).Show();
const firstCreateShowMs = performance.now() - start;
try {
  await sleep(500);
  assert.equal(window.IsVisible(), true);
  const samples: number[] = [];
  for (let index = 0; index < 200; index++) {
    const before = performance.now();
    assert.ok(window.GetSize().width > 0);
    samples.push(performance.now() - before);
  }
  samples.sort((a, b) => a - b);
  const quantile = (q: number) => samples[Math.ceil(samples.length * q) - 1];
  const idleStart = performance.now();
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  await sleep(2000);
  const cpu = process.cpuUsage(cpuBefore);
  const idleMs = performance.now() - idleStart;
  const report = {
    commit: process.env.GITHUB_SHA ?? null,
    platform: process.platform,
    architecture: process.arch,
    osRelease: release(),
    cpuModel: cpus()[0]?.model ?? "unknown",
    logicalCpus: cpus().length,
    systemMemoryBytes: totalmem(),
    bunVersion: Bun.version,
    firstCreateShowMs,
    rssBeforeNativeLoadBytes: baselineRss,
    rssVisibleWindowBytes: rssBefore,
    rssAfterIdleBytes: process.memoryUsage().rss,
    idleMs,
    idleCpuPercentOfOneCore: ((cpu.user + cpu.system) / (idleMs * 1000)) * 100,
    getSize: { samples: samples.length, p50Ms: quantile(0.5), p95Ms: quantile(0.95) },
  };
  writeFileSync("window-metrics.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  window.Close();
}
