// Runs against the real API. ESM preserves the backend's native module imports.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000";
const marker = `frontend_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
const email = `${marker}@example.com`;
const checks: { name: string; status: number; result: string }[] = [];
let token = "";
let userId: number | undefined;
let categoryId: number | undefined;
let photoUrl: string | null = null;
let prisma: any;
let cloudinary: any;

async function call(
  name: string,
  endpoint: string,
  method = "GET",
  body?: unknown,
  expected = 200,
) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}/api${endpoint}`, {
    method,
    headers,
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = response.status === 204 ? undefined : await response.json();
  checks.push({
    name,
    status: response.status,
    result: response.status === expected ? "pass" : "fail",
  });
  console.log(
    `${name}: HTTP ${response.status}${response.status === expected ? " PASS" : ` FAIL (expected ${expected})`}`,
  );
  return { status: response.status, data };
}

async function main() {
  try {
    // Readiness check is read-only. Do not create fixtures if PostgreSQL is unavailable.
    const readiness = await call("Real categories readiness", "/categories");
    assert.equal(
      readiness.status,
      200,
      "Real backend cannot access categories; database/API must be repaired first.",
    );
    // Prepare exact-fixture cleanup before creating any records.
    const backend = path.resolve("../project-backend");
    const backendRequire = createRequire(path.join(backend, "package.json"));
    backendRequire("dotenv").config({
      path: path.join(backend, ".env"),
      quiet: true,
    });
    prisma = (
      await import(pathToFileURL(path.join(backend, "src/prisma.ts")).href)
    ).prisma;
    cloudinary = (
      await import(
        pathToFileURL(path.join(backend, "src/utils/cloudinary.ts")).href
      )
    ).default;
    await prisma.$connect();
    const registration = await call(
      "Register",
      "/auth/register",
      "POST",
      {
        username: marker,
        name: "Перевірка фронтенду",
        email,
        password: "Test_password_123!",
      },
      201,
    );
    assert.equal(registration.status, 201);
    userId = registration.data.user.id;
    const login = await call("Login", "/auth/login", "POST", {
      email,
      password: "Test_password_123!",
    });
    assert.equal(login.status, 200);
    token = login.data.accessToken;
    await call("Restore /me", "/auth/me");
    const category = await call(
      "Create category",
      "/categories",
      "POST",
      { name: marker },
      201,
    );
    assert.equal(category.status, 201);
    categoryId = category.data.id;
    const created: any[] = [];
    for (let index = 0; index < 2; index++) {
      const form = new FormData();
      form.append("name", index ? "Перевірка Б" : "Перевірка А");
      form.append("email", `${index}_${email}`);
      form.append("phone", `+${Date.now()}${index}`);
      form.append("category_id", String(categoryId));
      if (!index)
        form.append(
          "photo",
          new Blob(
            [
              Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
                "base64",
              ),
            ],
            { type: "image/png" },
          ),
          "fixture.png",
        );
      const contact = await call(
        `Create contact ${index}${!index ? " + photo" : ""}`,
        "/contacts",
        "POST",
        form,
        201,
      );
      assert.equal(contact.status, 201);
      created.push(contact.data);
      if (!index) photoUrl = contact.data.photo;
    }
    assert.ok(
      photoUrl?.startsWith("https://"),
      "real Cloudinary photo expected",
    );
    const id = created[0].id;
    const detail = await call("Contact detail", `/contacts/${id}`);
    assert.equal(detail.data.id, id);
    const oldest = await call(
      "Server pagination + oldest",
      "/contacts?page=1&limit=1&sort=oldest",
    );
    assert.equal(oldest.data.contacts[0].id, id);
    assert.equal(oldest.data.pagination.totalPages, 2);
    const newest = await call(
      "Server newest",
      "/contacts?page=1&limit=1&sort=newest",
    );
    assert.equal(newest.data.contacts[0].id, created[1].id);
    const search = await call(
      "Server search",
      `/contacts?search=${encodeURIComponent("Перевірка А")}`,
    );
    assert.equal(search.data.pagination.totalItems, 1);
    await call("PATCH (known missing isValidId)", `/contacts/${id}`, "PATCH", {
      name: "Перевірка оновлення",
    });
    await call(
      "DELETE (known missing isValidId)",
      `/contacts/${id}`,
      "DELETE",
      undefined,
      204,
    );
    const refresh = await call("Refresh", "/auth/refresh", "POST", {
      refreshToken: login.data.refreshToken,
    });
    assert.equal(refresh.status, 200);
    token = refresh.data.accessToken;
    await call("Logout", "/auth/logout", "POST", undefined, 204);
    await call(
      "Revoked refresh rejected",
      "/auth/refresh",
      "POST",
      { refreshToken: refresh.data.refreshToken },
      401,
    );
    if (checks.some((check) => check.result === "fail")) process.exitCode = 1;
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Real backend smoke failed",
    );
    process.exitCode = 1;
  } finally {
    await mkdir(".test-output", { recursive: true });
    // Keep the exact artifact URL even if cleanup is interrupted or denied.
    await writeFile(
      ".test-output/backend-smoke.json",
      JSON.stringify(
        {
          backend: base,
          checks,
          marker,
          userId,
          categoryId,
          cleanupPhoto: photoUrl,
          cleanupPending: true,
        },
        null,
        2,
      ),
    );
    try {
      if (prisma && userId) {
        await prisma.contact.deleteMany({ where: { user_id: userId } });
        await prisma.user.deleteMany({ where: { id: userId, email } });
      }
      if (prisma && categoryId)
        await prisma.category.deleteMany({
          where: { id: categoryId, name: marker },
        });
      if (cloudinary && photoUrl) {
        const match = photoUrl.match(/\/upload\/(?:v\d+\/)?(.+)\.[^.]+$/);
        if (match) await cloudinary.uploader.destroy(match[1]);
      }
    } catch (failure: any) {
      console.error(
        "Fixture cleanup:",
        failure?.message ||
          failure?.error?.message ||
          failure?.code ||
          failure?.error?.code ||
          "Network/API cleanup failed; exact artifact URL is in .test-output/backend-smoke.json",
      );
      checks.push({
        name: "Fixture cleanup",
        status: failure?.http_code || failure?.error?.http_code || 0,
        result: "fail",
      });
      process.exitCode = 1;
    }
    await prisma?.$disconnect();
    await mkdir(".test-output", { recursive: true });
    await writeFile(
      ".test-output/backend-smoke.json",
      JSON.stringify(
        { backend: base, checks, cleanupPhoto: photoUrl },
        null,
        2,
      ),
    );
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Cleanup failed");
  process.exitCode = 1;
});
