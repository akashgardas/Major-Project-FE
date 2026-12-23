import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowLeft, BookOpen, Check, ChevronDown, Copy, Lightbulb, Maximize2, Minimize2, TriangleAlert } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { SavedLesson } from '../../types/topicLearning';
import { lessonSections, readingSection } from './lessonReading';

function LessonText({ text }: { text: string }) {
  return <div className="topic-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown></div>;
}

function CodeExample({ example }: { example: SavedLesson['code_examples'][number] }) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(example.code);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  }
  return <div className="topic-example">
    <h4>{example.title}</h4>
    <LessonText text={example.explanation} />
    <div className="topic-code">
      <div className="topic-code-toolbar">
        <span>{example.language || 'Code'}</span>
        <button type="button" onClick={() => void copy()} aria-label={'Copy code: ' + example.title}>
          {copyStatus === 'copied' ? <Check size={16} /> : <Copy size={16} />}
          <span aria-live="polite">{copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy code'}</span>
        </button>
      </div>
      <pre tabIndex={0} aria-label={example.title + ' code'}><code>{example.code}</code></pre>
    </div>
  </div>;
}

function LessonList({ items, variant = 'plain' }: { items: string[]; variant?: 'plain' | 'insight' | 'warning' | 'revision' }) {
  return <ul className={'topic-lesson-list topic-list-' + variant}>
    {items.map((item, index) => <li key={index}>
      {variant === 'insight' && <Lightbulb size={19} aria-hidden="true" />}
      {variant === 'warning' && <TriangleAlert size={19} aria-hidden="true" />}
      <LessonText text={item} />
    </li>)}
  </ul>;
}

export function LessonReader({ lesson, actions, topicNavigation }: { lesson: SavedLesson; actions: ReactNode; topicNavigation: ReactNode }) {
  const sections = useMemo(() => lessonSections(lesson), [lesson]);
  const article = useRef<HTMLElement>(null);
  const [active, setActive] = useState<string | undefined>(sections[0]?.id);
  const [focused, setFocused] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeIndex = sections.findIndex(section => section.id === active);

  useEffect(() => {
    const root = article.current?.closest('main');
    const scrollTarget = root ?? window;
    let frame = 0;
    function update() {
      const container = article.current;
      if (!container) return;
      const top = root?.getBoundingClientRect().top ?? 0;
      const positions = sections.flatMap(section => {
        const element = container.querySelector<HTMLElement>('#' + section.id);
        return element ? [{ id: section.id, top: element.getBoundingClientRect().top }] : [];
      });
      const bottom = root?.getBoundingClientRect().bottom ?? window.innerHeight;
      const last = positions.at(-1);
      const scrollRemaining = root ? root.scrollHeight - root.scrollTop - root.clientHeight : document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      const reachedEnd = scrollRemaining <= 4 && container.getBoundingClientRect().bottom <= bottom && last && last.top < bottom;
      setActive(reachedEnd ? last.id : readingSection(positions, top + 100));
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    scrollTarget.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      scrollTarget.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [sections, focused]);

  function jump(id: string) {
    const heading = article.current?.querySelector<HTMLElement>('#' + id + ' h3');
    if (!heading) return;
    setActive(id);
    setMobileOpen(false);
    // Wait until the mobile navigation has collapsed before calculating the anchor position.
    requestAnimationFrame(() => {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  }

  const content: Record<string, ReactNode> = {
    'learning-objectives': <LessonList items={lesson.learning_objectives} />,
    'concept-explanation': lesson.explanation.map((text, index) => <LessonText text={text} key={index} />),
    'practical-examples': lesson.practical_examples.map((example, index) => <div className="topic-example" key={index}><h4>{example.title}</h4><LessonText text={example.explanation} /></div>),
    'code-examples': lesson.code_examples.map((example, index) => <CodeExample example={example} key={index} />),
    'important-concepts': <LessonList items={lesson.important_concepts} variant="insight" />,
    'common-mistakes': <LessonList items={lesson.common_mistakes} variant="warning" />,
    summary: <div className="topic-summary"><LessonText text={lesson.summary} /></div>,
    'revision-points': <LessonList items={lesson.revision_points} variant="revision" />,
  };

  return <section className="topic-reading" data-focused={focused}>
    <div className="topic-reading-toolbar">
      <div><h2><BookOpen size={21} /> Topic lesson</h2><p>Saved lesson</p></div>
      <button type="button" className="topic-reading-toggle" aria-pressed={focused} onClick={() => setFocused(value => !value)}>
        {focused ? <Minimize2 size={18} /> : <Maximize2 size={18} />}{focused ? 'Exit focus mode' : 'Focus mode'}
      </button>
    </div>
    <div className="topic-reading-grid">
      <aside className="topic-reading-sidebar">
        <button type="button" className="topic-mobile-nav" aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)}>
          <span>Lesson navigation</span><ChevronDown size={18} />
        </button>
        <div className="topic-reading-navigation" data-mobile-open={mobileOpen}>
          <nav aria-label="Lesson sections">
            <h3>On this page</h3>
            {sections.map(section => <button key={section.id} type="button" aria-current={active === section.id ? 'location' : undefined} onClick={() => jump(section.id)}>{section.title}</button>)}
          </nav>
          {activeIndex >= 0 && <div className="topic-reading-position">
            <p>Section {activeIndex + 1} of {sections.length}</p>
            <progress value={activeIndex + 1} max={sections.length} aria-label="Reading position" />
          </div>}
          <div className="topic-sidebar-actions"><h3>Study this topic</h3>{actions}</div>
        </div>
      </aside>
      <article className="topic-lesson-article" ref={article}>
        {!sections.length && <p>No lesson sections are available.</p>}
        {sections.map(section => <section className="topic-lesson-section" id={section.id} key={section.id}>
          <h3 tabIndex={-1}>{section.title}</h3>
          {content[section.id]}
          <div className="topic-section-navigation">
            {sections[sections.indexOf(section) - 1] && <button type="button" onClick={() => jump(sections[sections.indexOf(section) - 1].id)}><ArrowLeft size={16} />Previous section</button>}
            {sections[sections.indexOf(section) + 1] && <button type="button" onClick={() => jump(sections[sections.indexOf(section) + 1].id)}>Next section<ArrowDown size={16} /></button>}
          </div>
        </section>)}
        <div className="topic-lesson-end"><h3>Continue studying</h3>{actions}{topicNavigation}</div>
      </article>
    </div>
  </section>;
}
