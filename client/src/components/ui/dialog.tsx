import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;

export type DialogMobileLayout = 'center' | 'top' | 'drawer';

const MOBILE_LAYOUT_CLASSES: Record<DialogMobileLayout, string> = {
  center:
    'left-1/2 top-1/2 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 max-h-dvh-90',
  top: 'left-1/2 top-safe-3 w-[calc(100vw-1rem)] max-w-lg -translate-x-1/2 translate-y-0 rounded-2xl p-5 pb-safe-5 max-h-dvh-top-sheet sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:-translate-y-1/2 sm:rounded-3xl sm:p-6 sm:max-h-dvh-90',
  drawer:
    'inset-x-0 bottom-0 top-auto left-0 w-full max-w-none translate-x-0 translate-y-0 rounded-t-3xl rounded-b-none border-b-0 p-5 pb-safe-6 max-h-dvh-85 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border-b sm:p-6 sm:max-h-dvh-90',
};

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    hideClose?: boolean;
    mobileLayout?: DialogMobileLayout;
  }
>(
  (
    { className, children, hideClose, mobileLayout = 'center', ...props },
    ref,
  ) => (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm transition-opacity data-[state=open]:animate-in data-[state=closed]:animate-out dark:bg-black/70" />
      <DialogPrimitive.Content
        ref={ref}
        data-mobile-layout={mobileLayout}
        className={cn(
          'fixed z-50 border border-line-subtle bg-surface text-ink-primary shadow-2xl outline-none overflow-y-auto overscroll-contain',
          MOBILE_LAYOUT_CLASSES[mobileLayout],
          className,
        )}
        {...props}
      >
        {children}
        {!hideClose && (
          <DialogPrimitive.Close
            aria-label="关闭弹窗"
            className="absolute right-4 top-4 rounded-full p-2 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  ),
);
DialogContent.displayName = 'DialogContent';

export const SettingsDialogContent = React.forwardRef<
  React.ElementRef<typeof DialogContent>,
  React.ComponentPropsWithoutRef<typeof DialogContent>
>(({ className, mobileLayout = 'drawer', ...props }, ref) => (
  <DialogContent
    ref={ref}
    mobileLayout={mobileLayout}
    className={cn('flex flex-col overflow-hidden', className)}
    {...props}
  />
));
SettingsDialogContent.displayName = 'SettingsDialogContent';

export function SettingsDialogBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-settings-dialog-body=""
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain',
        className,
      )}
      {...props}
    />
  );
}

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1.5 text-left', className)}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      'text-lg font-bold tracking-tight text-ink-primary',
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = 'DialogTitle';

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-ink-muted', className)}
    {...props}
  />
));
DialogDescription.displayName = 'DialogDescription';
