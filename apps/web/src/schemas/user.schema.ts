import { z } from 'zod';
import type { Role } from '@/types';

const ROLES = [
  'PROFESSOR',
  'COUNCIL_MEMBER',
  'HEAD',
  'FINANCIAL_ADMIN',
] as const satisfies readonly Role[];

export const roleSchema = z.enum(ROLES, {
  message: 'Selecione um perfil de acesso válido',
});

const tenureFields = {
  role: roleSchema,
  startsAt: z.string().min(1, 'Informe a data de início da vigência'),
  endsAt: z.string().optional(),
};

function validateTenureRules(
  data: { role: Role; startsAt: string; endsAt?: string },
  ctx: z.RefinementCtx,
  hasActiveHead: boolean,
) {
  if (hasActiveHead && data.role === 'HEAD') {
    ctx.addIssue({
      code: 'custom',
      path: ['role'],
      message:
        'Já existe outro Chefe de Departamento com mandato vigente ativo.',
    });
  }

  // A API recusa início retroativo; YYYY-MM-DD no fuso local é comparável como texto.
  if (data.startsAt && data.startsAt < new Date().toLocaleDateString('en-CA')) {
    ctx.addIssue({
      code: 'custom',
      path: ['startsAt'],
      message: 'O início da vigência não pode ser anterior a hoje.',
    });
  }

  if (data.endsAt && data.startsAt) {
    const startMs = Date.parse(data.startsAt);
    const endMs = Date.parse(data.endsAt);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs < startMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'A data de término não pode ser anterior ao início.',
      });
    }
  }
}

export function createInviteUserSchema(hasActiveHead: boolean) {
  return z
    .object({
      name: z.string().trim().min(3, 'Informe o nome completo do usuário').max(120),
      email: z
        .string()
        .trim()
        .email('E-mail inválido'),
      role: roleSchema,
    })
    .superRefine((data, ctx) => {
      if (hasActiveHead && data.role === 'HEAD') {
        ctx.addIssue({
          code: 'custom',
          path: ['role'],
          message:
            'Já existe outro Chefe de Departamento com mandato vigente ativo.',
        });
      }
    });
}

export function createAssignProfileSchema(hasActiveHead: boolean) {
  return z
    .object({
      ...tenureFields,
    })
    .superRefine((data, ctx) => validateTenureRules(data, ctx, hasActiveHead));
}

export type InviteUserFormData = z.infer<
  ReturnType<typeof createInviteUserSchema>
>;
export type AssignProfileFormData = z.infer<
  ReturnType<typeof createAssignProfileSchema>
>;

