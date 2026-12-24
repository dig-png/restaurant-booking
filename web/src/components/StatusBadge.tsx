import type { BookingStatus } from '../api/types';
import { STATUS_LABELS, statusClass } from '../utils/format';

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`status-badge ${statusClass(status)}`}>
      <span className="status-dot" />
      {STATUS_LABELS[status]}
    </span>
  );
}
