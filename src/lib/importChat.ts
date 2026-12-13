import type { Role } from '../types';

export interface ImportedChat {
  title: string;
  messages: Array<{ role: Role; content: string; createdAt: number }>;
}

interface GptNode {
  id: string;
  parent?: string | null;
  children?: string[];
  message?: {
    author?: { role?: string };
    content?: { parts?: unknown[]; content_type?: string };
    create_time?: number;
  };
}

interface GptConversation {
  title?: string;
  mapping?: Record<string, GptNode>;
  current_node?: string;
  create_time?: number;
}

/** Imports the `conversations.json` file from a ChatGPT data export. */
export function parseChatgptExport(raw: string): ImportedChat[] {
  const data = JSON.parse(raw) as GptConversation[];
  if (!Array.isArray(data)) throw new Error('Expected an array of conversations');

  const result: ImportedChat[] = [];
  for (const convo of data) {
    const mapping = convo.mapping;
    if (!mapping) continue;
    const roots = Object.values(mapping).filter((n) => !n.parent);
    const messages: ImportedChat['messages'] = [];
    const visited = new Set<string>();

    const walk = (node: GptNode | undefined) => {
      if (!node || visited.has(node.id)) return;
      visited.add(node.id);
      const role = node.message?.author?.role;
      const parts = node.message?.content?.parts;
      if ((role === 'user' || role === 'assistant' || role === 'system') && Array.isArray(parts)) {
        const content = parts.filter((p): p is string => typeof p === 'string').join('\n').trim();
        if (content) {
          messages.push({
            role,
            content,
            createdAt: node.message?.create_time ? node.message.create_time * 1000 : (convo.create_time ?? Date.now() / 1000) * 1000,
          });
        }
      }
      for (const childId of node.children ?? []) walk(mapping[childId]);
    };

    // Prefer the current branch, then fall back to every root.
    if (convo.current_node && mapping[convo.current_node]) {
      const chain: GptNode[] = [];
      let node: GptNode | undefined = mapping[convo.current_node];
      while (node) {
        chain.unshift(node);
        node = node.parent ? mapping[node.parent] : undefined;
      }
      chain.forEach(walk);
    }
    roots.forEach(walk);

    if (messages.length) result.push({ title: convo.title?.trim() || 'Imported chat', messages });
  }
  return result;
}
