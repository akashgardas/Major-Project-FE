import { Graph, layout } from '@dagrejs/dagre';
import type { EdgeLabel, GraphLabel, NodeLabel, Point } from '@dagrejs/dagre';
import type { Roadmap } from '../../types/course';

const nodeWidth = 252;

function titleHeight(title: string) {
  // The card has 222px of usable title width. Estimate conservatively so even
  // CJK text and long unbroken identifiers fit without measuring DOM nodes.
  const availableWidth = 210;
  let lines = 1;
  let occupied = 0;
  for (const word of title.trim().split(/\s+/)) {
    const width = Array.from(word).reduce((sum, character) => {
      if (/[ilI1.,:;!|]/.test(character)) return sum + 6;
      if (/[MWmw]/.test(character)) return sum + 16;
      if (/[A-Z0-9]/.test(character)) return sum + 13;
      if (/[a-z]/.test(character)) return sum + 10;
      return sum + 17;
    }, 0);
    if (!width) continue;
    if (occupied && occupied + width + 5 > availableWidth) {
      lines++;
      occupied = 0;
    }
    lines += Math.floor((width - 1) / availableWidth);
    occupied = occupied ? occupied + width + 5 : ((width - 1) % availableWidth) + 1;
  }
  return Math.max(112, 90 + lines * 21);
}

function edgePath(points: Point[]) {
  return points.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
}

export function layoutRoadmap(roadmap: Roadmap) {
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>({ multigraph: true })
    .setGraph({ rankdir: 'TB', nodesep: 28, ranksep: 55, edgesep: 15, marginx: 20, marginy: 20 });
  const nodes = [...roadmap.nodes].sort((a, b) => a.order - b.order);
  for (const node of nodes) {
    graph.setNode(node.id, { width: nodeWidth, height: titleHeight(node.title) });
  }
  const edges = roadmap.edges.filter(edge => graph.hasNode(edge.source) && graph.hasNode(edge.target));
  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target, { weight: edge.kind === 'prerequisite' ? 2 : 1 }, edge.id);
  }

  layout(graph);

  const { width = 0, height = 0 } = graph.graph();
  return {
    bounds: { x: 0, y: 0, width, height },
    nodes: nodes.map(node => {
      const box = graph.node(node.id)!;
      return {
        node, width: box.width, height: box.height,
        x: (box.x ?? 0) - box.width / 2, y: (box.y ?? 0) - box.height / 2,
      };
    }),
    edges: edges.map(edge => ({
      edge, path: edgePath(graph.edge({ v: edge.source, w: edge.target, name: edge.id })?.points ?? []),
    })),
  };
}
