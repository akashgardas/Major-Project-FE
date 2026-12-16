export type TopicStatus = 'not_started' | 'in_progress' | 'completed';
export type CourseStatus = 'active' | 'archived';

export interface CoursePreferences {
  title: string;
  subject: string;
  current_knowledge_level: string;
  target_knowledge_level: string;
  learning_objective: string;
  duration_days: number | null;
  daily_study_minutes: number | null;
}

export interface Course extends CoursePreferences {
  id: string;
  status: CourseStatus;
  created_at: string;
  updated_at: string;
}

export interface RoadmapNode {
  id: string;
  title: string;
  description: string;
  kind: 'stage' | 'group' | 'topic';
  parent_id: string | null;
  learning_objectives: string[];
  prerequisite_ids: string[];
  required: boolean;
  order: number;
  is_entry: boolean;
  status: TopicStatus;
  progress_updated_at: string | null;
}

export interface RoadmapEdge {
  id: string;
  source: string;
  target: string;
  kind: 'hierarchy' | 'prerequisite';
}

export interface Roadmap {
  course_id: string;
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  entry_topic_ids: string[];
}

export interface CourseProgress {
  course_id: string;
  required_topics: number;
  completed_required_topics: number;
  percentage: number;
}
