'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

interface BreadcrumbItem {
  label: string;
  href: string;
  isLast: boolean;
}

async function fetchProjectName(projectId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('name')
      .eq('id', projectId)
      .single();

    if (error || !data) return null;
    return data.name;
  } catch {
    return null;
  }
}

async function fetchDocumentTitle(documentId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('documents')
      .select('title')
      .eq('id', documentId)
      .single();

    if (error || !data) return null;
    return data.title;
  } catch {
    return null;
  }
}

function getStaticLabel(segment: string): string {
  if (segment === 'login') return 'Sign in';
  if (segment === 'register') return 'Register';
  if (segment === 'projects') return 'Projects';
  if (segment === 'repositories') return 'Repositories';
  if (segment === 'documents') return 'Documents';
  return segment;
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const [items, setItems] = useState<BreadcrumbItem[]>([]);

  useEffect(() => {
    async function buildItems() {
      if (!pathname) return;

      const segments = pathname.split('/').filter(Boolean);
      const built: BreadcrumbItem[] = [];
      let currentPath = '';

      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i];
        currentPath += `/${segment}`;

        let label = getStaticLabel(segment);

        const prevSegment = segments[i - 1];
        const isUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            segment
          );

        if (isUuid) {
          if (prevSegment === 'projects') {
            const name = await fetchProjectName(segment);
            if (name) label = name;
          } else if (prevSegment === 'documents') {
            const title = await fetchDocumentTitle(segment);
            if (title) label = title;
          }
        }

        built.push({
          label,
          href: currentPath,
          isLast: i === segments.length - 1,
        });
      }

      setItems(built);
    }

    buildItems();
  }, [pathname]);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: 'var(--space-2) var(--space-4)',
      }}
    >
      <ol
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          listStyle: 'none',
          margin: 0,
          padding: 0,
          maxWidth: '1280px',
        }}
      >
        {items.map((item, index) => (
          <li key={item.href} style={{ display: 'flex', alignItems: 'center' }}>
            {index > 0 && (
              <span
                style={{
                  margin: '0 var(--space-2)',
                  color: 'var(--text-muted)',
                  fontSize: '0.75rem',
                }}
              >
                /
              </span>
            )}
            {item.isLast ? (
              <span
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                }}
              >
                {item.label}
              </span>
            ) : (
              <Link
                href={item.href}
                style={{
                  color: 'var(--signal)',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  textDecoration: 'none',
                }}
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
