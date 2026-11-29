import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middlewares/authenticate";
import { AppError } from "../../shared/errors";
import * as authController from "./auth.controller";

export function createAuthRouter() {
    const router = Router();

    // 10 a cada 15 minutos por IP, com o erro no formato padrão da API.
    const limiter = (options: { skipSuccessfulRequests: boolean }) => rateLimit({
        windowMs: 15 * 60_000,
        limit: 10,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        ...options,
        handler: (_req, _res, next) => next(new AppError("Muitas tentativas. Tente novamente mais tarde.", 429, "TOO_MANY_REQUESTS")),
    });
    // Login e definição de senha: só falhas contam, para convites aceitos na mesma rede (NAT da universidade) não bloquearem ninguém.
    const loginLimiter = limiter({ skipSuccessfulRequests: true });
    const resetLimiter = limiter({ skipSuccessfulRequests: true });
    // "Esqueci a senha" sempre responde 204; contar tudo é o que limita o envio de e-mails.
    const forgotLimiter = limiter({ skipSuccessfulRequests: false });

    router.post("/auth/login", loginLimiter, authController.login);
    router.post("/auth/logout", authController.logout);
    router.get("/auth/me", authenticate, authController.me);
    router.post("/auth/password/forgot", forgotLimiter, authController.forgotPassword);
    router.post("/auth/password/reset", resetLimiter, authController.resetPassword);

    return router;
}
