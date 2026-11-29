import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/shared';
import { CurrencyInput } from '@/components/shared/currency-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  approvalLimitSchema,
  budgetAdjustmentSchema,
  budgetSchema,
  moneyToApi,
  type ApprovalLimitFormValues,
  type BudgetAdjustmentFormValues,
  type BudgetFormValues,
} from '@/schemas/finance.schema';
import {
  useAdjustBudget,
  useCreateApprovalLimit,
  useCreateBudget,
} from '../api';

const currentYear = new Date().getFullYear();

const moneyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const formatMoney = (value: string) => moneyFormatter.format(Number(moneyToApi(value)));

interface OpenDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-red-600">{message}</p> : null;
}

export function BudgetDialog({ open, onOpenChange }: OpenDialogProps) {
  const mutation = useCreateBudget();
  const [pending, setPending] = useState<BudgetFormValues | null>(null);
  const form = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { year: currentYear, initialAmount: '' },
  });

  const submit = form.handleSubmit((values) => setPending(values));

  const confirm = () => {
    if (!pending) return;
    mutation.mutate(
      { year: pending.year, initialAmount: moneyToApi(pending.initialAmount) },
      {
        onSuccess: () => {
          setPending(null);
          form.reset({ year: currentYear, initialAmount: '' });
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo orçamento anual</DialogTitle>
          <DialogDescription>Cadastre o valor inicial disponível para o exercício.</DialogDescription>
        </DialogHeader>
        <form id="budget-form" onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="budget-year">Ano</Label>
            <Input id="budget-year" type="number" min={2000} max={2100} {...form.register('year', { valueAsNumber: true })} />
            <FieldError message={form.formState.errors.year?.message} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="budget-amount">Valor inicial</Label>
            <Controller
              control={form.control}
              name="initialAmount"
              render={({ field }) => (
                <CurrencyInput id="budget-amount" value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />
              )}
            />
            <FieldError message={form.formState.errors.initialAmount?.message} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button form="budget-form" type="submit" disabled={mutation.isPending} className="bg-[#164E3F] text-white hover:bg-[#0F382C]">
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Criar orçamento
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={pending !== null}
          onOpenChange={(nextOpen) => !nextOpen && setPending(null)}
          title={`Criar o orçamento de ${pending?.year ?? ''}?`}
          description={pending ? `O exercício será aberto com ${formatMoney(pending.initialAmount)} disponíveis.` : ''}
          confirmLabel="Criar orçamento"
          onConfirm={confirm}
          isLoading={mutation.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}

export function AdjustmentDialog({
  open,
  onOpenChange,
  budgetId,
}: OpenDialogProps & { budgetId: number | null }) {
  const mutation = useAdjustBudget();
  const [pending, setPending] = useState<BudgetAdjustmentFormValues | null>(null);
  const form = useForm<BudgetAdjustmentFormValues>({
    resolver: zodResolver(budgetAdjustmentSchema),
    defaultValues: { type: 'ADJUSTMENT_IN', amount: '', justification: '' },
  });

  const submit = form.handleSubmit((values) => setPending(values));

  const confirm = () => {
    if (!pending || budgetId === null) return;
    mutation.mutate(
      {
        id: budgetId,
        payload: { ...pending, amount: moneyToApi(pending.amount), justification: pending.justification.trim() },
      },
      {
        onSuccess: () => {
          setPending(null);
          form.reset();
          onOpenChange(false);
        },
      },
    );
  };
  const isOutgoing = pending?.type === 'ADJUSTMENT_OUT';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar orçamento</DialogTitle>
          <DialogDescription>Registre uma suplementação ou redução com justificativa.</DialogDescription>
        </DialogHeader>
        <form id="adjustment-form" onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Tipo de ajuste</Label>
            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <Select items={{ ADJUSTMENT_IN: 'Entrada', ADJUSTMENT_OUT: 'Saída' }} value={field.value} onValueChange={(value) => value && field.onChange(value)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADJUSTMENT_IN">Entrada</SelectItem>
                    <SelectItem value="ADJUSTMENT_OUT">Saída</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adjustment-amount">Valor</Label>
            <Controller
              control={form.control}
              name="amount"
              render={({ field }) => <CurrencyInput id="adjustment-amount" value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />}
            />
            <FieldError message={form.formState.errors.amount?.message} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adjustment-justification">Justificativa</Label>
            <Textarea id="adjustment-justification" rows={4} maxLength={500} {...form.register('justification')} />
            <FieldError message={form.formState.errors.justification?.message} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button form="adjustment-form" type="submit" disabled={mutation.isPending || budgetId === null} className="bg-[#164E3F] text-white hover:bg-[#0F382C]">
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Registrar ajuste
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={pending !== null}
          onOpenChange={(nextOpen) => !nextOpen && setPending(null)}
          title={isOutgoing ? 'Registrar saída do orçamento?' : 'Registrar entrada no orçamento?'}
          description={pending ? `${isOutgoing ? 'Serão retirados' : 'Serão acrescentados'} ${formatMoney(pending.amount)} ${isOutgoing ? 'do' : 'ao'} saldo disponível. O lançamento fica no histórico e não pode ser apagado.` : ''}
          confirmLabel={isOutgoing ? 'Confirmar saída' : 'Confirmar entrada'}
          variant={isOutgoing ? 'destructive' : 'default'}
          onConfirm={confirm}
          isLoading={mutation.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}

export function ApprovalLimitDialog({ open, onOpenChange }: OpenDialogProps) {
  const mutation = useCreateApprovalLimit();
  const [pending, setPending] = useState<ApprovalLimitFormValues | null>(null);
  const form = useForm<ApprovalLimitFormValues>({
    resolver: zodResolver(approvalLimitSchema),
    defaultValues: { amount: '', periodMonths: 6, validFrom: '' },
  });

  const submit = form.handleSubmit((values) => setPending(values));

  const confirm = () => {
    if (!pending) return;
    mutation.mutate(
      {
        amount: moneyToApi(pending.amount),
        periodMonths: pending.periodMonths,
        ...(pending.validFrom
          ? { validFrom: new Date(`${pending.validFrom}T00:00:00`).toISOString() }
          : {}),
      },
      {
        onSuccess: () => {
          setPending(null);
          form.reset();
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo limite de aprovação</DialogTitle>
          <DialogDescription>O novo limite encerra a vigência do limite anterior.</DialogDescription>
        </DialogHeader>
        <form id="limit-form" onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="limit-amount">Valor</Label>
            <Controller control={form.control} name="amount" render={({ field }) => <CurrencyInput id="limit-amount" value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />} />
            <FieldError message={form.formState.errors.amount?.message} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="limit-period">Período (meses)</Label>
              <Input id="limit-period" type="number" min={1} max={120} {...form.register('periodMonths', { valueAsNumber: true })} />
              <FieldError message={form.formState.errors.periodMonths?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="limit-from">Início (opcional)</Label>
              <Input id="limit-from" type="date" {...form.register('validFrom')} />
              <FieldError message={form.formState.errors.validFrom?.message} />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button form="limit-form" type="submit" disabled={mutation.isPending} className="bg-[#164E3F] text-white hover:bg-[#0F382C]">
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Criar limite
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={pending !== null}
          onOpenChange={(nextOpen) => !nextOpen && setPending(null)}
          title="Criar novo limite de aprovação?"
          description={pending ? `O limite de ${formatMoney(pending.amount)} a cada ${pending.periodMonths} ${pending.periodMonths === 1 ? 'mês' : 'meses'} passa a valer ${pending.validFrom ? `em ${new Date(`${pending.validFrom}T00:00:00`).toLocaleDateString('pt-BR')}` : 'imediatamente'} e encerra a vigência do limite anterior.` : ''}
          confirmLabel="Criar limite"
          onConfirm={confirm}
          isLoading={mutation.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
