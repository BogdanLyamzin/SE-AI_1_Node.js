import { describe, it, expect, beforeEach, afterAll, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

import app from "../src/app.ts";

import { prisma } from "../src/prisma.ts";

describe("test API /api/auth/register", () => {
  const userData = {
    username: "test_user",
    name: "Test User",
    email: "test@gmail.com",
    password: "12345678",
  };

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await prisma.user.deleteMany({
      where: {
        email: userData.email,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should register new user with valid data", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(userData);

    expect(response.status).toBe(201);
    expect(response.body.user).toHaveProperty("id");
    expect(response.body.user.username).toBe(userData.username);
    expect(response.body.user.name).toBe(userData.name);
    expect(response.body.user.email).toBe(userData.email);
    expect(response.body.user.email).not.toHaveProperty("password");

    const user = await prisma.user.findUniqueOrThrow({
      where: {
        email: userData.email,
      },
    });
    expect(user.id).toBe(response.body.user.id);

    expect(await bcrypt.compare(userData.password, user.password)).toBe(true);
  });
});
