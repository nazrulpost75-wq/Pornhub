import { RefreshCw } from 'lucide-react';
import type { ActivityLogRecord } from '../types/profile';
import { formatDateValue } from '../utils/validation';

interface ActivityLogsProps {
  logs: ActivityLogRecord[];
  loading: boolean;
  onRefresh: () => void;
}

export function ActivityLogs({ logs, loading, onRefresh }: ActivityLogsProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Activity Logs
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Immutable audit history of administrative changes.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="fv-glass inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-[#E2E8F0] hover:border-[#00E5FF]/50 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#00E5FF]' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="fv-glass rounded-lg overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#94A3B8]">
            No administrative actions have been recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#94A3B8]/14 text-xs text-[#94A3B8]">
                  <th className="py-3 px-5 font-medium">Action</th>
                  <th className="py-3 px-4 font-medium">Details</th>
                  <th className="py-3 px-4 font-medium">Admin UID</th>
                  <th className="py-3 px-5 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#94A3B8]/10 text-xs sm:text-sm">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#14233C]/30 transition-colors">
                    <td className="py-3 px-5 font-medium text-[#7DD3FC] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1]">{entry.details}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#94A3B8] max-w-[140px] truncate">
                      {entry.adminId}
                    </td>
                    <td className="py-3 px-5 text-right text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {formatDateValue(entry.createdAt) || 'Just now'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
