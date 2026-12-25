'use client';

import { useMemo } from 'react';
import { parseSafeArticleBlocks } from '@/lib/security/safe-text';

/**
 * Renders structured lesson text using safe React nodes — strictly zero HTML injection.
 */
export function SafeArticleRenderer({ content }: { content: string }) {
  const blocks = useMemo(() => parseSafeArticleBlocks(content), [content]);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <article className="space-y-4 text-sm leading-8 text-ink-secondary">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'h2':
            return (
              <h2 key={index} className="pt-3 text-xl font-bold text-white">
                {block.text}
              </h2>
            );
          case 'h3':
            return (
              <h3 key={index} className="pt-2 text-base font-semibold text-gold-cta">
                {block.text}
              </h3>
            );
          case 'quote':
            return (
              <blockquote
                key={index}
                className="border-s-2 border-copper-glow bg-copper-deep/15 px-4 py-3 text-white/90"
              >
                {block.text}
              </blockquote>
            );
          case 'ul':
            return (
              <ul key={index} className="list-disc space-y-1.5 ps-6 text-white/85">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{item}</li>
                ))}
              </ul>
            );
          default:
            return (
              <p key={index} className="text-ink-secondary">
                {block.text}
              </p>
            );
        }
      })}
    </article>
  );
}
