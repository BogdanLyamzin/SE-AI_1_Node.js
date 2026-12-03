import {describe, it, expect} from "vitest";
import jwt from "jsonwebtoken";

import { createAccessToken } from '../src/utils/jwt.ts';

describe("test createAccessToken function", ()=> {
    it("should create valid access token with valid input data", ()=> {
        const userId = 5;
        const token = createAccessToken(userId);

        const payload = jwt.verify(token, process.env.JWT_SECRET!);

        expect(typeof token).toBe("string");
        expect(payload).toHaveProperty("sub", String(userId));
        expect(payload).toHaveProperty("type", "access");
    })
})

