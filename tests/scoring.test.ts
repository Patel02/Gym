// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateIpfGlPoints,
  calculateDots,
  calculateTotal,
  getBestAttempt,
  isBombedOut,
  officialGlPoints,
  glPointsLabel,
} from "../src/lib/calculations.ts";

const near = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test("IPF GL: men classic matches the IPF formula", () => {
  // 100*705 / (1199.72839 - 1025.18162*e^(-0.00921*83))
  near(calculateIpfGlPoints(83, 705, "MALE", "RAW"), 97.59);
  near(calculateIpfGlPoints(82.4, 502.5, "MALE", "RAW"), 69.81);
});

test("IPF GL: women classic uses the 2020 IPF coefficients", () => {
  // A=610.32796 B=1045.59282 C=0.03048
  near(calculateIpfGlPoints(64.1, 305, "FEMALE", "RAW"), 66.0);
  const expected = (100 * 400) / (610.32796 - 1045.59282 * Math.exp(-0.03048 * 63));
  near(calculateIpfGlPoints(63, 400, "FEMALE", "RAW"), Math.round(expected * 100) / 100);
});

test("IPF GL: equipped coefficients", () => {
  const men = (100 * 800) / (1236.25115 - 1449.21864 * Math.exp(-0.01644 * 93));
  near(calculateIpfGlPoints(93, 800, "MALE", "EQUIPPED"), Math.round(men * 100) / 100);
  const women = (100 * 450) / (758.63878 - 949.31382 * Math.exp(-0.02435 * 63));
  near(calculateIpfGlPoints(63, 450, "FEMALE", "EQUIPPED"), Math.round(women * 100) / 100);
});

test("DOTS for a known lifter", () => {
  // denominator = -0.000001093*83^4 + 0.0007391293*83^3 - 0.1918759221*83^2 + 24.0900756*83 - 307.75076
  near(calculateDots(83, 705, "MALE"), 475.93, 0.05);
});

test("best attempt ignores misses (negative) and undecided (null)", () => {
  assert.equal(getBestAttempt(200, -210, null), 200);
  assert.equal(getBestAttempt(-200, -200, -200), 0);
  assert.equal(calculateTotal(182.5, 115, 205), 502.5);
});

test("bomb-out: three misses in one discipline means no total", () => {
  assert.equal(isBombedOut({ squat1: 220, bench1: -140, bench2: -140, bench3: -140, deadlift1: 250 }), true);
  assert.equal(isBombedOut({ squat1: -200, squat2: 200, squat3: null }), false);
  assert.equal(isBombedOut({ bench1: -140, bench2: -140, bench3: null }), false);
});

test("official GL is 0 without a good lift in every discipline", () => {
  assert.equal(officialGlPoints({ bestSquat: 220, bestBench: 0, bestDeadlift: 250, total: 470, bodyweight: 92, gender: "MALE" }), 0);
  near(officialGlPoints({ bestSquat: 245, bestBench: 165, bestDeadlift: 295, total: 705, bodyweight: 83, gender: "MALE" }), 97.59);
});

test("no weigh-in means no GL points, never an assumed bodyweight", () => {
  const lifts = { bestSquat: 245, bestBench: 165, bestDeadlift: 295, total: 705 };
  for (const bodyweight of [null, undefined, 0]) {
    assert.equal(officialGlPoints({ ...lifts, bodyweight, gender: "MALE" }), 0);
    assert.equal(glPointsLabel({ ...lifts, bodyweight, ipfGlPoints: 0 }), "Weigh-in pending");
  }
  assert.equal(glPointsLabel({ ...lifts, bodyweight: 83, ipfGlPoints: 97.59 }), "97.59");
  // Bombed out: no total, so zero is final and not "pending"
  assert.equal(glPointsLabel({ ...lifts, bestBench: 0, total: 0, bodyweight: null, ipfGlPoints: 0 }), "0.00");
});
