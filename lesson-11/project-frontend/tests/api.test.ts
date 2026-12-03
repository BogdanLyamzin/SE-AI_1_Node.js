import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";

test("HTTP API: JWT rotation, parallel/late 401, forms, errors and logout races", async () => {
  let refreshCount = 0;
  let refreshRejected = false;
  let delayRefresh = false;
  let releaseRefresh: (() => void) | null = null;
  let late401 = false;
  let uploads = 0;
  const requests: {
    method: string;
    path: string;
    body: string;
    type?: string;
  }[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url!, "http://test");
    requests.push({
      method: req.method!,
      path: req.url!,
      body,
      type: req.headers["content-type"],
    });
    res.setHeader("Content-Type", "application/json");
    const reply = (status: number, data?: unknown) => {
      res.statusCode = status;
      res.end(data === undefined ? undefined : JSON.stringify(data));
    };
    if (url.pathname === "/api/auth/register")
      return reply(201, {
        user: { id: 1, ...JSON.parse(body), password: undefined },
      });
    if (url.pathname === "/api/auth/login")
      return reply(200, {
        accessToken: "old",
        refreshToken: "refresh-1",
        user: { id: 1, username: "teacher", email: "teacher@example.com" },
      });
    if (url.pathname === "/api/auth/refresh") {
      refreshCount++;
      assert.equal(JSON.parse(body).refreshToken, "refresh-1");
      if (delayRefresh)
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
      if (refreshRejected)
        return reply(401, { message: "Invalid refresh token" });
      return reply(200, { accessToken: "new", refreshToken: "refresh-2" });
    }
    if (req.headers.authorization !== "Bearer new") {
      if (late401 && url.pathname === "/api/late")
        await new Promise((resolve) => setTimeout(resolve, 120));
      return reply(401, { message: "jwt expired" });
    }
    if (url.pathname === "/api/auth/logout" || req.method === "DELETE")
      return reply(204);
    if (url.pathname === "/api/auth/me")
      return reply(200, {
        user: { id: 1, username: "teacher", email: "teacher@example.com" },
      });
    if (url.pathname === "/api/invalid")
      return reply(400, {
        error: "Validation failed",
        details: [{ path: ["email"], message: "Invalid email" }],
      });
    if (url.pathname === "/api/categories")
      return reply(
        req.method === "POST" ? 201 : 200,
        req.method === "POST"
          ? { id: 2, name: JSON.parse(body).name }
          : [{ id: 1, name: "Друзі", contacts: [{ user_id: 99 }] }],
      );
    if (req.method === "POST" && url.pathname === "/api/contacts") {
      assert.match(
        req.headers["content-type"]!,
        /^multipart\/form-data; boundary=/,
      );
      for (const field of ["name", "email", "phone", "category_id", "photo"])
        assert.ok(body.includes(`name="${field}"`));
      uploads++;
      return reply(201, { id: 1, name: "Олена" });
    }
    if (req.method === "PATCH") {
      assert.deepEqual(JSON.parse(body), { name: "Ірина" });
      return reply(200, { id: 1, name: "Ірина" });
    }
    return reply(200, {
      contacts: [],
      pagination: { totalItems: 0, totalPages: 0, page: 2, limit: 9 },
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.NEXT_PUBLIC_BACKEND_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const { api, request, refreshTokens, ApiError } =
    await import("../src/lib/api");
  const { setTokens, getTokens } = await import("../src/lib/tokens");
  try {
    const registration = await api.register({
      username: "teacher",
      name: "Викладач",
      email: "teacher@example.com",
      password: "123456",
    });
    assert.equal(registration.user.id, 1);
    const login = await api.login({
      email: "teacher@example.com",
      password: "123456",
    });
    setTokens({
      accessToken: login.accessToken,
      refreshToken: login.refreshToken,
    });
    late401 = true;
    await Promise.all([
      api.me(),
      api.contacts({ page: 2, limit: 9, sort: "oldest", search: "Іра & Оля" }),
      request("/late"),
    ]);
    assert.equal(refreshCount, 1, "parallel and late 401 share one refresh");
    assert.deepEqual(getTokens(), {
      accessToken: "new",
      refreshToken: "refresh-2",
    });
    assert.ok(
      requests.some(
        (item) =>
          new URL(item.path, "http://test").searchParams.get("search") ===
          "Іра & Оля",
      ),
    );
    assert.equal((await api.categories())[0].name, "Друзі");
    assert.equal((await api.createCategory("Робота")).id, 2);
    const form = new FormData();
    for (const [k, v] of Object.entries({
      name: "Олена",
      email: "olena@example.com",
      phone: "+380990000001",
      category_id: "1",
    }))
      form.append(k, v);
    form.append(
      "photo",
      new Blob(["photo-test"], { type: "image/png" }),
      "test.png",
    );
    setTokens({ accessToken: "old", refreshToken: "refresh-1" });
    await api.createContact(form);
    assert.equal(uploads, 1, "multipart survives retry after refresh");
    await api.updateContact(1, { name: "Ірина" });
    assert.equal(await api.deleteContact(1), undefined);
    assert.equal(await api.logout(), undefined);
    await assert.rejects(
      request("/invalid"),
      (error: unknown) =>
        error instanceof ApiError &&
        error.status === 400 &&
        !!error.details &&
        /Перевірте/.test(error.message),
    );
    setTokens({ accessToken: "old", refreshToken: "refresh-1" });
    refreshRejected = true;
    await assert.rejects(api.me(), ApiError);
    assert.equal(getTokens(), null);
    refreshRejected = false;
    delayRefresh = true;
    setTokens({ accessToken: "old", refreshToken: "refresh-1" });
    const pending = refreshTokens();
    while (!releaseRefresh)
      await new Promise((resolve) => setTimeout(resolve, 5));
    setTokens(null);
    releaseRefresh();
    await assert.rejects(pending, ApiError);
    assert.equal(
      getTokens(),
      null,
      "logout cannot be undone by an in-flight refresh",
    );
    setTokens({ accessToken: "old", refreshToken: "refresh-1" });
    const crossAccount = request("/late");
    await new Promise((resolve) => setTimeout(resolve, 20));
    setTokens({ accessToken: "new", refreshToken: "other-user-refresh" });
    await assert.rejects(crossAccount, ApiError);
    assert.equal(getTokens()?.refreshToken, "other-user-refresh");
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      api.contacts(
        { page: 1, limit: 9, sort: "newest", search: "" },
        controller.signal,
      ),
      { name: "AbortError" },
    );
    setTokens(null);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  setTokens({ accessToken: "new", refreshToken: "refresh-2" });
  await assert.rejects(
    api.me(),
    (error: unknown) => error instanceof ApiError && error.status === 0,
  );
  setTokens(null);
});
