import { Graph, layout } from '@dagrejs/dagre';
import type { EdgeLabel, GraphLabel, NodeLabel, Point } from '@dagrejs/dagre';
import type { Roadmap } from '../../types/course';

const nodeWidth = 292;

function titleHeight(title: string) {
  // Reserve a line after 15 wide characters so wrapped labels fit without clipping.
  let lines = 1;
  let occupied = 0;
  for (const word of title.trim().split(/\s+/)) {
    const length = Array.from(word).length;
    if (!length) continue;
    if (occupied && occupied + length + 1 > 15) {
      lines++;
      occupied = 0;
    }
    lines += Math.floor((length - 1) / 15);
    occupied = occupied ? occupied + length + 1 : ((length - 1) % 15) + 1;
  }
  return Math.max(88, 54 + lines * 22);
}

function edgePath(points: Point[]) {
  return points.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
}

export function layoutRoadmap(roadmap: Roadmap) {
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>({ multigraph: true })
    .setGraph({ rankdir: 'TB', nodesep: 52, ranksep: 70, edgesep: 22, marginx: 24, marginy: 24 });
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
