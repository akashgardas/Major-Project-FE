import { useState } from 'react';
import { ChevronDown, ChevronRight, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RoadmapNode } from '../../types/course';
import { ancestors, findRoadmapTopics, groupCounts, nodeClassification } from './roadmapData';
import type { MasteryEvidence, RoadmapFilter } from './roadmapData';
import { TopicBadges, TopicIcon } from './RoadmapPresentation';
import { learningTopicLink } from './topicLinks';

export function RoadmapList({ nodes, selectedId, onSelect, courseId, query = '', filter = 'all', mastery = {}, collapsed, onToggle }: {
  nodes: RoadmapNode[]; selectedId?: string; onSelect: (id: string) => void; courseId?: string;
  query?: string; filter?: RoadmapFilter; mastery?: MasteryEvidence;
  collapsed?: ReadonlySet<string>; onToggle?: (id: string) => void;
}) {
  const [localCollapsed, setLocalCollapsed] = useState<Set<string>>(new Set());
  const closed = collapsed ?? localCollapsed;
  const counts = groupCounts(nodes);
  const byParent = new Map<string | null, RoadmapNode[]>();
  for (const node of [...nodes].sort((a,b) => a.order - b.order)) {
    const siblings = byParent.get(node.parent_id) ?? [];
    siblings.push(node);
    byParent.set(node.parent_id, siblings);
  }
  const filtering = !!query.trim() || filter !== 'all';
  const matches = findRoadmapTopics(nodes, query, filter, mastery);
  const visible = new Set(matches.flatMap(node => [node.id, ...ancestors(nodes, node.id)]));
  const selectedAncestors = selectedId ? ancestors(nodes, selectedId) : new Set<string>();
  function toggle(id: string) {
    if (onToggle) onToggle(id);
    else setLocalCollapsed(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function branch(parent: string | null) {
    const children = byParent.get(parent)?.filter(node => !filtering || visible.has(node.id));
    if (!children?.length) return null;
    return <ol className={parent ? 'roadmap-list-branch' : 'roadmap-list-root'}>
      {children.map(node => {
        const hasChildren = !!byParent.get(node.id)?.length;
        const expanded = filtering || selectedAncestors.has(node.id) || !closed.has(node.id);
        return <li key={node.id} className="min-w-0">
          <div className="roadmap-list-row" data-selected={selectedId === node.id} data-kind={node.kind}>
            {hasChildren && <button type="button" className="roadmap-list-toggle" aria-label={(expanded ? 'Collapse ' : 'Expand ') + node.title} aria-expanded={expanded} disabled={filtering || selectedAncestors.has(node.id)} onClick={() => toggle(node.id)}>{expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</button>}
            <button type="button" aria-pressed={selectedId === node.id} className="roadmap-list-select" onClick={() => onSelect(node.id)}>
              <span className="roadmap-node-icon" data-status={node.status}><TopicIcon node={node} /></span>
              <span className="roadmap-list-title"><small>{nodeClassification(node)}{hasChildren ? ' · ' + (counts[node.id] ?? 0) + ' topics' : ''}</small><strong>{node.title}</strong></span>
              <TopicBadges node={node} mastery={mastery[node.id]} />
            </button>
            {courseId && node.kind === 'topic' && <Link className="roadmap-list-action" to={learningTopicLink({ courseId, topicId: node.id })} aria-label={'Open lesson for ' + node.title}><ArrowRight size={18} /></Link>}
          </div>
          {expanded && branch(node.id)}
        </li>;
      })}
    </ol>;
  }
  return <nav aria-label="Roadmap topics" className="roadmap-list rounded-xl border border-border-subtle bg-surface-card p-3 sm:p-5">
    {matches.length ? branch(null) : <p className="p-4 text-text-secondary">No matching topics. Try a different search or progress filter.</p>}
  </nav>;
}
