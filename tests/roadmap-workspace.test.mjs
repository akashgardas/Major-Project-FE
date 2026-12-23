import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutRoadmap } from '../src/components/learning/dagreLayout.ts';
import { ancestors, groupCounts, visibleRoadmap, focusRelationships, findRoadmapTopics, roadmapCounts, initialCollapsedGroups } from '../src/components/learning/roadmapData.ts';

function fixture(groups, topicsPerGroup) {
  const nodes = [], edges = [];
  function add(id, parent_id, kind, extra = {}) {
    nodes.push({ id, title:id, parent_id, kind, order:nodes.length, required:true, status:'not_started', prerequisite_ids:[], ...extra });
    if (parent_id) edges.push({ id:'h-'+id, source:parent_id, target:id, kind:'hierarchy' });
  }
  add('root',null,'stage');
  for (let i=0;i<groups;i++) {
    const group='group-'+i;
    add(group,'root','group');
    for(let j=0;j<topicsPerGroup;j++) {
      const id=group+'-topic-'+j;
      const prerequisite=j ? group+'-topic-'+(j-1) : i ? 'group-'+(i-1)+'-topic-'+(topicsPerGroup-1) : null;
      add(id,group,'topic',{ title:j===1?'A very long title with several words and an unusually long unbroken identifier'.repeat(2):id, prerequisite_ids:prerequisite?[prerequisite]:[], required:j!==2, status:j===0?'completed':'not_started' });
      if(prerequisite) edges.push({id:'p-'+id,source:prerequisite,target:id,kind:'prerequisite'});
    }
  }
  return {course_id:'fixture',nodes,edges,entry_topic_ids:['group-0-topic-0']};
}
for (const [groups, topics] of [[1,3],[4,5],[8,10]]) {
  test('Dagre keeps every connection and non-overlapping nodes for '+groups*topics+' topics',()=>{
    const graph=fixture(groups,topics), placement=layoutRoadmap(graph);
    assert.equal(placement.nodes.length,graph.nodes.length);
    assert.equal(placement.edges.length,graph.edges.length);
    const positions=new Map(placement.nodes.map(item=>[item.node.id,item]));
    for(const {edge,path} of placement.edges) {
      const from=positions.get(edge.source),to=positions.get(edge.target);
      assert.ok(from.y+from.height<to.y);
      assert.match(path,/^M /);
      assert.doesNotMatch(path,/NaN|Infinity/);
    }
    for (const [index,a] of placement.nodes.entries()) for(const b of placement.nodes.slice(index+1)) {
      assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
    }
    assert.equal(positions.get('group-0-topic-0').width,252);
    assert.ok(positions.get('group-0-topic-1').height>positions.get('group-0-topic-0').height);
  });
}
test('collapsing saved groups retains cross-group prerequisites and reveals selected ancestors',()=>{
  const graph=fixture(3,5), before=JSON.stringify(graph);
  const visible=visibleRoadmap(graph,new Set(['group-1']));
  assert.ok(visible.nodes.length<graph.nodes.length);
  assert.ok(visible.nodes.some(node=>node.id==='group-1-topic-0'));
  assert.ok(visible.nodes.some(node=>node.id==='group-1-topic-4'));
  assert.ok(visible.edges.some(edge=>edge.id==='p-group-2-topic-0'));
  assert.ok(!visible.nodes.some(node=>node.id==='group-1-topic-2'));
  assert.ok(visibleRoadmap(graph,new Set(['group-1']),'group-1-topic-2').nodes.some(node=>node.id==='group-1-topic-2'));
  assert.deepEqual(visibleRoadmap(graph,new Set()),graph);
  assert.deepEqual([...ancestors(graph.nodes,'group-1-topic-2')],['group-1','root']);
  assert.equal(groupCounts(graph.nodes)['group-1'],5);
  assert.equal(JSON.stringify(graph),before);
});
test('focus traces upstream prerequisites and direct dependents without changing graph data',()=>{
  const graph=fixture(2,3);
  const focus=focusRelationships(graph,'group-0-topic-1');
  assert.ok(focus.nodes.has('group-0-topic-0'));
  assert.ok(focus.nodes.has('group-0-topic-2'));
  assert.ok(focus.edges.has('p-group-0-topic-1'));
  assert.ok(!focus.nodes.has('group-1-topic-2'));
  assert.equal(focusRelationships(graph).nodes.size,0);
});
test('search, filtering, completion and mastery use independent properties and checked evidence',()=>{
  const graph=fixture(2,3);
  const mastery={'group-0-topic-1':{status:'mastered'},'group-0-topic-0':{status:'developing'}};
  assert.equal(findRoadmapTopics(graph.nodes,'very long','all',mastery).length,2);
  assert.deepEqual(findRoadmapTopics(graph.nodes,'','mastered',mastery).map(node=>node.id),['group-0-topic-1']);
  assert.equal(findRoadmapTopics(graph.nodes,'','optional',mastery).length,2);
  assert.deepEqual(roadmapCounts(graph.nodes,mastery),{topics:6,complete:2,optional:2,optionalComplete:0,checked:2,mastered:1});
});

test("wide unbroken titles reserve more wrapping space than short labels",()=>{
  const graph=fixture(1,3);
  graph.nodes.find(node=>node.id==="group-0-topic-1").title="W".repeat(160);
  const boxes=layoutRoadmap(graph).nodes;
  assert.ok(boxes.find(box=>box.node.id==="group-0-topic-1").height>=342);
});

test("large maps begin with other real groups collapsed and keep the focus branch open",()=>{
  const graph=fixture(8,10);
  const closed=initialCollapsedGroups(graph,"group-4-topic-2");
  assert.equal(closed.size,7);
  assert.ok(!closed.has("group-4"));
  assert.equal(initialCollapsedGroups(fixture(2,3)).size,0);
});
