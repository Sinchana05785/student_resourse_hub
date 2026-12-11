import { useState, useEffect } from 'react';
import { UploadCloud, X, Link2, FileUp } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  RESOURCE_TYPE_META,
  SUBJECT_SUGGESTIONS,
  DEPARTMENTS,
  SEMESTERS,
  UNITS,
  EXAM_TYPES,
} from '../utils/resourceMeta';

export default function UploadModal({
  isOpen,
  onClose,
  onSaved,
  initialResource = null,
  defaultResourceType = 'pdf_notes',
}) {
  const { user } = useAuth();
  const isEditing = Boolean(initialResource);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState(SUBJECT_SUGGESTIONS[0]);
  const [customSubject, setCustomSubject] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [semester, setSemester] = useState('Semester 1');
  const [unit, setUnit] = useState('');
  const [isImportantExamMaterial, setIsImportantExamMaterial] = useState(false);
  const [examYear, setExamYear] = useState('2025');
  const [examType, setExamType] = useState('End-Sem');
  const [resourceType, setResourceType] = useState('pdf_notes');
  const [externalUrl, setExternalUrl] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setNotice('');
    if (initialResource) {
      setTitle(initialResource.title || '');
      setDescription(initialResource.description || '');
      const known = SUBJECT_SUGGESTIONS.includes(initialResource.subject);
      setSubject(known ? initialResource.subject : 'CUSTOM');
      setCustomSubject(known ? '' : initialResource.subject || '');
      setDepartment(initialResource.department || 'CSE');
      setSemester(initialResource.semester || 'Semester 1');
      setUnit(initialResource.unit || '');
      setIsImportantExamMaterial(Boolean(initialResource.isImportantExamMaterial));
      setExamYear(initialResource.examYear || '2025');
      setExamType(initialResource.examType || 'End-Sem');
      setResourceType(initialResource.resourceType || 'pdf_notes');
      setExternalUrl(initialResource.externalUrl || '');
      setFile(null);
    } else {
      setTitle('');
      setDescription('');
      setSubject(SUBJECT_SUGGESTIONS[0]);
      setCustomSubject('');
      setDepartment(DEPARTMENTS.includes(user?.department) ? user.department : 'CSE');
      setSemester(SEMESTERS.includes(user?.semester) ? user.semester : 'Semester 1');
      setUnit('');
      setIsImportantExamMaterial(defaultResourceType === 'pyq');
      setExamYear('2025');
      setExamType('End-Sem');
      setResourceType(defaultResourceType || 'pdf_notes');
      setExternalUrl('');
      setFile(null);
    }
  }, [isOpen, initialResource, defaultResourceType, user]);

  if (!isOpen) return null;

  const finalSubject = subject === 'CUSTOM' ? customSubject.trim() : subject;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!title.trim() || !description.trim() || !finalSubject) {
      setError('Please fill in title, description, and subject category.');
      return;
    }

    if (!isEditing && resourceType !== 'link' && !file) {
      setError('Please select a file to upload (PDF, PPT, DOC, TXT, or Image).');
      return;
    }

    if (resourceType === 'link' && !externalUrl.trim()) {
      setError('Please enter a valid educational URL.');
      return;
    }

    setSubmitting(true);
    try {
      let data;
      if (isEditing) {
        data = await apiRequest(`/resources/${initialResource._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            subject: finalSubject,
            department,
            semester,
            unit,
            isImportantExamMaterial,
            ...(initialResource.resourceType === 'pyq' ? { examYear, examType } : {}),
            ...(initialResource.resourceType === 'link' ? { externalUrl: externalUrl.trim() } : {}),
          }),
        });
      } else {
        const formData = new FormData();
        formData.append('title', title.trim());
        formData.append('description', description.trim());
        formData.append('subject', finalSubject);
        formData.append('department', department);
        formData.append('semester', semester);
        formData.append('unit', unit);
        formData.append('isImportantExamMaterial', String(isImportantExamMaterial));
        formData.append('resourceType', resourceType);
        if (resourceType === 'pyq') {
          formData.append('examYear', examYear);
          formData.append('examType', examType);
        }
        if (resourceType === 'link') {
          formData.append('externalUrl', externalUrl.trim());
        } else if (file) {
          formData.append('file', file);
        }

        data = await apiRequest('/resources', {
          method: 'POST',
          body: formData,
        });
      }

      onSaved(data.resource, isEditing, data.requiresApproval);
      if (data.requiresApproval) {
        setNotice(
          'Uploaded successfully! Your resource has been submitted for administrator approval and appears in your Dashboard under "Pending Approval".'
        );
        setTimeout(() => {
          onClose();
        }, 1600);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isEditing ? 'Edit Study Resource' : 'Share Study Resource'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
              {isEditing
                ? 'Update metadata, semester, department, or exam preparation tags.'
                : 'Upload notes, slides, PYQs, or curated links. Duplicates are automatically detected.'}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}

          <div className="field">
            <label htmlFor="res-title">Resource Title</label>
            <input
              id="res-title"
              className="input"
              placeholder="e.g., Operating Systems Unit 2 CPU Scheduling Notes"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              required
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="res-subject">Subject Category</label>
              <select
                id="res-subject"
                className="select"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {SUBJECT_SUGGESTIONS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
                <option value="CUSTOM">+ Custom Subject...</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="res-type">Resource Type</label>
              <select
                id="res-type"
                className="select"
                value={resourceType}
                disabled={isEditing}
                onChange={(e) => {
                  setResourceType(e.target.value);
                  if (e.target.value === 'pyq') setIsImportantExamMaterial(true);
                }}
              >
                {Object.entries(RESOURCE_TYPE_META).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {subject === 'CUSTOM' && (
            <div className="field">
              <label htmlFor="res-custom-subj">Custom Subject Name</label>
              <input
                id="res-custom-subj"
                className="input"
                placeholder="e.g., Compiler Design"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="res-dept">Department</label>
              <select
                id="res-dept"
                className="select"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="res-sem">Semester</label>
              <select
                id="res-sem"
                className="select"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                {SEMESTERS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="res-unit">Unit / Exam Tag (Optional)</label>
              <select
                id="res-unit"
                className="select"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              >
                <option value="">General / No specific unit</option>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isImportantExamMaterial}
                  onChange={(e) => setIsImportantExamMaterial(e.target.checked)}
                />
                <span>Include in Exam Preparation Mode</span>
              </label>
            </div>
          </div>

          {resourceType === 'pyq' && (
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="res-exam-year">Exam Year</label>
                <input
                  id="res-exam-year"
                  className="input"
                  placeholder="e.g., 2024"
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  maxLength={10}
                />
              </div>
              <div className="field">
                <label htmlFor="res-exam-type">Exam Type</label>
                <select
                  id="res-exam-type"
                  className="select"
                  value={examType}
                  onChange={(e) => setExamType(e.target.value)}
                >
                  {EXAM_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="res-desc">Description</label>
            <textarea
              id="res-desc"
              className="textarea"
              rows={3}
              placeholder="Summarize topics covered, exam/semester relevance, or tips for using this resource..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              required
            />
          </div>

          {resourceType === 'link' ? (
            <div className="field">
              <label htmlFor="res-url">
                <Link2 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Educational URL
              </label>
              <input
                id="res-url"
                type="url"
                className="input"
                placeholder="https://ocw.mit.edu/..."
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                required
              />
            </div>
          ) : (
            !isEditing && (
              <div className="field">
                <label>Attachment File (PDF, PPT/PPTX, DOC/DOCX, TXT, PNG/JPG — max 20 MB)</label>
                <label className="dropzone" style={{ display: 'block' }}>
                  <input
                    type="file"
                    style={{ display: 'none' }}
                    accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  {file ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <FileUp size={18} color="var(--primary)" />
                      <strong>{file.name}</strong>
                      <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>
                        ({(file.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                  ) : (
                    <div>
                      <UploadCloud size={26} color="var(--primary)" />
                      <div style={{ marginTop: 6, fontWeight: 600 }}>
                        Click to choose a study file
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
                        PDF notes, lecture slides, scanned handwritten notes, or PYQ papers
                      </div>
                    </div>
                  )}
                </label>
              </div>
            )
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Resource'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
