import { AdminLayout } from '../components/AdminLayout';

interface PlaceholderPageProps {
  title: string;
  subtitle: string;
}

export function ModulePlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  return (
    <AdminLayout title={title} subtitle={subtitle} showSearch={false}>
      <section className="rounded-lg border border-dashed border-light-outline bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-sm max-w-xl mx-auto mt-gutter-lg">
        <span
          className="material-symbols-outlined text-display-lg text-light-secondary"
          aria-hidden="true"
        >
          construction
        </span>
        <h2 className="font-headline text-headline-md text-light-on-surface">
          {title} — Next in Build Queue
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          This module is linked in the navigation shell and ready to be implemented next with unified create/update upsert API endpoints.
        </p>
      </section>
    </AdminLayout>
  );
}
