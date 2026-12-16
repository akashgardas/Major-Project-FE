import type { AssessmentSummary } from './assessment';
import type { CourseProgress, CourseStatus, RoadmapNode } from './course';

type PracticalExample = { title: string; explanation: string };
export interface SavedLesson {
  explanation: string[];
  learning_objectives: string[];
  practical_examples: PracticalExample[];
  code_examples: Array<PracticalExample & { language: string; code: string }>;
  important_concepts: string[];
  common_mistakes: string[];
  summary: string;
  revision_points: string[];
  generated_at: string;
}

export interface TopicLearning {
  course_id: string;
  course_title: string;
  course_status: CourseStatus;
  topic: RoadmapNode;
  lesson: SavedLesson | null;
  mastery: {
    status: 'insufficient_evidence' | 'developing' | 'mastered';
    threshold: number;
    minimum_questions: number;
    evidence: AssessmentSummary | null;
  };
  assessments: AssessmentSummary[];
}

export interface DashboardLearning {
  active_course_count: number;
  completed_topics: number;
  courses: Array<CourseProgress & { title: string }>;
  recent_activity: Array<{
    course_id: string;
    course_title: string;
    topic_id: string;
    topic_title: string;
    kind: 'lesson_generated' | 'topic_progress' | 'assessment_submitted';
    occurred_at: string;
  }>;
}
