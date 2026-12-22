import { AlertTriangle, Loader2 } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'default';
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  testId?: string;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = '确认',
  cancelLabel = '取消',
  variant = 'destructive',
  loading = false,
  error = null,
  onConfirm,
  testId,
}: ConfirmDialogProps) {
  const cancelButtonRef = React.useRef<HTMLButtonElement>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && loading) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid={testId}
        hideClose={loading}
        className="max-w-md p-6"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelButtonRef.current?.focus();
        }}
        onEscapeKeyDown={(e) => {
          if (loading) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (loading) e.preventDefault();
        }}
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3.5 pr-6">
            <div
              className={cn(
                'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl',
                variant === 'destructive'
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                  : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
              )}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1.5">
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription className="leading-relaxed">
                {description}
              </DialogDescription>
            </DialogHeader>
          </div>

          {children}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200/80 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-400"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button
              ref={cancelButtonRef}
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => handleOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={variant}
              size="sm"
              disabled={loading}
              onClick={() => {
                if (!loading) {
                  void onConfirm();
                }
              }}
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
