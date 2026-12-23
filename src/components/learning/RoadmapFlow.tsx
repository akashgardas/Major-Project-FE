import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import { Background, BackgroundVariant, BaseEdge, getViewportForBounds, Handle, MarkerType, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import type { Edge, EdgeProps, Node, NodeProps, Viewport } from '@xyflow/react';
import { ChevronDown, ChevronRight, Maximize, Minimize, Minus, Plus, Scan, Map } from 'lucide-react';
import '@xyflow/react/style.css';
import type { Roadmap, RoadmapEdge, RoadmapNode } from '../../types/course';
import { layoutRoadmap } from './dagreLayout';
import { focusRelationships, groupCounts, matchesRoadmapFilter, nodeClassification, visibleRoadmap } from './roadmapData';
import type { MasteryEvidence, RoadmapFilter } from './roadmapData';
import { RoadmapSearch, TopicBadges, TopicIcon } from './RoadmapPresentation';
import './roadmapFlow.css';

type Props = {
  graph: Roadmap; selectedId?: string; recommendedId?: string; onSelect: (id: string) => void;
  collapsed: ReadonlySet<string>; onToggle: (id: string) => void; onExpandAll: () => void;
  mastery: MasteryEvidence; query: string; filter: RoadmapFilter;
  onQuery: (value: string) => void; onFilter: (value: RoadmapFilter) => void;
  focusVersion: number; onReset: () => void;
};
type TopicNode = Node<{ topic: RoadmapNode; active: boolean; dimmed: boolean; mastery?: MasteryEvidence[string]; count?: number; hidden: number; collapsed: boolean; onToggle: (id: string) => void }, 'roadmapTopic'>;
type Connection = Edge<{ kind: RoadmapEdge['kind']; path: string; active: boolean; dimmed: boolean }, 'roadmapConnection'>;
const minZoom = 0.01;
const fitPadding = '7%';

function TopicCard({ id, data }: NodeProps<TopicNode>) {
  const { topic, active, dimmed, mastery, count, hidden, collapsed, onToggle } = data;
  const { getNode, getZoom, setCenter } = useReactFlow<TopicNode, Connection>();
  function revealWhenFocused(event: FocusEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    if (!button.matches(':focus-visible')) return;
    const viewport = button.closest('.react-flow')?.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    const node = getNode(id);
    if (!viewport || !node?.width || !node.height) return;
    const clipped = bounds.left < viewport.left || bounds.right > viewport.right || bounds.top < viewport.top || bounds.bottom > viewport.bottom;
    const zoom = getZoom();
    if (clipped || zoom < 0.8) void setCenter(node.position.x + node.width / 2, node.position.y + node.height / 2, { zoom: Math.max(zoom, 0.8) });
  }
  return <>
    <Handle type="target" position={Position.Top} isConnectable={false} className="roadmap-flow-anchor" />
    <div className="roadmap-node-shell" data-dimmed={dimmed}>
      <button type="button" aria-pressed={active} data-topic-id={id} data-kind={topic.kind} data-required={topic.required}
        data-mastered={mastery?.status === 'mastered'} className="roadmap-flow-node nodrag nopan" onFocus={revealWhenFocused}>
        <span className="roadmap-flow-meta"><span className="roadmap-node-icon" data-status={topic.status}><TopicIcon node={topic} /></span><span>{nodeClassification(topic)}</span></span>
        <span className="roadmap-flow-title">{topic.title}</span>
        <span className="roadmap-node-footer"><TopicBadges node={topic} mastery={mastery} />{count !== undefined && <span className="roadmap-node-count">{count} topics</span>}</span>
      </button>
      {topic.kind !== 'topic' && !!count && <button type="button" className="roadmap-node-toggle nodrag nopan" aria-expanded={!collapsed} aria-label={(collapsed ? 'Expand ' : 'Collapse ') + topic.title} title={collapsed ? hidden + ' hidden topics' : 'Collapse group'} onClick={event => { event.stopPropagation(); onToggle(id); }}>{collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button>}
    </div>
    <Handle type="source" position={Position.Bottom} isConnectable={false} className="roadmap-flow-anchor" />
  </>;
}

function RoadmapConnection({ id, data, markerEnd }: EdgeProps<Connection>) {
  if (!data?.path) return null;
  return <BaseEdge id={id} path={data.path} markerEnd={markerEnd} interactionWidth={0}
    className="roadmap-flow-connection" data-kind={data.kind} data-active={data.active} data-dimmed={data.dimmed} />;
}

const nodeTypes = { roadmapTopic: TopicCard };
const edgeTypes = { roadmapConnection: RoadmapConnection };
function mapNodeColor({ data }: TopicNode) {
  if (data.active) return 'var(--color-copper)';
  if (data.mastery?.status === 'mastered') return 'var(--roadmap-mastery)';
  if (data.topic.status === 'completed') return 'var(--color-success-text)';
  return 'var(--color-soft-navy)';
}

function FlowCanvas({ graph, selectedId, recommendedId, onSelect, collapsed, onToggle, onExpandAll, mastery, query, filter, focusVersion, onReset, expanded, onExpand, onClose }: Props & {
  expanded: boolean; onExpand?: () => void; onClose?: () => void;
}) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const priorFocus = useRef<{ selection?: string; version: number } | null>(null);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [zoom, setZoom] = useState(1);
  const fitPending = useRef(false);
  const { getZoom, setCenter, setViewport, zoomIn, zoomOut } = useReactFlow<TopicNode, Connection>();
  const visible = useMemo(() => visibleRoadmap(graph, collapsed, selectedId), [graph, collapsed, selectedId]);
  const placement = useMemo(() => layoutRoadmap(visible), [visible]);
  const focus = useMemo(() => focusRelationships(graph, selectedId), [graph, selectedId]);
  const counts = useMemo(() => groupCounts(graph.nodes), [graph.nodes]);
  const visibleCounts = useMemo(() => groupCounts(visible.nodes), [visible.nodes]);
  const nodes: TopicNode[] = useMemo(() => placement.nodes.map(({ node, x, y, width, height }) => ({
    id: node.id, type: 'roadmapTopic', position: { x, y }, width, height,
    data: { topic: node, active: node.id === selectedId,
      dimmed: node.id !== selectedId && (!!selectedId && !focus.nodes.has(node.id) || filter !== 'all' && node.kind === 'topic' && !matchesRoadmapFilter(node, filter, mastery) || !!query.trim() && node.kind === 'topic' && !node.title.toLowerCase().includes(query.trim().toLowerCase())),
      mastery: mastery[node.id], count: counts[node.id], hidden: (counts[node.id] ?? 0) - (visibleCounts[node.id] ?? 0), collapsed: collapsed.has(node.id), onToggle },
  })), [placement, selectedId, focus, filter, mastery, query, counts, visibleCounts, collapsed, onToggle]);
  const edges: Connection[] = useMemo(() => placement.edges.map(({ edge, path }) => ({
    id: edge.id, source: edge.source, target: edge.target, type: 'roadmapConnection',
    data: { kind: edge.kind, path, active: focus.edges.has(edge.id), dimmed: !!selectedId && !focus.edges.has(edge.id) },
    markerEnd: edge.kind === 'prerequisite' ? { type: MarkerType.ArrowClosed, width: 13, height: 13, color: 'var(--color-copper)' } : undefined,
  })), [placement, focus, selectedId]);

  const fitViewport = useCallback((): Viewport | undefined => {
    const pane = viewport.current;
    if (!pane?.clientWidth || !pane.clientHeight) return;
    return getViewportForBounds(placement.bounds, pane.clientWidth, pane.clientHeight, minZoom, 1, fitPadding);
  }, [placement.bounds]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = placement.nodes.find(item => item.node.id === (selectedId ?? recommendedId)) ?? placement.nodes[0];
      const fit = fitViewport();
      if (!fit) return;
      if (fitPending.current) {
        fitPending.current = false;
        void setViewport(fit);
      } else if (!initialized.current) {
        initialized.current = true;
        if (target && (selectedId || fit.zoom < 0.78)) {
          void setCenter(target.x + target.width / 2, target.y + target.height / 2, { zoom: 0.95 });
        } else void setViewport(fit);
      } else if (selectedId && (priorFocus.current?.selection !== selectedId || priorFocus.current?.version !== focusVersion) && target) {
        void setCenter(target.x + target.width / 2, target.y + target.height / 2, { zoom: Math.max(0.9, getZoom()) });
      }
      priorFocus.current = { selection: selectedId, version: focusVersion };
    });
    return () => cancelAnimationFrame(frame);
  }, [placement, selectedId, recommendedId, focusVersion, getZoom, setCenter, setViewport, fitViewport]);

  function fitRoadmap() {
    if (collapsed.size) {
      fitPending.current = true;
      onExpandAll();
    } else {
      const fit = fitViewport();
      if (fit) void setViewport(fit);
    }
  }

  const hidden = graph.nodes.length - visible.nodes.length;
  return <div className="roadmap-flow">
    <div className="roadmap-graph-toolbar">
      <div className="roadmap-controls" role="group" aria-label="Roadmap controls">
        <button type="button" className="roadmap-tool" aria-label="Zoom out" onClick={() => void zoomOut()}><Minus size={18} /></button>
        <span className="roadmap-zoom" aria-label="Current zoom">{Math.round(zoom * 100)}%</span>
        <button type="button" className="roadmap-tool" aria-label="Zoom in" onClick={() => void zoomIn()}><Plus size={18} /></button>
        <button type="button" className="roadmap-tool" onClick={fitRoadmap}><Scan size={17} />Fit to view</button>
        <button type="button" className="roadmap-tool" aria-pressed={showMiniMap} onClick={() => setShowMiniMap(value => !value)}><Map size={17} />Mini-map</button>
        <button type="button" className="roadmap-tool" onClick={() => { onReset(); fitRoadmap(); }}>Reset focus</button>
        {!expanded && <button type="button" className="roadmap-tool" aria-label="Expand roadmap" onClick={onExpand}><Maximize size={17} />Expand roadmap</button>}
        {expanded && <button type="button" className="roadmap-tool" aria-label="Close expanded roadmap" autoFocus onClick={onClose}><Minimize size={17} />Close expanded roadmap</button>}
      </div>
      <div className="roadmap-legend" aria-label="Connection legend"><span><i />Hierarchy</span><span><i />Prerequisite → dependent</span>{hidden > 0 && <span>{hidden} nodes hidden by collapsed groups</span>}</div>
    </div>
    <div ref={viewport} className="roadmap-flow-viewport" role="region" aria-label="Interactive course roadmap">
      <ReactFlow<TopicNode, Connection> id={id} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodeClick={(_, node) => onSelect(node.id)} onMove={(_, value) => setZoom(value.zoom)}
        minZoom={minZoom} maxZoom={1.75} panOnDrag nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} elementsSelectable={false}
        deleteKeyCode={null} nodesFocusable={false} edgesFocusable={false} zoomOnScroll={false} preventScrolling={false} defaultMarkerColor={null} attributionPosition="bottom-left">
        <Background variant={BackgroundVariant.Dots} size={1.1} gap={22} />
        {showMiniMap && <MiniMap<TopicNode> pannable zoomable nodeColor={mapNodeColor} ariaLabel="Roadmap mini-map" onClick={(_, point) => void setCenter(point.x, point.y, { zoom: getZoom() })} />}
      </ReactFlow>
    </div>
    <div className="roadmap-canvas-note">{selectedId ? 'Highlighted connections show prerequisites and directly related topics. Reset focus to see the entire map.' : query.trim() || filter !== 'all' ? 'Highlighted topics match your search or progress filter.' : 'Drag to explore the map. Select a topic to see its objectives and learning actions.'}</div>
  </div>;
}

