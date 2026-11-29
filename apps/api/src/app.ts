import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { buildOpenApiDocument } from "./docs/openapi";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middlewares/errorHandler";
import { requestContext } from "./middlewares/requestContext";
import { requireJson } from "./middlewares/requireJson";
import { createAuditRouter } from "./modules/audit/audit.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import { createBudgetRouter } from "./modules/budget/budget.routes";
import { createCategoriesRouter } from "./modules/categories/categories.routes";
import { createDashboardRouter } from "./modules/dashboard/dashboard.routes";
import { createPaymentsRouter } from "./modules/payments/payments.routes";
import { createReportsRouter } from "./modules/reports/reports.routes";
import { createRequestsRouter } from "./modules/requests/requests.routes";
import { createUsersRouter } from "./modules/users/users.routes";
import { createVotingsRouter } from "./modules/votings/votings.routes";
import { prisma } from "./shared/prisma";
import { createSessionMiddleware } from "./shared/session";
import { z } from "zod";

// Mensagens de validação (details[].message) em português; schemas sem mensagem própria usariam o inglês padrão do Zod.
z.config(z.locales.pt());

export function createApp() {
    const app = express();

    if (env.NODE_ENV === "production") {
        app.set("trust proxy", 1); // cookie Secure atrás do proxy reverso
    }
    app.use(helmet());
    app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
    app.use(requestContext);
    app.use(express.json({ limit: "100kb" }));
    app.use(requireJson);
    app.use(createSessionMiddleware());

    app.get("/api/health", async (_req, res) => {
        await prisma.$queryRaw`SELECT 1`;
        res.json({ status: "ok" });
    });

    const openApi = buildOpenApiDocument();
    app.get("/api/docs/openapi.json", (_req, res) => res.json(openApi));
    app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApi));

    app.use("/api", createAuthRouter());
    app.use("/api", createUsersRouter());
    app.use("/api", createAuditRouter());
    app.use("/api", createVotingsRouter());
    app.use("/api", createReportsRouter());
    app.use("/api", createBudgetRouter());
    app.use("/api", createCategoriesRouter());
    app.use("/api", createRequestsRouter());
    app.use("/api", createPaymentsRouter());
    app.use("/api", createDashboardRouter());

    app.use(notFound);
    app.use(errorHandler);

    return app;
}
