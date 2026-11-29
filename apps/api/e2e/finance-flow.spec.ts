import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from 'playwright/test';
import { Prisma } from '../generated/prisma/client';
import { hashPassword } from '../src/modules/auth/auth.service';
import { closeExpiredVotings } from '../src/modules/votings/votings.service';
import { prisma } from '../src/shared/prisma';

type TestUser = { id: number; email: string };
type Scenario = {
  password: string;
  requester: TestUser;
  head: TestUser;
  councillors: TestUser[];
  categoryId: number;
  description: string;
};

let scenario: Scenario;

function yearInSaoPaulo() {
  return Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric',
  }).format(new Date()));
}

function localDateTime(value: Date) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(value).replace(' ', 'T');
}

async function login(page: Page, user: TestUser, password: string) {
  await page.goto('/login');
  await page.getByTestId('input-login-email').fill(user.email);
  await page.getByTestId('input-login-password').fill(password);
  await page.getByTestId('btn-login-submit').click();
  await expect(page.getByTestId('btn-logout')).toBeVisible();
}

test.beforeAll(async () => {
  const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const password = `E2eTest!${randomBytes(12).toString('hex')}`;
  const passwordHash = await hashPassword(password);
  const now = new Date();
  const startsAt = new Date(now.getTime() - 60_000);

  async function createUser(role: 'HEAD' | 'PROFESSOR' | 'COUNCIL_MEMBER', name: string): Promise<TestUser> {
    const user = await prisma.user.create({
      data: {
        name,
        email: `${role.toLowerCase()}-${randomBytes(3).toString('hex')}-${suffix}@example.test`,
        passwordHash,
        roleAssignments: { create: [{ role, startsAt }] },
      },
    });
    return { id: user.id, email: user.email };
  }

  // O banco de testes pode ter dados de uma execucao anterior.
  // Reaproveita a Chefia vigente porque o backend permite somente uma.
  const activeHead = await prisma.roleAssignment.findFirst({
    where: { role: 'HEAD', startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    include: { user: true },
  });
  const head = activeHead
    ? await prisma.user.update({
        where: { id: activeHead.user.id },
        data: { passwordHash },
        select: { id: true, email: true },
      })
    : await createUser('HEAD', 'Chefia E2E');
  const requester = await createUser('PROFESSOR', 'Solicitante E2E');
  const councillors = [
    await createUser('COUNCIL_MEMBER', 'Conselheiro E2E 1'),
    await createUser('COUNCIL_MEMBER', 'Conselheiro E2E 2'),
  ];

  const year = yearInSaoPaulo();
  await prisma.budget.upsert({
    where: { year },
    update: {},
    create: { year, initialAmount: new Prisma.Decimal('100000000.00'), createdById: head.id },
  });
  // Mantem um limite pequeno para forcar a votacao, inclusive em reexecucoes.
  const activeLimit = await prisma.approvalLimit.findFirst({
    where: { validFrom: { lte: now },
      OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
    orderBy: { validFrom: 'desc' },
  });
  if (activeLimit) {
    await prisma.approvalLimit.update({
      where: { id: activeLimit.id },
      data: { amount: new Prisma.Decimal('100.00') },
    });
  } else {
    await prisma.approvalLimit.create({
      data: {
        amount: new Prisma.Decimal('100.00'),
        periodMonths: 6,
        validFrom: startsAt,
        createdById: head.id,
      },
    });
  }
  const category = await prisma.expenseCategory.create({
    data: { name: `Materiais E2E ${suffix}`, active: true },
  });
  scenario = {
    password, head, requester, councillors,
    categoryId: category.id,
    description: `Solicitacao automatizada Playwright ${suffix}`,
  };
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('login, solicitacao, votacao e pagamento', async ({ browser, page }) => {
  const { password, head, requester, councillors, categoryId, description } = scenario;

  await test.step('Docente faz login e cria solicitacao acima do limite', async () => {
    await login(page, requester, password);
    await page.goto('/solicitacoes');
    await expect(page.getByTestId('requests-page')).toBeVisible();
    await page.getByTestId('btn-new-request').click();
    await expect(page.getByTestId('modal-request')).toBeVisible();
    await page.getByTestId('select-category').click();
    await page.getByTestId(`select-category-option-${categoryId}`).click();
    await page.getByTestId('input-amount').fill('500,00');
    await page.getByTestId('input-description').fill(description);
    await page.getByTestId('btn-submit-request').click();
    await expect(page.getByTestId('modal-request')).toBeHidden();
  });

  const request = await prisma.request.findFirst({
    where: { requesterId: requester.id, description },
    orderBy: { id: 'desc' },
  });
  expect(request, 'A solicitacao precisa existir no banco isolado').not.toBeNull();
  expect(request?.status).toBe('AWAITING_VOTING');
  const requestId = request!.id;

  const headContext = await browser.newContext();
  const headPage = await headContext.newPage();
  let votingId = 0;
  try {
    await test.step('Chefia abre uma votacao', async () => {
      await login(headPage, head, password);
      await headPage.goto(`/solicitacoes/${requestId}`);
      await expect(headPage.getByTestId('request-detail-page')).toBeVisible();
      await headPage.getByRole('button', { name: 'Abrir votação' }).click();
      await expect(headPage.getByTestId('open-voting-dialog')).toBeVisible();
      const deadline = new Date(Date.now() + 10 * 60_000);
      await headPage.getByTestId('input-voting-deadline').fill(localDateTime(deadline));
      await headPage.getByTestId('btn-confirm-open-voting').click();
      await expect(headPage.getByTestId('open-voting-dialog')).toBeHidden();
      await expect.poll(async () => {
        const voting = await prisma.voting.findFirst({
          where: { requestId }, orderBy: { id: 'desc' }, select: { id: true },
        });
        return voting?.id ?? 0;
      }).toBeGreaterThan(0);
      const voting = await prisma.voting.findFirst({ where: { requestId }, orderBy: { id: 'desc' } });
      votingId = voting!.id;
    });

    await test.step('Dois conselheiros aprovam a solicitacao', async () => {
      for (const member of councillors) {
        const context = await browser.newContext();
        try {
          const memberPage = await context.newPage();
          await login(memberPage, member, password);
          await memberPage.goto(`/deliberacoes/${votingId}`);
          await expect(memberPage.getByTestId('voting-detail-page')).toBeVisible();
          await memberPage.getByTestId('btn-vote-approve').click();
          await memberPage.getByTestId('btn-confirm-voting-decision').click();
          await expect.poll(() => prisma.vote.count({ where: { votingId } })).toBe(
            councillors.indexOf(member) + 1,
          );
        } finally {
          await context.close();
        }
      }
    });

    await test.step('Encerramento do prazo aprova e provisiona', async () => {
      // Simula o relogio do encerramento, usando o service real, sem esperar 10 minutos.
      const results = await closeExpiredVotings(new Date(Date.now() + 15 * 60_000));
      expect(results).toEqual(expect.arrayContaining([{ id: votingId, outcome: 'APPROVED' }]));
      await expect.poll(async () => (
        await prisma.request.findUnique({ where: { id: requestId }, select: { status: true } })
      )?.status).toBe('PROVISIONED');
    });

    await test.step('Chefia registra o pagamento na tela', async () => {
      await headPage.goto(`/solicitacoes/${requestId}`);
      await expect(headPage.getByTestId('request-detail-page')).toBeVisible();
      await headPage.getByRole('button', { name: 'Registrar pagamento' }).click();
      await headPage.getByRole('button', { name: 'Confirmar pagamento' }).click();
      await expect.poll(async () => (
        await prisma.request.findUnique({ where: { id: requestId }, select: { status: true } })
      )?.status).toBe('PAID');
      const payment = await prisma.payment.findUnique({ where: { requestId } });
      expect(payment?.paidAmount.toString()).toBe('500');
    });
  } finally {
    await headContext.close();
  }
});
