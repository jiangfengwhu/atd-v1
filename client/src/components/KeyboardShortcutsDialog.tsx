import { Keyboard } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ShortcutItem {
  keys: string[];
  description: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ReadonlyArray<ShortcutGroup> = [
  {
    title: '浏览导航',
    items: [
      { keys: ['j'], description: '切换到下一条动态' },
      { keys: ['k'], description: '切换到上一条动态' },
      { keys: ['Enter'], description: '打开当前聚焦的动态详情' },
    ],
  },
  {
    title: '动态互动',
    items: [
      { keys: ['l'], description: '点赞或取消点赞当前聚焦动态' },
      {
        keys: ['r'],
        description: '原地快速回复当前聚焦动态（详情页直接聚焦评论框）',
      },
    ],
  },
  {
    title: '全局操作',
    items: [
      { keys: ['n'], description: '打开发布动态弹窗' },
      { keys: ['/'], description: '聚焦搜索框或打开全局搜索浮层' },
      { keys: ['?'], description: '打开键盘快捷键帮助' },
      { keys: ['Esc'], description: '关闭当前弹窗、菜单或浮层' },
    ],
  },
];

export interface KeyboardShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: KeyboardShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="keyboard-shortcuts-dialog"
        className="max-w-md"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <span>键盘快捷键</span>
          </DialogTitle>
          <DialogDescription>
            在非输入状态下使用以下快捷键，高效浏览和互动
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-ink-muted">
                {group.title}
              </h3>
              <ul className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-surface-subtle/60">
                {group.items.map((item) => (
                  <li
                    key={item.keys.join('+')}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                  >
                    <span className="text-ink-primary">{item.description}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((keyLabel) => (
                        <kbd
                          key={keyLabel}
                          className="inline-flex min-w-[1.625rem] items-center justify-center rounded-md border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-xs font-semibold text-ink-primary shadow-sm"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
