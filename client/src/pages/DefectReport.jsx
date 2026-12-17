import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bug, CheckCircle2, ImagePlus, X } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks';
import { Alert, Card, Field, Loading, PageHeader, Spinner } from '../components/ui';
import { CATEGORIES, PRIORITY, todayStr } from '../lib';

const blank = () => ({ lab_id: '', equipment_id: '', equipment_name: '', equipment_code: '', description: '', category: '', priority: 'medium', reported_date: todayStr() });

export default function DefectReport() {
  const toast = useToast();
  const labs = useAsync(() => api('/labs', { params: { assigned: 1 } }), []);
  const [f, setF] = useState(blank());
  const [equipment, setEquipment] = useState([]);
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const fileRef = useRef(null);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  useEffect(() => {
    if (!f.lab_id) { setEquipment([]); return; }
    api(`/labs/${f.lab_id}`).then((r) => setEquipment(r.equipment)).catch(() => setEquipment([]));
  }, [f.lab_id]);

  const pickEquipment = (id) => {
    const e = equipment.find((x) => String(x.id) === id);
    setF((s) => ({ ...s, equipment_id: id, equipment_name: e ? e.name : s.equipment_name, equipment_code: e ? e.equipment_code : s.equipment_code }));
  };

  const pickImage = (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) { toast.error('Only JPG, PNG, WEBP or GIF images are allowed.'); return; }
    if (file.size > 3 * 1024 * 1024) { toast.error('The image is too large (max 3 MB).'); return; }
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };
  const clearImage = () => { setImage(null); setPreview(''); if (fileRef.current) fileRef.current.value = ''; };

  const validate = () => {
    const e = {};
    if (!f.lab_id) e.lab_id = 'Select the laboratory.';
    if (f.equipment_name.trim().length < 2) e.equipment_name = 'Enter the equipment name.';
    if (f.description.trim().length < 10) e.description = 'Describe the defect (at least 10 characters).';
    if (!f.category) e.category = 'Choose a category.';
    if (!f.reported_date) e.reported_date = 'Choose the date.';
    else if (f.reported_date > todayStr()) e.reported_date = 'Date cannot be in the future.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => v !== '' && form.append(k, v));
    if (image) form.append('image', image);
    try {
      const r = await api('/defects', { method: 'POST', form });
      setDone(r.defect);
      toast.success(r.message);
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <div className="flex flex-col items-center py-4 text-center">
            <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-500"><CheckCircle2 className="h-9 w-9" /></span>
            <h1 className="text-xl font-semibold">Defect reported</h1>
            <p className="mt-1 text-sm text-slate-500">{done.equipment_name} in {done.lab_name} was logged and the administrators have been notified.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to="/defects" className="btn btn-primary">View defects</Link>
              <button className="btn btn-secondary" onClick={() => { setDone(null); setF(blank()); clearImage(); }}>Report another</button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const myLabs = labs.data?.labs || [];
  return (
    <>
      <PageHeader icon={Bug} title="Report a defect" subtitle="Log faulty equipment so faculty are warned before they book the lab." />
      {labs.loading ? <Loading /> : myLabs.length === 0 ? (
        <Alert tone="warning" title="No laboratories assigned">You can only report defects for laboratories assigned to you. Ask the administrator to assign you a lab.</Alert>
      ) : (
        <form onSubmit={submit} noValidate>
          <Card title="Defect details">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Laboratory name" required error={errors.lab_id}>
                <select className={`input ${errors.lab_id ? 'input-error' : ''}`} value={f.lab_id} onChange={(e) => setF((s) => ({ ...s, lab_id: e.target.value, equipment_id: '' }))}>
                  <option value="">Select laboratory</option>
                  {myLabs.map((l) => <option key={l.id} value={l.id}>{l.name} - {l.block}</option>)}
                </select>
              </Field>
              <Field label="Pick registered equipment" hint="Optional - fills in the name and ID for you.">
                <select className="input" value={f.equipment_id} onChange={(e) => pickEquipment(e.target.value)} disabled={!equipment.length}>
                  <option value="">{f.lab_id ? (equipment.length ? 'Choose equipment' : 'No equipment registered') : 'Select a lab first'}</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.equipment_code})</option>)}
                </select>
              </Field>
              <Field label="Equipment name" required error={errors.equipment_name}>
                <input className={`input ${errors.equipment_name ? 'input-error' : ''}`} value={f.equipment_name} onChange={(e) => set('equipment_name', e.target.value)} placeholder="e.g. Projector" maxLength={120} />
              </Field>
              <Field label="Equipment ID">
                <input className="input" value={f.equipment_code} onChange={(e) => set('equipment_code', e.target.value)} placeholder="e.g. PRJ-L1-01" maxLength={50} />
              </Field>
              <Field label="Defect category" required error={errors.category}>
                <select className={`input ${errors.category ? 'input-error' : ''}`} value={f.category} onChange={(e) => set('category', e.target.value)}>
                  <option value="">Select category</option>
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Priority level" required>
                <div className="grid grid-cols-4 gap-2">
                  {Object.entries(PRIORITY).map(([k, v]) => (
                    <button type="button" key={k} onClick={() => set('priority', k)}
                      className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${f.priority === k ? 'border-navy-800 bg-navy-800 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                      {v.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Defect description" required error={errors.description} className="sm:col-span-2">
                <textarea rows={4} maxLength={2000} className={`input ${errors.description ? 'input-error' : ''}`} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="What is wrong? When did it start?" />
              </Field>
              <Field label="Date reported" required error={errors.reported_date}>
                <input type="date" max={todayStr()} className={`input ${errors.reported_date ? 'input-error' : ''}`} value={f.reported_date} onChange={(e) => set('reported_date', e.target.value)} />
              </Field>
              <Field label="Photo (optional)" hint="JPG, PNG, WEBP or GIF up to 3 MB.">
                {preview ? (
                  <div className="relative inline-block">
                    <img src={preview} alt="Defect preview" className="h-28 rounded-xl border border-slate-200 object-cover" />
                    <button type="button" onClick={clearImage} className="absolute -right-2 -top-2 rounded-full bg-rose-600 p-1 text-white shadow" aria-label="Remove image"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-4 py-6 text-sm font-medium text-slate-500 transition hover:border-teal-500 hover:text-teal-700">
                    <ImagePlus className="h-5 w-5" />Upload an image
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => pickImage(e.target.files[0])} />
              </Field>
            </div>
            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-5">
              <button type="button" className="btn btn-secondary" onClick={() => { setF(blank()); clearImage(); setErrors({}); }}>Reset</button>
              <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Submit defect report</button>
            </div>
          </Card>
        </form>
      )}
    </>
  );
}
