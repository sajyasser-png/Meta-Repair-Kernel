import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  Trash2,
  ChevronRight,
  Clock,
  ChevronDown,
  ListTodo,
  Download,
  Undo,
  Search,
  X,
} from 'lucide-react';
import { DiagnosticRecord, ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface DiagnosticHistoryProps {
  appTheme: ThemeType;
  lang: Lang;
  onSelectRecord: (record: DiagnosticRecord) => void;
  currentRecordId?: string;
  historyVersion: number;
  onHistoryChanged?: () => void;
}

export function DiagnosticHistory({
  appTheme,
  lang,
  onSelectRecord,
  currentRecordId,
  historyVersion,
  onHistoryChanged,
}: DiagnosticHistoryProps) {
  const [records, setRecords] = useState<DiagnosticRecord[]>([]);
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmUndoBatch, setConfirmUndoBatch] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteBatchId, setConfirmDeleteBatchId] = useState<string | null>(null);

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  useEffect(() => {
    const stored = localStorage.getItem('meta_repair_history');
    if (stored) {
      try {
        setRecords(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to parse history', e);
      }
    } else {
      setRecords([]);
    }
  }, [historyVersion]);

  useEffect(() => {
    if (!confirmClearAll) return;
    const timer = window.setTimeout(() => setConfirmClearAll(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClearAll]);

  useEffect(() => {
    if (!confirmUndoBatch) return;
    const timer = window.setTimeout(() => setConfirmUndoBatch(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmUndoBatch]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!confirmDeleteBatchId) return;
    const timer = window.setTimeout(() => setConfirmDeleteBatchId(null), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteBatchId]);

  const persistRecords = (next: DiagnosticRecord[]) => {
    setRecords(next);
    if (next.length === 0) {
      localStorage.removeItem('meta_repair_history');
    } else {
      localStorage.setItem('meta_repair_history', JSON.stringify(next));
    }
    onHistoryChanged?.();
  };

  const handleClear = () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setConfirmClearAll(false);
    persistRecords([]);
  };

  const handleDeleteRecord = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    persistRecords(records.filter((r) => r.id !== id));
  };

  const handleDeleteBatch = (batchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDeleteBatchId !== batchId) {
      setConfirmDeleteBatchId(batchId);
      return;
    }
    setConfirmDeleteBatchId(null);
    persistRecords(records.filter((r) => r.batchId !== batchId));
  };

  const handleUndoLastBatch = () => {
    if (!confirmUndoBatch) {
      setConfirmUndoBatch(true);
      return;
    }
    setConfirmUndoBatch(false);
    const batchRecords = records.filter((d) => d.batchId);
    if (batchRecords.length === 0) return;

    const latestRecord = batchRecords.reduce<DiagnosticRecord | null>((latest, current) => {
      if (!latest || current.timestamp > latest.timestamp) return current;
      return latest;
    }, null);

    const latestBatchId = latestRecord?.batchId;
    if (latestBatchId) {
      persistRecords(records.filter((r) => r.batchId !== latestBatchId));
    }
  };

  const handleExportBatch = (batchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const batchRecords = records.filter((r) => r.batchId === batchId);
    if (batchRecords.length === 0) return;

    const headers = ['ID', 'Timestamp', 'Defect', 'Model', 'Architect', 'Telemetry', 'Archeologist'];
    const rows = batchRecords.map((r) => [
      r.id,
      new Date(r.timestamp).toISOString(),
      `"${r.defect.replace(/"/g, '""')}"`,
      r.modelUsed,
      `"${r.architect.replace(/"/g, '""')}"`,
      `"${r.telemetry.replace(/"/g, '""')}"`,
      `"${r.archeologist.replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch_export_${batchId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) => r.defect.toLowerCase().includes(q) || r.modelUsed.toLowerCase().includes(q)
    );
  }, [records, searchQuery]);

  const groupedRecords = useMemo(() => {
    const groups: Array<{
      type: 'single' | 'batch';
      id: string;
      timestamp: number;
      record?: DiagnosticRecord;
      records?: DiagnosticRecord[];
    }> = [];
    const seenBatches = new Set<string>();

    filteredRecords.forEach((record) => {
      if (record.batchId) {
        if (!seenBatches.has(record.batchId)) {
          seenBatches.add(record.batchId);
          const batchRecords = filteredRecords.filter((r) => r.batchId === record.batchId);
          batchRecords.sort((a, b) => (a.batchIndex || 0) - (b.batchIndex || 0));
          groups.push({
            type: 'batch',
            id: record.batchId,
            timestamp: batchRecords[0].timestamp,
            records: batchRecords,
          });
        }
      } else {
        groups.push({
          type: 'single',
          id: record.id,
          timestamp: record.timestamp,
          record,
        });
      }
    });
    return groups;
  }, [filteredRecords]);

  const toggleBatch = (batchId: string) => {
    setExpandedBatches((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const renderRecord = (record: DiagnosticRecord) => {
    const date = new Date(record.timestamp);
    const isSelected = record.id === currentRecordId;
    const isConfirmingDel = confirmDeleteId === record.id;

    return (
      <div
        key={record.id}
        onClick={() => onSelectRecord(record)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectRecord(record);
          }
        }}
        className={`px-3 py-2 border cursor-pointer transition-all duration-150 group flex items-center justify-between gap-2 ${t.innerRadius} ${t.accentRing} ${
          isSelected ? t.accentSoft : `${t.windowSubSurface} hover:brightness-110`
        }`}
      >
        <div className="min-w-0 flex-1">
          <h4 className={`text-xs font-semibold truncate flex items-center gap-1.5 ${t.textPrimary}`}>
            {record.batchId !== undefined && (
              <span className={`font-mono text-[11px] shrink-0 ${t.textMuted}`}>
                [{(record.batchIndex || 0) + 1}/{record.batchTotal || '?'}]
              </span>
            )}
            <span className="truncate">{record.defect}</span>
          </h4>
          <div className={`text-[11px] font-mono tabular-nums flex items-center gap-1.5 mt-0.5 ${t.textMuted}`}>
            <span>
              {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate" dir="ltr">
              {record.modelUsed.replace(/^models\//, '').replace('gemini-', '')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => handleDeleteRecord(record.id, e)}
            className={`h-6 px-1.5 flex items-center gap-1 text-[11px] transition-all ${t.btnRadius} cursor-pointer ${
              isConfirmingDel
                ? 'bg-rose-600 text-white opacity-100'
                : `opacity-0 group-hover:opacity-100 focus:opacity-100 ${t.dangerGhostBtn}`
            }`}
            title={copy.deleteItem}
            aria-label={copy.deleteItem}
          >
            <Trash2 className="w-3 h-3" />
            {isConfirmingDel && <span>{copy.confirmBtn}</span>}
          </button>
          <ChevronRight
            className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 transition-transform ${
              isSelected ? t.accentText : `${t.textMuted} opacity-60 group-hover:opacity-100`
            }`}
          />
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label={copy.memoryTitle}
      className={`flex flex-col h-[420px] border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
    >
      {/* Window Header Bar */}
      <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}>
        <div className="flex items-center gap-2 min-w-0">
          <History className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
          <h3 className={`text-xs font-semibold tracking-wide truncate ${t.textPrimary}`}>
            {copy.memoryTitle}
          </h3>
          {records.length > 0 && (
            <span className={`text-xs font-mono tabular-nums ${t.textMuted}`}>
              · {records.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {records.some((r) => r.batchId) && (
            <button
              type="button"
              onClick={handleUndoLastBatch}
              className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} transition-colors cursor-pointer whitespace-nowrap ${
                confirmUndoBatch ? 'bg-amber-600 text-white' : t.ghostBtn
              } ${t.accentRing}`}
              title={copy.undoBatch}
              aria-label={copy.undoBatch}
            >
              <Undo className="w-3 h-3" />
              {confirmUndoBatch && <span>{copy.confirmBtn}</span>}
            </button>
          )}
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} transition-colors cursor-pointer whitespace-nowrap ${
                confirmClearAll ? 'bg-rose-600 text-white hover:bg-rose-500' : t.dangerGhostBtn
              }`}
              title={copy.clearAll}
            >
              <Trash2 className="w-3 h-3" />
              {confirmClearAll && <span>{copy.confirmClear}</span>}
            </button>
          )}
        </div>
      </div>

      {/* Live Search Filter Bar */}
      {records.length > 0 && (
        <div className={`px-3 py-2 border-b ${t.border}`}>
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none ${t.textMuted}`} />
            <input
              type="text"
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchMemory}
              className={`w-full h-8 ps-8 pe-7 text-xs text-start border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={copy.clearSearch}
                className={`absolute top-1/2 -translate-y-1/2 end-1.5 p-1 ${t.btnRadius} ${t.ghostBtn} cursor-pointer`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Records List */}
      <div className="flex-1 overflow-y-auto kernel-scroll p-2.5 space-y-1.5">
        {groupedRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-8 space-y-2.5">
            <Clock className={`w-7 h-7 opacity-45 ${t.textMuted}`} />
            <p className={`text-xs leading-relaxed max-w-[240px] ${t.textMuted}`}>
              {records.length === 0 ? copy.emptyMemory : copy.noSearchMatches}
            </p>
          </div>
        ) : (
          groupedRecords.map((group) => {
            if (group.type === 'single' && group.record) {
              return renderRecord(group.record);
            } else if (group.type === 'batch' && group.records) {
              const isExpanded = expandedBatches.has(group.id);
              const total = group.records[0].batchTotal || group.records.length;
              const done = group.records.length;
              const date = new Date(group.timestamp);
              const isConfirmingBatchDel = confirmDeleteBatchId === group.id;

              return (
                <div key={group.id} className="space-y-1.5">
                  <div
                    onClick={() => toggleBatch(group.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleBatch(group.id);
                      }
                    }}
                    className={`px-3 py-2 border cursor-pointer transition-all flex items-center justify-between gap-2 ${t.windowSubSurface} ${t.innerRadius} ${t.accentRing} hover:brightness-110`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ListTodo className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
                      <div className="min-w-0">
                        <h4 className={`text-xs font-semibold truncate ${t.textPrimary}`}>
                          {copy.batchRun}
                        </h4>
                        <div className={`text-[11px] font-mono tabular-nums flex items-center gap-1.5 mt-0.5 ${t.textMuted}`}>
                          <span>
                            {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {done}/{total} {copy.completed}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleExportBatch(group.id, e)}
                        className={`p-1 ${t.btnRadius} ${t.ghostBtn} transition-colors cursor-pointer`}
                        title={copy.exportCsv}
                        aria-label={copy.exportCsv}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteBatch(group.id, e)}
                        className={`h-6 px-1.5 flex items-center gap-1 text-[11px] ${t.btnRadius} transition-colors cursor-pointer ${
                          isConfirmingBatchDel ? 'bg-rose-600 text-white' : t.dangerGhostBtn
                        }`}
                        title={copy.deleteItem}
                        aria-label={copy.deleteItem}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isConfirmingBatchDel && <span>{copy.confirmBtn}</span>}
                      </button>
                      {isExpanded ? (
                        <ChevronDown className={`w-3.5 h-3.5 ${t.textMuted}`} />
                      ) : (
                        <ChevronRight className={`w-3.5 h-3.5 rtl:rotate-180 ${t.textMuted}`} />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="ps-3.5 space-y-1.5">
                      {group.records.map((r) => renderRecord(r))}
                    </div>
                  )}
                </div>
              );
            }
            return null;
          })
        )}
      </div>
    </section>
  );
}
