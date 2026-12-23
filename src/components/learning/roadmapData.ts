import type { Roadmap, RoadmapNode, TopicStatus } from '../../types/course';
import type { TopicLearning } from '../../types/topicLearning';

export type MasteryEvidence = Record<string, TopicLearning['mastery']>;
export type RoadmapFilter = 'all' | TopicStatus | 'optional' | 'mastered';

export function ancestors(nodes: RoadmapNode[], id: string) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const result = new Set<string>();
  let parent = byId.get(id)?.parent_id;
  while (parent && !result.has(parent)) {
    result.add(parent);
    parent = byId.get(parent)?.parent_id;
  }
  return result;
}


export function groupCounts(nodes: RoadmapNode[]) {
  const counts: Record<string, number> = {};
  for (const node of nodes) {
    if (node.kind !== 'topic') continue;
    for (const parent of ancestors(nodes, node.id)) counts[parent] = (counts[parent] ?? 0) + 1;
  }
  return counts;
}

export function visibleRoadmap(graph: Roadmap, collapsed: ReadonlySet<string>, selectedId?: string): Roadmap {
  if (!collapsed.size) return graph;
  const owner = new Map(graph.nodes.map(node => [node.id, [...ancestors(graph.nodes, node.id)].find(id => collapsed.has(id))]));
  const visible = new Set(graph.nodes.filter(node => !owner.get(node.id)).map(node => node.id));
  function reveal(id: string) {
    visible.add(id);
    for (const parent of ancestors(graph.nodes, id)) visible.add(parent);
  }
  if (selectedId) {
    reveal(selectedId);
    if (graph.nodes.some(node => node.id === selectedId && node.kind === "topic")) {
      for (const id of focusRelationships(graph, selectedId).nodes) reveal(id);
    }
  }
  // Keep prerequisite endpoints that cross collapsed group boundaries. Internal links
  // remain in the saved graph and reappear when the group is expanded.
  for (const edge of graph.edges) {
    if (edge.kind === "prerequisite" && owner.get(edge.source) !== owner.get(edge.target)) {
      reveal(edge.source);
      reveal(edge.target);
    }
  }
  return { ...graph, nodes: graph.nodes.filter(node => visible.has(node.id)), edges: graph.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target)) };
}

export function focusRelationships(graph: Roadmap, selectedId?: string) {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  if (!selectedId) return { nodes, edges };
  nodes.add(selectedId);
  // Follow the prerequisite arrows upstream; direct dependents are context, not prerequisites.
  const upstream = new Set([selectedId]);
  let prior = -1;
  while (prior !== upstream.size) {
    prior = upstream.size;
    for (const edge of graph.edges) {
      if (edge.kind === 'prerequisite' && upstream.has(edge.target)) {
        upstream.add(edge.source);
        edges.add(edge.id);
      }
    }
  }
  for (const id of upstream) nodes.add(id);
  for (const edge of graph.edges) {
    if (edge.source === selectedId || edge.target === selectedId) {
      nodes.add(edge.source);
      nodes.add(edge.target);
      edges.add(edge.id);
    }
  }
  return { nodes, edges };
}

export function matchesRoadmapFilter(node: RoadmapNode, filter: RoadmapFilter, mastery: MasteryEvidence) {
  if (filter === 'all') return true;
  if (node.kind !== 'topic') return false;
  if (filter === 'mastered') return mastery[node.id]?.status === 'mastered';
  if (filter === 'optional') return !node.required;
  return node.status === filter;
}

export function findRoadmapTopics(nodes: RoadmapNode[], query: string, filter: RoadmapFilter, mastery: MasteryEvidence) {
  const search = query.trim().toLocaleLowerCase();
  return nodes.filter(node => (!search || node.title.toLocaleLowerCase().includes(search)) && matchesRoadmapFilter(node, filter, mastery));
}

export function roadmapCounts(nodes: RoadmapNode[], mastery: MasteryEvidence) {
  const topics = nodes.filter(node => node.kind === 'topic');
  const optional = topics.filter(node => !node.required);
  const checked = topics.filter(node => mastery[node.id]);
  return {
    topics: topics.length, complete: topics.filter(node => node.status === 'completed').length,
    optional: optional.length, optionalComplete: optional.filter(node => node.status === 'completed').length,
    checked: checked.length, mastered: checked.filter(node => mastery[node.id].status === 'mastered').length,
  };
}

export function nodeClassification(node: RoadmapNode) {
  return node.kind === 'stage' ? node.parent_id === null ? 'Curriculum root' : 'Learning stage' : node.kind === 'group' ? 'Topic group' : node.required ? 'Required topic' : 'Optional topic';
}


export function initialCollapsedGroups(graph: Roadmap, focusId?: string) {
  if (graph.nodes.filter(node => node.kind === "topic").length <= 24) return new Set<string>();
  const open = focusId ? ancestors(graph.nodes, focusId) : new Set<string>();
  return new Set(graph.nodes.filter(node => node.kind === "group" && node.id !== focusId && !open.has(node.id)).map(node => node.id));
}
