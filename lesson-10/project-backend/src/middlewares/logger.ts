import { pinoHttp } from "pino-http";

const logger = pinoHttp({
    level: "debug",
    transport: {
        target: "pino-pretty"
    }
});

export default logger;