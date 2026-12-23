import type { Roadmap } from '../../types/course';
import type { SavedLesson } from '../../types/topicLearning';

const sectionDefinitions = [
  ['learning-objectives', 'Learning objectives', 'learning_objectives'],
  ['concept-explanation', 'Concept explanation', 'explanation'],
  ['practical-examples', 'Practical examples', 'practical_examples'],
  ['code-examples', 'Code examples', 'code_examples'],
  ['important-concepts', 'Important concepts', 'important_concepts'],
  ['common-mistakes', 'Common mistakes', 'common_mistakes'],
  ['summary', 'Summary', 'summary'],
  ['revision-points', 'Revision points', 'revision_points'],
] as const;

export function lessonSections(lesson: SavedLesson) {
  return sectionDefinitions.filter(([, , field]) => lesson[field].length > 0)
    .map(([id, title]) => ({ id, title }));
}

export function adjacentTopics(roadmap: Roadmap, topicId: string) {
  const topics = [...roadmap.nodes].filter(node => node.kind === 'topic')
    .sort((a, b) => a.order - b.order);
  const index = topics.findIndex(node => node.id === topicId);
  return index < 0 ? {} : { previous: topics[index - 1], next: topics[index + 1] };
}

export function readingSection(positions: { id: string; top: number }[], readingLine: number) {
  return positions.findLast(section => section.top <= readingLine)?.id ?? positions[0]?.id;
}
