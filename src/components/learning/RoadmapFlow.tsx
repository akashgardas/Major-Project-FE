import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import {
  Background, BackgroundVariant, BaseEdge, getViewportForBounds, Handle, MarkerType, MiniMap, Position, ReactFlow,
  ReactFlowProvider, useReactFlow,
} from '@xyflow/react';
import type { Edge, EdgeProps, FitViewOptions, Node, NodeProps } from '@xyflow/react';
import '@xyflow/react/style.css';
import { secondary } from '../dailyQuiz/styles';
import type { Roadmap, RoadmapEdge, RoadmapNode } from '../../types/course';
import { topicStatuses } from './courseView';
import { layoutRoadmap } from './dagreLayout';
import './roadmapFlow.css';

type Props = { graph: Roadmap; selectedId?: string; onSelect: (id: string) => void };
type TopicNode = Node<{ topic: RoadmapNode; active: boolean }, 'roadmapTopic'>;
type Connection = Edge<{ kind: RoadmapEdge['kind']; path: string; active: boolean }, 'roadmapConnection'>;
const fitPadding = '8%';
const fitOptions: FitViewOptions<TopicNode> = { padding: fitPadding, maxZoom: 1 };
const minZoom = 0.01;

function TopicCard({ id, data }: NodeProps<TopicNode>) {
  const { topic, active } = data;
  const { getNode, getZoom, setCenter } = useReactFlow<TopicNode, Connection>();
  const kind = topic.kind === 'stage' ? 'Stage' : topic.kind === 'group' ? 'Topic group' :
    topic.required ? 'Required topic' : 'Optional topic';

  function revealWhenFocused(event: FocusEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    if (!button.matches(':focus-visible')) return;
    const viewport = button.closest('.react-flow')?.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    const node = getNode(id);
    if (!viewport || !node?.width || !node.height) return;
    const clipped = bounds.left < viewport.left || bounds.right > viewport.right ||
      bounds.top < viewport.top || bounds.bottom > viewport.bottom;
    const zoom = getZoom();
    if (clipped || zoom < 0.7) {
      void setCenter(node.position.x + node.width / 2, node.position.y + node.height / 2, { zoom: Math.max(zoom, 0.7) });
    }
  }

  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className="roadmap-flow-anchor" />
      <button type="button" aria-pressed={active} data-topic-id={id} data-kind={topic.kind}
        className="roadmap-flow-node nodrag nopan" onFocus={revealWhenFocused}>
        <span className="roadmap-flow-meta">
          <span>{kind}</span>
          <span className="roadmap-flow-status" data-status={topic.status}>{topicStatuses[topic.status]}</span>
        </span>
        <span className="roadmap-flow-title">{topic.title}</span>
      </button>
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="roadmap-flow-anchor" />
    </>
  );
}

function RoadmapConnection({ id, data, markerEnd }: EdgeProps<Connection>) {
  if (!data?.path) return null;
  return <BaseEdge id={id} path={data.path} markerEnd={markerEnd} interactionWidth={0}
    className="roadmap-flow-connection" data-kind={data.kind} data-active={data.active} />;
}

const nodeTypes = { roadmapTopic: TopicCard };
const edgeTypes = { roadmapConnection: RoadmapConnection };

function mapNodeColor({ data }: TopicNode) {
  if (data.active) return 'var(--color-copper)';
  if (data.topic.status === 'completed') return 'var(--color-success-text)';
  return 'var(--color-soft-navy)';
}

function FlowCanvas({ graph, selectedId, onSelect }: Props) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const { getZoom, setCenter, setViewport, zoomIn, zoomOut } = useReactFlow<TopicNode, Connection>();
  const placement = useMemo(() => layoutRoadmap(graph), [graph]);
  const nodes: TopicNode[] = placement.nodes.map(({ node, x, y, width, height }) => ({
    id: node.id, type: 'roadmapTopic', position: { x, y }, width, height,
    data: { topic: node, active: node.id === selectedId },
  }));
  const edges: Connection[] = placement.edges.map(({ edge, path }) => ({
    id: edge.id, source: edge.source, target: edge.target, type: 'roadmapConnection',
    data: { kind: edge.kind, path, active: edge.source === selectedId || edge.target === selectedId },
    markerEnd: edge.kind === 'prerequisite' ? { type: MarkerType.ArrowClosed, width: 11, height: 11 } : undefined,
  }));

  function fitRoadmap() {
    const pane = viewport.current;
    if (!pane || !pane.clientWidth || !pane.clientHeight) return;
    void setViewport(getViewportForBounds(
      placement.bounds, pane.clientWidth, pane.clientHeight, minZoom, 1, fitPadding,
    ));
  }

  return (
    <div className="roadmap-flow">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-3 py-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Roadmap controls">
          <button type="button" className={secondary} aria-label="Zoom out" onClick={() => void zoomOut()}>−</button>
          <button type="button" className={secondary} aria-label="Zoom in" onClick={() => void zoomIn()}>+</button>
          <button type="button" className={secondary} onClick={fitRoadmap}>Fit to view</button>
          <button type="button" className={secondary} aria-pressed={showMiniMap}
            onClick={() => setShowMiniMap(value => !value)}>Mini-map</button>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-text-secondary" aria-label="Connection legend">
          <span className="inline-flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-soft-navy" />Hierarchy</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-5 border-t-2 border-copper" />Prerequisite</span>
        </div>
      </div>
      <div ref={viewport} className="roadmap-flow-viewport" role="region" aria-label="Interactive course roadmap">
        <ReactFlow<TopicNode, Connection> id={id} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
          onNodeClick={(_, node) => onSelect(node.id)}
          fitView fitViewOptions={fitOptions} minZoom={minZoom} maxZoom={1.75} panOnDrag
          nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} elementsSelectable={false}
          deleteKeyCode={null} nodesFocusable={false} edgesFocusable={false}
          zoomOnScroll={false} preventScrolling={false}
          defaultMarkerColor={null} attributionPosition="bottom-left">
          <Background variant={BackgroundVariant.Dots} size={1.1} gap={22} />
          {showMiniMap && <MiniMap<TopicNode> pannable zoomable nodeColor={mapNodeColor} ariaLabel="Roadmap mini-map"
            onClick={(_, point) => void setCenter(point.x, point.y, { zoom: getZoom() })} />}
        </ReactFlow>
      </div>
    </div>
  );
}

export default function RoadmapFlow(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    if (expanded) dialog.current?.showModal();
  }, [expanded]);

  return (
    <>
      <div className="mb-3 flex justify-end">
        <button type="button" className={secondary} onClick={() => setExpanded(true)}>Expand roadmap</button>
      </div>
      {!expanded && <ReactFlowProvider><FlowCanvas {...props} /></ReactFlowProvider>}
      <dialog ref={dialog} onClose={() => setExpanded(false)} aria-label="Expanded roadmap" className="roadmap-flow-dialog">
        {expanded && <>
          <div className="mb-3 flex justify-end">
            <button type="button" className={secondary} onClick={() => dialog.current?.close()}>Close expanded roadmap</button>
          </div>
          <ReactFlowProvider>
            <FlowCanvas {...props} onSelect={id => {
              dialog.current?.close();
              props.onSelect(id);
            }} />
          </ReactFlowProvider>
        </>}
      </dialog>
    </>
  );
}
