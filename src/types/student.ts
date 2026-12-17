export interface Student {
  id: string;
  name: string;
  email: string;
}

export interface StudentProfile extends Student {
  created_at: string | null;
  educational_level: string | null;
  interests: string[] | null;
  learning_goals: string | null;
  preferred_difficulty: 'easy' | 'medium' | 'hard' | null;
  daily_learning_target: number | null;
}

export type ProfileUpdate = Partial<Pick<StudentProfile,
  'name' | 'educational_level' | 'interests' | 'learning_goals' | 'preferred_difficulty' | 'daily_learning_target'
>>;
