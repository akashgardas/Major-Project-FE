import type { CourseProgress as Progress } from '../../types/course';

export function CourseProgress({ progress }: { progress: Progress | null }) {
  if (!progress) return <p className="text-sm text-text-secondary">Progress unavailable</p>;
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <div className="flex flex-wrap justify-between gap-x-3">
        <span className="text-text-secondary">{progress.completed_required_topics} of {progress.required_topics} required topics</span>
        <span className="font-semibold tabular-nums">{progress.percentage}%</span>
      </div>
      <progress className="block h-2 w-full overflow-hidden rounded-full bg-surface-subtle accent-copper
        [&::-webkit-progress-bar]:bg-surface-subtle [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-copper"
        max={100} value={progress.percentage} aria-label="Required topic completion" />
    </div>
  );
}
