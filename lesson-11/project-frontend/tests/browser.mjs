// Browser QA uses isolated intercepted HTTP responses; never claims real DB coverage.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

const base = process.env.FRONTEND_URL || "http://localhost:3001";
const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000";
const output = ".test-output";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
});
let contacts = [];
let categories = [{ id: 1, name: "Друзі" }];
let refreshes = 0;
let failList = false;
let failedRefresh = false;
let uploaded = false;
let loggedOut = false;
const queries = [];
const user = {
  id: 1,
  username: "teacher",
  name: "Викладач",
  email: "teacher@example.com",
};
const errors = [];
const socketRequests = [];
context.on("request", (request) => {
  if (new URL(request.url()).pathname.startsWith("/socket.io"))
    socketRequests.push(request.url());
});
context.on("page", (page) => {
  page.on("websocket", (socket) => socketRequests.push(socket.url()));
});
await context.route(`${backend}/api/**`, async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const endpoint = url.pathname.replace("/api", "");
  const method = request.method();
  const reply = (data, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: status === 204 ? undefined : JSON.stringify(data),
    });
  if (method === "OPTIONS")
    return route.fulfill({
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": base,
        "Access-Control-Allow-Headers": "authorization,content-type",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE",
      },
    });
  if (endpoint === "/auth/register") {
    assert.equal(request.postDataJSON().username, "teacher");
    return reply({ user }, 201);
  }
  if (endpoint === "/auth/login")
    return reply({ user, accessToken: "old", refreshToken: "fixture-refresh" });
  if (endpoint === "/auth/refresh") {
    refreshes++;
    return failedRefresh
      ? reply({ message: "Invalid refresh token" }, 401)
      : reply({ accessToken: "new", refreshToken: "fixture-refresh" });
  }
  if (request.headers().authorization !== "Bearer new")
    return reply({ message: "jwt expired" }, 401);
  if (endpoint === "/auth/me") return reply({ user });
  if (endpoint === "/auth/logout") {
    loggedOut = true;
    return reply(undefined, 204);
  }
  if (endpoint === "/categories") {
    if (method === "POST") {
      const item = { id: 2, name: request.postDataJSON().name };
      categories.push(item);
      return reply(item, 201);
    }
    return reply(categories);
  }
  if (endpoint === "/contacts" && method === "POST") {
    assert.match(
      request.headers()["content-type"],
      /^multipart\/form-data; boundary=/,
    );
    const body = request.postDataBuffer().toString();
    uploaded =
      body.includes('name="photo"') && body.includes('filename="photo.png"');
    assert.ok(uploaded);
    assert.ok(body.includes('name="category_id"'));
    const contact = {
      id: 1,
      name: "Олена Коваль",
      email: "olena@example.com",
      phone: "+380990000001",
      photo: null,
      createdAt: "2026-12-03T10:00:00Z",
      category_id: 2,
      user_id: 1,
      category: categories[1],
    };
    contacts.push(contact);
    return reply(contact, 201);
  }
  const match = endpoint.match(/^\/contacts\/(\d+)$/);
  if (match) {
    const index = contacts.findIndex((item) => item.id === Number(match[1]));
    if (method === "PATCH") {
      contacts[index] = { ...contacts[index], ...request.postDataJSON() };
      return reply(contacts[index]);
    }
    if (method === "DELETE") {
      contacts.splice(index, 1);
      return reply(undefined, 204);
    }
    const { category, ...record } = contacts[index];
    return reply(record);
  }
  if (endpoint === "/contacts") {
    queries.push(url.searchParams.toString());
    if (failList) return reply({ message: "fixture server error" }, 500);
    const page = Number(url.searchParams.get("page"));
    const limit = Number(url.searchParams.get("limit"));
    const sort = url.searchParams.get("sort");
    const search = url.searchParams.get("search").toLowerCase();
    const filtered = contacts
      .filter((item) => item.name.toLowerCase().includes(search))
      .sort((a, b) => (sort === "oldest" ? a.id - b.id : b.id - a.id));
    return reply({
      contacts: filtered.slice((page - 1) * limit, page * limit),
      pagination: {
        totalItems: filtered.length,
        totalPages: Math.ceil(filtered.length / limit),
        page,
        limit,
      },
    });
  }
  return reply({ message: "Not found" }, 404);
});

