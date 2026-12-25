export type SafeBlock =
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'p'; text: string };

/**
 * Safely parses plain/lightweight Markdown lesson text into structured React nodes.
 * Zero raw HTML injection.
 */
export function parseSafeArticleBlocks(rawText: string): SafeBlock[] {
  if (!rawText) return [];
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: SafeBlock[] = [];
  let listBuffer: string[] = [];

  const flushList = () => {
    if (listBuffer.length > 0) {
      blocks.push({ type: 'ul', items: listBuffer });
      listBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('## ')) {
      flushList();
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
      continue;
    }

    if (line.startsWith('### ')) {
      flushList();
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2).trim());
      continue;
    }

    if (line.startsWith('> ')) {
      flushList();
      blocks.push({ type: 'quote', text: line.slice(2).trim() });
      continue;
    }

    flushList();
    blocks.push({ type: 'p', text: line });
  }

  flushList();
  return blocks;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, 'https://academy.infinox.com');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getTierRank(tier: string): number {
  switch (tier) {
    case 'VIP_CLIENT':
      return 4;
    case 'LIVE_CLIENT':
      return 3;
    case 'DEMO_TRADER':
      return 2;
    default:
      return 1;
  }
}

export function isPasswordStrong(password: string): boolean {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/.test(password);
}
