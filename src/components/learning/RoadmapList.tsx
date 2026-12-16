import type { RoadmapNode } from '../../types/course';
import { topicStatuses } from './courseView';

export function RoadmapList({ nodes, selectedId, onSelect }: {
  nodes: RoadmapNode[]; selectedId?: string; onSelect: (id: string) => void;
}) {
  const byParent = new Map<string | null, RoadmapNode[]>();
  for (const node of nodes) {
    const siblings = byParent.get(node.parent_id) ?? [];
    siblings.push(node);
    byParent.set(node.parent_id, siblings);
  }
  function branch(parent: string | null) {
    const children = byParent.get(parent);
    if (!children) return null;
    return (
      <ol className={parent ? 'ml-2 space-y-1 border-l border-border-subtle pl-2 sm:ml-4 sm:pl-3' : 'space-y-2'}>
        {children.map(node => (
          <li key={node.id} className="min-w-0 space-y-1">
            <button type="button" aria-pressed={selectedId === node.id} onClick={() => onSelect(node.id)}
              className={`flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left
                hover:bg-surface-subtle ${selectedId === node.id ? 'bg-surface-subtle ring-1 ring-copper' : ''}`}>
              <span className={`min-w-0 break-words text-sm ${node.kind === 'topic' ? 'font-medium' : 'font-bold'}`}>{node.title}</span>
              <span className="text-xs text-text-secondary">{node.kind === 'topic' && !node.required ? 'Optional · ' : ''}{topicStatuses[node.status]}</span>
            </button>
            {branch(node.id)}
          </li>
        ))}
      </ol>
    );
  }
  return <nav aria-label="Roadmap topics" className="rounded-xl border border-border-subtle bg-surface-card p-3 sm:p-5">{branch(null)}</nav>;
}