const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
async function noOverflow() {
  try {
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        { timeout: 3000 },
      )
      .toBe(true);
  } catch (error) {
    await page.screenshot({
      path: `${output}/overflow-failure.png`,
      fullPage: true,
    });
    console.error(
      await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        elements: [...document.querySelectorAll("body *")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 10)
          .map((el) => ({
            tag: el.tagName,
            class: el.className,
            right: el.getBoundingClientRect().right,
          })),
      })),
    );
    throw error;
  }
}
try {
  await page.goto(`${base}/contacts`);
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByRole("link", { name: "Створити акаунт", exact: true })
    .click();
  await page.getByLabel("Ім’я користувача", { exact: true }).fill("teacher");
  await page.getByLabel("Ваше ім’я", { exact: true }).fill("Викладач");
  await page
    .getByLabel("Електронна пошта", { exact: true })
    .fill("teacher@example.com");
  await page.getByLabel("Пароль", { exact: true }).fill("Test_password_123!");
  await page.screenshot({
    path: `${output}/register-desktop.png`,
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Створити акаунт", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status")).toContainText("Акаунт створено");
  await page
    .getByLabel("Електронна пошта", { exact: true })
    .fill("teacher@example.com");
  await page.getByLabel("Пароль", { exact: true }).fill("Test_password_123!");
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ваше коло починається тут" }),
  ).toBeVisible();
  assert.equal(refreshes, 1, "automatic HTTP refresh after login");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Мої контакти." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Додати контакт", exact: true })
    .click();
  await page.getByPlaceholder("Назва категорії").fill("Робота");
  await page.getByRole("button", { name: "Додати", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Категорія", exact: true }),
  ).toHaveValue("2");
  await page.getByLabel("Ім’я", { exact: true }).fill("Олена Коваль");
  await page
    .getByLabel("Електронна пошта", { exact: true })
    .fill("olena@example.com");
  await page.getByLabel("Телефон", { exact: true }).fill("+380990000001");
  await page.getByLabel("Фото контакту", { exact: true }).setInputFiles({
    name: "invalid.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("invalid"),
  });
  await expect(
    page.getByRole("dialog").locator(".error-message"),
  ).toContainText("Оберіть фото");
  await page.getByLabel("Фото контакту", { exact: true }).setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page
    .getByRole("button", { name: "Зберегти контакт", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Олена Коваль", exact: true }),
  ).toBeVisible();
  assert.ok(uploaded);
  for (let id = 2; id <= 12; id++)
    contacts.push({
      ...contacts[0],
      id,
      name: `Контакт ${id}`,
      email: `contact${id}@example.com`,
      phone: `+3809900000${id}`,
      createdAt: `2026-12-03T10:${String(id).padStart(2, "0")}:00Z`,
      category_id: 1,
      category: categories[0],
    });
  await page
    .getByRole("button", { name: "Оновити контакти", exact: true })
    .click();
  await expect(page.locator(".contact-card")).toHaveCount(9);
  await noOverflow();
  await page.screenshot({
    path: `${output}/contacts-desktop.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Наступна сторінка" }).click();
  await expect(page.locator(".contact-card")).toHaveCount(3);
  await page
    .getByRole("combobox", { name: "Сортування" })
    .selectOption("oldest");
  await expect(page.locator(".contact-card").first()).toContainText(
    "Олена Коваль",
  );
  await page.getByRole("searchbox", { name: "Пошук за ім’ям" }).fill("Олена");
  await expect(page.locator(".contact-card")).toHaveCount(1);
  assert.ok(
    queries.some(
      (query) => new URLSearchParams(query).get("search") === "Олена",
    ),
  );
  await page.getByRole("link", { name: "Олена Коваль", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Олена Коваль" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Редагувати контакт", exact: true })
    .click();
  await expect(page.getByLabel("Фото контакту")).toHaveCount(0);
  await page.getByLabel("Ім’я", { exact: true }).fill("Олена Ковальчук");
  await page
    .getByRole("button", { name: "Зберегти контакт", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Олена Ковальчук" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow();
  await page.screenshot({
    path: `${output}/contact-mobile.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Видалити", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Скасувати", exact: true }).click();
  assert.ok(contacts.some((item) => item.id === 1));
  await page.getByRole("button", { name: "Видалити", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Видалити", exact: true })
    .click();
  await expect(page).toHaveURL(/\/contacts$/);
  assert.ok(!contacts.some((item) => item.id === 1));
  await page.getByRole("link", { name: "Спільний чат", exact: true }).click();
  await expect(page.locator(".chat-composer")).toBeVisible();
  await expect(page.getByRole("log", { name: "Повідомлення" })).toBeEmpty();
  const messageInput = page.getByRole("textbox", {
    name: "Повідомлення",
    exact: true,
  });
  const sendButton = page.getByRole("button", {
    name: "Надіслати повідомлення",
  });
  await expect(messageInput).toBeEnabled();
  await expect(sendButton).toBeDisabled();
  await messageInput.fill("   ");
  await expect(sendButton).toBeDisabled();
  await messageInput.fill("Перевірка підготовленої форми");
  await expect(sendButton).toBeEnabled();
  await sendButton.click();
  await expect(messageInput).toHaveValue("");
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole("log", { name: "Повідомлення" })).toBeEmpty();
  await noOverflow();
  await page.screenshot({ path: `${output}/chat-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await noOverflow();
  await page.screenshot({ path: `${output}/chat-desktop.png`, fullPage: true });

  // Temporary DOM fixtures check the prepared ul/li CSS, not application logic.
  const messageArea = page.getByRole("log", { name: "Повідомлення" });
  await messageArea.evaluate((area) => {
    const list = document.createElement("ul");
    list.className = "chat-messages";
    for (const [author, text, own] of [
      ["Учасник", "Перевірка стилів списку повідомлень.", false],
      [
        "Ви",
        "Довгий текст для перевірки перенесення: " + "повідомлення".repeat(16),
        true,
      ],
    ]) {
      const item = document.createElement("li");
      item.className = own ? "chat-message chat-message-own" : "chat-message";
      for (const [tag, value] of [
        ["strong", author],
        ["p", text],
        ["time", "12:30"],
      ]) {
        const element = document.createElement(tag);
        element.textContent = value;
        item.append(element);
      }
      list.append(item);
    }
    area.append(list);
  });
  try {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow();
      await expect
        .poll(() =>
          page.locator(".chat-messages").evaluate((list) => {
            const css = getComputedStyle(list);
            const [other, own] = [...list.children].map((item) =>
              item.getBoundingClientRect(),
            );
            return (
              css.listStyleType === "none" &&
              css.marginTop === "0px" &&
              css.paddingLeft === "0px" &&
              own.right > other.right &&
              other.left < own.left &&
              list.scrollWidth <= list.clientWidth
            );
          }),
        )
        .toBe(true);
      await page.screenshot({
        path: `${output}/chat-message-styles-${width}.png`,
        fullPage: true,
      });
    }
  } finally {
    await messageArea.evaluate((area) => area.replaceChildren());
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await expect(messageArea).toBeEmpty();
  await page.getByRole("link", { name: "Мої контакти", exact: true }).click();
  await page
    .getByRole("button", { name: "Додати контакт", exact: true })
    .click();
  await noOverflow();
  await page.screenshot({ path: `${output}/form-mobile.png`, fullPage: true });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  failList = true;
  await page
    .getByRole("button", { name: "Оновити контакти", exact: true })
    .click();
  await expect(page.locator(".error-message")).toContainText("Сервер не зміг");
  failList = false;
  await page
    .getByRole("button", { name: "Спробувати ще раз", exact: true })
    .click();
  await expect(page.locator(".contact-card")).toHaveCount(9);
  await page.screenshot({
    path: `${output}/contacts-mobile.png`,
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Вийти з акаунта", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  assert.ok(loggedOut);
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("kolo.tokens")),
    null,
  );
  await page
    .getByLabel("Електронна пошта", { exact: true })
    .fill("teacher@example.com");
  await page.getByLabel("Пароль", { exact: true }).fill("Test_password_123!");
  failedRefresh = true;
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Раді бачити вас" }),
  ).toBeVisible();
  assert.deepEqual(errors, [], "no browser runtime errors");
  assert.deepEqual(
    socketRequests,
    [],
    "draft creates neither polling nor WebSocket connections",
  );
  console.log(
    "PASS browser fixture QA: register, login, reload, refresh, CRUD, multipart photo, categories, search, sort, pagination, errors, expired refresh, logout, mobile overflow. Screenshots in .test-output/.",
  );
} finally {
  await browser.close();
}
