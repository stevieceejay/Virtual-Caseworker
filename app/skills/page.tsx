import Link from 'next/link';
import SkillExplorer from './skill-explorer';

export default function SkillsPage() {
  return (
    <main className="skills-page">
      <nav className="skills-nav" aria-label="Skills navigation"><Link href="/">← Virtual Caseworker home</Link></nav>
      <SkillExplorer />
    </main>
  );
}
