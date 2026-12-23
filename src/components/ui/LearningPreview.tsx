import { BookOpen, CheckCircle2, Circle, Layers, MessageSquare } from 'lucide-react';

export function LearningPreview() {
  return <figure className="learning-preview rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-7" aria-label="Example learning roadmap">
    <figcaption className="flex items-center gap-2 border-b border-border-subtle pb-4 text-sm font-semibold text-text-secondary"><BookOpen size={19} /> Example learning roadmap</figcaption>
    <div className="py-5">
      <p className="text-sm text-copper">Computer science</p>
      <h3 className="mt-1 font-headline-md text-xl font-bold text-text-primary">Data structures</h3>
    </div>
    <ol className="preview-path space-y-4">
      {[['Arrays and lists', 'Build the foundations'], ['Stacks and queues', 'Explore access patterns'], ['Trees and graphs', 'Connect the concepts']].map(([title, description], index) => <li key={title} className="flex items-center gap-4 rounded-xl border border-border-subtle bg-surface-subtle p-4">
        {index === 0 ? <CheckCircle2 className="shrink-0 text-success-text" size={23} /> : index === 1 ? <Layers className="shrink-0 text-copper" size={23} /> : <Circle className="shrink-0 text-text-secondary" size={23} />}
        <div><p className="font-semibold text-text-primary">{title}</p><p className="text-sm text-text-secondary">{description}</p></div>
      </li>)}
    </ol>
    <div className="mt-5 flex items-center gap-3 border-t border-border-subtle pt-4 text-sm text-text-secondary"><MessageSquare size={19} className="text-copper" /> Explore a topic with your AI Tutor</div>
  </figure>;
}
