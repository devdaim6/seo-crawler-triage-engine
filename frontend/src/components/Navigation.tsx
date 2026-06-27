'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Navigation() {
  const pathname = usePathname();
  
  const navs = [
    { name: 'Live Ops', path: '/' },
    { name: 'Clients', path: '/clients' },
    { name: 'Batches', path: '/batch' },
    { name: 'Search', path: '/search' },
    { name: 'Indexing', path: '/indexing' },
    { name: 'Stats', path: '/stats' },
  ];

  return (
    <nav className="bg-surface border-b border-outline-variant flex justify-between items-center w-full px-margin-md h-16 sticky top-0 z-40 shrink-0">
      <span className="font-label-caps text-label-caps font-bold tracking-widest uppercase">SEO Crawler & E-E-A-T Triage Engine</span>
      <div className="hidden md:flex items-center h-full gap-margin-sm">
        {navs.map(nav => {
          const isActive = pathname === nav.path || (nav.path !== '/' && pathname.startsWith(nav.path));
          return (
            <Link 
              key={nav.name} 
              href={nav.path} 
              className={`h-full flex flex-col justify-center px-unit transition-colors ${isActive ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:bg-surface-container-highest'}`}
            >
              <span className="font-label-caps text-label-caps uppercase">{nav.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
