import { beforeEach, expect, it } from "vitest";
import { Prisma } from "../../../../generated/prisma/client";
import { BusinessRuleError, ConflictError } from "../../../shared/errors";
import { prisma } from "../../../shared/prisma";
import { resetDatabase } from "../../../test/db";
import { holdBudgetWithPendingOutflow, ledgerOf, stillPending } from "../../../test/finance";
import { adjustBudget, createBudget } from "../budget.service";

const D = (v: string) => new Prisma.Decimal(v);
const system = { type: "SYSTEM", job: "test" } as const;
const justification = "Teste";

beforeEach(resetDatabase);

it("ajuste negativo igual ao disponível é aceito", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    const balance = await adjustBudget(system, budget.id, { amount: D("1000.00"), type: "ADJUSTMENT_OUT", justification });
    expect(balance.available).toEqual(D("0.00"));
});

it("ajuste negativo maior que o disponível é rejeitado", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    await expect(adjustBudget(system, budget.id, { amount: D("1000.01"), type: "ADJUSTMENT_OUT", justification }))
        .rejects.toThrow(BusinessRuleError);
});

it("ajuste negativo retorna o saldo correto", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    const balance = await adjustBudget(system, budget.id, { amount: D("500.00"), type: "ADJUSTMENT_OUT", justification });
    expect(balance.available).toEqual(D("500.00"));
});

it("recusa segundo orçamento no mesmo ano", async () => {
    await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    await expect(createBudget(system, { year: 2026, initialAmount: D("500.00") })).rejects.toThrow(ConflictError);
});

it("o banco recusa UPDATE no ledger", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    await adjustBudget(system, budget.id, { amount: D("10.00"), type: "ADJUSTMENT_IN", justification });
    await expect(prisma.ledgerEntry.updateMany({ data: { amount: D("99.00") } })).rejects.toThrow(/só de inclusão/);
});

it("confere o saldo só depois de outra operação em andamento no orçamento terminar", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });
    // Outra operação já travou o orçamento e vai tirar 600 dele; o valor só aparece depois do commit.
    const other = await holdBudgetWithPendingOutflow(budget.id, "600.00");

    const adjusting = adjustBudget(system, budget.id, { amount: D("500.00"), type: "ADJUSTMENT_OUT", justification });
    const outcome = expect(adjusting).rejects.toThrow(BusinessRuleError);
    expect(await stillPending(adjusting)).toBe(true);

    other.release();
    await other.done;
    await outcome;

    // Com 400 disponíveis, 500 não cabem: o ajuste não passou por cima de um saldo velho.
    expect(await ledgerOf(budget.id)).toEqual(["ADJUSTMENT_OUT 600.00"]);
});

it("audita o ajuste com o saldo de antes e o de depois", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });

    await adjustBudget(system, budget.id, { amount: D("300.00"), type: "ADJUSTMENT_OUT", justification });

    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "BUDGET_ADJUSTED", entityId: String(budget.id) } });
    expect(log.before).toMatchObject({ total: "1000.00", available: "1000.00" });
    expect(log.after).toMatchObject({
        entry: { type: "ADJUSTMENT_OUT", amount: "300.00" },
        balance: { total: "700.00", available: "700.00" },
    });
});

it("o 'antes' do segundo ajuste é o 'depois' do primeiro", async () => {
    const budget = await createBudget(system, { year: 2026, initialAmount: D("1000.00") });

    await adjustBudget(system, budget.id, { amount: D("500.00"), type: "ADJUSTMENT_IN", justification });
    await adjustBudget(system, budget.id, { amount: D("200.00"), type: "ADJUSTMENT_OUT", justification });

    const logs = await prisma.auditLog.findMany({ where: { action: "BUDGET_ADJUSTED", entityId: String(budget.id) }, orderBy: { id: "asc" } });
    expect(logs[0].after).toMatchObject({ balance: { total: "1500.00" } });
    expect(logs[1].before).toMatchObject({ total: "1500.00" });
    expect(logs[1].after).toMatchObject({ balance: { total: "1300.00" } });
});
