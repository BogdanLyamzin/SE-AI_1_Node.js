import express from "express";
import cors from "cors";
import {fileURLToPath} from "node:url";

import logger from "./middlewares/logger.ts";
import notFoundHanler from "./middlewares/notFoundHandler.ts";
import errorHandler from "./middlewares/errorHandler.ts";

import contactPageRouter from "./routes/contactPageRouter.ts";

import authRouter from "./routes/authRouter.ts";
import categoryRouter from "./routes/categoryRouter.ts";
import contactRouter from "./routes/contactRouter.ts";

const templatesPath = fileURLToPath(new URL("./templates/", import.meta.url));
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || [];

const app = express();

app.set("view engine", "ejs");
app.set("views", templatesPath);

app.use(cors({
    origin: allowedOrigins
}));
app.use(express.json());
app.use(logger);

app.use("/pages/contacts", contactPageRouter);

app.use("/api/auth", authRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/contacts", contactRouter);

app.use(notFoundHanler);
app.use(errorHandler);

app.listen(3000, ()=> console.log("Server running on 3000 port"));
