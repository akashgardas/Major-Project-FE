export function StudentAvatar({ name, className = '' }: { name: string; className?: string }) {
  const words = name.trim().split(/\s+/u);
  const initials = words.length > 1
    ? [words[0], words[words.length - 1]].map(word => Array.from(word)[0]).join('').toLocaleUpperCase()
    : Array.from(words[0]).slice(0, 1).join('').toLocaleUpperCase();

  return (
    <span aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-primary-navy font-bold text-white ${className}`}>
      {initials}
    </span>
  );
}
