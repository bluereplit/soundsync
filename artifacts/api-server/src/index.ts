import { createServer } from "http";
import app from "./app";
import { logger } from "./lib/logger";
import { initWebSocketServer } from "./lib/websocket";
import { seedSoundsIfEmpty } from "./routes/sounds";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = createServer(app);

initWebSocketServer(server);

server.listen(port, () => {
  logger.info({ port }, "Server listening with WebSocket support");
  seedSoundsIfEmpty(logger).catch((err) => {
    logger.error({ err }, "Sound seeding failed");
  });
});

server.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});
