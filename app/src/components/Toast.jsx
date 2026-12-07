import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export default function Toast({ toast }) {
  if (!toast) return null;
  const Icon = ICONS[toast.kind] || Info;
  return (
    <div className={`toast toast--${toast.kind || 'info'}`} role="status">
      <span className="toast-icon">
        <Icon size={17} strokeWidth={1.9} />
      </span>
      <span>{toast.message}</span>
    </div>
  );
}