export default function RoadmapFlow(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inline = useRef<HTMLDivElement>(null);
  const selectedInDialog = useRef(false);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    if (expanded) {
      dialog.current?.showModal();
      dialog.current?.querySelector<HTMLButtonElement>('[aria-label="Close expanded roadmap"]')?.focus();
    }
  }, [expanded]);
  return <>
    <div ref={inline}><ReactFlowProvider><FlowCanvas {...props} expanded={false} onExpand={() => { selectedInDialog.current = false; setExpanded(true); }} /></ReactFlowProvider></div>
    <dialog ref={dialog} onClose={() => {
      setExpanded(false);
      if (!selectedInDialog.current) inline.current?.querySelector<HTMLButtonElement>('[aria-label="Expand roadmap"]')?.focus();
    }} aria-label="Expanded roadmap" className="roadmap-flow-dialog">
      {expanded && <>
        <RoadmapSearch nodes={props.graph.nodes} query={props.query} filter={props.filter} mastery={props.mastery} onQuery={props.onQuery} onFilter={props.onFilter} onSelect={id => { selectedInDialog.current = true; dialog.current?.close(); props.onSelect(id); }} />
        <ReactFlowProvider><FlowCanvas {...props} expanded onClose={() => dialog.current?.close()} onSelect={id => { selectedInDialog.current = true; dialog.current?.close(); props.onSelect(id); }} /></ReactFlowProvider>
      </>}
    </dialog>
  </>;
}
