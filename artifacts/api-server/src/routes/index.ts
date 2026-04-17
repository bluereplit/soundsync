import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sessionsRouter from "./sessions";
import soundsRouter from "./sounds";
import streamingRouter from "./streaming";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sessionsRouter);
router.use(soundsRouter);
router.use(streamingRouter);

export default router;
