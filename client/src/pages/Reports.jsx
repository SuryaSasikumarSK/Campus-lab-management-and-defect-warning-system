import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CalendarCheck, Clock, Gauge, Printer, Wrench } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks';
import { Async, Badge, Card, EmptyState, PageHeader, Segmented, StatCard } from '../components/ui';
import { CATEGORIES, DEFECT_STATUS, fmtStamp, fmtDateShort } from '../lib';

const C = { navy: '#1d3158', teal: '#08bfae', blue: '#3b82f6', orange: '#fb923c', red: '#e11d48', green: '#10b981', slate: '#94a3b8' };
const STATUS_COLOR = { approved: C.green, pending: C.orange, rejected: C.red, cancelled: C.slate };
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(18,33,63,.12)', fontSize: 12 } };
const axis = { tick: { fontSize: 11, fill: '#64748b' }, axisLine: false, tickLine: false };

function ChartCard({ title, subtitle, children, empty }) {
  return (
    <Card title={title} subtitle={subtitle}>
      {empty ? <EmptyState title="No data for this period" /> : <div className="h-72">{children}</div>}
    </Card>
  );
}

export default function Reports() {
  const [period, setPeriod] = useState('monthly');
  const state = useAsync(() => api('/reports', { params: { period } }), [period]);

  return (
    <>
      <PageHeader icon={BarChart3} title="Reports & analytics" subtitle="Laboratory utilisation, bookings, defects and maintenance history."
        actions={(
          <>
            <Segmented value={period} onChange={setPeriod} options={[{ value: 'weekly', label: 'Weekly (7 days)' }, { value: 'monthly', label: 'Monthly (30 days)' }]} />
            <button className="btn btn-secondary no-print" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</button>
          </>
        )} />
      <Async state={state}>
        {(d) => {
          const s = d.summary;
          const bookingTotal = d.bookings.byStatus.reduce((a, b) => a + b.count, 0);
          const defectCat = d.defects.byCategory.filter((x) => x.count > 0).map((x) => ({ ...x, name: CATEGORIES[x.name] }));
          return (
            <div className="space-y-6">
              <p className="text-sm text-slate-500">Showing {fmtDateShort(d.from)} to {fmtDateShort(d.to)}</p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard icon={CalendarCheck} label="Bookings" value={s.total_bookings} tone="blue" hint={`${s.approved_hours} approved hours`} />
                <StatCard icon={Gauge} label="Avg. utilisation" value={`${s.avg_utilization}%`} tone="teal" />
                <StatCard icon={Wrench} label="Defects reported" value={s.defects_reported} tone="orange" hint={`${s.defects_resolved} resolved - ${s.active_defects} active now`} />
                <StatCard icon={Clock} label="Avg. fix time" value={s.avg_resolution_days == null ? '-' : `${s.avg_resolution_days} d`} tone="navy" hint="Report to resolution" />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <ChartCard title="Laboratory utilisation" subtitle="Approved hours as % of lab opening hours" empty={!d.utilization.length}>
                  <ResponsiveContainer><BarChart data={d.utilization} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                    <XAxis type="number" domain={[0, 100]} unit="%" {...axis} />
                    <YAxis type="category" dataKey="lab_name" width={110} {...axis} />
                    <Tooltip {...tip} formatter={(v, n, p) => [`${v}% (${p.payload.hours} h, ${p.payload.bookings} bookings)`, 'Utilisation']} />
                    <Bar dataKey="utilization" fill={C.teal} radius={[0, 8, 8, 0]} barSize={16} />
                  </BarChart></ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Booking statistics" subtitle="Requests per status over time" empty={!bookingTotal}>
                  <ResponsiveContainer><BarChart data={d.bookings.series}>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" {...axis} /><YAxis allowDecimals={false} {...axis} />
                    <Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
                    {Object.keys(STATUS_COLOR).map((k) => <Bar key={k} dataKey={k} stackId="a" fill={STATUS_COLOR[k]} name={k[0].toUpperCase() + k.slice(1)} />)}
                  </BarChart></ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Defects reported vs resolved" subtitle="Trend for the period" empty={!d.defects.series.some((x) => x.reported || x.resolved)}>
                  <ResponsiveContainer><LineChart data={d.defects.series}>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" {...axis} /><YAxis allowDecimals={false} {...axis} />
                    <Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="reported" name="Reported" stroke={C.orange} strokeWidth={3} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="resolved" name="Resolved" stroke={C.green} strokeWidth={3} dot={{ r: 3 }} />
                  </LineChart></ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Defects by category" subtitle="Reported in this period" empty={!defectCat.length}>
                  <ResponsiveContainer><PieChart>
                    <Pie data={defectCat} dataKey="count" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={3} label={({ name, count }) => `${count}`}>
                      {defectCat.map((_, i) => <Cell key={i} fill={[C.navy, C.teal, C.blue, C.orange, C.red, C.slate][i % 6]} />)}
                    </Pie>
                    <Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart></ResponsiveContainer>
                </ChartCard>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card title="Most frequently used laboratories" pad={false}>
                  {d.mostUsed.length === 0 ? <EmptyState title="No approved bookings in this period" /> : (
                    <ol className="divide-y divide-slate-100">
                      {d.mostUsed.map((l, i) => (
                        <li key={l.lab_id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-800 text-sm font-bold text-teal-200">{i + 1}</span>
                          <div className="min-w-0 flex-1"><p className="font-semibold text-navy-900">{l.lab_name}</p><p className="text-xs text-slate-500">{l.block}</p></div>
                          <div className="text-right text-sm"><p className="font-semibold text-navy-900">{l.bookings} bookings</p><p className="text-xs text-slate-500">{l.hours} hours</p></div>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
                <Card title="Defect statistics" subtitle="By status and priority" >
                  <div className="space-y-5">
                    <div className="flex flex-wrap gap-2">
                      {d.defects.byStatus.map((x) => <Badge key={x.name} tone={DEFECT_STATUS[x.name].tone}>{DEFECT_STATUS[x.name].label}: {x.count}</Badge>)}
                    </div>
                    <div className="space-y-2.5">
                      {d.defects.byPriority.map((x) => {
                        const max = Math.max(1, ...d.defects.byPriority.map((p) => p.count));
                        return (
                          <div key={x.name} className="flex items-center gap-3 text-sm">
                            <span className="w-16 font-medium capitalize text-slate-600">{x.name}</span>
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-400" style={{ width: `${(x.count / max) * 100}%` }} /></div>
                            <span className="w-6 text-right font-semibold text-navy-900">{x.count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              </div>

              <Card title="Maintenance history" subtitle="Latest 25 entries" pad={false}>
                {d.maintenance.length === 0 ? <EmptyState title="No maintenance records yet" /> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px]">
                      <thead className="bg-slate-50"><tr><th className="th">When</th><th className="th">Laboratory</th><th className="th">Equipment</th><th className="th">Activity</th><th className="th">By</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {d.maintenance.map((m) => (
                          <tr key={m.id} className="align-top">
                            <td className="td whitespace-nowrap text-slate-500">{fmtStamp(m.created_at)}</td>
                            <td className="td font-medium text-navy-900">{m.lab_name}</td>
                            <td className="td">{m.equipment_name || '-'}</td>
                            <td className="td"><p className="font-medium text-navy-900">{m.title}</p>{m.notes && <p className="text-xs text-slate-500">{m.notes}</p>}</td>
                            <td className="td text-slate-500">{m.performed_by_name || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          );
        }}
      </Async>
    </>
  );
}
