import { isProfileLinkUrlItem, type ProfileLink } from '@shared/profile-links';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import * as React from 'react';

function formatVerifiedTimeLabel(verifiedAt: string): string {
  const date = new Date(verifiedAt);
  return Number.isNaN(date.getTime())
    ? verifiedAt
    : date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
}

export interface ProfilePlainTextFieldPillProps {
  label: string;
  value: string;
  defaultExpanded?: boolean;
}

export function ProfilePlainTextFieldPill({
  label,
  value,
  defaultExpanded = false,
}: ProfilePlainTextFieldPillProps) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);

  return (
    <button
      type="button"
      data-testid="profile-custom-field-text"
      data-expanded={expanded ? 'true' : 'false'}
      aria-expanded={expanded}
      aria-label={`${label}：${value}${expanded ? '（点击收起）' : '（点击展开全文）'}`}
      title={`${label}：${value}`}
      onClick={() => setExpanded((prev) => !prev)}
      className={
        expanded
          ? 'inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-2xl border border-line-strong bg-surface-subtle px-3 py-1.5 text-left text-xs text-ink-secondary transition hover:bg-surface-muted/70'
          : 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-line-subtle bg-surface-subtle px-3 py-1 text-left text-xs text-ink-secondary transition hover:border-line-strong hover:bg-surface-muted/70'
      }
    >
      <span className="shrink-0 font-semibold text-ink-muted">{label}</span>
      <span aria-hidden="true" className="text-line-strong select-none">
        ·
      </span>
      <span
        className={
          expanded
            ? 'min-w-0 break-words whitespace-pre-wrap font-medium text-ink-primary'
            : 'max-w-[240px] truncate font-medium text-ink-primary'
        }
      >
        {value}
      </span>
    </button>
  );
}

export interface ProfileCustomFieldsProps {
  links: ReadonlyArray<ProfileLink>;
}

export function ProfileCustomFields({ links }: ProfileCustomFieldsProps) {
  if (links.length === 0) return null;

  return (
    <div
      data-testid="profile-links-list"
      className="mt-3 flex flex-wrap items-center gap-2"
    >
      {links.map((link) => {
        if (!isProfileLinkUrlItem(link)) {
          return (
            <ProfilePlainTextFieldPill
              key={`text-${link.label}-${link.url}`}
              label={link.label}
              value={link.url}
            />
          );
        }

        const isVerified = Boolean(link.verifiedAt);
        const verifiedTimeLabel = link.verifiedAt
          ? formatVerifiedTimeLabel(link.verifiedAt)
          : '';
        return (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel={
              isVerified
                ? 'me noopener noreferrer'
                : 'me nofollow ugc noopener noreferrer'
            }
            data-verified={isVerified ? 'true' : 'false'}
            aria-label={
              isVerified
                ? `${link.label}（已验证外链，验证时间 ${verifiedTimeLabel}）`
                : `${link.label}（外部链接）`
            }
            title={
              isVerified
                ? `已验证外链 · 验证于 ${verifiedTimeLabel} (${link.url})`
                : `${link.label} (${link.url})`
            }
            className={
              isVerified
                ? 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-success-border/50 bg-success-bg/75 px-3 py-1 text-xs font-medium text-success-fg transition hover:border-success-border/80 hover:bg-success-bg'
                : 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-line-subtle bg-surface-subtle px-3 py-1 text-xs font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text'
            }
          >
            {isVerified ? (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-success-fg"
                aria-hidden="true"
              />
            ) : (
              <ExternalLink
                className="h-3 w-3 shrink-0 opacity-75"
                aria-hidden="true"
              />
            )}
            <span className="max-w-[200px] truncate">{link.label}</span>
          </a>
        );
      })}
    </div>
  );
}
