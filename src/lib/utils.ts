export function uid(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

export function clsx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function groupChats<T extends { updatedAt: number; pinned?: boolean }>(items: T[]): Array<[string, T[]]> {
  const sorted = [...items].sort((a, b) => b.updatedAt - a.updatedAt);
  const groups = new Map<string, T[]>();
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const week = new Date(now);
  week.setDate(week.getDate() - 7);

  for (const item of sorted) {
    let label = 'Older';
    if (item.pinned) label = 'Pinned';
    else if (item.updatedAt >= now.getTime() - 24 * 60 * 60 * 1000 && item.updatedAt >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) label = 'Today';
    else if (item.updatedAt >= new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate()).getTime()) label = 'Yesterday';
    else if (item.updatedAt >= week.getTime()) label = 'Previous 7 days';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(item);
  }
  return Array.from(groups.entries());
}

export function downloadText(filename: string, text: string, mime = 'application/json'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function interpolate(template: string, values: Record<string, string>): string {
  return template.replace(/{{\s*([\w.-]+)\s*}}/g, (_, key: string) => values[key.trim()] ?? '');
}

export function templateVars(template: string): string[] {
  const out = new Set<string>();
  for (const m of template.matchAll(/{{\s*([\w.-]+)\s*}}/g)) out.add(m[1].trim());
  return Array.from(out);
}
