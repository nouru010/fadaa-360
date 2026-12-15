/**
 * DAFA_MOCK: المحاكي في التطوير المحلي فقط، ومساره وصفحته يردّان 404 في أي مكان آخر.
 * لا يحتاج قاعدة بيانات: مسار المحاكاة يُرفض قبل أي استعلام.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dafaConfig, isMockAllowed, isProductionDeployment } from "@/server/dafa";
import { LOCAL_DEV, withEnv } from "./helpers";

test("mock allowed only under next dev outside Vercel", async () => {
  await withEnv({ ...LOCAL_DEV }, () => assert.equal(isMockAllowed(), true));
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "production" }, () => assert.equal(isMockAllowed(), false));
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "test" }, () => assert.equal(isMockAllowed(), false));
  await withEnv({ ...LOCAL_DEV, NODE_ENV: undefined }, () => assert.equal(isMockAllowed(), false));
  await withEnv({ ...LOCAL_DEV, VERCEL: "1" }, () => assert.equal(isMockAllowed(), false));
  await withEnv({ ...LOCAL_DEV, VERCEL_ENV: "preview" }, () => assert.equal(isMockAllowed(), false));
  await withEnv({ ...LOCAL_DEV, VERCEL_ENV: "production" }, () => assert.equal(isMockAllowed(), false));
});

test("dafaConfig returns the mock only when it is allowed", async () => {
  await withEnv({ ...LOCAL_DEV, DAFA_MOCK: "true" }, () => {
    const config = dafaConfig();
    assert.equal(config?.mock, true);
    assert.equal(config?.environment, "test");
  });
  for (const env of [
    { NODE_ENV: "production" },
    { VERCEL: "1", VERCEL_ENV: "preview" },
    { VERCEL: "1", VERCEL_ENV: "production", NODE_ENV: "production" },
  ]) {
    await withEnv({ ...LOCAL_DEV, DAFA_MOCK: "true", ...env }, () => assert.equal(dafaConfig(), null, JSON.stringify(env)));
  }
});

test("DAFA_MOCK outside local dev disables payments even when a real key is set", async () => {
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview", DAFA_MOCK: "true", DAFA_API_KEY: "dafa_live_x" }, () =>
    assert.equal(dafaConfig(), null)
  );
});

test("test keys stay refused in the production deployment; live keys work", async () => {
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", DAFA_API_KEY: "dafa_test_x" }, () => {
    assert.equal(isProductionDeployment(), true);
    assert.equal(dafaConfig(), null);
  });
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", DAFA_API_KEY: "dafa_live_x" }, () =>
    assert.equal(dafaConfig()?.environment, "live")
  );
  await withEnv({ ...LOCAL_DEV, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview", DAFA_API_KEY: "dafa_test_x" }, () =>
    assert.equal(dafaConfig()?.environment, "test")
  );
});

test("POST /api/payments/mock/:id/pay answers 404 outside local dev", async () => {
  const { api } = await import("@/server/api");
  const call = () =>
    api.fetch(
      new Request("http://localhost/api/payments/mock/abc/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: "111111" }),
      })
    );
  for (const env of [
    { NODE_ENV: "production" },
    { NODE_ENV: "development", VERCEL: "1", VERCEL_ENV: "preview" },
    { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production" },
  ]) {
    await withEnv({ ...LOCAL_DEV, DAFA_MOCK: "true", ...env }, async () => {
      const res = await call();
      assert.equal(res.status, 404, JSON.stringify(env));
      assert.equal((await res.json()).error, "NOT_FOUND");
    });
  }
  // ضابط: محليًا يتجاوز المسار الحارس ويصل للمحاكي (معاملة غير موجودة ⇒ رمز مختلف)،
  // فنجاح الحالات أعلاه سببه الحارس لا غياب المعاملة
  await withEnv({ ...LOCAL_DEV, DAFA_MOCK: "true" }, async () => {
    const res = await call();
    assert.notEqual((await res.json()).error, "NOT_FOUND");
  });
});
