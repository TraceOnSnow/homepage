import { ArticleNote } from '@components/common/ArticleNote';
import { useTranslation } from '@hooks/useTranslation';
import { sharePath, shareTitle } from '@lib/library/share';
import { type LibraryWork, showsStatus, statusLabelKey } from '@lib/library/types';
import { formatLibraryDate } from '@lib/library/view';
import { useState } from 'react';

interface Props {
  site: string;
  item: LibraryWork;
  locale: string;
  timeZone: string;
  selected?: boolean;
}

export function LibraryCard({ site, item, locale, timeZone, selected }: Props) {
  const { t } = useTranslation(locale);
  const [copied, setCopied] = useState<'link' | 'text'>();
  const [manual, setManual] = useState('');
  async function copyLink(mode: 'link' | 'text') {
    const url = new URL(sharePath(item.slug), site).href;
    const value = mode === 'link' ? url : `${shareTitle(item, t(`library.${item.type}`))}\n${url}`;
    setManual('');
    setCopied(undefined);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(mode);
    } catch {
      setManual(value);
    }
  }
  const date = item.experiencedAt;
  const mainArticle = item.articles[0];
  const coverAndTitle = (
    <>
      <div className="bangumi-poster">
        {item.coverUrl ? (
          <img
            src={item.coverUrl}
            alt=""
            width={200}
            height={300}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground text-xs">
            {t('bangumi.noImage')}
          </span>
        )}
        {item.status && showsStatus(item.type) && (
          <span className="bangumi-ribbon" data-status={item.status}>
            {t(statusLabelKey(item.status, item.type))}
          </span>
        )}
        {item.cloud && (
          <span className="bangumi-cloud" title={t('library.cloud.hint')}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M17 7a8 8 0 0 0-7.493 5.19l1.874.703A6.002 6.002 0 0 1 23 15a6 6 0 0 1-6 6H7A6 6 0 0 1 5.008 9.339a7 7 0 0 1 13.757-2.143A8 8 0 0 0 17 7"
              />
            </svg>
            <span className="sr-only">{t('library.cloud')}</span>
          </span>
        )}
      </div>
      {!selected && (
        <h2 className="bangumi-title" title={item.title}>
          {item.title}
        </h2>
      )}
    </>
  );
  return (
    <article data-work-slug={item.slug} className="min-w-0" data-selected-work={selected || undefined}>
      {item.sourceUrl ? (
        <a
          aria-label={item.title}
          href={item.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bangumi-card group"
        >
          {coverAndTitle}
        </a>
      ) : (
        <div className="bangumi-card group">{coverAndTitle}</div>
      )}
      {selected && <h2 className="break-words font-bold text-xl">{item.title}</h2>}
      <p className="bangumi-meta">
        <span>
          {t(`library.${item.type}`)}
          {item.year && ` · ${item.year}`}
        </span>
        {item.rating !== undefined && <span className="bangumi-own-score tabular-nums">★ {item.rating}/100</span>}
      </p>
      {date && (
        <p className="mt-1 text-muted-foreground text-xs">
          <time dateTime={date}>{formatLibraryDate(date, locale, timeZone)}</time>
        </p>
      )}
      {selected && item.note && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{item.note}</p>}
      <ArticleNote
        note={selected ? undefined : item.note}
        article={mainArticle}
        expansion={{ expand: t('library.expandNote'), collapse: t('library.collapseNote') }}
      />
      <div className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground text-xs">
        {(['link', 'text'] as const).map((mode) => {
          const label = t(mode === 'link' ? 'cover.copyLink' : 'library.copyTitle');
          return (
            <button
              key={mode}
              type="button"
              data-work-copy={mode === 'link' || undefined}
              data-share-mode={mode}
              className="min-h-10 hover:text-primary hover:underline"
              aria-label={`${label} · ${item.title}`}
              onClick={() => copyLink(mode)}
            >
              <span aria-live="polite">{copied === mode ? t('common.copied') : label}</span>
            </button>
          );
        })}
      </div>
      {manual && (
        <label className="block text-xs">
          {t('common.copyFailed')}
          <textarea
            className="w-full text-xs"
            readOnly
            rows={3}
            value={manual}
            onFocus={(event) => event.target.select()}
            onClick={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </article>
  );
}
