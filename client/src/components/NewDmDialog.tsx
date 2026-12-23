import { ChevronRight } from 'lucide-react';
import * as React from 'react';
import { DmRecipientList } from '@/components/DmRecipientList';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDmRecipientSearch } from '@/hooks/useDmRecipientSearch';
import type { ShareRecipientItem } from '@/lib/api';

interface NewDmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectUser: (userId: string) => void;
}

export function NewDmDialog({
  open,
  onOpenChange,
  onSelectUser,
}: NewDmDialogProps) {
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const { searchQuery, setSearchQuery, recipients, loading, loadError, retry } =
    useDmRecipientSearch({ open });

  const handleSelect = (candidate: ShareRecipientItem) => {
    if (candidate.canMessage === false) return;
    onOpenChange(false);
    onSelectUser(candidate.id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="new-dm-dialog"
        mobileLayout="top"
        className="sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          searchInputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>发起私信</DialogTitle>
          <DialogDescription>
            搜索社区成员昵称或从最近联系人中选择，直接进入一对一私信对话
          </DialogDescription>
        </DialogHeader>

        <DmRecipientList
          className="mt-4"
          searchInputRef={searchInputRef}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          recipients={recipients}
          loading={loading}
          loadError={loadError}
          onRetry={retry}
          onSelectRecipient={handleSelect}
          defaultBioText="点击发起私信对话"
          searchInputTestId="new-dm-search-input"
          listTestId="new-dm-recipient-list"
          getCandidateTestId={(candidate) => `new-dm-candidate-${candidate.id}`}
          renderTrailing={() => (
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
          )}
        />
      </DialogContent>
    </Dialog>
  );
}
