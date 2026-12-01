import { defineConfig } from 'vitest/config';
import "dotenv/config";

export default defineConfig({
    test: {
        env: {
            JWT_SECRET: process.env.TEST_JWT_SECRET,
            DATABASE_URL: process.env.TEST_DATABASE_URL,
        }
    }
})