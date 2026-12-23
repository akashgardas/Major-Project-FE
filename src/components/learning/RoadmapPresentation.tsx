import { BookOpen, CheckCircle2, Circle, Clock, Folder, GraduationCap, Layers, Search, X } from 'lucide-react';
import type { RoadmapNode } from '../../types/course';
import { topicStatuses } from './courseView';
import { findRoadmapTopics, nodeClassification } from './roadmapData';
import type { MasteryEvidence, RoadmapFilter } from './roadmapData';

export function TopicIcon({ node }: { node: RoadmapNode }) {
  const Icon = node.kind === 'stage' ? Layers : node.kind === 'group' ? Folder : node.status === 'completed' ? CheckCircle2 : node.status === 'in_progress' ? Clock : Circle;
  return <Icon size={18} strokeWidth={1.8} aria-hidden="true" />;
}

export function TopicBadges({ node, mastery }: { node: RoadmapNode; mastery?: MasteryEvidence[string] }) {
  return <span className="roadmap-badges"><span className="roadmap-flow-status" data-status={node.status}>{topicStatuses[node.status]}</span>
    {mastery?.status === 'mastered' && <span className="roadmap-mastery"><GraduationCap size={14} aria-hidden="true" />Mastered</span>}
  </span>;
}

export function RoadmapSearch({ nodes, query, filter, mastery, onQuery, onFilter, onSelect }: {
  nodes: RoadmapNode[]; query: string; filter: RoadmapFilter; mastery: MasteryEvidence;
  onQuery: (query: string) => void; onFilter: (filter: RoadmapFilter) => void; onSelect: (id: string) => void;
}) {
  const results = findRoadmapTopics(nodes, query, filter, mastery);
  const searching = !!query.trim();
  return <div className="roadmap-search-area">
    <div className="roadmap-search-row">
      <label className="roadmap-search"><Search size={18} aria-hidden="true" /><input aria-label="Search roadmap topics" placeholder="Find a topic..." value={query} onChange={event => onQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && searching && results[0]) { event.preventDefault(); onSelect(results[0].id); } if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); onQuery(''); } }} />
        {query && <button type="button" aria-label="Clear topic search" onClick={() => onQuery('')}><X size={16} /></button>}
      </label>
      <select aria-label="Filter roadmap progress" className="roadmap-filter" value={filter} onChange={event => onFilter(event.target.value as RoadmapFilter)}>
        <option value="all">All topics</option><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="optional">Optional topics</option><option value="mastered">Mastered (checked)</option>
      </select>
    </div>
    {searching && <div className="roadmap-search-results" aria-label="Topic search results">
      <p role="status">{results.length} matching {results.length === 1 ? 'item' : 'items'}{results.length > 8 ? ' · showing first 8' : ''}</p>
      {results.slice(0, 8).map(node => <button type="button" key={node.id} onClick={() => onSelect(node.id)}><BookOpen size={15} aria-hidden="true" /><span>{node.title}</span><small>{nodeClassification(node)}</small></button>)}
    </div>}
  </div>;
}
