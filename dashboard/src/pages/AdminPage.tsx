/**
 * AdminPage — Module 9: Admin/Records
 *
 * Incident history with statistics, export, and expandable detail rows.
 * Clicking a row expands it to show the full incident details including photo.
 */

import { useEffect, useState } from 'react';
import { MapPin, ChevronDown, ChevronUp } from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useIncidents } from '../hooks/useIncidents';
import { useAuth } from '../hooks/useAuth';
import { STATUS_BG, STATUS_LABELS, formatFullDate, formatResponseTime } from '../utils/incidentUtils';
import Sidebar from '../components/Sidebar';
import type { IncidentDocument } from '../types';

interface ResidentRecord {
  uid: string;
  displayName: string;
  phoneNumber: string;
  username?: string;
  createdAt?: { toDate: () => Date };
}

const SEVERITY_BG: Record<string, string> = {
  light:    'bg-amber-100 text-amber-800',
  moderate: 'bg-orange-100 text-orange-800',
  extreme:  'bg-red-100 text-red-800',
};

export default function AdminPage() {
  const { incidents, loading } = useIncidents();
  const { userDoc } = useAuth();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'incidents' | 'residents'>('incidents');
  const [residents, setResidents] = useState<ResidentRecord[]>([]);
  const [residentsLoading, setResidentsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setResidentsLoading(true);
      try {
        const snap = await getDocs(collection(db, 'users'));
        const list = snap.docs
          .map((d) => ({ uid: d.id, ...d.data() } as ResidentRecord & { role?: string }))
          .filter((u) => u.role === 'resident')
          .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
        if (active) setResidents(list);
      } catch {
        // Keep empty state if read fails
      } finally {
        if (active) setResidentsLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const stats = {
    total:      incidents.length,
    unverified: incidents.filter((i) => i.status === 'unverified').length,
    verified:   incidents.filter((i) => i.status === 'verified').length,
    resolved:   incidents.filter((i) => i.status === 'resolved').length,
  };

  const handleExport = () => {
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ['ID', 'Status', 'Severity', 'Reported At', 'Reported By', 'Description', 'Has Photo', 'Verified By', 'Verified At', 'Resolved At'],
      ...incidents.map((i) => [
        i.id,
        i.status,
        i.severity ?? '',
        i.reportedAt ? i.reportedAt.toDate().toISOString() : '',
        i.reportedBy,
        i.description ?? '',
        i.photoBase64 ? 'Yes' : 'No',
        i.verifiedBy ?? '',
        i.verifiedAt  ? i.verifiedAt.toDate().toISOString()  : '',
        i.resolvedAt  ? i.resolvedAt.toDate().toISOString()  : '',
      ]),
    ];
    const csv = rows.map((r) => r.map(escape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `emergo-incidents-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 200);
  };

  const handleReport = () => {
    const today = new Date().toISOString().slice(0, 10);

    // Period
    let period = 'No incidents';
    if (incidents.length > 0) {
      const sorted = [...incidents]
        .filter((i) => i.reportedAt)
        .sort((a, b) => a.reportedAt.toDate().getTime() - b.reportedAt.toDate().getTime());
      if (sorted.length > 0) {
        period = `${sorted[0].reportedAt.toDate().toLocaleString()} \u2013 ${sorted[sorted.length - 1].reportedAt.toDate().toLocaleString()}`;
      }
    }

    // Avg response time
    const withBoth = incidents.filter((i) => i.reportedAt && i.verifiedAt);
    let avgResponseLine = 'N/A';
    if (withBoth.length > 0) {
      const totalMs = withBoth.reduce((sum, i) => {
        return sum + (i.verifiedAt!.toDate().getTime() - i.reportedAt.toDate().getTime());
      }, 0);
      const avgMs = totalMs / withBoth.length;
      const mins = Math.floor(avgMs / 60000);
      const secs = Math.floor((avgMs % 60000) / 1000);
      avgResponseLine = `${mins} min ${secs} sec`;
    }

    // Severity counts
    const light    = incidents.filter((i) => i.severity === 'light').length;
    const moderate = incidents.filter((i) => i.severity === 'moderate').length;
    const extreme  = incidents.filter((i) => i.severity === 'extreme').length;

    // Incident log
    const incidentLog = incidents
      .map((i) => {
        const lat = i.location ? i.location.latitude.toFixed(6) : null;
        const lng = i.location ? i.location.longitude.toFixed(6) : null;
        const location = lat && lng ? `${lat}, ${lng}` : 'Unknown';
        return [
          `  ID          : ${i.id}`,
          `  Status      : ${i.status}`,
          `  Severity    : ${i.severity ?? '\u2014'}`,
          `  Reported At : ${formatFullDate(i.reportedAt)}`,
          `  Description : ${i.description || 'None'}`,
          `  Location    : ${location}`,
          `  Verified At : ${i.verifiedAt ? formatFullDate(i.verifiedAt) : '\u2014'}`,
          `  Resolved At : ${i.resolvedAt ? formatFullDate(i.resolvedAt) : '\u2014'}`,
          `  \u2500\u2500\u2500`,
        ].join('\n');
      })
      .join('\n');

    const lines = [
      'EMERGO BARANGAY MARKETVIEW',
      'INCIDENT SUMMARY REPORT',
      `Generated: ${new Date().toLocaleString()}`,
      `Period: ${period}`,
      '\u2500'.repeat(41),
      'OVERVIEW',
      `  Total Incidents   : ${stats.total}`,
      `  Unverified        : ${stats.unverified}`,
      `  Verified          : ${stats.verified}`,
      `  Resolved          : ${stats.resolved}`,
      `  Avg Response Time : ${avgResponseLine}`,
      '',
      'SEVERITY BREAKDOWN',
      `  Light    : ${light}`,
      `  Moderate : ${moderate}`,
      `  Extreme  : ${extreme}`,
      '',
      'INCIDENT LOG',
      incidentLog,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `emergo-report-${today}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 200);
  };

  const toggleRow = (id: string) => setExpanded(expanded === id ? null : id);

  return (
    <div className="flex h-screen">
      <Sidebar active="admin" userDoc={userDoc} />

      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
        {/* Header */}
        <div className="bg-white border-b px-6 py-4 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Records</h1>
            <p className="text-sm text-gray-500">Incident history and resident records for Barangay Marketview</p>
          </div>
          {activeTab === 'incidents' && (
            <div className="flex gap-2">
              <button
                onClick={handleReport}
                className="bg-gray-700 hover:bg-gray-800 text-white text-sm font-semibold px-4 py-2 rounded-lg"
              >
                Report
              </button>
              <button
                onClick={handleExport}
                className="bg-red-700 hover:bg-red-800 text-white text-sm font-semibold px-4 py-2 rounded-lg"
              >
                Export CSV
              </button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="bg-white border-b px-6 flex gap-1 shrink-0">
          <button
            onClick={() => setActiveTab('incidents')}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'incidents'
                ? 'border-red-700 text-red-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Incidents ({incidents.length})
          </button>
          <button
            onClick={() => setActiveTab('residents')}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'residents'
                ? 'border-red-700 text-red-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Residents ({residents.length})
          </button>
        </div>

        {activeTab === 'incidents' ? (
          <>
            {/* Stats */}
            <div className="grid grid-cols-4 gap-4 p-6 shrink-0">
              {[
                { label: 'Total',      value: stats.total,      color: 'text-gray-900'  },
                { label: 'Unverified', value: stats.unverified, color: 'text-amber-600' },
                { label: 'Verified',   value: stats.verified,   color: 'text-green-600' },
                { label: 'Resolved',   value: stats.resolved,   color: 'text-gray-500'  },
              ].map((s) => (
                <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4">
                  <p className="text-sm text-gray-500">{s.label}</p>
                  <p className={`text-3xl font-bold mt-1 ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto px-6 pb-6">
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 w-8" />
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">Status</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">Severity</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">Reported At</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">Description</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">Photo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-gray-400">Loading...</td>
                      </tr>
                    ) : incidents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-gray-400">No records yet.</td>
                      </tr>
                    ) : (
                      incidents.map((incident) => (
                        <IncidentRow
                          key={incident.id}
                          incident={incident}
                          isExpanded={expanded === incident.id}
                          onToggle={() => toggleRow(incident.id)}
                        />
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-auto p-6">
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">Display Name</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">Phone Number</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">Username</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {residentsLoading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-gray-400">Loading...</td>
                    </tr>
                  ) : residents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-gray-400">No residents registered yet.</td>
                    </tr>
                  ) : (
                    residents.map((r) => (
                      <tr key={r.uid} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-700 font-medium">{r.displayName || '—'}</td>
                        <td className="px-4 py-3 text-gray-500">{r.phoneNumber || '—'}</td>
                        <td className="px-4 py-3 font-mono text-gray-700">
                          {r.username || <span className="text-gray-400 italic font-sans text-xs">—</span>}
                        </td>
                        <td className="px-4 py-3 text-gray-500">
                          {r.createdAt ? r.createdAt.toDate().toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Expandable row ───────────────────────────────────────────────────────────

function IncidentRow({
  incident,
  isExpanded,
  onToggle,
}: {
  incident: IncidentDocument;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      {/* Summary row */}
      <tr
        className={`border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors ${
          isExpanded ? 'bg-gray-50' : ''
        }`}
        onClick={onToggle}
      >
        {/* Chevron */}
        <td className="px-4 py-3 text-gray-400">
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </td>
        {/* Status */}
        <td className="px-4 py-3">
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_BG[incident.status]}`}>
            {STATUS_LABELS[incident.status]}
          </span>
        </td>
        {/* Severity */}
        <td className="px-4 py-3">
          {incident.severity ? (
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${SEVERITY_BG[incident.severity] ?? ''}`}>
              {incident.severity.charAt(0).toUpperCase() + incident.severity.slice(1)}
            </span>
          ) : (
            <span className="text-xs text-gray-400">—</span>
          )}
        </td>
        {/* Reported At */}
        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
          {formatFullDate(incident.reportedAt)}
        </td>
        {/* Description */}
        <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
          {incident.description || <span className="text-gray-400 italic">No description</span>}
        </td>
        {/* Photo indicator */}
        <td className="px-4 py-3">
          {incident.photoBase64 ? (
            <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
              Photo
            </span>
          ) : (
            <span className="text-xs text-gray-400">—</span>
          )}
        </td>
      </tr>

      {/* Expanded detail row */}
      {isExpanded && (
        <tr className="bg-gray-50 border-b border-gray-200">
          <td colSpan={6} className="px-6 py-4">
            <div className="grid grid-cols-2 gap-6">

              {/* Left column: photo */}
              <div>
                {incident.photoBase64 ? (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                      Incident Photo
                    </p>
                    <img
                      src={`data:image/jpeg;base64,${incident.photoBase64}`}
                      alt="Incident photo"
                      className="w-full rounded-lg object-cover max-h-64 border border-gray-200"
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-32 bg-gray-100 rounded-lg border border-dashed border-gray-300">
                    <p className="text-sm text-gray-400">No photo attached</p>
                  </div>
                )}
              </div>

              {/* Right column: details */}
              <div className="space-y-3">
                {/* Description */}
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Description</p>
                  <p className="text-sm text-gray-700 mt-1">
                    {incident.description || 'No description provided.'}
                  </p>
                </div>

                {/* Location */}
                {incident.location && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Location</p>
                    <p className="text-sm text-gray-700 mt-1 font-mono">
                      {incident.location.latitude.toFixed(6)}, {incident.location.longitude.toFixed(6)}
                    </p>
                    <a
                      href={`https://maps.google.com/?q=${incident.location.latitude},${incident.location.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <MapPin size={11} /> Open in Google Maps
                    </a>
                  </div>
                )}

                {/* Timeline */}
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Timeline</p>
                  <div className="mt-1 space-y-1 text-xs text-gray-600">
                    <p>Reported: {formatFullDate(incident.reportedAt)}</p>
                    {incident.verifiedAt && (
                      <>
                        <p>Verified: {formatFullDate(incident.verifiedAt)}</p>
                        <p className="text-green-600 font-medium">
                          Response time: {formatResponseTime(incident.reportedAt, incident.verifiedAt)}
                        </p>
                      </>
                    )}
                    {incident.resolvedAt && (
                      <p>Resolved: {formatFullDate(incident.resolvedAt)}</p>
                    )}
                  </div>
                </div>

                {/* Reported By */}
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Reported By</p>
                  <p className="text-xs text-gray-500 mt-1 font-mono">{incident.reportedBy}</p>
                </div>
              </div>

            </div>
          </td>
        </tr>
      )}
    </>
  );
}
