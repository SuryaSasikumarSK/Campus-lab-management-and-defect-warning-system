import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilePlus2, FlaskConical, Search } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAsync, useDebounced } from '../hooks';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { LabCard } from '../components/labParts';

export default function Labs() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [block, setBlock] = useState('');
  const [status, setStatus] = useState('');
  const dq = useDebounced(q);
  const blocks = useAsync(() => api('/labs/blocks'), []);
  const labs = useAsync(() => api('/labs', { params: { q: dq, block, status } }), [dq, block, status]);

  const onQ = (v) => {
    setQ(v);
    setParams(v ? { q: v } : {}, { replace: true });
  };
  const clear = () => { onQ(''); setBlock(''); setStatus(''); };
  const filtered = !!(q || block || status);

  return (
    <>
      <PageHeader icon={FlaskConical} title="Laboratories" subtitle="Browse every laboratory, its equipment and current status." />
      <Card className="mb-6" pad={false}>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 lg:p-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search by lab name or block" value={q} onChange={(e) => onQ(e.target.value)} aria-label="Search laboratories" />
          </div>
          <select className="input" value={block} onChange={(e) => setBlock(e.target.value)} aria-label="Filter by block">
            <option value="">All blocks</option>
            {(blocks.data?.blocks || []).map((b) => <option key={b}>{b}</option>)}
          </select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">Any status</option>
            <option value="available">Available now</option>
            <option value="occupied">In use now</option>
            <option value="maintenance">Under maintenance</option>
          </select>
        </div>
      </Card>

      {labs.loading && !labs.data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-52" />)}</div>
      ) : labs.error ? <ErrorState error={labs.error} onRetry={labs.reload} />
        : labs.data.labs.length === 0 ? (
          <Card><EmptyState title="No laboratories found" hint={filtered ? 'Try a different search or clear the filters.' : 'No laboratories have been added yet.'}
            action={filtered && <button className="btn btn-secondary" onClick={clear}>Clear filters</button>} /></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {labs.data.labs.map((l) => (
              <LabCard key={l.id} lab={l}
                actions={user.role === 'faculty' && l.status !== 'maintenance' && (
                  <Link to={`/book?lab=${l.id}`} className="btn btn-teal btn-sm"><FilePlus2 className="h-4 w-4" />Book</Link>
                )} />
            ))}
          </div>
        )}
    </>
  );
}
