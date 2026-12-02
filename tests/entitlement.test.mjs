import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMotifStore } from "../server/store.mjs";

function freshStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "motif-ent-"));
  return createMotifStore({ dataDir: dir });
}

test("without a synced plan nothing is limited (dev server)", () => {
  const store = freshStore();
  store.createBrand({ name: "A", colors: ["#111111"] });
  store.createBrand({ name: "B", colors: ["#222222"] });
  store.createProject({ name: "one" });
  store.createProject({ name: "two" });
});

test("free plan: 1 brand and 1 video in total, deleting does not restore", () => {
  const store = freshStore();
  store.entitlement.sync({ plan: "free", brandsCreated: 0, projectsCreated: 0 });
  const brand = store.createBrand({ name: "A", colors: ["#111111"] });
  assert.throws(() => store.createBrand({ name: "B", colors: ["#222222"] }), (e) => e.status === 402 && e.code === "PLAN_LIMIT");
  store.deleteBrand(brand.id);
  assert.throws(() => store.createBrand({ name: "C", colors: ["#333333"] }), (e) => e.status === 402);
  const project = store.createProject({ name: "clip one" });
  assert.throws(() => store.createProject({ name: "clip two" }), (e) => e.status === 402);
  store.deleteProject(project.id);
  assert.throws(() => store.createProject({ name: "clip three" }), (e) => e.status === 402);
});

test("counters from the account (Convex) apply and never go down; paid plan is unlimited", () => {
  const store = freshStore();
  store.entitlement.sync({ plan: "free", brandsCreated: 1, projectsCreated: 0 });
  assert.throws(() => store.createBrand({ name: "A", colors: ["#111111"] }), (e) => e.status === 402);
  store.entitlement.sync({ plan: "free", brandsCreated: 0, projectsCreated: 0 });
  assert.equal(store.entitlement.snapshot().brandsCreated, 1);
  store.entitlement.sync({ plan: "paid" });
  store.createBrand({ name: "A", colors: ["#111111"] });
  store.createBrand({ name: "B", colors: ["#222222"] });
});
