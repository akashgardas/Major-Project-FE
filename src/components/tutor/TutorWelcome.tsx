import { ArrowUpRight, BookOpen, BookOpenCheck, Brain, ClipboardCheck, GraduationCap, Layers, Lightbulb, MessageCircleQuestion, NotebookPen, Sparkles } from 'lucide-react';
import { tutorActivities } from './workspace';
import type { TutorMode } from './workspace';

const icons = {
  general: [Lightbulb, Layers, MessageCircleQuestion, Brain],
  documents: [NotebookPen, BookOpenCheck, Lightbulb, ClipboardCheck],
};

export function TutorWelcome({ name, mode, topics, selectedCount, disabled, onPrompt, onMaterials }: {
  name: string; mode: TutorMode; topics: string[]; selectedCount: number; disabled: boolean; onPrompt: (value: string) => void; onMaterials: () => void;
}) {
  const activities = tutorActivities(mode, topics[0]);
  return <section className="tutor-welcome" aria-label="Tutor welcome">
    <div className="tutor-welcome-intro">
      <div className="min-w-0">
        <p className="tutor-welcome-greeting">Hello, {name}</p>
        <h2>{mode === 'general' ? 'What would you like to learn?' : 'Make your study material work for you.'}</h2>
        <p className="mt-2 text-text-secondary">{mode === 'general' ? 'Explore a new idea, work through a difficult topic or practise at your own pace.' : 'Choose a study activity, select your documents and ask a question grounded in your material.'}</p>
      </div>
      <div className="tutor-academic-illustration" aria-hidden="true">
        <div className="tutor-illustration-paper"><span /><span /><span /></div>
        <BookOpen size={62} strokeWidth={1.35} className="tutor-illustration-book" />
        <span className="tutor-illustration-cap"><GraduationCap size={28} strokeWidth={1.5} /></span>
      </div>
    </div>
    <div className="tutor-activity-grid">
      {activities.map((activity, index) => {
        const Icon = icons[mode][index];
        return <button key={activity.title} type="button" disabled={disabled} className="tutor-activity" data-tone={index % 2 === 0 ? 'sage' : 'warm'} onClick={() => onPrompt(activity.prompt)}>
          <span className="tutor-activity-top"><span className="tutor-activity-icon"><Icon size={22} aria-hidden="true" /></span><ArrowUpRight size={18} aria-hidden="true" /></span>
          <span className="tutor-activity-title">{activity.title}</span>
          <span className="text-sm text-text-secondary">{activity.description}</span>
        </button>;
      })}
    </div>
    {mode === 'general' && <div className="tutor-suggestions">
      <p className="flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-copper" aria-hidden="true" />{topics.length ? 'Based on your learning' : 'Try a study prompt'}</p>
      <div className="tutor-prompt-list">{topics.length ? topics.map(topic => <button type="button" disabled={disabled} key={topic} onClick={() => onPrompt(`Help me revise ${topic}. Explain the core concepts and then ask a practice question.`)}>Revise {topic}</button>) : ['Help me plan a short study session.', 'Explain a new concept using an analogy.'].map(prompt => <button key={prompt} type="button" disabled={disabled} onClick={() => onPrompt(prompt)}>{prompt}</button>)}</div>
    </div>}
    {mode === 'documents' && <div className="tutor-suggestions"><p className="font-semibold">Ready to study?</p><p className="text-sm text-text-secondary">{selectedCount ? `${selectedCount} selected ${selectedCount === 1 ? 'document' : 'documents'}. Choose a prompt or ask your own question.` : 'Add or select your ready study materials before sending a question.'}</p>{selectedCount > 0 && <div className="tutor-prompt-list">{['Turn my notes into flashcards.', 'Compare the main ideas in my material.'].map(prompt => <button key={prompt} type="button" disabled={disabled} onClick={() => onPrompt(prompt)}>{prompt}</button>)}</div>}<button type="button" className="tutor-text-button" onClick={onMaterials}>Manage study materials <ArrowUpRight size={16} aria-hidden="true" /></button></div>}
  </section>;
}
